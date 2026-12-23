import test from 'node:test'
import assert from 'node:assert/strict'
import { voiceLines, tryAgain, report } from '../web/check/takes.js'
import { compare, verdict } from '../web/check/heard.js'

/** Fake voice and live check: `says` maps the text handed to the voice to [recorded reading, live reading]. */
function rig(says, { liveFails = false, voiceFails = () => false } = {}) {
  const spoken = [], sessions = []
  return {
    spoken, sessions,
    speak: async (text, voice) => { spoken.push([text, voice]); if (voiceFails(text)) throw Object.assign(new Error('busy'), { code: 'busy' }); return { bytes: new Uint8Array(1), buffer: { duration: 2, text }, heard: (says[text] ?? [text])[0] } },
    listen: async (buffers) => { sessions.push(buffers.length); if (liveFails) throw Object.assign(new Error('x'), { code: 'no_second_check' }); return buffers.map((b) => (says[b.text] ?? [b.text, b.text])[1]) },
  }
}
const A = 'People now write messages.', B = 'The bridge is open.'

test('voices every line, checks each twice, in one live session', async () => {
  const r = rig({ [A]: ['Gibel now write messages.', 'Gi now write messages.'] }), seen = []
  const { takes, trouble } = await voiceLines([A, B], 'default-female', { ...r, onTake: (i, t) => seen.push([i, t.verdict]) })
  assert.deepEqual(takes.map((t) => t.verdict), ['different', 'none']); assert.deepEqual(r.sessions, [2]); assert.equal(trouble, null)
  assert.equal(takes[0].result.different[0].text, 'People'); assert.deepEqual(seen.slice(0, 2).map((s) => s[0]).sort(), [0, 1]); assert.deepEqual(seen.at(-1), [1, 'none'])
})
test('without the live check a line is never called clean', async () => {
  const { takes, trouble } = await voiceLines([B], 'default-female', rig({}, { liveFails: true })); assert.equal(takes[0].verdict, 'one-check'); assert.equal(trouble, 'no_second_check')
})
test('one line that cannot be voiced does not lose the others', async () => {
  const { takes } = await voiceLines([A, B], 'default-male', rig({}, { voiceFails: (t) => t === A })); assert.equal(takes[0].failed, 'busy'); assert.equal(takes[1].verdict, 'none')
})
test('try again keeps the voice and the approved words, and offers only a take both checks heard right', async () => {
  const comma = 'People, now write messages.', r = rig({ [A]: ['Gibel now write messages.', 'Gi now write messages.'], [comma]: ['People now write messages.', 'Peep hole now write messages.'], ['... People now write messages.']: [A, A] })
  const { takes: [bad] } = await voiceLines([A], 'default-male', r), out = await tryAgain(bad, r)
  assert.equal(out.best.verdict, 'none'); assert.equal(out.best.say, '... People now write messages.'); assert.equal(out.best.approved, A); assert.ok(r.spoken.every(([, v]) => v === 'default-male')); assert.ok(out.tried.length >= 2)
})
test('try again says so when nothing passed', async () => {
  const r = rig({}); r.speak = async (text) => ({ bytes: new Uint8Array(1), buffer: { duration: 2, text: 'Gibel now write messages.' }, heard: 'Gibel now write messages.' })
  const { takes: [bad] } = await voiceLines([A], 'default-female', r), out = await tryAgain(bad, r); assert.equal(out.best, null); assert.ok(out.tried.length >= 2); assert.equal(r.sessions.length, 1, 'no live session for takes the first check already refused')
})
test('the check sheet has every line, what was approved and what each check wrote', async () => {
  const { takes } = await voiceLines([A, B], 'default-female', rig({ [A]: ['Gibel now write messages.', 'Gi now write messages.'] }))
  const text = report([{ start: 0, end: 5, text: A, take: takes[0], quiet: [{ start: 2.5, end: 5 }] }, { start: 5, end: 9, text: B, take: takes[1], quiet: [] }], { title: 'pencil.mp4', when: '2026-12-23' })
  for (const part of ['pencil.mp4', 'Voice: synthetic, female.', '0:00', 'Approved: People now write messages.', 'Check 1: Gibel now write messages.', 'Check 2: Gi now write messages.', 'Quiet for 2.5 s', 'No difference found', 'cannot judge tone']) assert.ok(text.includes(part), part)
  assert.ok(!/correct/i.test(text))
})
test('with nothing better, a new take with only a cut-off or respelled word is offered; one that passed whole comes first', async () => {
  const text = 'Never close to a sharpener.', make = (heard) => { let n = 0; return { speak: async () => ({ bytes: [], buffer: { n }, heard: heard[Math.min(n, heard.length - 1)][0], n: n++ }), listen: async (b) => b.map((x) => heard[Math.min(x.n, heard.length - 1)][1]) } }
  const old = { approved: text, voice: 'v', result: { different: [{ text: 'Never', start: 0, end: 5 }] } }, cut = ['Never close to a sharpen', text]
  assert.equal((await tryAgain(old, make([cut, cut, cut]))).best.verdict, 'small'); assert.equal((await tryAgain(old, make([cut, [text, text]]))).best.verdict, 'none')
})
test('the report says which check wrote what for a small difference', () => {
  const text = 'Never close to a sharpener.', result = { different: [], small: [{ text: 'sharpener', instead: 'sharpen', by: 1 }] }; assert.match(report([{ start: 0, end: 4, text, take: { approved: text, say: text, recorded: 'Never close to a sharpen', live: text, verdict: 'small', result }, quiet: [] }], { title: 'a', when: 'b' }), /One check wrote "sharpen" for "sharpener"/)
})

test('the report says when a check only added a little word', () => {
  const text = 'Few people came.', result = { different: [], small: [{ text: '', instead: 'A', by: 1 }] }; assert.match(report([{ start: 0, end: 4, text, take: { approved: text, say: text, recorded: 'A few people came.', live: text, verdict: 'small', result }, quiet: [] }], { title: 'a', when: 'b' }), /One check added "A"/)
})

test('a new take in which even one check wrote another little word or another name is not offered', async () => {
  const { bestOf } = await import('../web/check/takes.js'), { compare, verdict } = await import('../web/check/heard.js'), take = (a, ...r) => { const result = compare(a, r); return { result, verdict: verdict(result) } }, old = take('Ask Maria.', 'Ask Peter.', 'Ask Peter.')
  assert.equal(bestOf([take('Then ask Maria.', 'Then ask Mario.', 'Then ask Maria.')], old), null); assert.equal(bestOf([take('She is here.', 'She was here.', 'She is here.')], old), null); assert.equal(bestOf([take('Few came.', 'A few came.', 'Few came.')], old), null)
  const cut = take('Close to a sharpener.', 'Close to a sharpen', 'Close to a sharpener.'); assert.equal(bestOf([cut], old), cut)
})

test('the text file also says what only one check wrote, next to the words neither wrote', async () => {
  const { compare, verdict } = await import('../web/check/heard.js'), text = 'People now write, never having to come close to a sharpener.', recorded = 'Gibel now write. Never having to come close to a sharpener.', live = 'Gi now write, never happened to come close to a sharpen', result = compare(text, [recorded, live])
  const out = report([{ start: 0, end: 4, text, take: { approved: text, say: text, recorded, live, verdict: verdict(result), result }, quiet: [] }], { title: 'a', when: 'b' })
  assert.match(out, /Different words\. "People" was heard as "Gibel"\. One check wrote "happened" for "having" and "sharpen" for "sharpener"\./)
})
test('the text file tells a word that was not written from the word "nothing"', async () => {
  const { compare, verdict } = await import('../web/check/heard.js'), of = (text, a, b) => { const result = compare(text, [a, b]); return report([{ start: 0, end: 3, text, take: { approved: text, say: text, recorded: a, live: b, result, verdict: verdict(result) }, quiet: [] }], { title: 'x', when: 'y' }) }
  const gone = of('We do not agree.', 'We do agree.', 'We do agree.'); assert.match(gone, /Neither check wrote "not"\./); assert.doesNotMatch(gone, /"nothing"/)
  assert.match(of('We want something.', 'We want nothing.', 'We want nothing.'), /"something" was heard as "nothing"\./)
  const more = of('We agree.', 'We never agree.', 'We never agree.'); assert.match(more, /Both checks added "never"\./); assert.doesNotMatch(more, /"nothing"/)
})
test('the text file says neighbouring words as one change, and which voice was kept by choice', () => {
  const text = 'When something newer comes along, we change.', result = compare(text, [text, 'When we change.']), t = { approved: text, say: text, recorded: text, live: 'When we change.', result, verdict: verdict(result) }
  const out = report([{ start: 0, end: 3, text, approved: true, kept: true, take: t }], { title: 'x', when: 'y' }); assert.match(out, /One check did not write "something newer comes along"/); assert.doesNotMatch(out, /"nothing"/); assert.match(out, /kept by choice/)
})
