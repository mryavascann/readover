/**
 * Mints one-time realtime secrets so the Sign-Speak key never reaches a browser.
 * Written against the standard Request/Response pair, so the same file runs in Node and on edge hosts.
 *
 * Limits, from the outside in: same-site only → per visitor → monthly recognition time → the key's own credit budget.
 */
const API = 'https://api.sign-speak.com/v1'

export function createSessionHandler({
  apiKey, open = true, fetch = globalThis.fetch, now = Date.now, log = console.error,
  allowedOrigins = [], perVisitor = 12, windowSeconds = 3600, reserveSeconds = 1800, maxBody = 8192,
}) {
  const visits = new Map() // visitor → recent mint times; lives as long as the instance
  let usage = { at: -Infinity, left: Infinity }
  const reply = (status, body, headers) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } })
  const refuse = (status, code, headers) => reply(status, { code }, headers)

  function overLimit(visitor) {
    const t = now(), from = t - windowSeconds * 1000
    if (visits.size > 5000) for (const [k, v] of visits) if (v.at(-1) < from) visits.delete(k)
    const recent = (visits.get(visitor) ?? []).filter((x) => x > from)
    if (recent.length >= perVisitor) return Math.ceil((recent[0] - from) / 1000)
    visits.set(visitor, [...recent, t]); return 0
  }
  async function secondsLeft() {
    if (now() - usage.at < 60_000) return usage.left
    let left = Infinity
    try {
      const r = await fetch(`${API}/usage?start_time=${Math.floor(now() / 1000) - 86400}`, { headers: { Authorization: `Bearer ${apiKey}` } })
      const q = (await r.json())?.quota?.input_seconds
      if (q?.limit_seconds) left = q.limit_seconds - q.used_seconds
    } catch (e) { log('usage check failed', e?.name) }
    usage = { at: now(), left }; return left
  }

  return async function handle(request) {
    if (request.method !== 'POST') return refuse(405, 'method_not_allowed', { allow: 'POST' })
    const origin = request.headers.get('origin')
    if (!origin || (origin !== new URL(request.url).origin && !allowedOrigins.includes(origin))) return refuse(403, 'wrong_site')
    if (!open || !apiKey) return refuse(503, 'closed')
    const raw = await request.text(); if (raw.length > maxBody) return refuse(413, 'too_large')
    let body; try { body = JSON.parse(raw || '{}') } catch { return refuse(400, 'bad_request') }
    const wait = overLimit((request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim())
    if (wait) return refuse(429, 'rate_limited', { 'retry-after': String(wait) })
    if ((await secondsLeft()) < reserveSeconds) return refuse(503, 'daily_limit')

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
