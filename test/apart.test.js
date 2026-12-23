import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, verdict } from '../web/check/heard.js'
import { report } from '../web/check/takes.js'
import * as words from '../web/app/words.js'

/** Everything a person is told about one line: the two boxes, the sentence under them, the short form and the text file. */
function told(text, a, b) {
  const result = compare(text, [a, b]), v = verdict(result), line = report([{ start: 0, end: 3, text, take: { approved: text, say: text, recorded: a, live: b, result, verdict: v }, quiet: [] }], { title: 'x', when: 'y' }).split('\n').find((l) => /^ {3}(No difference|Small|The two|Different|Only one)/.test(l))
  return { v, boxes: [result.said, result.beside], page: words.differs(result, text, '', true), list: words.brief(result, text), file: line.trim() }
}
test('two checks that wrote two different things are both shown, and neither is made to say what the other wrote', () => {
  const old = told('Bring the form.', 'Bring the old form.', 'Bring the gold form.')
  assert.deepEqual(old.boxes.sort(), ['Bring the gold form.', 'Bring the old form.']); for (const s of [old.page, old.file]) { assert.match(s, /old/); assert.match(s, /gold/); assert.doesNotMatch(s, /Both/) }
  const was = told('The doctor is in the room.', 'The doctor was in the room.', 'The doctor in the room.'); assert.equal(was.page, '“is” came out as “was” in one check and is missing in the other.'); assert.ok(was.boxes[1]); assert.match(was.file, /"is" came out as "was" in one check and is missing in the other\.$/)
  const two = told('Our interpreter arrives at nine.', 'Our interpreters arrive at nine.', 'Our interpreter arrived at nine.'); assert.match(two.page, /“arrives” came out as “arrived?” or “arrived?”/); assert.ok(two.boxes[1])
  const gi = told('People now write messages.', 'Gibel now write messages.', 'Gi now write messages.'); assert.equal(gi.page, '“People” came out as “Gibel” or “Gi”.'); assert.deepEqual(gi.boxes, ['Gibel now write messages.', 'Gi now write messages.']); assert.match(gi.file, /"People" came out as "Gibel" or "Gi"\.$/)
  const same = told('People now write messages.', 'Gibel now write messages.', 'Gibel now write messages.'); assert.equal(same.page, '“People” came out as “Gibel”.'); assert.equal(same.boxes[1], null)
  assert.equal(told('People now write messages.', 'Gibel now write messages.', 'gibel now write messages').boxes[1], null) // the same word, only written small
})
test('a small difference shows both readings when only one of them has it', () => {
  const s = told('Close to a sharpener.', 'Close to a sharpener.', 'Close to a sharpen.'); assert.equal(s.v, 'small'); assert.deepEqual(s.boxes, ['Close to a sharpener.', 'Close to a sharpen.'])
})
test('a check that wrote nothing never hides what the other wrote', () => {
  for (const [a, b] of [['', 'Well.'], ['Well.', '']]) { const w = told('Welcome.', a, b); assert.deepEqual(w.boxes, ['Well.', '']); assert.equal(w.page, 'One check wrote “Well” for “Welcome”. The other check wrote nothing.'); assert.equal(w.file.replace(/^.*?\. /, ''), 'One check wrote "Well" for "Welcome". The other check wrote nothing.') }
  const t = told('Thank you.', '', 'Tank you now.'); assert.equal(t.page, 'One check wrote “Tank” for “Thank” and added “now”. The other check wrote nothing.')
  const half = told('The meeting is on Monday.', 'The meeting is on Monday.', ''); assert.equal(half.page, 'The other check wrote nothing.'); assert.equal(half.file, 'The two checks disagree. One check wrote nothing.')
  assert.equal(told('Here you are.', '', '').v, 'different'); assert.equal(told('Here you are.', 'Here you are.', '').v, 'two-ways'); assert.equal(told('Here you are.', '', '').file, 'Different words. Neither check wrote anything.')
})
test('one check on its own is told in one sentence', () => {
  assert.equal(told('We signed the lease on Monday.', 'We sign the least on.', null).page, 'The check did not write “Monday” and wrote “sign” for “signed” and “least” for “lease”.')
})
