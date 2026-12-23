import test from 'node:test'
import assert from 'node:assert/strict'
import { shareOut, reachedEnd } from '../web/check/listen.js'
const plan = [{ start: 0.5, end: 3 }, { start: 4.5, end: 9 }, { start: 10.5, end: 12 }]
test('gives each stretch of speech to the line that was playing, whatever the clock offset', () => {
  for (const off of [-0.6, 0, 1.4, 3.2]) {
    const s = [[0.6, 2.9, 'One.'], [4.6, 6.5, 'Two begins'], [6.8, 8.9, 'and ends.'], [10.6, 11.9, 'Three.']].map(([a, b, text]) => ({ start: a + off, end: b + off, text }))
    assert.deepEqual(shareOut(s, plan), ['One.', 'Two begins and ends.', 'Three.'], `offset ${off}`)
  }
})
test('a line nobody transcribed stays null, not empty text', () => assert.deepEqual(shareOut([{ start: 0.6, end: 2.9, text: 'One.' }, { start: 4.6, end: 8.9, text: 'Two.' }], plan), ['One.', 'Two.', null]))
test('no speech at all', () => assert.deepEqual(shareOut([], plan), [null, null, null]))
test('waits for the tail of the last line, not just its first phrase', () => {
  const s = [{ start: 1.9, end: 4.4, text: 'One.' }, { start: 5.9, end: 10.3, text: 'Two.' }, { start: 11.9, end: 12.5, text: 'Three' }]
  assert.equal(reachedEnd(s, plan), false); assert.equal(reachedEnd([...s, { start: 12.6, end: 13.3, text: 'and more.' }], plan), true); assert.equal(reachedEnd([], plan), false)
})
import { listen } from '../web/check/listen.js'
test('a sound system that never wakes up can be stopped, and gives up on its own; everything is closed', async () => {
  const keep = { AudioContext: globalThis.AudioContext, RTCPeerConnection: globalThis.RTCPeerConnection, fetch: globalThis.fetch }, closed = []
  globalThis.AudioContext = class { createMediaStreamDestination() { return { stream: { getAudioTracks: () => [] } } } resume() { return new Promise(() => {}) } async close() { closed.push('sound') } }
  globalThis.RTCPeerConnection = class { createDataChannel() { return {} } close() { closed.push('call') } }
  globalThis.fetch = async () => Response.json({ secret: 's', iceServers: [] })
  try {
    const stop = new AbortController(), job = listen([{ duration: 1 }], { signal: stop.signal }); setTimeout(() => stop.abort(), 20)
    await assert.rejects(job, { code: 'stopped' }); assert.deepEqual(closed.sort(), ['call', 'sound'])
    await assert.rejects(listen([{ duration: 1 }], { patience: 30 }), { code: 'no_second_check' }); assert.equal(closed.length, 4)
    globalThis.fetch = () => new Promise(() => {}); await assert.rejects(listen([{ duration: 1 }], { patience: 30 }), { code: 'no_second_check' }) // the ticket never comes
    const away = new AbortController(), asked = listen([{ duration: 1 }], { signal: away.signal }); setTimeout(() => away.abort(), 20); await assert.rejects(asked, { code: 'stopped' })
  } finally { Object.assign(globalThis, keep) }
})
test('a line with nothing written while later lines were written was heard as nothing', () => assert.deepEqual(shareOut([{ start: 0.6, end: 2.9, text: 'One.' }, { start: 10.6, end: 11.9, text: 'Three.' }], plan), ['One.', '', 'Three.']))
test('Stop works at once while the call is being set up', async () => {
  const keep = { AudioContext: globalThis.AudioContext, RTCPeerConnection: globalThis.RTCPeerConnection, fetch: globalThis.fetch }
  globalThis.AudioContext = class { createMediaStreamDestination() { return { stream: { getAudioTracks: () => [] } } } async resume() {} async close() {} }
  globalThis.RTCPeerConnection = class { createDataChannel() { return {} } async createOffer() { return {} } async setLocalDescription() {} close() {} }
  globalThis.fetch = async () => Response.json({ secret: 's', iceServers: [] })
  try { const stop = new AbortController(), from = Date.now(), job = listen([{ duration: 1 }], { signal: stop.signal }); setTimeout(() => stop.abort(), 30); await assert.rejects(job, { code: 'stopped' }); assert.ok(Date.now() - from < 500, `${Date.now() - from} ms`) } finally { Object.assign(globalThis, keep) }
})
test('the line to the service stays open with silence until the last words are written', async () => {
  // Without a source that keeps running, Chrome sends nothing after the last sound, and the service never writes the end of the last line.
  const keep = { AudioContext: globalThis.AudioContext, RTCPeerConnection: globalThis.RTCPeerConnection, fetch: globalThis.fetch }, from = Date.now(), now = () => (Date.now() - from) / 1000
  let still = null, channel = null; const log = [], out = { stream: { getAudioTracks: () => [] } }
  globalThis.AudioContext = class {
    get currentTime() { return now() } createMediaStreamDestination() { return out } async resume() {} async close() { log.push('closed') }
    createConstantSource() { return (still = { offset: { value: 1 }, connect(to) { still.to = to }, start() { log.push('open') }, stop() { log.push('stopped') } }) }
    createBufferSource() { return { connect() {}, start() { log.push('line') } } }
  }
  globalThis.RTCPeerConnection = class { iceGatheringState = 'complete'; localDescription = { sdp: '' }; createDataChannel() { return (channel = {}) } addTrack() {} async createOffer() { return {} } async setLocalDescription() { queueMicrotask(() => this.onicegatheringstatechange?.()) } async setRemoteDescription() { channel.onmessage({ data: '{"type":"session.admitted"}' }); setTimeout(() => still && channel.onmessage({ data: JSON.stringify({ type: 'asr.transcript.done', segments: [{ start: 0.5, end: 0.7, text: 'The end.' }] }) }), 900) } close() { log.push('hung up') } }
  globalThis.fetch = async (url) => String(url).endsWith('/realtime/calls') ? new Response('', { status: 201, headers: { Location: '/v1/realtime/calls/call_1' } }) : Response.json({ secret: 's', iceServers: [] })
  try {
    assert.deepEqual(await listen([{ duration: 0.2 }]), ['The end.'])
    assert.equal(still.offset.value, 0); assert.equal(still.to, out); assert.deepEqual(log, ['open', 'line', 'hung up', 'closed'])
  } finally { Object.assign(globalThis, keep) }
})
