import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compare, verdict } from '../web/check/heard.js'
const words = (approved, ...readings) => compare(approved, readings).different.map((d) => d.text || `+${d.instead}`)

test('the same words written another way are not marked', () => {
  assert.deepEqual(words('It costs US$30, or $10 for one-day passes.', 'It costs Us thirty dollars or ten dollars for one day passes'), [])
  assert.deepEqual(words('Winds of 40 mph (64 kph).', 'Winds of forty miles per hour sixty four kilometers per hour'), [])
  assert.deepEqual(words("Turkey's area makes it the world's 37th-largest country.", "Turkey's area makes it the world's thirty seventh largest country."), [])
  assert.deepEqual(words('Bring two bags.', 'Bring to bags.'), [])
  assert.deepEqual(words('An inkjet printer at the IOC.', 'An ink jet printer at the I O C.'), [])
  assert.deepEqual(words('Just after 11:00, it closed.', 'Just after eleven, it closed.', 'Just after 11, it closed.'), [])
})
test('fractions and codes', () => {
  assert.deepEqual(words('It is 1/5 inch deep.', 'It is one fifth of an inch deep.'), []); assert.deepEqual(words('Two thirds agreed.', '2/3 agreed.'), []); assert.deepEqual(words('About 3/4 of them.', 'About three quarters of them.'), [])
  assert.deepEqual(words('It is 1/5 inch deep.', 'It is one five inch deep.'), ['1/5']); assert.deepEqual(words('It is 1/5 inch deep.', 'It is 1/4 inch deep.'), ['1/5'])
  assert.deepEqual(words('The 802.11n standard.', 'The 802. 11n standard.'), []); assert.deepEqual(words('The 802.11n standard.', 'The eight hundred two eleven standard.', 'The 80211 standard.').length > 0, true)
})
test('one check hearing the word is enough', () => {
  assert.deepEqual(words('Six Flags St. Louis is in Missouri.', 'Six flags say who is in Missouri.', 'Six Flags St. Louis is in Missouri.'), [])
  assert.deepEqual(words('Six Flags St. Louis is in Missouri.', 'Six flags say who is in Missouri.'), ['St', 'Louis'])
})
test('a changed number, name, word or "not" is marked', () => {
  assert.deepEqual(words('It holds 50 people.', 'It holds fifteen people.', 'It holds 15 people.'), ['50'])
  assert.deepEqual(words('She lives in Chicago now.', 'She lives in Vilnius now.'), ['Chicago'])
  assert.deepEqual(words('The bridge was painted.', 'The bridge was closed.'), ['painted'])
  assert.deepEqual(words('They do not issue permits.', 'They do issue permits.'), ['not'])
  assert.deepEqual(words('They do issue permits.', 'They do not issue permits.'), ['+not'])
  assert.deepEqual(words('It raised 28 million dollars.', 'It raised two point eight million dollars.', 'It raised 2.8 million dollars.'), ['28 million dollars'])
})
test('small words are left alone', () => assert.deepEqual(words('France and the United Kingdom combined.', 'France in the United Kingdom combined.'), []))
test('says what was heard instead, and where it stands in the reading', () => {
  const r = compare('People now write messages.', ['Gibel now write messages.', 'Gibel now writes messages.'])
  assert.equal(r.different[0].instead, 'Gibel'); assert.equal(r.said, 'Gibel now write messages.')
  assert.deepEqual(r.saidMarks.map((m) => r.said.slice(m.start, m.end)), ['Gibel'])
})
test('shows the second reading only when it disagrees about a word that matters', () => {
  assert.equal(compare('Six Flags St. Louis.', ['Six Flags St. Louis.', 'Six flags say who.']).other, 'Six flags say who.')
  assert.equal(compare('The bridge is open.', ['The bridge is open.', 'A bridge is open.']).other, null)
})
test('little words and respelled names are noted, more quietly', () => {
  const small = (...a) => compare(a[0], a.slice(1)).small.map((d) => `${d.text}>${d.instead}`)
  assert.deepEqual(small('But the demands were met.', 'That the demands were met.', 'That the demands were met.'), ['But>That'])
  assert.deepEqual(small('But the demands were met.', 'That the demands were met.', 'But the demands were met.'), [])
  assert.deepEqual(small('Ask Iwasaki today.', 'Ask Uwasaki today.', 'Ask Uwasaki today.'), ['Iwasaki>Uwasaki'])
  assert.deepEqual(small('Travellers pay 600Mbit/s.', 'Travelers pay 600 Mbps.', 'Travelers pay 600 Mbps.'), [])
})
test('one verdict per line; "none" needs two checks that agree with every word', () => {
  const v = (a, ...r) => verdict(compare(a, r)), ok = 'The bridge is open.'
  assert.equal(v(ok, ok, ok), 'none'); assert.equal(v(ok, ok), 'one-check'); assert.equal(v(ok), 'unchecked')
  assert.equal(v(ok, 'A bridge is open.', 'A bridge is open.'), 'small'); assert.equal(v(ok, 'The fridge was sold.', ok), 'two-ways')
  assert.equal(v(ok, 'The bridge is closed.', 'The bridge is closed.'), 'different'); assert.equal(v(ok, 'The bridge is closed.'), 'different')
})
test('no reading is not the same as no difference', () => { const r = compare('The bridge is open.', ['', undefined]); assert.equal(r.checks, 0); assert.equal(r.said, '') })

test('held-out set: 40 voiced sentences, 84 one-word changes', () => {
  const lines = JSON.parse(readFileSync(new URL('./fixtures/voice-lines.json', import.meta.url), 'utf8'))
  let wrongFlags = 0, realErrors = 0, planted = 0, caught = 0
  for (const x of lines) {
    const found = compare(x.approved, x.readings).different, third = compare(x.approved, [x.third]).different
    if (found.length) found.some((d) => third.some((t) => t.start === d.start)) ? realErrors++ : wrongFlags++
    const already = new Set(found.map((d) => d.text))
    for (const p of x.planted) { planted++; if (compare(p.approved, x.readings).different.some((d) => !already.has(d.text) || !d.text)) caught++ }
  }
  assert.deepEqual({ wrongFlags, realErrors, planted, caught }, { wrongFlags: 0, realErrors: 2, planted: 84, caught: 83 })
})
test('two checks that each lost a different word are not "no difference"', () => {
  const r = compare('Do not drive.', ['Do not.', 'Do drive.']); assert.notEqual(verdict(r), 'none'); assert.ok(r.other)
  assert.equal(verdict(compare('Bring water and bread.', ['Bring water.', 'Bring bread.'])), 'two-ways')
})
test('words the voice added are noticed', () => {
  const both = compare('Take 2 tablets.', ['Take 2 tablets every 2 hours.', 'Take two tablets every two hours.']); assert.equal(verdict(both), 'different'); assert.match(both.different[0].instead, /every 2 hours/); assert.ok(both.saidMarks.length)
  assert.equal(verdict(compare('Take 2 tablets.', ['Take 2 tablets.', 'Take 2 tablets every 2 hours.'])), 'two-ways')
  assert.equal(verdict(compare('An inkjet printer.', ['An ink jet printer.', 'An ink-jet printer.'])), 'none')
})
test('the same number of something else is a different thing', () => {
  assert.equal(verdict(compare('Pay 5 dollars.', ['Pay 5 euros.', 'Pay five euros.'])), 'different'); assert.equal(verdict(compare('It rose 5%.', ['It rose 5 dollars.', 'It rose $5.'])), 'different')
  assert.equal(verdict(compare('Pay $5.', ['Pay five dollars.', 'Pay 5 dollars.'])), 'none'); assert.equal(verdict(compare('It weighs 5 lbs.', ['It weighs five pounds.', 'It weighs 5 pounds.'])), 'none')
})
test('of two readings with the same words, the one spelled like the approved line is shown', () => {
  const a = 'People now write, never close to a sharpener.', near = 'People now write never close to a sharpen', exact = 'People now write. Never close to a sharpener.'
  assert.equal(compare(a, [near, exact]).said, exact); assert.equal(compare(a, [exact, near]).said, exact)
})
