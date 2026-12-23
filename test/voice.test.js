import test from 'node:test'
import assert from 'node:assert/strict'
import { createVoiceHandler } from '../server/voice.js'

const KEY = 's8k_sk_test_only_not_a_key', SITE = 'https://app.example', MP3 = new Uint8Array([0xff, 0xf3, 1, 2, 3])
/** Fake Sign-Speak that answers in the documented shape. */
function rig({ config, heard = 'People now write messages.', job = {}, fail = {}, took = 0, onSpeech = () => {} } = {}) {
  let now = Date.UTC(2027, 0, 2, 12); const sent = [], logs = [], tries = {}
  const handler = createVoiceHandler({
    apiKey: KEY, now: () => now, sleep: async (ms) => { now += ms }, log: (...a) => logs.push(a.join(' ')), ...config,
    fetch: async (url, init = {}) => {
      const path = String(url).replace('https://api.sign-speak.com/v1', ''), method = init.method ?? 'GET'; sent.push({ method, path, init }); if (path === '/audio/speech') { now += took; onSpeech() }
      const name = `${method} ${path.replace(/_\w+$/, '')}`, f = fail[name]; tries[name] = (tries[name] ?? 0) + 1
      if (f && tries[name] <= (f[2] ?? Infinity)) return Response.json({ error: { code: f[1], message: 'secret detail' } }, { status: f[0] })
      if (path.startsWith('/usage')) return Response.json({ data: [], quota: { input_seconds: { limit_seconds: 36000, used_seconds: 0 } } })
      if (method === 'DELETE') return new Response(null, { status: 204 })
      if (path === '/audio/speech') return new Response(MP3, { headers: { 'content-type': 'audio/mpeg' } })
      if (path === '/files') return Response.json({ id: 'file_1', status: 'processing' }, { status: 201 })
      if (path.startsWith('/files/')) return Response.json({ id: 'file_1', status: 'ready', duration_sec: 3 })
      if (path === '/audio/transcriptions') return Response.json({ id: 'trs_1', status: 'queued' }, { status: 202 })
      return Response.json({ id: 'trs_1', status: 'completed', text: heard, segments: [], ...job })
    },
  })
  const call = (body = { text: 'People now write messages.', voice: 'default-female' }, headers = {}, signal) => handler(new Request(`${SITE}/api/voice`, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', 'x-forwarded-for': '9.9.9.9', 'x-agreed': 'yes', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body), signal }))
  return { call, sent, logs, time: () => now, did: (m, p) => sent.filter((s) => s.method === m && s.path === p) }
}
test('voices a line, writes down what the voice said, and deletes the sound file', async () => {
  const r = rig(), res = await r.call(); assert.equal(res.status, 200)
  const b = await res.json(); assert.deepEqual([...Buffer.from(b.audio, 'base64')], [...MP3]); assert.equal(b.heard, 'People now write messages.')
  assert.deepEqual(JSON.parse(r.did('POST', '/audio/speech')[0].init.body), { model: 'tts.1', input: 'People now write messages.', voice: 'default-female' })
  assert.equal(r.did('DELETE', '/files/file_1').length, 1)
})
test('the check is never told what the line should say', async () => {
  const r = rig(); await r.call(); assert.ok(!r.did('POST', '/audio/transcriptions')[0].init.body.includes('messages'))
})
test('when the check fails the voice still arrives, and the gap is said', async () => {
  const b = await (await rig({ job: { status: 'failed' } }).call()).json(); assert.ok(b.audio); assert.equal(b.heard, null)
  const c = await (await rig({ fail: { 'POST /files': [500, 'boom'] } }).call()).json(); assert.ok(c.audio); assert.equal(c.heard, null)
})
test('an overloaded voice is asked again', async () => { const r = rig({ fail: { 'POST /audio/speech': [503, 'overloaded', 2] } }); assert.equal((await r.call()).status, 200); assert.equal(r.did('POST', '/audio/speech').length, 3) })
test('only a short line and a known voice go through', async () => {
  for (const [b, status] of [[{ text: '', voice: 'default-female' }, 400], [{ text: 'a'.repeat(601), voice: 'default-female' }, 413], [{ text: 'Hi.', voice: 'cloned' }, 400], ['{nope', 400], [{ text: 7, voice: 'default-male' }, 400]]) { const r = rig(); assert.equal((await r.call(b)).status, status); assert.equal(r.did('POST', '/audio/speech').length, 0) }
})
test('nothing is sent before the visitor has agreed, or from another site', async () => {
  const r = rig(); assert.equal((await r.call(undefined, { 'x-agreed': '' })).status, 403); assert.equal((await r.call(undefined, { origin: 'https://evil.example' })).status, 403); assert.equal(r.sent.length, 0)
})
test('the key and upstream details never reach the page', async () => {
  const res = await rig().call(); assert.ok(!(await res.text()).includes(KEY))
  const bad = await rig({ fail: { 'POST /audio/speech': [402, 'insufficient_credits'] } }).call(), t = await bad.text(); assert.equal(bad.status, 503); assert.equal(JSON.parse(t).code, 'out_of_credit'); assert.ok(!t.includes('secret detail'))
})
test('nothing more is paid for or uploaded once the visitor has left', async () => {
  const gone = (r) => { const stop = new AbortController(); return [stop, r.call(undefined, {}, stop.signal)] }
  const early = rig({ fail: { 'POST /audio/speech': [503, 'overloaded', 2] }, config: { sleep: async () => { leave?.abort() } } }); let leave; const [stop, job] = gone(early); leave = stop; await job
  assert.equal(early.did('POST', '/audio/speech').length, 1); assert.equal(early.did('POST', '/files').length, 0)
  const late = rig({ onSpeech: () => away.abort() }); let away; const [end, done] = gone(late); away = end; await done
  assert.equal(late.did('POST', '/files').length, 0); assert.equal(late.did('POST', '/audio/transcriptions').length, 0)
})
test('the whole request ends before the platform would cut it off, and a voice that was made still arrives', async () => {
  const busy = rig({ fail: { 'POST /audio/speech': [503, 'overloaded'] }, took: 14_000 }), start = busy.time(), res = await busy.call()
  assert.equal(res.status >= 500, true); assert.ok(busy.time() - start <= 55_000, `${busy.time() - start} ms`)
  const slow = rig({ job: { status: 'in_progress' } }), from = slow.time(), b = await (await slow.call()).json(); assert.ok(b.audio); assert.equal(b.heard, null); assert.ok(slow.time() - from <= 50_000, `${slow.time() - from} ms`)
  assert.equal(slow.did('POST', '/audio/transcriptions/trs_1/cancel').length, 1); assert.equal(slow.did('DELETE', '/files/file_1').length, 1)
})
test('a request that breaks off on the way is refused, not a crash', async () => {
  const broken = new ReadableStream({ start(c) { c.error(new Error('gone')) } }), handler = createVoiceHandler({ apiKey: KEY, fetch: async () => { throw new Error('no call expected') }, log() {} })
  assert.equal((await handler(new Request(`${SITE}/api/voice`, { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json', 'x-agreed': 'yes' }, body: broken, duplex: 'half' }))).status, 400)
})
