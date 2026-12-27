import test from 'node:test'
import assert from 'node:assert/strict'
import { withRests } from '../web/check/rests.js'
import { canRest } from '../web/check/takes.js'

test('a rest is asked for where a phrase ends, and nowhere else', () => {
  for (const [said, asked] of [
    ['Thus, the pencil was a good friend to many people when it came out.', 'Thus, the pencil was a good friend to many people... when it came out.'],
    ['Sadly, as newer methods of writing have emerged, the pencil has been relegated to lesser status and uses.', 'Sadly, as newer methods of writing have emerged... the pencil has been relegated to lesser status and uses.'],
    ['People now write messages on computer screens, never having to come close to a sharpener.', 'People now write messages on computer screens... never having to come close to a sharpener.'],
    ['One can only wonder what the keyboard will become when something newer comes along.', 'One can only wonder what the keyboard will become... when something newer comes along.'],
    ['He sat down at the old table and looked at the paper for a while.', 'He sat down at the old table... and looked at the paper for a while.'],
    ['We wanted to go home but the last train had already left.', 'We wanted to go home... but the last train had already left.'],
  ]) assert.equal(withRests(said), asked)
})
test('a sentence with many phrases gets a rest at each of them', () => {
  const eight = (c) => `eight oh two dot eleven ${c}`
  assert.equal(withRests(`This will allow it to be backwards compatible with ${eight('A')}, ${eight('B')} and ${eight('G')}, provided that the base station has dual radios.`), `This will allow it to be backwards compatible... with ${eight('A')}... ${eight('B')}... and ${eight('G')}... provided that the base station has dual radios.`)
  assert.equal(withRests('The eight oh two dot eleven N standard operates on both the 2.4Ghz and 5.0Ghz frequencies.'), 'The eight oh two dot eleven N standard operates on both the 2.4Ghz... and 5.0Ghz frequencies.')
})
test('a verb is never parted from who does it or from what it needs', () => {
  for (const s of ['The pencil was a good friend.', 'Nobody in the whole village knew when the last train would come.', 'She asked the man at the door if he had seen her dog.', 'The small wooden boxes were all filled with old letters from the war.', 'You will have to choose between the long river and the old stone bridge.', 'That was the exact moment when it all began.', 'The bridge is open.', 'We met three days after the storm had passed.', 'It is not only when it rains that they stay.', 'My sister works with children who cannot hear.', 'I still remember where we used to live.', 'They found the houses of the old cities of Crete and Santorini in Greece.', 'This is food from the central and eastern parts of the island.']) assert.equal(withRests(s), s)
})
test('short lists and short openings keep their commas, and numbers stay whole', () => {
  for (const s of ['We bought red, green and blue pencils.', 'However, they agreed.', 'It cost 1,250 dollars.', 'Yes, of course.', 'He came on May 3, 2024.']) assert.equal(withRests(s), s)
})
test('rests that are there already are not asked for twice', () => {
  for (const s of ['Thus, the pencil was a good friend to many people when it came out.', 'We wanted to go home but the last train had already left.', 'People now write messages on computer screens, never having to come close to a sharpener.']) assert.equal(withRests(withRests(s)), withRests(s))
  assert.equal(withRests('... The bridge is open.'), '... The bridge is open.')
})
test('only marks change, never a word', async () => {
  const { readFileSync, readdirSync } = await import('node:fs'), folder = new URL('./fixtures/', import.meta.url), words = (t) => t.toLowerCase().match(/[\p{L}\p{N}]+/gu).join(' ')
  const all = readdirSync(folder).filter((f) => f.endsWith('.json')).flatMap((f) => { const d = JSON.parse(readFileSync(new URL(f, folder), 'utf8')); return (Array.isArray(d) ? d : Object.values(d).find(Array.isArray) ?? []).map((x) => x.text ?? x.approved).filter(Boolean) }); assert.ok(all.length >= 40, `${all.length}`)
  for (const s of all) assert.equal(words(withRests(s)), words(s))
})

test('a sentence with no phrase end is not said again: new readings of it would have no new pause', () => {
  assert.equal(canRest('He invented a pencil that was great for people.'), false); assert.equal(canRest('Unfortunately, writing has changed, and pencils are not used much anymore.'), true); assert.equal(canRest('The 802.11n standard operates on both the 2.4Ghz and 5.0Ghz frequencies.'), true)
})
