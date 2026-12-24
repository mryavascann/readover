/* A visitor's own Sign-Speak key: where it goes, where it never goes, and what is said when it does not work. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createReadHandler } from '../server/read.js'
import { createVoiceHandler } from '../server/voice.js'
import { createSessionHandler } from '../server/session.js'
import { createKeyHandler } from '../server/key.js'

const OURS = 's8k_sk_ours_not_a_real_key', THEIRS = 's8k_sk_theirs_not_a_real_key', SITE = 'https://app.example', API = 'https://api.sign-speak.com/v1/'
const MAKE = { read: createReadHandler, voice: createVoiceHandler, session: createSessionHandler }, BODY = { read: new Uint8Array([1, 2, 3]), voice: JSON.stringify({ text: 'Hello there.', voice: 'default-female' }), session: '{}' }, TYPE = { read: 'video/mp4', voice: 'application/json', session: 'application/json' }
const good = (url, init) => {
  if (url.includes('/usage')) return Response.json({ data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 0 } } })
  if (init.method === 'DELETE') return new Response(null, { status: 204 })
  if (url.endsWith('/client_secrets')) return Response.json({ client_secret: { value: 's8k_cs_once' }, ice_servers: [] })
  if (url.endsWith('/audio/speech')) return new Response(new Uint8Array([9]))
  if (url.endsWith('/files')) return Response.json({ id: 'f1', status: 'ready', duration_sec: 5 })
  return Response.json({ id: 'j1', status: 'completed', text: 'Hello there.', segments: [{ start: 0, end: 1, text: 'Hello.' }] })
}
function rig(route, { answer = good, ...config } = {}) {
  let t = Date.UTC(2027, 0, 2, 12); const upstream = [], logs = []
  const handler = (MAKE[route] ?? createKeyHandler)({ apiKey: OURS, now: () => t, sleep: async (ms) => { t += ms }, log: (...a) => logs.push(a.join(' ')), ...config, fetch: async (url, init = {}) => { upstream.push({ url: String(url), init, key: init.headers?.Authorization }); return answer(String(url), init) } })
  const call = (headers = {}, { method = 'POST', url = `${SITE}/api/${route}` } = {}) => handler(new Request(url, { method, headers: { origin: SITE, 'x-forwarded-for': '9.9.9.9', 'x-agreed': 'yes', ...(TYPE[route] && { 'content-type': TYPE[route] }), 'x-sign-speak-key': THEIRS, ...headers }, ...(method === 'POST' && { body: BODY[route] }) }))
  return { call, upstream, logs, pass: (s) => (t += s * 1000) }
}
const each = (name, work) => { for (const route of Object.keys(MAKE)) test(`${route}: ${name}`, () => work(route)) }
const code = async (res) => (await res.json()).code

each('the visitor’s key is the only one used, on Sign-Speak’s own address, and a redirect is not followed', async (route) => {
  const r = rig(route); assert.equal((await r.call()).status, 200); assert.ok(r.upstream.length)
  for (const u of r.upstream) { assert.equal(u.key, `Bearer ${THEIRS}`); assert.ok(u.url.startsWith(API), u.url); assert.equal(u.init.redirect, 'error', u.url) }
})
each('nothing in the request can send the key to another address', async (route) => {
  const r = rig(route); await r.call({ host: 'evil.example', 'x-forwarded-host': 'evil.example', 'x-api-base': 'https://evil.example' }, { url: `${SITE}/api/${route}?api=https://evil.example&url=https://evil.example` })
  for (const u of r.upstream) assert.ok(u.url.startsWith(API) && !u.url.includes('evil'), u.url)
})
each('the key is never answered or logged, not even when Sign-Speak repeats it', async (route) => {
  for (const status of [200, 400, 401, 402, 403, 429, 500]) {
    const r = rig(route, { answer: status === 200 ? good : () => Response.json({ error: { code: `odd ${THEIRS}`, message: `Bad key ${THEIRS}` } }, { status }) }), res = await r.call(), all = JSON.stringify([...res.headers]) + (await res.text()) + r.logs.join('\n')
    assert.ok(!all.includes(THEIRS) && !all.includes(OURS), `${status}: ${all}`)
  }
  const down = rig(route, { answer: () => { throw new Error(`could not send ${THEIRS}`) } }), res = await down.call(); assert.ok(!((await res.text()) + down.logs.join('\n')).includes(THEIRS))
})
each('another site cannot use it: wrong origin, no origin, and no open door for other sites', async (route) => {
  const r = rig(route); for (const origin of ['https://evil.example', '', 'null']) assert.equal(await code(await r.call({ origin })), 'wrong_site')
  const asked = await r.call({ origin: 'https://evil.example' }, { method: 'OPTIONS' }); assert.equal(asked.status, 405); assert.equal(asked.headers.get('access-control-allow-origin'), null); assert.equal(r.upstream.length, 0)
})
each('agreement still comes first', async (route) => { const r = rig(route); assert.equal(await code(await r.call({ 'x-agreed': '' })), 'not_agreed'); assert.equal(r.upstream.length, 0) })
each('the limits of this site are not for them: visits, the shared credit, the last day', async (route) => {
  const r = rig(route, { perVisitor: 1, budget: { credits: 0, since: '2026-12-21T00:00:00Z', until: '2027-01-01T00:00:00Z' }, ...(route === 'read' && { perVisitorSeconds: 1 }) })
  for (let i = 0; i < 4; i++) assert.equal((await r.call()).status, 200); assert.ok(!r.upstream.some((u) => u.url.includes('/usage')), 'the shared account is not even asked')
})
each('a site without a key of its own asks for one, and works with it', async (route) => {
  const r = rig(route, { apiKey: '' }), bare = new Request(`${SITE}/api/${route}`, { method: 'POST', headers: { origin: SITE, 'x-agreed': 'yes', 'content-type': TYPE[route] }, body: BODY[route] })
  assert.equal((await r.call()).status, 200); const before = r.upstream.length, res = await MAKE[route]({ apiKey: '', log() {}, fetch: async () => assert.fail('nothing may be sent') })(bare); assert.equal(res.status, 401); assert.equal(await code(res), 'needs_key'); assert.equal(r.upstream.length, before)
})
each('something that is no key is refused here, and never replaced by the key of the site', async (route) => {
  const r = rig(route); for (const [key, want] of [['', 'bad_key'], ['short', 'bad_key'], ['two words of text', 'bad_key'], [`s8k_sk_${'x'.repeat(400)}`, 'bad_key'], ['s8k_admin_not_a_real_key', 'wrong_key'], ['s8k_cs_not_a_real_key', 'wrong_key']]) { const res = await r.call({ 'x-sign-speak-key': key }); assert.equal(res.status, 401); assert.equal(await code(res), want, key) }
  assert.equal(r.upstream.length, 0)
})
each('a switched-off route stays off for everyone', async (route) => { const r = rig(route, { open: false }); assert.equal(await code(await r.call()), 'closed'); assert.equal(r.upstream.length, 0) })

const refuse = (status, code) => () => Response.json({ error: { code } }, { status })
each('what is wrong with their key has its own name', async (route) => {
  for (const [status, said, want] of [[401, 'invalid_api_key', 'bad_key'], [403, 'wrong_key_type', 'wrong_key'], [402, 'insufficient_credits', 'key_out_of_credit'], [402, 'account_suspended', 'key_out_of_credit'], [403, 'account_suspended', 'key_out_of_credit'], [429, 'quota_exceeded', 'key_out_of_credit'], [403, 'realtime_disabled', 'key_no_live'], [429, 'too_many_waiting', 'sessions_full'], [429, 'rate_limited', 'busy'], [503, 'overloaded', 'busy'], [500, 'internal_error', 'unavailable']]) assert.equal(await code(await rig(route, { answer: refuse(status, said) }).call()), want, said)
})
test('the site’s own key is never called the visitor’s: its trouble keeps its old names', async () => {
  for (const [status, said, want] of [[401, 'invalid_api_key', 'unavailable'], [402, 'insufficient_credits', 'out_of_credit'], [429, 'quota_exceeded', 'out_of_credit'], [403, 'realtime_disabled', 'unavailable'], [429, 'too_many_waiting', 'sessions_full']]) {
    const handler = createSessionHandler({ apiKey: OURS, log() {}, fetch: async (url) => (String(url).includes('/usage') ? good(String(url), {}) : refuse(status, said)()) }); assert.equal(await code(await handler(new Request(`${SITE}/api/session`, { method: 'POST', headers: { origin: SITE, 'x-agreed': 'yes' } }))), want, said)
  }
})
each('many wrong keys from one place are stopped here, so that Sign-Speak does not shut out this whole site; a right key from elsewhere goes on', async (route) => {
  const r = rig(route, { answer: (url, init) => (init.headers.Authorization.includes('wrong') ? refuse(401, 'invalid_api_key')() : good(url, init)) })
  for (let i = 0; i < 20; i++) assert.equal(await code(await r.call({ 'x-sign-speak-key': `s8k_sk_wrong_${i}` })), 'bad_key'); const asked = r.upstream.length
  const no = await r.call({ 'x-sign-speak-key': 's8k_sk_wrong_again' }); assert.equal(no.status, 429); assert.equal(await code(no), 'too_many_keys'); assert.equal(r.upstream.length, asked)
  assert.equal((await r.call({ 'x-forwarded-for': '8.8.8.8' })).status, 200); r.pass(601); assert.equal((await r.call()).status, 200)
})

test('key: says whether the site has a key of its own, and nothing else about it', async () => {
  for (const [config, want] of [[{}, true], [{ apiKey: '' }, false], [{ open: false }, false], [{ budget: { credits: 1, since: '2026-12-21T00:00:00Z', until: '2027-01-01T00:00:00Z' } }, false]]) { const r = rig('key', config), res = await r.call({}, { method: 'GET' }); assert.equal(res.status, 200); assert.equal(res.headers.get('cache-control'), 'no-store'); assert.deepEqual(await res.json(), { shared: want }); assert.equal(r.upstream.length, 0) }
})
test('key: a key is tried on a free call before it is used, only for this site', async () => {
  const r = rig('key'), res = await r.call(); assert.equal(res.status, 200); assert.deepEqual(await res.json(), { ok: true }); assert.equal(r.upstream.length, 1); assert.ok(r.upstream[0].url.startsWith(`${API}usage?`)); assert.equal(r.upstream[0].key, `Bearer ${THEIRS}`); assert.equal(r.upstream[0].init.method, 'GET'); assert.equal(r.upstream[0].init.redirect, 'error')
  assert.equal(await code(await r.call({ origin: 'https://evil.example' })), 'wrong_site'); assert.equal(await code(await r.call({ 'x-sign-speak-key': 'short' })), 'bad_key'); assert.equal(await code(await r.call({ 'x-sign-speak-key': 's8k_admin_not_a_real_key' })), 'wrong_key'); assert.equal((await r.call({}, { method: 'PUT' })).status, 405); assert.equal(r.upstream.length, 1)
  assert.equal(await code(await rig('key', { answer: refuse(401, 'invalid_api_key') }).call()), 'bad_key')
})
test('key: a publishable key may not read the usage, and a call that fails proves nothing: neither shuts a visitor out', async () => {
  for (const answer of [refuse(403, 'wrong_key_type'), refuse(500, 'internal_error'), refuse(429, 'rate_limited'), () => { throw new Error('down') }]) assert.equal((await rig('key', { answer }).call()).status, 200)
})
each('a burst of wrong keys sent at the same moment is held back too, and leaves nothing blocked for others', async (route) => {
  const r = rig(route, { answer: async (url, init) => { await new Promise((ok) => setTimeout(ok, 5)); return init.headers.Authorization.includes('wrong') ? refuse(401, 'invalid_api_key')() : good(url, init) } })
  await Promise.all(Array.from({ length: 200 }, (_, i) => r.call({ 'x-sign-speak-key': `s8k_sk_wrong_${i}` }))); assert.ok(r.upstream.length <= 30, `${r.upstream.length} reached Sign-Speak`)
  const many = await Promise.all(Array.from({ length: 24 }, () => r.call({ 'x-forwarded-for': '7.7.7.7' }))); assert.deepEqual([...new Set(many.map((x) => x.status))], [200], 'several people behind one address, each with a right key'); assert.equal((await r.call({ 'x-forwarded-for': '7.7.7.7' })).status, 200)
})
for (const route of ['read', 'voice']) test(`${route}: a job or a file that carries the key back in its own text does not bring it into the log`, async () => {
  const odd = `rejected for Bearer ${THEIRS}`
  const job = rig(route, { answer: (url, init) => (/\/(translations|transcriptions)/.test(url) ? Response.json({ id: 'j1', status: odd, error: { code: odd } }) : good(url, init)) }); await job.call(); assert.ok(job.logs.length); assert.ok(!job.logs.join().includes(THEIRS), job.logs.join())
  const file = rig(route, { answer: (url, init) => (init.method === 'DELETE' ? Response.json({}, { status: 500 }) : url.endsWith('/files') ? Response.json({ id: `f ${odd}`, status: 'ready', duration_sec: 5 }) : good(url, init)) }); await file.call(); assert.ok(file.logs.length); assert.ok(!file.logs.join().includes(THEIRS), file.logs.join())
})
