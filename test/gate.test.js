import test from 'node:test'
import assert from 'node:assert/strict'
import { createGate, fairShare, budgetFrom } from '../server/gate.js'
const DAY = 86400, at = (iso) => Date.parse(iso)
const request = (ip = '1.1.1.1') => new Request('https://app.example/api/read', { method: 'POST', headers: { origin: 'https://app.example', 'x-forwarded-for': ip } })
function rig({ days = {}, budget = 100, until = '2027-01-06T00:00:00Z', when = '2027-01-01T10:00:00Z', fail = false, ...config } = {}) {
  let t = at(when); const asked = [], state = { days, fail }
  const fetch = async (url) => { asked.push(String(url)); if (state.fail === true) throw new Error('down'); if (state.fail) return Response.json({ error: { code: 'x' } }, { status: state.fail }); return Response.json({ data: Object.entries(state.days).map(([d, credits]) => ({ start_time: at(`${d}T00:00:00Z`) / 1000, end_time: at(`${d}T00:00:00Z`) / 1000 + DAY, credits })), quota: { input_seconds: { limit_seconds: 36000, used_seconds: 0 } } }) }
  const gate = createGate({ apiKey: 'k', fetch, now: () => t, log() {}, perVisitor: 100, budget: { credits: budget, since: '2026-12-21T00:00:00Z', until }, ...config }); return { gate, asked, state, pass: (s) => (t += s * 1000) }
}
test('today gets a fair share of the credit that is left; what one day saves, the next days get', () => {
  assert.equal(fairShare({ credits: 100, before: 0, now: at('2027-01-01T10:00:00Z'), until: at('2027-01-06T00:00:00Z') }), 20)
  assert.equal(fairShare({ credits: 100, before: 60, now: at('2027-01-01T10:00:00Z'), until: at('2027-01-06T00:00:00Z') }), 8)
  assert.equal(fairShare({ credits: 100, before: 60, now: at('2027-01-05T23:00:00Z'), until: at('2027-01-06T00:00:00Z') }), 40)
  assert.equal(fairShare({ credits: 100, before: 120, now: at('2027-01-01T10:00:00Z'), until: at('2027-01-06T00:00:00Z') }), 0)
  assert.equal(fairShare({ credits: 100, before: 0, now: at('2027-02-01T10:00:00Z'), until: at('2027-01-06T00:00:00Z') }), 0, 'after the last day nothing is spent')
})
test('when today’s share is used the route closes with its own reason, and opens again the next day', async () => {
  const r = rig({ days: { '2026-12-30': 50, '2027-01-01': 9.9 } }); assert.equal(await r.gate.spend(request()), undefined)
  r.state.days['2027-01-01'] = 10.1; r.pass(30); const no = await r.gate.spend(request()); assert.equal(no.status, 503); assert.equal((await no.json()).code, 'daily_limit'); r.pass(DAY); assert.equal(await r.gate.spend(request()), undefined)
})
test('a visitor who sends many requests at once cannot run past the share: running work counts too', async () => {
  const r = rig({ days: { '2026-12-30': 50, '2027-01-01': 9 } }); assert.equal(await r.gate.spend(request('1'), 0.6), undefined); const no = await r.gate.spend(request('2'), 0.6); assert.equal(no.status, 503); r.pass(301); assert.equal(await r.gate.spend(request('3'), 0.6), undefined, 'finished work is in the usage report by then')
})
test('one visitor has a limit of their own per day; others are not held up', async () => {
  const r = rig({ perVisitor: 2 }); await r.gate.spend(request()); await r.gate.spend(request()); r.pass(3600); const no = await r.gate.spend(request()); assert.equal(no.status, 429); assert.ok(Number(no.headers.get('retry-after')) > 80000); assert.equal((await no.json()).code, 'rate_limited'); assert.equal(await r.gate.spend(request('2.2.2.2')), undefined)
})
test('if usage cannot be read, the last known number still counts', async () => {
  const r = rig({ days: { '2027-01-01': 60 } }); assert.equal((await r.gate.spend(request())).status, 503); r.state.fail = true; r.pass(30); assert.equal((await r.gate.spend(request())).status, 503)
})
test('a usage report that answers with an error does not wipe out what was spent', async () => {
  for (const status of [429, 500]) { const r = rig({ days: { '2027-01-01': 60 } }); assert.equal((await r.gate.spend(request())).status, 503); r.state.fail = status; r.pass(30); assert.equal((await r.gate.spend(request())).status, 503, String(status)) }
})
test('a usage report that hangs does not hold the visitor up', async () => {
  let given; const fetch = async (url, o) => { given = o.signal; return Response.json({ data: [], quota: {} }) }
  await createGate({ apiKey: 'k', fetch, now: Date.now, log() {}, perVisitor: 5, budget: budgetFrom({ CREDIT_UNTIL: '2099-01-01T00:00:00Z' }) }).spend(request()); assert.ok(given instanceof AbortSignal)
})
test('a budget that cannot be read closes the paid routes; it never lifts the limit', () => {
  for (const env of [{ CREDIT_BUDGET: '390 credits' }, { CREDIT_BUDGET: '-5' }, { CREDIT_UNTIL: 'next week' }, { CREDIT_SINCE: '?' }]) { const b = budgetFrom(env); assert.ok(b.credits >= 0 && !Number.isNaN(Date.parse(b.since)) && !Number.isNaN(Date.parse(b.until)), JSON.stringify(env)); assert.equal(b.credits, 0, JSON.stringify(env)) }
  assert.equal(budgetFrom({}).credits, 390); assert.equal(budgetFrom({ CREDIT_BUDGET: '120' }).credits, 120)
})
test('a new copy of the server that has never read the usage report lets only a little through', async () => {
  for (const fail of [true, 500]) { const r = rig({ fail }); let passed = 0; for (let i = 0; i < 40; i++) { r.pass(400); if (!(await r.gate.spend(request(String(i)), 0.6))) passed++ } assert.ok(passed >= 1 && passed * 0.6 <= 3, `${fail}: ${passed}`) }
  const r = rig({ fail: true }); while (!(await r.gate.spend(request('9'), 1))) r.pass(400); r.state.fail = false; r.pass(400); assert.equal(await r.gate.spend(request('8'), 1), undefined, 'opens again once the report can be read')
})
test('a usage report without its list of days is not a report', async () => {
  for (const body of [{}, { error: { code: 'x' } }, { data: null }, []]) {
    let answer = { data: [{ start_time: at('2027-01-01T00:00:00Z') / 1000, credits: 60 }] }, t = at('2027-01-01T10:00:00Z')
    const gate = createGate({ apiKey: 'k', fetch: async () => Response.json(answer), now: () => t, log() {}, perVisitor: 100, budget: { credits: 100, since: '2026-12-21T00:00:00Z', until: '2027-01-06T00:00:00Z' } })
    assert.equal((await gate.spend(request())).status, 503); answer = body; t += 30_000; assert.equal((await gate.spend(request()))?.status, 503, JSON.stringify(body))
  }
})
test('when the usage report stays unreadable for hours, what was let through still counts', async () => {
  const r = rig({ days: { '2026-12-30': 50 }, perVisitor: 1000 }); assert.equal(await r.gate.spend(request('0'), 0.5), undefined); r.state.fail = true // today's share is 10
  let passed = 0; for (let i = 1; i < 60; i++) { r.pass(200); if (!(await r.gate.spend(request(String(i)), 0.5))) passed++ } assert.ok(passed >= 15 && passed <= 19, String(passed))
  r.state.fail = false; r.state.days['2027-01-01'] = 3; r.pass(301); assert.equal(await r.gate.spend(request('99'), 0.5), undefined, 'the report counts again once it can be read')
})
