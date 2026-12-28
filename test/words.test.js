import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import * as words from '../web/app/words.js'
test('every code the server or the page can raise has a sentence of its own', () => {
  const files = ['server', 'web/app', 'web/check', 'web/media'].flatMap((d) => readdirSync(new URL(`../${d}/`, import.meta.url)).map((f) => readFileSync(new URL(`../${d}/${f}`, import.meta.url), 'utf8'))).join('\n')
  const codes = new Set([...files.matchAll(/(?:fail|refuse|new Trouble)\((?:\d+, )?'([a-z_]+)'/g), ...files.matchAll(/problem: '([a-z_]+)'/g)].map((m) => m[1])); for (const c of ['stopped', 'bad_request', 'wrong_site', 'method_not_allowed', 'wrong_type', 'empty']) codes.delete(c)
  assert.ok(codes.size > 12); assert.deepEqual([...codes].filter((c) => !words.PROBLEM[c]), [])
})
test('the page never claims the voice is right', () => assert.ok(!/\b(correct|accurate|perfect|verified|guarantee)/i.test(JSON.stringify({ ...words }))))
test('a fault nobody named is not blamed on Sign-Speak', () => { assert.ok(!/Sign-Speak/.test(words.problem('something_new'))); assert.match(words.problem('unavailable'), /Sign-Speak/) })
test('the hour live use opens again is on the visitor’s own clock', () => {
  assert.match(words.problem('daily_limit', new Date('2026-12-23T10:00:00Z')), /opens again at \d+:\d\d (AM|PM)/); for (const c of Object.keys(words.PROBLEM)) assert.ok(!/UTC|\{/.test(words.problem(c)), c)
  assert.ok(!/opens again at/.test(words.problem('rate_limited')), 'one visitor’s limit runs for a day from the first use, not until midnight')
})

test('how the voicing ended is said from what the checks found', () => {
  const l = (verdict, o = {}) => ({ text: 'A.', placed: {}, take: { verdict }, ...o }), none = l('none')
  assert.equal(words.outcome([none, none]), 'The voice is ready. No different word found.'); assert.equal(words.outcome([l('different'), none]), 'The voice is ready. 1 sentence for you to decide.')
  assert.equal(words.outcome([l('different', { kept: true }), none]), 'The voice is ready. You kept 1 sentence that a check wrote differently.')
  assert.equal(words.outcome([l('one-check'), l('one-check'), none]), 'The voice is ready. 2 sentences had only one check.'); assert.equal(words.outcome([l('unchecked')]), 'The voice is ready. 1 sentence was not checked.')
  assert.equal(words.outcome([none, { text: 'B.', take: null }]), '1 of 2 sentences have a voice. No different word found.'); assert.equal(words.outcome([{ text: 'B.', take: null }]), 'No voice was made.')
  assert.equal(words.outcome([l('one-check')], true), 'Stopped. The voice is ready. 1 sentence had only one check.')
})
test('the notice says what this site keeps', () => { const all = words.NOTICE.both.join(' '); assert.match(all, /does not store your video or your text/); for (const more of [words.NOTICE.shared, words.NOTICE.ownKey]) assert.match(more, /IP address and a counter in memory/) })
import { compare, verdict } from '../web/check/heard.js'
const said = (a, ...r) => words.differs(compare(a, r), a)
test('what differs is said word by word, big or small, and never as an empty quote', () => {
  const a = 'We signed the lease on Monday.'
  assert.equal(said(a, 'We signed the least on Monday.', 'We signed the least on Monday.'), '“lease” came out as “least”.')
  const ends = said(a, 'signed the lease on Monday.', 'We signed the lease on.'); assert.ok(!/“”/.test(ends), ends); assert.match(ends, /The other check did not write “Monday”/)
  for (const [x, y] of [['We signed', 'signed the lease on Monday.'], ['We signed the lease', 'the lease on Monday.'], ['', a], ['on Monday.', 'We signed']]) for (const r of [[x, y], [y, x]]) assert.ok(!/“”|added “/.test(said(a, ...r)), said(a, ...r))
  assert.equal(said(a, a, ''), 'One check wrote nothing.'); assert.equal(said(a, '', ''), 'Neither check wrote anything.')
  assert.match(said('People love the sharpener.', 'Gibel love the sharpen.', 'Gibel love the sharpener.'), /“People” came out as “Gibel”.*One check wrote “sharpen” for “sharpener”/)
})
test('what one check missed in two places is one sentence, and the other check is called the other', () => {
  const a = 'One can only wonder what it will become when something newer comes along.', b = 'One can only wonder what it will become.'
  assert.equal(said(a, a, b), 'One check did not write “when something newer comes along”.')
  assert.equal(said('Send the blue form to Anna before the meeting.', 'Send the form to Anna before the meeting.', 'Send the blue form before the meeting.'), 'One check did not write “blue”. The other check did not write “to Anna”.')
  assert.equal(said('Bring water and bread for the children.', 'Bring water and bread for the children.', 'Bring and bread for the.'), 'One check did not write “water” or “children”.')
  assert.equal(said('Bring water and bread for the children.', 'Bring water and bread for the children.', 'Bring wine and bread for the chickens.'), 'One check wrote “wine” for “water” and “chickens” for “children”.')
})
test('next to a box that shows one reading, the sentence below names the other check', () => {
  const line = (text, ...read) => words.differs(compare(text, read), text, '', true), a = 'People like it, close to a sharpener.'
  assert.equal(line(a, a, 'People like it, close to a sharpen.'), 'The other check wrote “sharpen” for “sharpener”.')
  assert.equal(line('Send the blue form to Anna before the meeting.', 'Send the form to Anna before the meeting.', 'Send the blue form before the meeting.'), 'One check did not write “blue”. The other check did not write “to Anna”.')
  assert.equal(line(a, a, ''), 'The other check wrote nothing.'); assert.equal(line(a, 'People like it, close to a sharpen.'), 'The check wrote “sharpen” for “sharpener”.')
  assert.equal(line('We sold red cups and nine green lamps today.', 'We sold red cups and nine green lamps today.', 'We bought blue cups and five green doors today.'), 'The other check differs in 3 places.')
  assert.equal(line('We sold red cups and nine green lamps today.', 'We sold red cups and nine green doors.', 'We bought blue cups and nine green lamps today.'), 'One check wrote “doors” for “lamps today”. The other check wrote “bought blue” for “sold red”.')
  assert.equal(line('We sold red cups and nine green lamps today.', 'We sold red cups and nine green doors today.', 'We bought blue cups and five green lamps today.'), 'The checks differ in 3 places.')
})
test('the short form says what neither check wrote; the rest is told where the line is opened', () => {
  const brief = (a, ...r) => words.brief(compare(a, r), a), a = 'People love the sharpener.'
  assert.equal(brief(a, 'Gibel love the sharpen.', 'Gibel love the sharpener.'), '“People” came out as “Gibel”.')
  assert.equal(brief(a, a, a), ''); assert.equal(brief(a, '', ''), 'Neither check wrote anything.')
  assert.equal(brief(a, 'People love the lamp.', a), said(a, 'People love the lamp.', a)); assert.match(brief(a, 'People love the lamp.', a), /One check wrote “lamp”/) // nothing both checks missed: the short form is the long one
  const b = 'Anna sells seven green boats in Rome.'; assert.match(brief(b, 'Otto buys nine black cars at Paris.', 'Otto buys nine black cars at Paris.'), /came out as/); assert.ok(brief(b, 'Otto sells nine green cars in Rome.', 'Otto sells nine green cars in Rome.').endsWith('2 more words differ.'))
})
test('small differences are counted at the end too', () => {
  const l = (verdict) => ({ text: 'A.', placed: {}, take: { verdict } })
  assert.equal(words.outcome([l('small'), l('none')]), 'The voice is ready. 1 sentence has a small difference.'); assert.equal(words.outcome([l('small'), l('small'), l('different')]), 'The voice is ready. 1 sentence for you to decide. 2 sentences have a small difference.')
})
test('the way out names every line that is not clear', () => {
  const l = (verdict, kept) => ({ text: 'A.', placed: {}, kept, take: { verdict } })
  assert.equal(words.unclear([l('none')]), ''); assert.equal(words.unclear([l('unchecked'), l('one-check'), l('none')]), '1 sentence had only one check. 1 sentence was not checked.')
  assert.equal(words.unclear([l('different'), l('unchecked'), l('small')]), '1 sentence still needs a decision. Try again, or keep the voice. 1 sentence was not checked. 1 sentence has a small difference.'); assert.equal(words.unclear([l('different', true)]), '')
})
test('one check on its own never says that a word is missing', () => { assert.equal(said('We signed a lease.', 'We signed lease.'), 'The check did not write “a”.'); assert.equal(said('We signed a lease.', 'We signed lease.', null), 'The check did not write “a”.') })
test('the way out names only what can still be done', () => {
  const l = (o) => ({ text: 'A.', placed: {}, take: { verdict: 'different' }, ...o }); assert.match(words.unclear([l()]), /Try again, or keep the voice/); assert.match(words.unclear([l({ noneBetter: true })]), /decision\. Change the wording, or keep the voice\./); assert.ok(!/Try again/.test(words.unclear([l({ noneBetter: true }), l()])))
})

const large = (a, ...r) => words.headline(compare(a, r), a)
test('what is written large is the first word neither check wrote, with who wrote what', () => {
  const a = 'People now write messages.'
  assert.deepEqual(large(a, 'Gibel now write messages.', 'Gi now write messages.'), { was: 'People', came: [{ text: 'Gibel', by: 'One speech-to-text check' }, { text: 'Gi', by: 'The other check' }] })
  assert.deepEqual(large(a, 'Gibel now write messages.', 'Gibel now write messages.'), { was: 'People', came: [{ text: 'Gibel', by: 'Both speech-to-text checks' }] })
  assert.deepEqual(large('We signed the lease on Monday.', 'We signed the on Monday.', 'We signed the on Monday.'), { was: 'lease', came: [{ text: '', by: 'Both speech-to-text checks' }] }, 'a word that is missing has no word in its place')
})
test('a word only one check wrote another way is never shown as what both wrote', () => {
  const a = 'We signed the lease on Monday.', one = large(a, a, 'We signed the least on Monday.')
  assert.deepEqual(one, { was: 'lease', came: [{ text: 'least', by: 'One of the two checks' }] })
  assert.equal(large(a, 'We signed the least on Monday.').came[0].by, 'The one check that ran'); assert.deepEqual(large(a, 'We signed the least on Monday.', '').came[0], { text: 'least', by: 'One of the two checks' })
})
test('nothing is written large when no word differs, when no check ran, or when no check wrote anything', () => {
  const a = 'We signed the lease on Monday.'
  assert.equal(large(a, a, a), null); assert.equal(large(a), null); assert.equal(large(a, '', ''), null); assert.equal(words.headline(undefined, a), null)
})
test('two long words that differ only near the end still look different', () => { const h = large('We talked about counterrevolutionariness today.', 'We talked about counterrevolutionaries today.', 'We talked about counterrevolutionaries today.'); assert.notEqual(h.was, h.came[0].text); const long = 'pneumonoultramicroscopicsilico', g = large(`It is ${long}volcanoconiosis today.`, `It is ${long}volcanoconioses today.`, `It is ${long}volcanoconioses today.`); assert.ok(g); assert.notEqual(g.was, g.came[0].text); assert.match(g.was, /^…/) })
test('one place is not called places', () => { const t = 'We met at the old house on Monday and ate cake.', r = compare(t, [t, 'We met at the cold mouse in Sunday and ate cake.']); assert.ok(!/ 1 places/.test(words.differs(r, t, '', true)), words.differs(r, t, '', true)) })
test('a long stretch is cut between two words, and says so', () => {
  const a = 'Bring the old wooden garden furniture inside tonight.', h = large(a, 'Completely unrelated nonsense whatsoever inside tonight.', 'Completely unrelated nonsense whatsoever inside tonight.')
  for (const t of [h.was, ...h.came.map((c) => c.text)]) { assert.ok(t.length <= 29, t); assert.ok(!/\s…$/.test(t), t) }
})
test('the example speaks about its signer, never as if the visitor signed it', () => {
  assert.equal(words.unclear([{ text: 'A.', placed: {}, take: { verdict: 'different' } }]), '1 sentence still needs a decision. Try again, or keep the voice.')
  assert.equal(words.exampleLabel('23 December 2026'), 'Example film. Voice checked 23 December 2026.')
  assert.equal(words.laneName('example'), 'The signing'); assert.equal(words.laneName('own'), 'Your signing')
})
test('running the example and trying one sentence again are told apart by their own words', () => {
  assert.match(words.LIVE, /example/i); assert.match(words.AGAIN_MORE, /this sentence/); assert.doesNotMatch(words.AGAIN_MORE, /better|fix/i)
})
/* In a real run "when it came out" came back as "would it came out". The small word was told as changed and the new word as added, and the large line said that nothing had been approved there. */
test('a word that came instead of a little word is told once, as that change', () => {
  const a = 'It was a good friend to many people when it came out.', b = a.replace('when', 'would')
  const one = compare(a, [b, a]); assert.equal(verdict(one), 'two-ways'); assert.equal(words.differs(one, a, '', true), 'The other check wrote “would” for “when”.'); assert.deepEqual(words.headline(one, a), { was: 'when', came: [{ text: 'would', by: 'One of the two checks' }] })
  const all = compare(a, [b, b]); assert.equal(verdict(all), 'different'); assert.equal(words.differs(all, a), '“when” came out as “would”.'); assert.deepEqual(words.headline(all, a), { was: 'when', came: [{ text: 'would', by: 'Both speech-to-text checks' }] })
  const lone = compare(a, [b]); assert.equal(words.differs(lone, a), 'The check wrote “would” for “when”.')
  for (const r of [one, all, lone]) assert.equal(r.small.length, 0)
  const two = b.replace('came', 'gave'); assert.equal(words.headline(compare(a, [two, two]), a).was, 'when') // the first change in the line is the one written large
})
test('a word that was added beside the approved ones is still told as added', () => {
  const a = 'It was a good friend to many people when it came out.', b = a.replace('when', 'would when')
  const one = compare(a, [b, a]); assert.equal(verdict(one), 'two-ways'); assert.equal(words.differs(one, a, '', true), 'The other check added “would”.'); assert.equal(words.headline(one, a).was, '')
  const mixed = compare(a, [b, a.replace('when', 'would')]); assert.equal(verdict(mixed), 'different'); assert.match(words.differs(mixed, a), /“would” was added/)
})
test('the notice for an example counts its sentences, and says that no video is sent', () => { assert.equal(words.NOTICE.example(4)[0], 'The four approved English lines go to Sign-Speak to be voiced and checked.'); assert.equal(words.NOTICE.example(3)[0], 'The three approved English lines go to Sign-Speak to be voiced and checked.'); assert.equal(words.NOTICE.example(4)[1], words.NOTICE.example(3)[1]); const all = words.NOTICE.example(4).join(' '); assert.match(all, /No video is sent for this/); assert.doesNotMatch(all, /pieces|read again/); assert.match(words.NOTICE.film[0], /goes to Sign-Speak in short pieces/) })
