import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compare } from '../web/check/heard.js'
const words = (approved, ...readings) => compare(approved, readings).different.map((d) => d.text || `+${d.instead}`)

test('the same words written another way are not marked', () => {
  assert.deepEqual(words('It costs US$30, or $10 for one-day passes.', 'It costs Us thirty dollars or ten dollars for one day passes'), [])
  assert.deepEqual(words('Winds of 40 mph (64 kph).', 'Winds of forty miles per hour sixty four kilometers per hour'), [])
  assert.deepEqual(words("Turkey's area makes it the world's 37th-largest country.", "Turkey's area makes it the world's thirty seventh largest country."), [])
  assert.deepEqual(words('Bring two bags.', 'Bring to bags.'), [])
  assert.deepEqual(words('An inkjet printer at the IOC.', 'An ink jet printer at the I O C.'), [])
  assert.deepEqual(words('Just after 11:00, it closed.', 'Just after eleven, it closed.', 'Just after 11, it closed.'), [])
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
