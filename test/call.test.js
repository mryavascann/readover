import test from 'node:test'
import assert from 'node:assert/strict'
import { startFast } from '../web/live/call.js'
test('asks for a high start bitrate on every video codec and leaves the rest alone', () => {
  const sdp = 'v=0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10\r\na=rtpmap:96 VP8/90000\r\na=rtcp-fb:96 nack\r\na=rtpmap:102 H264/90000\r\na=fmtp:102 profile-level-id=42e01f\r\n'
  const out = startFast(sdp)
  assert.match(out, /a=fmtp:96 x-google-min-bitrate=1500;[^\r\n]*\r\n/); assert.match(out, /a=fmtp:102 profile-level-id=42e01f;x-google-min/); assert.match(out, /a=fmtp:111 minptime=10\r\n/)
  assert.ok(!/[^\r]\n/.test(out))
})
