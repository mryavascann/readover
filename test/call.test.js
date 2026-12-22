import test from 'node:test'
import assert from 'node:assert/strict'
import { startFast, candidateFragment } from '../web/live/call.js'
test('asks for a high start bitrate on every video codec and leaves the rest alone', () => {
  const sdp = 'v=0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10\r\na=rtpmap:96 VP8/90000\r\na=rtcp-fb:96 nack\r\na=rtpmap:102 H264/90000\r\na=fmtp:102 profile-level-id=42e01f\r\n'
  const out = startFast(sdp)
  assert.match(out, /a=fmtp:96 x-google-min-bitrate=1500;[^\r\n]*\r\n/); assert.match(out, /a=fmtp:102 profile-level-id=42e01f;x-google-min/); assert.match(out, /a=fmtp:111 minptime=10\r\n/)
  assert.ok(!/[^\r]\n/.test(out))
})
test('candidates are grouped under their own media section', () => {
  const c = (sdpMid, n) => ({ sdpMid, candidate: `candidate:${n}` })
  assert.equal(candidateFragment([c('0', 1), c('1', 2), c('0', 3), null], (m) => (m === '0' ? 'audio' : 'video')), 'm=audio 9 UDP/TLS/RTP/SAVPF 0\r\na=mid:0\r\na=candidate:1\r\na=candidate:3\r\nm=video 9 UDP/TLS/RTP/SAVPF 0\r\na=mid:1\r\na=candidate:2\r\na=end-of-candidates\r\n')
})
