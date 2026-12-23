/** The few Sign-Speak calls the routes share. Errors leave here as short codes; upstream text stays in the log. */
import { randomUUID } from 'node:crypto'

export const API = 'https://api.sign-speak.com/v1'
export class Trouble extends Error { constructor(status, code) { super(code); Object.assign(this, { status, code }) } }

export function createClient({ apiKey, fetch, now, sleep, log }) {
  async function ask(method, path, { json, form, raw, most = 60_000 } = {}) {
    let r, body
    try {
      r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${apiKey}`, ...(json && { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() }) }, body: json ? JSON.stringify(json) : form, signal: AbortSignal.timeout(Math.max(1, most)) })
      body = r.ok && raw ? await r.arrayBuffer() : r.status === 204 ? null : await r.json()
    } catch (e) { log('call failed', path.split('/')[1], e?.name); throw new Trouble(502, 'network') }
    if (r.ok) return body
    log('call refused', path.split('/')[1], r.status, body?.error?.code)
    throw r.status === 402 ? new Trouble(503, 'out_of_credit') : r.status === 429 || r.status === 503 ? new Trouble(503, 'busy') : new Trouble(502, 'unavailable')
  }
  /** No single call may outlast the time that is left for all of them. */
  const rest = (end) => Math.min(60_000, Math.max(1000, end - now()))
  async function until(path, first, going, end) { let x = first; while (going(x.status)) { if (now() > end) throw new Trouble(504, 'too_slow'); await sleep(700); x = await ask('GET', path, { most: rest(end) }) } return x }

  /** A file that could not be deleted is tried again before anything is given back. */
  async function remove(id) { for (let i = 0; i < 3; i++) { if (i) await sleep(500 * i); try { return await ask('DELETE', `/files/${id}`, { most: 2000 }) } catch {} } log('file not deleted', id) }

  /** Uploads a file, runs one job on it, and deletes the file whatever happened. Nothing paid starts once the time is up or the visitor has left.
   *  Vercel only tells that someone left when "supportsCancellation" is on, and may then end the function before the file is deleted. It is off: the deletion matters more. */
  async function run(path, bytes, { type, name, body, end, left, inspect = () => {} }) {
    let file, job; const worthIt = () => { if (left?.aborted) throw new Trouble(499, 'stopped'); if (now() > end) throw new Trouble(504, 'too_slow') }
    try {
      worthIt(); const form = new FormData(); form.append('purpose', 'input'); form.append('file', new Blob([bytes], { type }), name) // purpose has to come first
      file = await ask('POST', '/files', { form, most: rest(end) }); const ready = await until(`/files/${file.id}`, file, (s) => s === 'processing', end)
      if (ready.status !== 'ready') throw new Trouble(422, 'unsupported_media')
      inspect(ready); worthIt()
      job = await ask('POST', path, { json: { ...body, input: { file_id: file.id } }, most: rest(end) })
      const done = await until(`${path}/${job.id}`, job, (s) => s === 'queued' || s === 'in_progress' || s === 'processing', end)
      if (done.status !== 'completed') log('job ended', path, done.status, done.error?.code)
      if (done.status !== 'completed') throw new Trouble(422, done.error?.code === 'unsupported_media' ? 'unsupported_media' : 'unreadable')
      return done
    } catch (e) {
      if (e.code === 'too_slow' && job) await ask('POST', `${path}/${job.id}/cancel`, { json: {}, most: 5000 }).catch(() => {})
      throw e
    } finally { if (file) await remove(file.id) }
  }
  return { ask, run }
}
