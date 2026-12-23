/** What every route that spends credit checks first: right site, still open, not too often, enough left for everyone else. */
import { API } from './signspeak.js'

export function createGate({ apiKey, open = true, fetch, now, log, allowedOrigins = [], perVisitor, windowSeconds = 3600, reserveSeconds = 1800 }) {
  const visits = new Map() // visitor → recent times; lives as long as the instance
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
  return {
    reply, refuse,
    /** Cheap checks that need no body. */
    door(request) {
      if (request.method !== 'POST') return refuse(405, 'method_not_allowed', { allow: 'POST' })
      const origin = request.headers.get('origin')
      if (!origin || (origin !== new URL(request.url).origin && !allowedOrigins.includes(origin))) return refuse(403, 'wrong_site')
      if (!open || !apiKey) return refuse(503, 'closed')
    },
    /** Sign-Speak's terms and privacy policy come first; the page sends this only after the visitor ticked the box. */
    agreed(request) { if (request.headers.get('x-agreed') !== 'yes') return refuse(403, 'not_agreed') },
    /** Counts this visit, then looks at what the account has left. */
    async spend(request) {
      const wait = overLimit((request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim())
      if (wait) return refuse(429, 'rate_limited', { 'retry-after': String(wait) })
      if ((await secondsLeft()) < reserveSeconds) return refuse(503, 'daily_limit')
    },
  }
}
