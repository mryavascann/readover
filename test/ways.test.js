import test from 'node:test'
import assert from 'node:assert/strict'
import { waysToSay, inWords } from '../web/check/ways.js'
import { compare } from '../web/check/heard.js'
const ways = (approved, ...readings) => waysToSay(approved, compare(approved, readings).different)

test('numbers in words', () => {
  for (const [n, w] of [[0, 'zero'], [7, 'seven'], [21, 'twenty-one'], [105, 'one hundred five'], [1600, 'one thousand six hundred'], [16500, 'sixteen thousand five hundred'], [2500000, 'two million five hundred thousand']]) assert.equal(inWords(n), w)
})
test('a word lost at the start gets a breath around it', () => {
  const w = ways('People now write messages on computer screens.', 'Gibel now write messages on computer screens.')
  assert.ok(w.includes('People, now write messages on computer screens.')); assert.ok(w.includes('... People now write messages on computer screens.'))
})
test('fractions, codes and units are written out', () => {
  assert.ok(ways('It is 5 mm (1/5 inch) deep.', 'It is five millimeters one five inch deep.').some((w) => /one fifth of an inch/.test(w)))
  assert.ok(ways('The 802.11n standard is faster.', 'The eight hundred two eleven standard is faster.').some((w) => /eight zero two point one one N/.test(w)))
  assert.ok(ways('The 802.11n standard is faster.', 'The eight hundred two eleven standard is faster.').includes('The eight oh two dot eleven N standard is faster.')) // the way people say it; tried with the real voice on 25 December 2026
  assert.ok(ways('It holds 1,600 people.', 'It holds six hundred people.').some((w) => /one thousand six hundred people/.test(w)))
})
test('a date in figures is never written out as a part of something', () => {
  assert.ok(ways('The deadline is 3/4.', 'The deadline is three quarters.').includes('The deadline is March 4th.')); assert.ok(ways('Join us 12/22!', 'Join us twelve twenty.').includes('Join us December 22nd!'))
  for (const [a, h] of [['The deadline is 3/4.', 'The deadline is May 4th.'], ['The fair is 1/2.', 'The affair is 1/2.'], ['It moved to 3/4 there.', 'It moved there.']]) for (const w of ways(a, h)) assert.doesNotMatch(w, /quarter|half|three.four|one.two/, w)
  assert.ok(ways('Add 3/4 cup.', 'Add four cup.').some((w) => /three quarters of a cup/.test(w)))
})
test('every way still says the approved words', () => {
  for (const [a, h] of [['People now write messages.', 'Gibel now write messages.'], ['It is 5 mm (1/5 inch) deep.', 'It is five millimeters one five inch deep.'], ['She paid $16,500 in 1998.', 'She paid $11,000 in 1998.'], ['Two thirds of 3/4 inch.', 'Two of three four inch.']]) {
    const list = ways(a, h); assert.ok(list.length >= 1 && list.length <= 4, a); for (const w of list) assert.deepEqual(compare(a, [w.replace(/^\.\.\. /, '')]).different.map((d) => d.text), [], `${a} → ${w}`)
  }
})
test('no difference, nothing to try', () => assert.deepEqual(ways('The bridge is open.', 'The bridge is open.'), []))
test('once a code is written out, no try goes back to the figures the voice got wrong', () => { // 0 of 12 real tries that kept "802.11n" said it right
  const w = ways('The 802.11n standard operates on both the 2.4Ghz and 5.0Ghz frequencies.', 'The eight hundred two point one seven standard operates on both the two point four gigahertz and five gigahertz frequencies.')
  assert.equal(w.length, 4); for (const t of w) { assert.doesNotMatch(t, /802/); assert.deepEqual(compare('The 802.11n standard operates on both the 2.4Ghz and 5.0Ghz frequencies.', [t.replace(/^\.\.\. /, '')]).different, [], t) }
})
