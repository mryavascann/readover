/** Everything done to the video file, all of it inside the page: open it, measure the signing, cut small pieces to send, and put the voice in. */
import * as M from '../vendor/mediabunny/mediabunny.min.mjs'
import { motion, signingSpans } from '../check/cuts.js'

const fail = (code) => Object.assign(new Error(code), { code })
const HZ = 10, W = 160, H = 90 // enough to see hands move, small enough to be quick
const read = (blob) => new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(blob) })

export const supported = () => typeof VideoDecoder === 'function' && typeof VideoEncoder === 'function'

/** @returns {Promise<{seconds:number,width:number,height:number,hasSound:boolean}>} */
export async function look(blob) {
  if (!supported()) throw fail('old_browser')
  const input = read(blob), track = await input.getPrimaryVideoTrack().catch(() => null)
  if (!track) throw fail('not_a_video')
  if (!(await track.canDecode())) throw fail('cannot_open')
  return { seconds: await track.computeDuration(), width: track.displayWidth, height: track.displayHeight, hasSound: Boolean(await input.getPrimaryAudioTrack()) }
}

/** How much the picture moves, ten times a second (percent of the picture), and the stretches of signing that follow from it. */
export async function signingIn(blob, { longest, onProgress = () => {}, signal } = {}) {
  const input = read(blob), track = await input.getPrimaryVideoTrack(), seconds = await track.computeDuration()
  const sink = new M.CanvasSink(track, { width: W, height: H, fit: 'fill', poolSize: 2 }), times = Array.from({ length: Math.floor(seconds * HZ) }, (_, i) => i / HZ), moves = []
  let before = null
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    if (signal?.aborted) throw fail('stopped')
    const now = frame?.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data
    moves.push(before && now ? motion(before, now) : 0); before = now ?? before; onProgress(moves.length / times.length)
  }
  return { hz: HZ, moves, spans: signingSpans(moves, HZ, { longest }) }
}

/** One stretch as a small silent clip that fits through the server: 640 wide, 30 frames a second at most. */
export async function pieceOf(blob, start, end) {
  const mp4 = await M.canEncodeVideo('avc', { width: 640, height: 360 }), target = new M.BufferTarget()
  const output = new M.Output({ format: mp4 ? new M.Mp4OutputFormat({ fastStart: 'in-memory' }) : new M.WebMOutputFormat(), target })
  const input = read(blob), track = await input.getPrimaryVideoTrack(), wide = track.displayWidth >= track.displayHeight
  const job = await M.Conversion.init({ input, output, trim: { start, end }, copy: false, showWarnings: false, audio: { discard: true }, video: { ...(wide ? { width: Math.min(640, track.displayWidth & ~1) } : { height: Math.min(640, track.displayHeight & ~1) }), codec: mp4 ? 'avc' : 'vp8', bitrate: 900_000, frameRate: 30, allowTransformationMetadata: false } })
  if (!job.isValid) throw fail('cannot_open')
  await job.execute()
  return new Blob([target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' })
}

/** The same picture, untouched, with the voice as its only sound. */
export async function withVoice(blob, voice, { onProgress = () => {} } = {}) {
  const codec = (await M.canEncodeAudio('aac')) ? 'aac' : (await M.canEncodeAudio('opus')) ? 'opus' : null; if (!codec) throw fail('no_sound_encoder')
  const target = new M.BufferTarget(), output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const picture = await M.Conversion.init({ input: read(blob), output, composable: true, showWarnings: false, audio: { discard: true } })
  if (!picture.utilizedTracks.length) throw fail('cannot_open')
  const sound = new M.AudioBufferSource({ codec, bitrate: 128_000 }); output.addAudioTrack(sound, { languageCode: 'eng', name: 'English voice' })
  picture.onProgress = onProgress
  await output.start(); await Promise.all([picture.execute(), sound.add(voice).then(() => sound.close())]); await output.finalize()
  return new Blob([target.buffer], { type: 'video/mp4' })
}
