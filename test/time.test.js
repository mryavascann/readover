import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVoiceHandler } from '../server/voice.js'
import { createSessionHandler } from '../server/session.js'

const post = (path, body) => new Request(`https://app.example${path}`, { method: 'POST', headers: { origin: 'https://app.example', 'x-agreed': 'yes', 'content-type': 'application/json' }, body: JSON.stringify(body) })
/** A clock that only moves while something is waited for. `slow(url, method)`: how long that call takes; past its own limit it breaks off there. */
function slowWorld(slow, answer) {
  let t = Date.parse('2026-12-30T10:00:00Z'); const start = t, limits = new WeakMap(), real = AbortSignal.timeout
  AbortSignal.timeout = (ms) => { const s = new AbortController().signal; limits.set(s, ms); return s }
  const fetch = async (url, o = {}) => { const takes = slow(String(url), o.method ?? 'GET'), most = limits.get(o.signal) ?? Infinity; if (takes > most) { t += most; throw new DOMException('late', 'TimeoutError') } t += takes; return answer(String(url), o.method ?? 'GET') }
  return { fetch, now: () => t, sleep: async (ms) => { t += ms }, spent: () => (t - start) / 1000, done: () => { AbortSignal.timeout = real } }
}
const answer = (url, method) => {
  if (url.includes('/usage')) return Response.json({ data: [] })
  if (url.endsWith('/audio/speech')) return new Response(new Uint8Array(9))
  if (method === 'DELETE') return new Response(null, { status: 204 })
  return Response.json({ id: 'x', status: url.includes('/files') ? 'ready' : 'in_progress' })
}
test('a voice whose check never ends, with everything around it hanging too, still answers inside the 60 seconds the platform gives', async () => {
  const w = slowWorld((url, method) => (url.includes('/usage') || url.includes('/cancel') || method === 'DELETE' ? 1e9 : url.endsWith('/audio/speech') ? 38_000 : 300), answer)
  try { const res = await createVoiceHandler({ apiKey: 'k', fetch: w.fetch, now: w.now, sleep: w.sleep, log() {} })(post('/api/voice', { text: 'Hello.', voice: 'default-female' })); assert.equal(res.status, 200); assert.equal((await res.json()).heard, null); assert.ok(w.spent() < 58, String(w.spent())) } finally { w.done() }
})
test('a ticket that does not come is given up inside the 30 seconds the platform gives', async () => {
  const w = slowWorld(() => 1e9, answer)
  try { const res = await createSessionHandler({ apiKey: 'k', fetch: w.fetch, now: w.now, log() {} })(post('/api/session', {})); assert.equal(res.status, 502); assert.ok(w.spent() < 28, String(w.spent())) } finally { w.done() }
})
