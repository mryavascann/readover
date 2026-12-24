/**
 * The second check: plays the voice into Sign-Speak's live speech-to-text and brings back what it wrote for each line.
 * Uses no camera and no microphone, and the visitor hears nothing: the sound goes from the page straight into the call.
 */
const API = 'https://api.sign-speak.com'
const fail = (code) => Object.assign(new Error(code), { code })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** Waits for `p`, but not after a stop and not longer than `ms`. */
const within = (p, ms, signal) => new Promise((ok, no) => {
  const stop = () => no(fail('stopped')), clock = setTimeout(() => no(fail('no_second_check')), ms); if (signal?.aborted) stop(); signal?.addEventListener('abort', stop, { once: true })
  Promise.resolve(p).then(ok, no).finally(() => { clearTimeout(clock); signal?.removeEventListener('abort', stop) })
})
/** What Sign-Speak says when a live session cannot start or go on, in the page's own codes. */
const meaning = (code, own) => ({ too_many_waiting: 'sessions_full', waiting_timeout: 'sessions_full', overloaded: 'busy', insufficient_credits: own ? 'key_out_of_credit' : 'out_of_credit', quota_exceeded: own ? 'key_out_of_credit' : 'out_of_credit', account_suspended: own ? 'key_out_of_credit' : 'out_of_credit' })[code] ?? code ?? 'network'
const LEAD = 0.5, GAP = 1.5 // seconds of silence before the first line and between two lines

/**
 * Gives timed speech-to-text pieces back to the lines that were playing. The two clocks start apart, so the shift that overlaps best is found first.
 * @returns {(string|null)[]} '' = nothing was written while that line played, though a later line was; null = the text never got that far
 */
export function shareOut(segments, plan) {
  if (!segments.length) return plan.map(() => null)
  const shift = shiftOf(segments, plan)
  const mid = (s) => (s.start + s.end) / 2 - shift
  return plan.map((p) => segments.filter((s) => mid(s) >= p.start - GAP / 2 && mid(s) <= p.end + GAP / 2).map((s) => s.text.trim()).join(' ') || (segments.some((s) => mid(s) > p.end + GAP / 2) ? '' : null))
}
function shiftOf(segments, plan) {
  const overlap = (shift) => segments.reduce((n, s) => n + Math.max(...plan.map((p) => Math.min(s.end - shift, p.end) - Math.max(s.start - shift, p.start)), 0), 0)
  let best = 0, most = -1
  for (let shift = -3; shift <= 8; shift += 0.1) { const o = overlap(shift) - Math.abs(shift) * 0.001; if (o > most) { most = o; best = shift } }
  return best
}
/** Has the text caught up with the end of the last line? A line often arrives in two phrases, so its first one is not enough. */
export const reachedEnd = (segments, plan) => segments.length > 0 && Math.max(...segments.map((s) => s.end)) - shiftOf(segments, plan) >= plan.at(-1).end - 0.7

/**
 * @param {AudioBuffer[]} sounds one per line, in order
 * @param {{ headers?: object, onLine?: (index:number) => void, signal?: AbortSignal, patience?: number }} [options] `patience`: the longest any one step of the connection may take, in ms
 */
export async function listen(sounds, { headers = {}, onLine = () => {}, signal, patience = 25_000 } = {}) {
  if (!sounds.length) return []
  const minted = await within(fetch('/api/session', { method: 'POST', headers, signal }).catch(() => { throw fail(signal?.aborted ? 'stopped' : 'network') }), patience, signal), ticket = await within(minted.json().catch(() => ({})), patience, signal)
  if (!minted.ok) throw fail(ticket.code ?? 'network')

  const audio = new AudioContext({ sampleRate: 48000 }), out = audio.createMediaStreamDestination(), call = new RTCPeerConnection({ iceServers: ticket.iceServers })
  const channel = call.createDataChannel('sign-speak-events'), auth = { Authorization: `Bearer ${ticket.secret}` }, segments = []
  const own = 'x-sign-speak-key' in headers; let url = null, broke = null, queued = false
  const alive = () => { if (signal?.aborted) throw fail('stopped'); if (broke) throw fail(broke) }
  try {
    await within(audio.resume(), patience, signal)
    const ready = new Promise((resolve) => { channel.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.type === 'session.admitted') resolve()
      else if (m.type === 'asr.transcript.done') segments.push(...(m.segments ?? []))
      else if (m.type === 'session.waiting') queued = true
      else if (m.type === 'error' && m.fatal) broke = meaning(m.error?.code, own)
    } })
    call.onconnectionstatechange = () => { if (call.connectionState === 'failed') broke = 'network' }
    out.stream.getAudioTracks().forEach((t) => call.addTrack(t, out.stream))
    await within(call.createOffer().then((offer) => call.setLocalDescription(offer)), patience, signal)
    await within(Promise.race([new Promise((r) => { call.onicegatheringstatechange = () => call.iceGatheringState === 'complete' && r() }), wait(2500)]), patience, signal)
    const answer = await within(fetch(`${API}/v1/realtime/calls`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/sdp' }, body: call.localDescription.sdp, signal }).catch(() => { throw fail('network') }), patience, signal)
    if (answer.status !== 201) throw fail(meaning((await answer.json().catch(() => ({})))?.error?.code, own))
    url = new URL(answer.headers.get('Location'), API)
    await within(answer.text().then((sdp) => call.setRemoteDescription({ type: 'answer', sdp })), patience, signal)
    const limit = Date.now() + patience; let admitted = false; ready.then(() => { admitted = true })
    while (!admitted) { alive(); if (Date.now() > limit) throw fail(queued ? 'sessions_full' : 'no_second_check'); await wait(50) }

    // Once the last sound ends, the browser sends nothing more, and the service waits for the rest of the line without ever writing it. Silence keeps the line open.
    const still = audio.createConstantSource(); still.offset.value = 0; still.connect(out); still.start()
    const zero = audio.currentTime; let at = LEAD
    const plan = sounds.map((b) => { const s = audio.createBufferSource(); s.buffer = b; s.connect(out); s.start(zero + at); const p = { start: at, end: at + b.duration }; at = p.end + GAP; return p })
    let playing = -1; const last = plan.at(-1).end, latest = Date.now() + (last + 20) * 1000 // by the clock on the wall, in case the sound clock stands still
    for (;;) {
      alive(); const t = audio.currentTime - zero, now = plan.findLastIndex((p) => t >= p.start)
      if (now !== playing) { playing = now; onLine(now) }
      if (t > last + 0.8 && reachedEnd(segments, plan)) { await wait(300); break }
      if (t > last + 7) break
      if (Date.now() > latest) throw fail('no_second_check')
      await wait(100)
    }
    return shareOut(segments, plan)
  } finally {
    if (url) fetch(url, { method: 'DELETE', headers: auth, keepalive: true }).catch(() => {})
    call.close(); audio.close().catch(() => {})
  }
}
