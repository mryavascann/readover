/** What every route that spends credit checks first: right site, still open, not too often, enough left for everyone else. */
import { API } from './signspeak.js'
const DAY = 86_400_000, BLIND = 3, SINCE = '2026-12-21T00:00:00Z', UNTIL = '2027-01-07T00:00:00Z'

/** The site's credit and the days it has to last. The key's own credit limit, set in the Sign-Speak dashboard, is the hard stop behind this. */
export function budgetFrom(env = {}) {
  const given = { credits: Number(env.CREDIT_BUDGET || 390), since: env.CREDIT_SINCE || SINCE, until: env.CREDIT_UNTIL || UNTIL }
  const clear = given.credits >= 0 && !Number.isNaN(Date.parse(given.since)) && !Number.isNaN(Date.parse(given.until))
  return clear ? given : { credits: 0, since: SINCE, until: UNTIL } // a setting that cannot be read spends nothing, rather than without a limit
}

/** Today's share: what was left this morning, divided by the days still to come. A quiet day leaves more for the next ones. */
export function fairShare({ credits, before, now, until }) {
  const today = Math.floor(now / DAY) * DAY, days = Math.ceil((until - today) / DAY)
  return days < 1 || now >= until ? 0 : Math.max(0, credits - before) / days
}

export function createGate({ apiKey, open = true, fetch, now, log, allowedOrigins = [], perVisitor, windowSeconds = 86_400, reserveSeconds = 1800, budget }) {
  const visits = new Map() // visitor → recent times; lives as long as the instance
  const films = new Map() // visitor → seconds of film read today
  let usage = { at: -Infinity, day: null, seconds: Infinity, today: 0, before: 0 }, running = [], blind = 0 // `blind`: credits let through before the first report was read
  const reply = (status, body, headers) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } })
  const refuse = (status, code, headers) => reply(status, { code }, headers)

  const visitorOf = (request) => (request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim()
  function overLimit(visitor) {
    const t = now(), from = t - windowSeconds * 1000
    if (visits.size > 5000) for (const [k, v] of visits) if (v.at(-1) < from) visits.delete(k)
    const recent = (visits.get(visitor) ?? []).filter((x) => x > from)
    if (recent.length >= perVisitor) return Math.ceil((recent[0] - from) / 1000)
    visits.set(visitor, [...recent, t]); return 0
  }
  /** Reads the account's own usage report, so the numbers are shared by every running copy of this server. The last known number stays if it cannot be read; a copy that never read one may only spend BLIND credits. */
  async function account() {
    const t = now(), day = Math.floor(t / DAY) * DAY
    if (t - usage.at < 20_000 && usage.day === day) return usage
    try {
      const since = budget ? Date.parse(budget.since) : t - DAY, r = await fetch(`${API}/usage?start_time=${Math.floor(since / 1000)}`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(3000) }); if (!r.ok) throw new Error('refused')
      const d = await r.json(), q = d?.quota?.input_seconds; if (!Array.isArray(d?.data)) throw new Error('no report')
      const sum = (rows) => rows.reduce((n, x) => n + (x.credits ?? 0), 0), rows = d.data
      usage = { at: t, day, known: true, read: t, seconds: q?.limit_seconds ? q.limit_seconds - q.used_seconds : Infinity, today: sum(rows.filter((x) => x.start_time * 1000 >= day)), before: sum(rows.filter((x) => x.start_time * 1000 < day)) }
    } catch (e) { log('usage check failed', e?.name); usage = usage.day === day || usage.day === null ? { ...usage, at: t, day } : { ...usage, at: t, day, today: 0, before: usage.before + usage.today } }
    return usage
  }
  return {
    reply, refuse,
    /** Cheap checks that need no body. */
    door(request) {
      if (request.method !== 'POST') return refuse(405, 'method_not_allowed', { allow: 'POST' })
      const origin = request.headers.get('origin')
      if (!origin || (origin !== new URL(request.url).origin && !allowedOrigins.includes(origin))) return refuse(403, 'wrong_site')
      if (!open || !apiKey || (budget && now() >= Date.parse(budget.until))) return refuse(503, 'closed')
    },
    /** Sign-Speak's terms and privacy policy come first; the page sends this only after the visitor ticked the box. */
    agreed(request) { if (request.headers.get('x-agreed') !== 'yes') return refuse(403, 'not_agreed') },
    /** Counts this visit, then looks at what the account has left. `cost`: a cautious guess in credits, held until a usage report that was read has caught up. */
    async spend(request, cost = 0) {
      const wait = overLimit(visitorOf(request))
      if (wait) return refuse(429, 'rate_limited', { 'retry-after': String(wait) })
      const seen = await account(), t = now(); running = running.filter((x) => t - x.t < 300_000 || x.t > seen.read - 300_000); const held = running.reduce((n, x) => n + x.cost, 0)
      if (seen.seconds < reserveSeconds || (budget && seen.today + held + cost > fairShare({ credits: budget.credits, before: seen.before, now: t, until: Date.parse(budget.until) }))) return refuse(503, 'daily_limit')
      if (budget && !seen.known) { if (blind + cost > BLIND) return refuse(503, 'busy'); blind += cost } // a new copy of the server that cannot read the report yet: a little, not without a limit
      running.push({ t, cost })
    },
    /** May this visitor have `seconds` more film read today? Counts them if so. */
    mayRead(request, seconds, most) {
      const day = Math.floor(now() / DAY), key = visitorOf(request), had = films.get(key)?.day === day ? films.get(key).seconds : 0
      if (had + seconds > most) return false
      if (films.size > 5000) for (const [k, v] of films) if (v.day !== day) films.delete(k)
      films.set(key, { day, seconds: had + seconds }); return true
    },
  }
}
