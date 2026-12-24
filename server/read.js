/**
 * Has Sign-Speak read one short clip. The clip is held only while it is being read, and is deleted from Sign-Speak afterwards, whatever happened.
 * The visitor's browser never sees the site's key; this server never writes the clip anywhere.
 */
import { createGate } from './gate.js'
import { createClient, Trouble } from './signspeak.js'

const TYPES = ['video/mp4', 'video/webm']

export function createReadHandler({
  apiKey, open = true, fetch = globalThis.fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.error,
  allowedOrigins, perVisitor = 60, perVisitorSeconds = 360, windowSeconds, reserveSeconds, budget, maxBytes = 4_000_000, maxSeconds = 60, maxWait = 240_000, model = 'iris.5.gaze',
}) {
  const gate = createGate({ apiKey, open, fetch, now, log, allowedOrigins, perVisitor, windowSeconds, reserveSeconds, budget }), { reply, refuse } = gate

  return gate.hold(async function handle(request) {
    const no = gate.door(request); if (no) return no
    const type = (request.headers.get('content-type') ?? '').split(';')[0].trim(); if (!TYPES.includes(type)) return refuse(415, 'wrong_type')
    const not = gate.agreed(request); if (not) return not
    if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return refuse(413, 'too_large')
    const clip = await request.arrayBuffer().catch(() => null); if (!clip?.byteLength) return refuse(400, 'empty'); if (clip.byteLength > maxBytes) return refuse(413, 'too_large')
    const wait = await gate.spend(request, 0.5); if (wait) return wait
    const { run } = createClient({ ...gate.holder(request), fetch, now, sleep, log })
    try {
      const done = await run('/sign/translations', clip, { type, name: type === 'video/mp4' ? 'clip.mp4' : 'clip.webm', body: { model }, end: now() + maxWait, left: request.signal, inspect: (f) => { if (f.duration_sec > maxSeconds) throw new Trouble(413, 'too_long'); if (!gate.mayRead(request, f.duration_sec ?? maxSeconds, perVisitorSeconds)) throw new Trouble(429, 'rate_limited') } })
      const lines = (done.segments ?? []).filter((s) => s.text?.trim()).map(({ start, end, text }) => ({ start, end, text: text.trim() }))
      return reply(200, lines.length ? { lines } : { lines, code: 'nothing_read' })
    } catch (e) { if (e.code === 'bad_key') gate.missed(request); if (e instanceof Trouble) return refuse(e.status, e.code); log('read broke', e?.name); return refuse(502, 'unavailable') }
  })
}
