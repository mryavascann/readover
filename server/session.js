/**
 * Mints a one-time ticket for the second check: live speech-to-text that listens to the voice as the page plays it.
 * The Sign-Speak key never reaches a browser. The ticket can only listen; it is given no hint about what the voice should say.
 */
import { createGate } from './gate.js'
import { createClient, Trouble } from './signspeak.js'

export function createSessionHandler({ apiKey, open = true, fetch = globalThis.fetch, now = Date.now, log = console.error, allowedOrigins, perVisitor = 30, windowSeconds, reserveSeconds, budget }) {
  const gate = createGate({ apiKey, open, fetch, now, log, allowedOrigins, perVisitor, windowSeconds, reserveSeconds, budget }), { reply, refuse } = gate
  const { ask } = createClient({ apiKey, fetch, now, log })

  // The ticket opens one call and is then only good for hanging up. The page listens in real time first, so it has to last that long.
  return async function handle(request) {
    const no = gate.door(request) ?? gate.agreed(request) ?? await gate.spend(request, 0.2); if (no) return no
    try {
      const out = await ask('POST', '/realtime/client_secrets', { json: { session: { modalities: ['asr'], asr: { model: 'asr.1' } }, expires_after_seconds: 600 }, most: 15_000 })
      if (!out?.client_secret?.value) return refuse(502, 'unavailable')
      return reply(200, { secret: out.client_secret.value, iceServers: out.ice_servers ?? [] })
    } catch (e) { if (e instanceof Trouble) return refuse(e.status, e.code); log('ticket broke', e?.name); return refuse(502, 'unavailable') }
  }
}
