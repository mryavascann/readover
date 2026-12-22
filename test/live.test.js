import test from 'node:test'
import assert from 'node:assert/strict'
import { createLive } from '../web/live/live.js'

/** A fake clock plus a fake Sign-Speak call, so every timing rule is tested without a network. */
function rig(options = {}) {
  let now = 0, n = 0; const timers = new Map(), calls = [], events = [], status = []
  const fail = [...(options.fail ?? [])]
  const live = createLive({
    clock: () => now,
    setTimer: (f, s) => (timers.set(++n, { f, at: now + s }), n), clearTimer: (i) => timers.delete(i),
    openCall: async (handlers) => { const e = fail.shift(); if (e) throw Object.assign(new Error(e), { code: e }); const c = { ...handlers, sent: [], closed: false, send: (m) => c.sent.push(m), close: () => { c.closed = true } }; calls.push(c); return c },
    onEvent: (m, t, epoch) => events.push({ m, t, epoch }), onStatus: (s, detail) => status.push(detail?.reason ? `${s}:${detail.reason}` : s), ...options.live,
  })
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
  const tick = async (s) => { const end = now + s; for (;;) { await settle(); const due = [...timers].filter(([, x]) => x.at <= end + 1e-9).sort((a, b) => a[1].at - b[1].at)[0]; if (!due) break; timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].f() } now = end; await settle() }
  return { live, calls, events, status, tick, settle, types: (c) => calls[c].sent.map((m) => m.type), now: () => now }
}

test('goes live and opens the first utterance', async () => {
  const r = rig(); r.live.start(); await r.settle()
  assert.deepEqual(r.status, ['connecting', 'live']); assert.deepEqual(r.types(0), ['slr.start'])
  assert.ok(r.calls[0].sent[0].event_id)
})
test('hands stop: closes the utterance, waits for its final text, then reopens with the frames in between', async () => {
  const r = rig(); r.live.start(); await r.settle(); await r.tick(5)
  r.live.hands('moving'); r.live.hands('still'); assert.deepEqual(r.types(0), ['slr.start', 'slr.stop'])
  await r.tick(2); assert.equal(r.types(0).length, 2, 'must not reopen before the final text')
  r.calls[0].onMessage({ type: 'slr.transcript.done', item_id: 'a', segments: [] }); await r.settle()
  assert.deepEqual(r.types(0), ['slr.start', 'slr.stop', 'slr.start']); assert.equal(r.calls[0].sent[2].preroll_frames, 60)
})
test('hands stop without ever moving: nothing to close', async () => {
  const r = rig(); r.live.start(); await r.settle(); r.live.hands('still'); assert.deepEqual(r.types(0), ['slr.start'])
})
test('final text never comes: reopens after nine seconds instead of going deaf', async () => {
  const r = rig(); r.live.start(); await r.settle(); r.live.hands('moving'); r.live.hands('still'); await r.tick(9.1)
  assert.deepEqual(r.types(0), ['slr.start', 'slr.stop', 'slr.start']); assert.equal(r.calls[0].sent[2].preroll_frames, 270)
})
test('hands move and stop again while the final text is pending: closed right after reopening', async () => {
  const r = rig(); r.live.start(); await r.settle(); r.live.hands('moving'); r.live.hands('still'); await r.tick(1)
  r.live.hands('moving'); r.live.hands('still'); await r.tick(1); assert.equal(r.types(0).length, 2)
  r.calls[0].onMessage({ type: 'slr.transcript.done', item_id: 'a' }); await r.tick(0.5)
  assert.deepEqual(r.types(0), ['slr.start', 'slr.stop', 'slr.start', 'slr.stop'])
})
test('a dropped connection is noticed and replaced; events carry the new epoch', async () => {
  const r = rig(); r.live.start(); await r.settle(); r.calls[0].onMessage({ type: 'x' })
  r.calls[0].onState('disconnected'); await r.tick(2); r.calls[0].onState('connected'); await r.tick(10); assert.equal(r.calls.length, 1, 'a short blip is not a drop')
  r.calls[0].onState('disconnected'); await r.tick(5); assert.equal(r.calls.length, 2); assert.ok(r.calls[0].closed)
  r.calls[1].onMessage({ type: 'x' }); r.calls[0].onMessage({ type: 'late' })
  assert.deepEqual(r.events.map((e) => [e.m.type, e.epoch]), [['x', 0], ['x', 1]])
  assert.deepEqual(r.status, ['connecting', 'live', 'reconnecting', 'live'])
})
test('renews in a quiet moment before the ten-minute silent drop', async () => {
  const r = rig(); r.live.start(); await r.settle(); r.live.hands('moving'); await r.tick(520); assert.equal(r.calls.length, 1, 'not in the middle of a sentence')
  r.live.hands('still'); r.calls[0].onMessage({ type: 'slr.transcript.done', item_id: 'a' }); await r.tick(1); assert.equal(r.calls.length, 2)
  assert.ok(!r.status.includes('reconnecting')); assert.ok(r.status.includes('renewing'))
})
test('renews at the hard limit even while signing', async () => {
  const r = rig(); r.live.start(); await r.settle(); r.live.hands('moving'); await r.tick(571); assert.equal(r.calls.length, 2)
})
test('retries with growing waits, then says it is lost', async () => {
  const r = rig({ fail: ['network', 'network', 'network', 'network', 'network', 'network'] }); r.live.start(); await r.tick(60)
  assert.equal(r.status.at(-1), 'lost:network'); assert.equal(r.calls.length, 0)
})
test('a limit is reported once and not hammered', async () => {
  const r = rig({ fail: ['daily_limit'] }); r.live.start(); await r.tick(60)
  assert.deepEqual(r.status, ['connecting', 'lost:daily_limit']); assert.equal(r.calls.length, 0)
})
test('waiting room position is shown', async () => {
  const r = rig({ live: {} }); r.live.start(); await r.settle(); r.calls[0].onMessage({ type: 'session.waiting', queue_position: 2 }); assert.equal(r.status.at(-1), 'waiting')
  r.calls[0].onMessage({ type: 'session.admitted' }); assert.equal(r.status.at(-1), 'live')
})
test('fatal errors: quota ends the session, worker trouble reconnects', async () => {
  const a = rig(); a.live.start(); await a.settle(); a.calls[0].onMessage({ type: 'error', fatal: true, error: { code: 'quota_exceeded' } }); await a.tick(30)
  assert.equal(a.status.at(-1), 'lost:quota_exceeded'); assert.equal(a.calls.length, 1)
  const b = rig(); b.live.start(); await b.settle(); b.calls[0].onMessage({ type: 'error', fatal: true, error: { code: 'internal_error' } }); await b.tick(3); assert.equal(b.calls.length, 2)
})
test('stop ends everything and nothing comes back', async () => {
  const r = rig(); r.live.start(); await r.settle(); r.live.stop(); await r.tick(700)
  assert.equal(r.calls.length, 1); assert.ok(r.calls[0].closed); assert.equal(r.status.at(-1), 'off')
})
test('stopped while still connecting: the late call is closed', async () => {
  const r = rig(); r.live.start(); r.live.stop(); await r.settle(); assert.ok(r.calls[0].closed); assert.equal(r.status.at(-1), 'off')
})
