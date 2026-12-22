/** Opens one WebRTC call to Sign-Speak from the browser. The page only ever holds a one-time secret. */
const API = 'https://api.sign-speak.com'
const fail = (code) => Object.assign(new Error(code), { code })

/**
 * @param {MediaStream} media camera plus microphone (or a licensed clip played as a camera)
 * @param {() => string[]} words names and numbers the speaker prepared
 */
export const createOpenCall = ({ media, words = () => [], endpoint = '/api/session' }) => async ({ onMessage, onState }) => {
  const minted = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ words: words() }) }).catch(() => { throw fail('network') })
  const ticket = await minted.json().catch(() => ({}))
  if (!minted.ok) throw fail(ticket.code ?? 'network')

  const pc = new RTCPeerConnection({ iceServers: ticket.iceServers })
  const channel = pc.createDataChannel('sign-speak-events')
  let url = null, over = false
  const close = () => {
    if (over) return; over = true
    if (url) fetch(url, { method: 'DELETE', headers: { Authorization: `Bearer ${ticket.secret}` }, keepalive: true }).catch(() => {})
    pc.close()
  }
  try {
    const [voice] = media.getAudioTracks(), [camera] = media.getVideoTracks()
    if (!camera) throw fail('camera_denied')
    voice ? pc.addTrack(voice, media) : pc.addTransceiver('audio') // audio must come before video
    camera.contentHint = 'motion'
    const sender = pc.addTrack(camera, media), p = sender.getParameters()
    // Frames wider than 640 were read as silence in our tests, and signing needs frame rate more than detail.
    const width = camera.getSettings().width ?? 640
    p.degradationPreference = 'maintain-framerate'
    if (p.encodings?.[0]) Object.assign(p.encodings[0], { maxFramerate: 30, maxBitrate: 2_500_000, scaleResolutionDownBy: Math.max(1, width / 640) })
    await sender.setParameters(p).catch(() => {})

    const admitted = new Promise((resolve, reject) => {
      channel.onmessage = (e) => {
        const m = JSON.parse(e.data)
        if (m.type === 'session.admitted') resolve()
        else if (m.type === 'error' && m.fatal) reject(fail(m.error?.code ?? 'network'))
        onMessage(m)
      }
      setTimeout(() => reject(fail('waiting_timeout')), 600_000)
    })
    admitted.catch(() => {})
    pc.onconnectionstatechange = () => { if (!over) onState(pc.connectionState) }
    await pc.setLocalDescription(await pc.createOffer())
    await new Promise((done) => { if (pc.iceGatheringState === 'complete') done(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && done(); setTimeout(done, 3000) })
    const answer = await fetch(`${API}/v1/realtime/calls`, { method: 'POST', headers: { Authorization: `Bearer ${ticket.secret}`, 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp }).catch(() => { throw fail('network') })
    if (answer.status !== 201) throw fail((await answer.json().catch(() => ({})))?.error?.code ?? 'network')
    url = new URL(answer.headers.get('Location'), API)
    await pc.setRemoteDescription({ type: 'answer', sdp: startFast(await answer.text()) })
    await admitted
    return { send: (m) => { if (channel.readyState === 'open') channel.send(JSON.stringify(m)) }, close }
  } catch (e) { close(); throw e?.code ? e : fail('network') }
}

/** Chromium starts video at a very low bitrate and may stay there; ask for enough to see fingers from the first second. */
export function startFast(sdp) {
  const extra = 'x-google-min-bitrate=1500;x-google-start-bitrate=2500;x-google-max-bitrate=4000'
  for (const [, id] of sdp.matchAll(/^a=rtpmap:(\d+) (?:H264|VP8|VP9|AV1)\/90000/gim)) {
    const line = new RegExp(`^a=fmtp:${id} (.*?)(\\r?)$`, 'm')
    sdp = line.test(sdp) ? sdp.replace(line, `a=fmtp:${id} $1;${extra}$2`) : sdp.replace(new RegExp(`^(a=rtpmap:${id} .*?)(\\r?)$`, 'm'), `$1\r\na=fmtp:${id} ${extra}$2`)
  }
  return sdp
}
