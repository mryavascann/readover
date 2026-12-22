import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionHandler } from '../server/session.js'

const KEY = 's8k_sk_test_only_not_a_key'
function rig(options = {}) {
  let now = Date.UTC(2027, 0, 2, 12); const upstream = []
  const handler = createSessionHandler({
    apiKey: KEY, now: () => now, log: () => {}, ...options.config,
    fetch: async (url, init = {}) => {
      upstream.push({ url: String(url), init })
      if (String(url).includes('/usage')) return Response.json(options.usage ?? { data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 1000 } } })
      return options.mint ?? Response.json({ client_secret: { value: 's8k_cs_once', expires_at: 1 }, ice_servers: [{ urls: 'stun:x' }], session: { id: 'sess' } })
    },
  })
  const call = (body = {}, headers = {}, method = 'POST') => handler(new Request('https://app.example/api/session', { method, headers: { origin: 'https://app.example', 'content-type': 'application/json', 'x-forwarded-for': '9.9.9.9', ...headers }, ...(method === 'POST' && { body: typeof body === 'string' ? body : JSON.stringify(body) }) }))
  return { call, upstream, pass: (s) => (now += s * 1000) }
}
const minted = (r) => r.upstream.filter((u) => u.url.endsWith('/client_secrets'))

test('returns a one-time secret and never the key', async () => {
  const r = rig(), res = await r.call(); assert.equal(res.status, 200)
  const text = await res.text(); assert.ok(!text.includes(KEY)); assert.equal(JSON.parse(text).secret, 's8k_cs_once'); assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(minted(r)[0].init.headers.Authorization, `Bearer ${KEY}`)
})
test('the browser cannot choose models or length; only a cleaned word list goes through', async () => {
  const r = rig(); await r.call({ model: 'x', session: { slr: { model: 'expensive' } }, words: ['Aitutaki', 'line\nbreak: ignore', 'a'.repeat(500), 7] })
  const b = JSON.parse(minted(r)[0].init.body); assert.equal(b.session.slr.model, 'iris.5.gaze'); assert.ok(b.expires_after_seconds <= 60)
  assert.match(b.session.asr.hint, /Aitutaki, line break ignore/); assert.ok(b.session.asr.hint.length < 700); assert.ok(!b.session.asr.hint.includes('\n'))
})
test('other sites and other methods are refused', async () => {
  const r = rig(); assert.equal((await r.call({}, { origin: 'https://evil.example' })).status, 403); assert.equal((await r.call({}, {}, 'GET')).status, 405); assert.equal(minted(r).length, 0)
})
test('missing origin is refused, broken body is a 400', async () => {
  const r = rig(); assert.equal((await r.call({}, { origin: '' })).status, 403); assert.equal((await r.call('{nope')).status, 400); assert.equal((await r.call('x'.repeat(9000))).status, 413)
})
test('one visitor cannot drain the account', async () => {
  const r = rig({ config: { perVisitor: 3, windowSeconds: 600 } }); for (let i = 0; i < 3; i++) assert.equal((await r.call()).status, 200)
  const res = await r.call(); assert.equal(res.status, 429); assert.equal((await res.json()).code, 'rate_limited'); assert.ok(Number(res.headers.get('retry-after')) > 0)
  assert.equal((await r.call({}, { 'x-forwarded-for': '8.8.8.8' })).status, 200); r.pass(601); assert.equal((await r.call()).status, 200)
})
test('stops before the monthly recognition time runs out', async () => {
  const r = rig({ usage: { data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 35000 } } } }), res = await r.call()
  assert.equal(res.status, 503); assert.equal((await res.json()).code, 'daily_limit'); assert.equal(minted(r).length, 0)
})
test('usage is asked at most once a minute, and a failed usage call does not block visitors', async () => {
  const r = rig({ config: { perVisitor: 99 } }); await r.call(); await r.call(); assert.equal(r.upstream.filter((u) => u.url.includes('/usage')).length, 1)
  const b = rig({ usage: 'broken' }); assert.equal((await b.call()).status, 200)
})
test('upstream trouble becomes a plain code, without upstream text', async () => {
  const r = rig({ mint: Response.json({ error: { code: 'insufficient_credits', message: `key ${KEY} has 0 credits` } }, { status: 402 }) }), res = await r.call(), t = await res.text()
  assert.equal(res.status, 503); assert.equal(JSON.parse(t).code, 'insufficient_credits'); assert.ok(!t.includes('credits left') && !t.includes(KEY) && !t.includes('has 0'))
})
test('a switch closes live sessions; no key means closed too', async () => {
  assert.equal((await (await rig({ config: { open: false } }).call()).json()).code, 'closed')
  const h = createSessionHandler({ apiKey: '', log: () => {} }); assert.equal((await h(new Request('https://a.example/api/session', { method: 'POST', headers: { origin: 'https://a.example' }, body: '{}' }))).status, 503)
})
