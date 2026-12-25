import { everyFrame } from './ribbon.js'

/** Plays the film with the voice laid under it. */
export function createPlayer(video, studio, onTime = () => {}) {
  let audio, node = null, voiceOn = true, stopAt = null, made = null, key = '', follow = null, turn = 0, asked = 0
  const signature = (s) => s.lines.map((l) => l.placed?.voice?.parts.map((p) => `${p.at}:${p.from}:${p.to}`).join() + `#${l.placed ? l.take.n : ''}`).join('|')

  const spoken = () => studio.state.lines.some((l) => l.placed?.voice)
  /** The whole voice as one sound, rebuilt only when a line or its place changed. */
  async function voice() {
    const now = signature(studio.state); if (now !== key) { made = spoken() ? await studio.sound() : null; key = now }
    return made
  }
  /** Opens the sound card before the film moves: opened after, the first word was lost. It is asked for in the press itself, because some browsers allow sound only then. One that never answers does not hold the film back, and is waited for only once. */
  const card = async () => { audio ??= new AudioContext(); await audio.resume() }
  /** To be called in the press that asks for sound, before anything is waited for. Says whether the browser really lets it be heard. `late`: called when it opens after that was answered with no. */
  const wake = async (late) => { const opened = card().then(() => audio.state === 'running', () => false), soon = await Promise.race([opened, new Promise((ok) => setTimeout(ok, 700, false))]); if (!soon) opened.then((yes) => { if (yes) late?.() }); return soon }
  let mute = false
  const open = async () => { const opened = card().catch(() => {}); if (!mute) mute = (await Promise.race([opened, new Promise((ok) => setTimeout(ok, 500, 'late'))])) === 'late' }
  /** Stops the sound, and any sound that is still getting ready. */
  const silence = () => { turn++; try { node?.stop() } catch {} node = null }
  async function sing() {
    silence(); if (!voiceOn || video.paused) return
    const mine = turn, late = () => mine !== turn || video.paused || !voiceOn, buffer = await voice().catch(() => null); if (!buffer || late()) return
    if (!(await card().then(() => true, () => false)) || late() || video.currentTime >= buffer.duration) return
    node = audio.createBufferSource(); node.buffer = buffer; node.connect(audio.destination); node.start(0, video.currentTime)
  }
  /** Once for every picture that is shown. The film itself also tells the time now and then, so that one stretch ends where it should while the page is out of sight. After a jump back, a picture of the old place may still come in: it ends nothing. */
  const end = (t) => { if (stopAt === null || t < stopAt || video.currentTime < stopAt - 0.1) return; stopAt = null; video.pause() }, show = (t) => { onTime(t, !video.paused); end(t) }
  video.muted = true // the film's own sound is never part of this
  for (const e of ['playing', 'seeked']) video.addEventListener(e, sing)
  for (const e of ['pause', 'seeking', 'waiting', 'ended']) video.addEventListener(e, silence)
  for (const e of ['play', 'seeked', 'pause', 'loadeddata']) video.addEventListener(e, () => { follow?.(); follow = null; show(video.currentTime); if (!video.paused) follow = everyFrame(video, show) })
  video.addEventListener('timeupdate', () => end(video.currentTime))
  let laid = signature(studio.state)
  studio.subscribe((s) => { const now = signature(s); if (now === laid) return; laid = now; if (!video.paused) sing(); else silence() }) // what is heard is always what the page shows
  return {
    wake,
    /** Plays from the current place, or just one stretch. */
    async play(from, to = null) { const mine = ++asked, opened = voiceOn && spoken() ? open() : null; if (voiceOn) await voice().catch(() => null); await opened; if (mine !== asked) return; if (from !== undefined) video.currentTime = from; stopAt = to; return video.play().catch(() => {}) },
    pause() { asked++; stopAt = null; video.pause() },
    seek(t) { asked++; stopAt = null; video.currentTime = Math.max(0, Math.min(t, video.duration || t)) },
    get voiceOn() { return voiceOn },
    setVoice(on) { voiceOn = on; if (on) sing(); else silence() },
    get playing() { return !video.paused },
  }
}
