import test from 'node:test'
import assert from 'node:assert/strict'
import { createReadHandler } from '../server/read.js'

const KEY = 's8k_sk_test_only_not_a_key', SITE = 'https://app.example'
/** Fake Sign-Speak that answers in the documented shape. */
function rig({ config, file = {}, job = {}, fail = {}, usage } = {}) {
  let now = Date.UTC(2027, 0, 2, 12); const sent = [], logs = []
  const handler = createReadHandler({
    apiKey: KEY, now: () => now, sleep: async (ms) => { now += ms }, log: (...a) => logs.push(a.join(' ')), ...config,
    fetch: async (url, init = {}) => {
      const path = String(url).replace('https://api.sign-speak.com/v1', ''), method = init.method ?? 'GET'; sent.push({ method, path, init })
      const f = fail[`${method} ${path.replace(/_\w+$/, '')}`]; if (f instanceof Error) throw f; if (f && (f[2] == null || f[2]-- > 0)) return Response.json({ error: { code: f[1], message: 'secret detail' } }, { status: f[0] })
      if (path.startsWith('/usage')) return Response.json(usage ?? { data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 0 } } })
      if (method === 'DELETE') return new Response(null, { status: 204 })
      if (path === '/files') return Response.json({ id: 'file_1', status: 'processing' }, { status: 201 })
      if (path.startsWith('/files/')) return Response.json({ id: 'file_1', status: 'ready', duration_sec: 9, ...file })
      if (path === '/sign/translations') return Response.json({ id: 'trn_1', status: 'queued' }, { status: 202 })
      return Response.json({ id: 'trn_1', status: 'completed', text: 'No one was inside.', segments: [{ id: 'seg_1', start: 0.6, end: 2.4, text: 'No one was inside.' }], ...job })
    },
  })
  const call = ({ body = new Uint8Array(2000).fill(1), headers = {}, method = 'POST' } = {}) => handler(new Request(`${SITE}/api/read`, { method, headers: { origin: SITE, 'content-type': 'video/mp4', 'x-forwarded-for': '9.9.9.9', 'x-agreed': 'yes', ...headers }, ...(method === 'POST' && { body }) }))
  return { call, sent, logs, did: (m, p) => sent.filter((s) => s.method === m && s.path === p) }
}
test('reads a clip into timed lines, then deletes the video', async () => {
  const r = rig(), res = await r.call(); assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { lines: [{ start: 0.6, end: 2.4, text: 'No one was inside.' }] }); assert.equal(r.did('DELETE', '/files/file_1').length, 1)
})
test('the key goes to Sign-Speak only', async () => {
  const r = rig(), res = await r.call(); assert.ok(!(await res.text()).includes(KEY)); assert.ok(!JSON.stringify([...res.headers]).includes(KEY)); assert.ok(r.sent.every((s) => s.init.headers.Authorization === `Bearer ${KEY}`))
})
test('nothing is read before the visitor has agreed', async () => { const r = rig(), res = await r.call({ headers: { 'x-agreed': '' } }); assert.equal(res.status, 403); assert.equal((await res.json()).code, 'not_agreed'); assert.equal(r.sent.length, 0) })
test('an empty reading is said out loud, not passed off as success', async () => { const res = await rig({ job: { text: '', segments: [] } }).call(); assert.deepEqual(await res.json(), { lines: [], code: 'nothing_read' }) })
test('the video is deleted even when reading fails', async () => {
  const r = rig({ job: { status: 'failed', error: { code: 'unsupported_media' } } }), res = await r.call(); assert.equal(res.status, 422); assert.equal((await res.json()).code, 'unsupported_media'); assert.equal(r.did('DELETE', '/files/file_1').length, 1)
})
test('a slow reading is given up, cancelled and deleted', async () => {
  const r = rig({ job: { status: 'in_progress' }, config: { maxWait: 20_000 } }), res = await r.call(); assert.equal(res.status, 504); assert.equal((await res.json()).code, 'too_slow'); assert.equal(r.did('POST', '/sign/translations/trn_1/cancel').length, 1); assert.equal(r.did('DELETE', '/files/file_1').length, 1)
})
test('other sites, other types, big and empty bodies are refused before any upload', async () => {
  for (const [o, status] of [[{ headers: { origin: 'https://evil.example' } }, 403], [{ method: 'GET' }, 405], [{ headers: { 'content-type': 'text/html' } }, 415], [{ body: new Uint8Array(4_000_001) }, 413], [{ body: new Uint8Array(0) }, 400]]) { const r = rig(); assert.equal((await r.call(o)).status, status); assert.equal(r.did('POST', '/files').length, 0) }
})
test('clips longer than the limit are not translated', async () => { const r = rig({ file: { duration_sec: 95 } }), res = await r.call(); assert.equal(res.status, 413); assert.equal((await res.json()).code, 'too_long'); assert.equal(r.did('POST', '/sign/translations').length, 0); assert.equal(r.did('DELETE', '/files/file_1').length, 1) })
test('one visitor cannot drain the account, and the reserve is kept', async () => {
  const r = rig({ config: { perVisitor: 2 } }); await r.call(); await r.call(); const res = await r.call(); assert.equal(res.status, 429); assert.ok(Number(res.headers.get('retry-after')) > 0)
  assert.equal((await rig({ usage: { data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 35000 } } } }).call()).status, 503)
})
test('out of credit, busy and network trouble each get their own code; details stay in the log', async () => {
  for (const [fail, status, code] of [[{ 'POST /files': [402, 'insufficient_credits'] }, 503, 'out_of_credit'], [{ 'POST /files': [429, 'rate_limited'] }, 503, 'busy'], [{ 'POST /files': new TypeError('x') }, 502, 'network'], [{ 'POST /files': [500, 'boom'] }, 502, 'unavailable']]) {
    const res = await rig({ fail }).call(), t = await res.text(); assert.equal(res.status, status); assert.equal(JSON.parse(t).code, code); assert.ok(!t.includes('secret detail'))
  }
})
test('one visitor can have only so many seconds of film read per day; the file is still deleted', async () => {
  const r = rig({ config: { perVisitorSeconds: 20 } }); assert.equal((await r.call()).status, 200); assert.equal((await r.call()).status, 200); const res = await r.call(); assert.equal(res.status, 429); assert.equal((await res.json()).code, 'rate_limited'); assert.equal(r.did('POST', '/sign/translations').length, 2); assert.equal(r.did('DELETE', '/files/file_1').length, 3)
  assert.equal((await r.call({ headers: { 'x-forwarded-for': '8.8.8.8' } })).status, 200)
})
test('no paid work starts after the time is up', async () => {
  const h = rig({ config: { maxWait: -1 } }); const res = await h.call(); assert.equal(res.status, 504); assert.equal(h.did('POST', '/sign/translations').length, 0); assert.equal(h.did('POST', '/files').length, 0, 'the clip does not even leave')
})
test('an upload that took all the time, or a visitor who left, starts no paid reading', async () => {
  for (const [name, change, code] of [['late', (r) => { r.jump = 241_000 }, 504], ['left', (r) => { r.leave.abort() }, 499]]) {
    let now = Date.UTC(2027, 0, 2, 12); const r = { leave: new AbortController(), jump: 0 }, sent = []
    const handler = createReadHandler({ apiKey: KEY, now: () => now, sleep: async (ms) => { now += ms }, log: () => {}, fetch: async (url, init = {}) => {
      const path = String(url).replace('https://api.sign-speak.com/v1', ''); sent.push(`${init.method} ${path}`)
      if (path.startsWith('/usage')) return Response.json({ data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 0 } } })
      if (init.method === 'DELETE') return new Response(null, { status: 204 })
      if (path === '/files') { change(r); now += r.jump; return Response.json({ id: 'file_1', status: 'ready', duration_sec: 9 }, { status: 201 }) }
      return Response.json({ id: 'trn_1', status: 'completed', segments: [] })
    } })
    const res = await handler(new Request(`${SITE}/api/read`, { method: 'POST', signal: r.leave.signal, headers: { origin: SITE, 'content-type': 'video/mp4', 'x-agreed': 'yes' }, body: new Uint8Array(2000).fill(1) }))
    assert.equal(res.status, code, name); assert.ok(!sent.includes('POST /sign/translations'), name); assert.ok(sent.includes('DELETE /files/file_1'), name)
  }
})
test('a deletion that fails once is tried again; one that keeps failing is written to the log', async () => {
  const once = rig({ fail: { 'DELETE /files/file': [500, 'x', 1] } }); assert.equal((await once.call()).status, 200); assert.equal(once.did('DELETE', '/files/file_1').length, 2); assert.ok(!once.logs.join().includes('file not deleted'))
  const never = rig({ fail: { 'DELETE /files/file': [500, 'x'] } }); assert.equal((await never.call()).status, 200); assert.equal(never.did('DELETE', '/files/file_1').length, 3); assert.ok(never.logs.join().includes('file not deleted'))
})
test('a body that breaks off on the way is refused, not a crash', async () => {
  const broken = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(10)); c.error(new Error('gone')) } }), r = rig()
  const handler = createReadHandler({ apiKey: KEY, fetch: async () => { throw new Error('no call expected') }, log() {} })
  const res = await handler(new Request(`${SITE}/api/read`, { method: 'POST', headers: { origin: SITE, 'content-type': 'video/mp4', 'x-agreed': 'yes' }, body: broken, duplex: 'half' })); assert.equal(res.status, 400); assert.equal(r.sent.length, 0)
})
