/**
 * Everything about whose key live work runs on.
 * GET says whether this site has a key of its own. POST tries the key a visitor entered on a call that costs nothing, so that a wrong one is told at once and not in the middle of a film.
 */
import { createGate, KEY } from './gate.js'
import { createClient, Trouble } from './signspeak.js'

export function createKeyHandler({ apiKey, open = true, fetch = globalThis.fetch, now = Date.now, log = console.error, allowedOrigins, budget }) {
  const gate = createGate({ apiKey, open, fetch, now, log, allowedOrigins, budget }), { reply, refuse } = gate

  return gate.hold(async function handle(request) {
    if (request.method === 'GET') return reply(200, { shared: gate.shared() })
    const no = gate.door(request); if (no) return no
    if (!request.headers.has(KEY)) return refuse(401, 'needs_key')
    try { await createClient({ ...gate.holder(request), fetch, now, log }).ask('GET', `/usage?start_time=${Math.floor(now() / 1000) - 60}`, { most: 8000 }) } catch (e) {
      if (!(e instanceof Trouble)) log('key check broke', e?.name)
      if (e.code === 'bad_key') { gate.missed(request); return refuse(e.status, e.code) } // anything else proves nothing about the key: a publishable one may not read the usage, and a call can fail
    }
    return reply(200, { ok: true })
  })
}
