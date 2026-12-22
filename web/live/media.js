/** Where the picture and the voice come from: the visitor's camera, or a licensed clip played as if it were one. */
import { motion, pauseDetector } from './pause.js'

const fail = (code) => Object.assign(new Error(code), { code })

/** The room's microphone must hear the interpreter as they are, so the browser's voice clean-up stays off. */
export async function openCamera() {
  const video = { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30 } }, audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: true }
  if (!navigator.mediaDevices?.getUserMedia) throw fail('camera_missing')
  try { return await navigator.mediaDevices.getUserMedia({ video, audio }) } catch (e) {
    if (e.name === 'NotFoundError') { try { return await navigator.mediaDevices.getUserMedia({ video }) } catch { throw fail('camera_missing') } }
    throw fail(e.name === 'NotAllowedError' ? 'camera_denied' : e.name === 'NotReadableError' ? 'camera_busy' : 'camera_missing')
  }
}

/** Turns a <video> into a camera and lets sound files be spoken into the same microphone track. */
export function clipCamera(video, { width = 640, height = 360, fps = 30 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), ink = canvas.getContext('2d', { alpha: false })
  const audio = new AudioContext(), microphone = audio.createMediaStreamDestination()
  const draw = () => {
    if (!video.videoWidth) return
    const k = Math.min(width / video.videoWidth, height / video.videoHeight), w = video.videoWidth * k, h = video.videoHeight * k
    ink.fillRect(0, 0, width, height); ink.drawImage(video, (width - w) / 2, (height - h) / 2, w, h)
  }
  const timer = setInterval(draw, 1000 / fps), stream = canvas.captureStream(fps)
  microphone.stream.getAudioTracks().forEach((t) => stream.addTrack(t))
  return {
    stream,
    /** Speaks a sound file into the microphone track, and aloud unless `aloud` is false. Resolves when it ends. */
    async say(url, { aloud = true } = {}) {
      await audio.resume()
      const sound = await audio.decodeAudioData(await (await fetch(url)).arrayBuffer()), node = audio.createBufferSource()
      node.buffer = sound; node.connect(microphone); if (aloud) node.connect(audio.destination)
      node.start(); await new Promise((done) => (node.onended = done))
    },
    close() { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); audio.close() },
  }
}

/** Watches a playing <video> and reports 'moving' and 'still'. Returns a function that stops watching. */
export function watchHands(video, onState, { rate = 10 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }), ink = canvas.getContext('2d', { willReadFrequently: true, alpha: false })
  const detector = pauseDetector(); let before = null
  const timer = setInterval(() => {
    if (video.readyState < 2) return
    ink.drawImage(video, 0, 0, 160, 90)
    const now = ink.getImageData(0, 0, 160, 90).data
    if (before) { const state = detector.frame(motion(before, now), performance.now() / 1000); if (state) onState(state) }
    before = now
  }, 1000 / rate)
  return () => clearInterval(timer)
}
