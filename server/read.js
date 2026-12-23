/**
 * Has Sign-Speak read one short clip. The clip is held only while it is being read, and is deleted from Sign-Speak afterwards, whatever happened.
 * The visitor's browser never sees the key; this server never writes the clip anywhere.
 */
import { randomUUID } from 'node:crypto'
import { API, createGate } from './gate.js'

const TYPES = ['video/mp4', 'video/webm']
class Trouble extends Error { constructor(status, code) { super(code); Object.assign(this, { status, code }) } }

export function createReadHandler({
  apiKey, open = true, fetch = globalThis.fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.error,
  allowedOrigins, perVisitor = 20, windowSeconds, reserveSeconds, maxBytes = 4_000_000, maxSeconds = 60, maxWait = 50_000, model = 'iris.5.glance',
}) {
  const gate = createGate({ apiKey, open, fetch, now, log, allowedOrigins, perVisitor, windowSeconds, reserveSeconds }), { reply, refuse } = gate

  async function ask(method, path, { json, form } = {}) {
    let r, body
    try {
      r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${apiKey}`, ...(json && { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() }) }, body: json ? JSON.stringify(json) : form })
      body = r.status === 204 ? null : await r.json()
    } catch (e) { log('read failed', path.split('/')[1], e?.name); throw new Trouble(502, 'network') }
    if (r.ok) return body
    log('read refused', r.status, body?.error?.code)
    throw r.status === 402 ? new Trouble(503, 'out_of_credit') : r.status === 429 ? new Trouble(503, 'busy') : new Trouble(502, 'unavailable')
  }
  async function until(path, first, going, end) { let x = first; while (going(x.status)) { if (now() > end) throw new Trouble(504, 'too_slow'); await sleep(700); x = await ask('GET', path) } return x }

  return async function handle(request) {
    const no = gate.door(request); if (no) return no
    const type = (request.headers.get('content-type') ?? '').split(';')[0].trim(); if (!TYPES.includes(type)) return refuse(415, 'wrong_type')
    if (request.headers.get('x-agreed') !== 'yes') return refuse(403, 'not_agreed')
    if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return refuse(413, 'too_large')
    const clip = await request.arrayBuffer(); if (!clip.byteLength) return refuse(400, 'empty'); if (clip.byteLength > maxBytes) return refuse(413, 'too_large')
    const wait = await gate.spend(request); if (wait) return wait

    const end = now() + maxWait; let file, job, done
    try {
      const form = new FormData(); form.append('purpose', 'input'); form.append('file', new Blob([clip], { type }), type === 'video/mp4' ? 'clip.mp4' : 'clip.webm') // purpose has to come first
      file = await ask('POST', '/files', { form }); const ready = await until(`/files/${file.id}`, file, (s) => s === 'processing', end)
      if (ready.status !== 'ready') throw new Trouble(422, 'unsupported_media')
      if (ready.duration_sec > maxSeconds) throw new Trouble(413, 'too_long')
      job = await ask('POST', '/sign/translations', { json: { model, input: { file_id: file.id } } })
      done = await until(`/sign/translations/${job.id}`, job, (s) => s === 'queued' || s === 'in_progress' || s === 'processing', end)
      if (done.status !== 'completed') throw new Trouble(422, done.error?.code === 'unsupported_media' ? 'unsupported_media' : 'unreadable')
      const lines = (done.segments ?? []).filter((s) => s.text?.trim()).map(({ start, end, text }) => ({ start, end, text: text.trim() }))
      return reply(200, lines.length ? { lines } : { lines, code: 'nothing_read' })
    } catch (e) {
      if (!(e instanceof Trouble)) { log('read broke', e?.name); return refuse(502, 'unavailable') }
      if (e.code === 'too_slow' && job) await ask('POST', `/sign/translations/${job.id}/cancel`, { json: {} }).catch(() => {})
      return refuse(e.status, e.code)
    } finally { if (file) await ask('DELETE', `/files/${file.id}`).catch(() => log('clip not deleted', file.id)) }
  }
}
