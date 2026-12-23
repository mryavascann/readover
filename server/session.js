/**
 * Mints one-time realtime secrets so the Sign-Speak key never reaches a browser.
 * Written against the standard Request/Response pair, so the same file runs in Node and on edge hosts.
 *
 * Limits, from the outside in: same-site only → per visitor → monthly recognition time → the key's own credit budget.
 */
import { API, createGate } from './gate.js'

export function createSessionHandler({
  apiKey, open = true, fetch = globalThis.fetch, now = Date.now, log = console.error,
  allowedOrigins = [], perVisitor = 12, windowSeconds = 3600, reserveSeconds = 1800, maxBody = 8192,
}) {
  const gate = createGate({ apiKey, open, fetch, now, log, allowedOrigins, perVisitor, windowSeconds, reserveSeconds }), { reply, refuse } = gate

  return async function handle(request) {
    const no = gate.door(request); if (no) return no
    const raw = await request.text(); if (raw.length > maxBody) return refuse(413, 'too_large')
    let body; try { body = JSON.parse(raw || '{}') } catch { return refuse(400, 'bad_request') }
    const wait = await gate.spend(request); if (wait) return wait

    const session = {
      modalities: ['slr', 'asr'],
      slr: { model: 'iris.5.gaze', interim: { model: 'iris.5.glance', rate_hz: 3 }, continuous: true, eagerness: 'eager' },
      asr: { model: 'asr.1', ...(cleanWords(body?.words) && { hint: `Names and terms: ${cleanWords(body.words)}` }) },
    }
    let r, out
    try {
      r = await fetch(`${API}/realtime/client_secrets`, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Sign-Speak-Beta': 'slr-continuous' }, body: JSON.stringify({ session, expires_after_seconds: 60 }) })
      out = await r.json()
    } catch (e) { log('mint failed', e?.name); return refuse(502, 'network') }
    if (!r.ok || !out?.client_secret?.value) { const code = String(out?.error?.code ?? 'unavailable'); log('mint refused', r.status, code); return refuse(503, /^[a-z_]{3,40}$/.test(code) ? code : 'unavailable') }
    return reply(200, { secret: out.client_secret.value, iceServers: out.ice_servers ?? [] })
  }
}

/** Visitor's own names and numbers, as one short line that cannot smuggle instructions or line breaks. */
export function cleanWords(list) {
  if (!Array.isArray(list)) return ''
  return list.filter((w) => typeof w === 'string').map((w) => w.replace(/[^\p{L}\p{N}.,'’ -]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, 10).join(', ')
}
