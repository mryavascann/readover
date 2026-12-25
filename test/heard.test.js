import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { changes, compare, verdict } from '../web/check/heard.js'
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
  assert.deepEqual(small('But the demands were met.', 'That the demands were met.', 'But the demands were met.'), ['But>That'])
  assert.deepEqual(small('Ask Iwasaki today.', 'Ask Uwasaki today.', 'Ask Uwasaki today.'), ['Iwasaki>Uwasaki'])
  assert.deepEqual(small('Travellers pay 600Mbit/s.', 'Travelers pay 600 Mbps.', 'Travelers pay 600 Mbps.'), [])
})
test('one verdict per line; "none" needs two checks that agree with every word', () => {
  const v = (a, ...r) => verdict(compare(a, r)), ok = 'The bridge is open.'
  assert.equal(v(ok, ok, ok), 'none'); assert.equal(v(ok, ok), 'one-check'); assert.equal(v(ok), 'unchecked')
  assert.equal(v(ok, 'A bridge is open.', 'A bridge is open.'), 'small'); assert.equal(v(ok, 'The fridge was sold.', ok), 'two-ways')
  assert.equal(v(ok, 'The bridge is closed.', 'The bridge is closed.'), 'different'); assert.equal(v(ok, 'The bridge is closed.'), 'one-check', 'one check alone never says that both missed a word'); assert.equal(compare(ok, ['The bridge is closed.']).different.length, 1, 'but what it wrote is still shown')
})
test('no reading is not the same as no difference', () => { const r = compare('The bridge is open.', [null, undefined]); assert.equal(r.checks, 0); assert.equal(r.said, '') })

test('40 voiced sentences, 84 one-word changes: every change is marked, and nothing the voice said right', () => {
  const lines = JSON.parse(readFileSync(new URL('./fixtures/voice-lines.json', import.meta.url), 'utf8'))
  let wrongFlags = 0, realErrors = 0, planted = 0, caught = 0
  for (const x of lines) {
    const found = compare(x.approved, x.readings).different, third = compare(x.approved, [x.third]).different
    if (found.length) found.some((d) => third.some((t) => t.start === d.start)) ? realErrors++ : wrongFlags++
    const already = new Set(found.map((d) => d.text))
    for (const p of x.planted) { planted++; if (compare(p.approved, x.readings).different.some((d) => !already.has(d.text) || !d.text)) caught++ }
  }
  assert.deepEqual({ wrongFlags, realErrors, planted, caught }, { wrongFlags: 0, realErrors: 2, planted: 84, caught: 84 })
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

/* Words that sound close and mean something else. Found by an independent reviewer: "legal" had passed as "illegal". */
const APART = `It is legal to park here.|legal|illegal
She is a lawyer.|lawyer|liar
My daughter graduated.|daughter|doctor
The patient is conscious.|conscious|cautious
He was sentenced for the murder.|murder|motor
She adopted the plan.|adopted|adapted
They accept the offer.|accept|except
The effect was large.|effect|affect
Take it before dinner.|before|after
The test was positive.|positive|possible
It is possible to win.|possible|impossible
This is important to us.|important|unimportant
We were married in the spring.|married|buried
The medicine is safe.|safe|unsafe
You must increase the dose.|increase|decrease
You must include the form.|include|exclude
The hospital is hot.|hospital|hostile
He is able to walk.|able|unable
It was a formal meeting.|formal|former
Most people agree.|agree|disagree
The price was fair.|price|prize
Use the desert road.|desert|dessert
A quiet room is best.|quiet|quite
The angel was painted.|angel|angle
The personal record is his.|personal|personnel
The statue was moved.|statue|statute
We need more students.|students|studies
Interpreters were hired.|hired|fired
The deaf school opened.|deaf|dead
Deaf people sign.|sign|sing
Do not hide the cost.|hide|hire
The interpreter was careful.|careful|careless
The teacher left early.|teacher|preacher
It moved to Austria in May.|Austria|Australia
The Chinese team won.|Chinese|Japanese
We meet on Tuesday now.|Tuesday|Thursday
He moved to Iran in May.|Iran|Iraq
She came in June with us.|June|July`.split('\n').map((l) => l.split('|'))
test('a word that only sounds close is a different word', () => {
  const both = [], single = []
  for (const [text, was, now] of APART) { const wrong = text.replace(was, now), a = compare(text, [wrong, wrong]), b = compare(text, [wrong, text]); if (verdict(a) !== 'different' || a.different[0].text !== was) both.push(`${was}/${now}: ${verdict(a)}`); if (verdict(b) !== 'two-ways' || b.other !== wrong) single.push(`${was}/${now}: ${verdict(b)}`) }
  assert.deepEqual(both, []); assert.deepEqual(single, [])
})
const ALIKE = `The colour of the theatre is grey.|The color of the theater is gray.
They travelled to the centre.|They traveled to the center.
We organised a programme.|We organized a program.
I hear their new song.|I here there new song.
It is okay now.|It is OK now.
She cannot come and they do not know.|She can't come and they don't know.
The e-mail is ready.|The email is ready.
Turn on the video call.|Turn on the video call`.split('\n').map((l) => l.split('|'))
test('the same word in another spelling is not a difference', () => { const bad = ALIKE.map(([a, b]) => [a, b, verdict(compare(a, [b, a]))]).filter((x) => x[2] !== 'none'); assert.deepEqual(bad, []) })
test('another ending, a cut-off end or a respelled name is said, never hidden behind "no difference"', () => {
  const r = compare('Never close to a sharpener.', ['Never close to a sharpen', 'Never close to a sharpener.']); assert.equal(verdict(r), 'small'); assert.deepEqual(r.small.map((d) => [d.text, d.instead, d.by]), [['sharpener', 'sharpen', 1]])
  assert.equal(verdict(compare('Never close to a sharpener.', ['Never close to a sharpen', 'Never close to a sharpen'])), 'different', 'both heard the end missing')
  const w = compare('People write messages.', ['People writes messages.', 'People writes messages.']); assert.equal(verdict(w), 'small'); assert.deepEqual(w.small.map((d) => [d.text, d.instead, d.by]), [['write', 'writes', 2]])
  const n = compare('Ask Iwasaki today.', ['Ask Uwasaki today.', 'Ask Iwasaki today.']); assert.equal(verdict(n), 'small'); assert.deepEqual(n.small.map((d) => [d.text, d.instead, d.by]), [['Iwasaki', 'Uwasaki', 1]])
})
test('when the checks disagree, the words that only one of them wrote differently are named', () => {
  const r = compare('It is legal to park here.', ['It is legal to park here.', 'It is illegal to park here.']); assert.deepEqual(r.split.map((d) => [d.text, d.instead]), [['legal', 'illegal']])
  const cut = compare('What will come when something newer arrives.', ['What will come when something newer arrives.', 'What will come.']); assert.deepEqual(cut.split.map((d) => [d.text, d.instead]), [['something', ''], ['newer', ''], ['arrives', '']])
  const more = compare('The bridge is open.', ['The bridge is open.', 'The bridge is not open.']); assert.equal(verdict(more), 'two-ways'); assert.deepEqual(more.split.map((d) => [d.text, d.instead]), [['', 'not']])
  assert.deepEqual(compare('The bridge is open.', ['The bridge is open.', 'The bridge is open.']).split, [])
})
test('in the other reading, too, the words that do not fit are marked', () => {
  const a = 'People now write messages, never having to come close.', r = compare(a, ['Gibel now write messages, never having to come close.', 'Gi now write messages, never happened to come close.'])
  assert.deepEqual(r.besideMarks.map((m) => r.other.slice(m.start, m.end)), ['Gi', 'happened']); assert.deepEqual(compare(a, [a, a]).besideMarks, [])
  const legal = compare('It is legal here.', ['It is legal here.', 'It is illegal here.']); assert.deepEqual(legal.besideMarks.map((m) => legal.other.slice(m.start, m.end)), ['illegal'])
})

/* "No difference found" means that both checks wrote every approved word. Changes that an independent reviewer got past it, and the level each one has now when both checks wrote it. */
const MEANS = `He moved to New York.|He moved to Newark.
I gave it to Mary.|I gave it tomorrow.
This is for Paul.|This is formal.
This is a typical case.|This is atypical case.
She is asymptomatic now.|She is a symptomatic now.
It is now here.|It is nowhere.
He is not able.|He is notable.
It was a nice cream.|It was an ice cream.
The money was inaccessible.|The money was in accessible.
They are together.|They are to get her.
The therapist called.|The rapist called.
He will resign tomorrow.|He will re-sign tomorrow.
He resigned.|He might have resigned.
They win.|If they win.
We accept the offer.|We would accept the offer.
Take .5 milligrams.|Take 5 milligrams.
The low was -5 degrees.|The low was 5 degrees.
The low was minus 5 degrees.|The low was 5 degrees.
You must sign it.|You may sign it.
He told a story.|She told a story.
Send it to me.|Send it to him.
We can win.|They can win.
Put it on the bed.|Put it under the bed.
Tea or coffee.|Tea and coffee.
We asked Maria.|We asked Mario.
We asked Eric.|We asked Erica.
We saw Osama.|We saw Obama.
She takes Klonopin at night.|She takes clonidine at night.
He is a Baptist.|He is a Buddhist.
The rent is paid by the Employer.|The rent is paid by the Employee.
IT IS LEGAL TO PARK HERE.|It is illegal to park here.
The planet is warm.|The plan is warm.
We saw the carpet there.|We saw the carp there.
The murderer left.|The murder left.
The dose is 5 mg.|The dose is 5 mcg.
There is no risk.|There is known risk.
Read verses 2-3.|Read verses 23.
She is careless.|She is care`.split('\n').map((l) => l.split('|'))
const LITTLE = `Few people came.|A few people came.
He finished tenth.|He finished ten.
The fourth floor burned.|The four floor burned.
They lead the team.|They led the team.
It opened in the 1920s.|It opened in 1920.
We were robbed last night.|We robbed last night.
She is a doctor.|She was a doctor.
I have one brother.|I have a brother.`.split('\n').map((l) => l.split('|'))
test('a change of meaning never passes as "no difference", also when it sits in a little word, a sign or a space', () => {
  const both = MEANS.map(([a, b]) => [a, b, verdict(compare(a, [b, b]))]).filter((x) => x[2] !== 'different'), one = MEANS.flatMap(([a, b]) => [[b, a], [a, b]].map((r) => [a, b, verdict(compare(a, r))])).filter((x) => !['two-ways', 'small'].includes(x[2]))
  assert.deepEqual(both, []); assert.deepEqual(one, [])
  assert.deepEqual(LITTLE.map(([a, b]) => [a, b, verdict(compare(a, [b, b]))]).filter((x) => !['small', 'different'].includes(x[2])), [])
})
test('one check that writes another little word is shown', () => {
  for (const [a, b] of [['You must sign it.', 'You may sign it.'], ['He told a story.', 'She told a story.'], ['Children vote.', 'Children should vote.']]) { const r = compare(a, [a, b]); assert.equal(verdict(r), 'two-ways', b); assert.equal(r.other, b); assert.ok(r.split.length) }
  const r = compare('She is a doctor.', ['She was a doctor.', 'She is a doctor.']); assert.equal(verdict(r), 'small'); assert.deepEqual(r.small.map((d) => [d.text, d.instead, d.by]), [['is', 'was', 1]])
  const add = compare('Few people came.', ['Few people came.', 'A few people came.']); assert.deepEqual(add.small.map((d) => [d.text, d.instead, d.by]), [['', 'A', 1]])
})
const HARMLESS = `They're late.|They are late.
We'll go.|We will go.
He'd gone.|He had gone.
Let's go.|Let us go.
There's a dog.|There is a dog.
It is its own.|It is it's own.
I'm going to leave.|I'm gonna leave.
It is the first time.|It is the 1st time.
We meet on July 4.|We meet on July fourth.
We meet at three o'clock.|We meet at 3:00.
The dose is five milligrams.|The dose is 5 mg.
It weighs five kilograms.|It weighs 5 kg.
World War II ended.|World War Two ended.
Chapter IV is long.|Chapter 4 is long.
No. 5 is mine.|Number five is mine.
It is a quarter of the vote.|It is one quarter of the vote.
It was -5 degrees.|It was minus five degrees.
Take .5 grams.|Take 0.5 grams.
Only 1 student passed.|Only one student passed.
The cafe was naive.|The café was naïve.
He got a driving licence.|He got a driving license.
We practise every day.|We practice every day.
She wore grey pyjamas.|She wore gray pajamas.
We fulfil the order.|We fulfill the order.
He is alright.|He is all right.
Sara came home.|Sarah came home.
We asked Steven.|We asked Stephen.
He lives in Kyiv.|He lives in Kiev.
We use ASL every day.|We use A S L every day.
It opened in the nineties.|It opened in the 90s.
We were re-elected.|We were reelected.
It is 50%.|It is 50 per cent.
We moved in Sept.|We moved in September.
Call 911 now.|Call nine one one now.
Call 911 now.|Call 9-1-1 now.
We work 24/7.|We work twenty four seven.
It is 10:30 now.|It is 1030 now.
He was cosmonaut No. 11 then.|He was cosmonaut No 11 then.
We watch YouTube.|We watch You Tube.`.split('\n').map((l) => l.split('|'))
test('the same thing written another way passes as the same', () => assert.deepEqual(HARMLESS.map(([a, b]) => [a, b, verdict(compare(a, [b, a]))]).filter((x) => x[2] !== 'none'), []))
test('a name after a title is still a name, and a word pushed into another is told once', () => {
  assert.equal(verdict(compare('Later Dr. Moll called.', ['Later Dr. Moll called.', 'Later Doctor Mall called.'])), 'small')
  assert.deepEqual(words('It is now here.', 'It is nowhere.', 'It is nowhere.'), ['now'])
})
test('a name that both checks wrote as the same other name is a different word; two guesses at a spelling are not', () => {
  assert.equal(verdict(compare('Ask Osama today.', ['Ask Obama today.', 'Ask Obama today.'])), 'different'); assert.equal(verdict(compare('Ask Osama today.', ['Ask Obama today.', 'Ask Osama today.'])), 'small')
  assert.equal(verdict(compare('Then Mossack Fonseca closed.', ['Then Masek Vaneska closed.', 'Then Mosack Fonseka closed.'])), 'small', 'a name taken by its sound is said, not hidden')
})
test('what a sign, a figure or an ending says is never lost without a word', () => {
  const quiet = [['Her blood type is O+.', 'Her blood type is O-.'], ['It was in the 1890s.', 'It was in the 1990s.'], ['Dial 0472 now.', 'Dial 472 now.'], ['Use version 3.10 here.', 'Use version 3.1 here.'], ['The IV hurts.', 'The four hurts.'], ['My interpreter\'s car is here.', 'My interpreter car is here.'], ['She got two awards.', 'She got two award.'], ['Meet me on the fourth.', 'Meet me on the for.'], ['Иван signed it.', 'Signed it.'], ['Keep it <120 today.', 'Keep it >120 today.'], ['ASL is a language.', 'ESL is a language.'], ['Two CODAs came.', 'Two coders came.'], ['He is Deaf.', 'He is dead.'], ['My name is Dana.', 'My name is Donna.'], ['Ask Tim about it.', 'Ask Tom about it.']]
  assert.deepEqual(quiet.filter(([a, s]) => verdict(compare(a, [s, s])) === 'none'), [])
  assert.deepEqual(quiet.slice(-6).filter(([a, s]) => verdict(compare(a, [s, s])) !== 'different'), [])
})
test('a check that ran and wrote nothing is not a check that did not run', () => {
  const a = 'When something newer comes along.', both = compare(a, ['', '']), one = compare(a, [a, '']), off = compare(a, [a, null])
  assert.deepEqual([both.checks, both.empty, verdict(both)], [2, 2, 'different']); assert.deepEqual([one.checks, one.empty, verdict(one), one.said, one.other], [2, 1, 'two-ways', a, '']); assert.deepEqual([off.checks, off.empty, verdict(off)], [1, 0, 'one-check'])
})
test('the mark stands on the word that differs, not on its twin earlier in the sentence', () => {
  const said = 'The planet has a plan for planets.', r = compare('The planet has a plan for planet.', [said, said]); assert.deepEqual(r.small.map((d) => [d.text, d.start]), [['planet', 26]])
  const s = 'Jon met Jon.', n = compare('Jon met John.', [s, s]); assert.ok(n.saidMarks.every((m) => m.start === 8), JSON.stringify(n.saidMarks))
})

test('a code that was handed to the voice figure by figure is heard as that code, and nothing less is', () => { // written by the service on 25 December 2026
  const n = 'The 802.11n standard operates on both the 2.4Ghz and 5.0Ghz frequencies.', three = 'This will allow it to be backwards compatible with 802.11a, 802.11b and 802.11g, provided that the base station has dual radios.'
  assert.deepEqual(compare(n, ['The eight zero two point one one n standard operates on both the two point four gigahertz and five gigahertz frequencies.']).different, [])
  assert.deepEqual(compare(three, ['This will allow it to be backwards compatible with eight zero two point one one a, eight zero two point one one b, and eight zero two point one one g provided that the base station has dual radios.']).different, [])
  assert.deepEqual(compare('The 802.11n standard.', ['The eight oh two dot one one n standard.']).different, [])
  for (const heard of ['The eight zero two dot eleven n, standard.', 'The eight oh two dot eleven n standard.', 'The eight zero two point eleven n standard.']) assert.deepEqual(compare('The 802.11n standard.', [heard]).different, [], heard)
  assert.notEqual(compare('The 802.11n standard.', ['The eight zero two dot twelve n standard.']).different.length, 0); assert.notEqual(compare('The 802.11n standard.', ['The eight zero two dot eleven and standard.']).different.length, 0)
  for (const heard of ['The eight zero two point one one standard.', 'The eight zero two point one two n standard.', 'The eight zero three point one one n standard.', 'The eight hundred two point one thousand standard.']) assert.notEqual(compare('The 802.11n standard.', [heard]).different.length, 0, heard)
  assert.deepEqual(compare(three, ['This will allow it to be backwards compatible with eight hundred two point one one a, eight hundred two point one one g provided that the base station has dual radios.']).different.map((d) => d.text), ['802.11', 'b'])
})

test('the letter of a code is no unit: 802.11g is not weighed in grams', () => { // "eight hundred two point one one grams", heard on 25 December 2026
  for (const heard of ['It works with 802.11 grams.', 'It works with eight hundred two point one one grams.']) assert.notEqual(compare('It works with 802.11g.', [heard, heard]).different.length, 0, heard)
  assert.deepEqual(compare('It works with 802.11g.', ['It works with eight zero two point one one g.']).different, [])
  for (const [mine, heard] of [['Add 5g of salt.', 'Add five grams of salt.'], ['Add 2.5g of salt.', 'Add two point five grams of salt.'], ['It weighs 312.11g.', 'It weighs three hundred twelve point one one grams.']]) assert.deepEqual(compare(mine, [heard]).different, [], mine)
})

test('of three codes, the two that the voice ran together are the ones named', () => { // both readings as the service wrote them on 25 December 2026
  const three = 'This will allow it to be backwards compatible with 802.11a, 802.11b and 802.11g, provided that the base station has dual radios.'
  const r = compare(three, ['This will allow it to be backwards compatible with eight hundred two one one one, eight hundred two point one one grams provided that the base station has dual radios.', 'This will allow it to be backwards compatible with 802-111, 802. 11 g, provided that the base station has dual radios.'])
  assert.deepEqual(changes(r, three).map((d) => d.text), ['802.11a, 802.11b']) // side by side, and gone the same way: one change
  assert.deepEqual(compare('It works with 802.11g.', ['It works with 802. 11 g.']).different, []); assert.notEqual(compare('It works with 802.11g.', ['It works with 802. 12 g.']).different.length, 0)
})

test('a code or a unit that came out wrong is named whole', () => {
  const named = (text, ...heard) => changes(compare(text, heard), text).map((d) => [d.text, text.slice(d.start, d.end)]), both = (t) => [[t, t]]
  assert.deepEqual(named('It works with 802.11a and more.', 'It works with eight hundred two one one and more.', 'It works with 802-11 and more.'), both('802.11a'))
  assert.deepEqual(named('The 802.11n standard.', 'The 802-1700 standard.', 'The 802-1700 standard.'), both('802.11n'))
  assert.deepEqual(named('A throughput of 600Mbit/s.', 'A throughput of six hundred megabits.', 'A throughput of 600 MB.'), both('Mbit/s'))
  assert.deepEqual(named('Ask him/her today.', 'Ask them today.', 'Ask them today.').every(([t]) => !/^him\/her./.test(t)), true)
})

test('a number that the live check broke in front of its unit is that number', () => {
  const n = 'It operates on both the 2.4Ghz and 5.0Ghz frequencies.', read = 'It operates on both the two point four gigahertz and five gigahertz frequencies.'
  const r = compare(n, [read, 'It operates on both the 2. 4 GHz and 5 GHz frequencies.']); assert.deepEqual([r.different, r.split], [[], []])
  assert.equal(verdict(compare(n, [read, 'It operates on both the 2. 5 GHz and 5 GHz frequencies.'])), 'two-ways')
  assert.equal(compare('It is 3.2 km long.', ['It is 3. 2 km long.']).different.length, 0); assert.notEqual(compare('There are 3. 2 are here.', ['There are 3.2 are here.']).different.length, 0)
})

test('a count in front of a decimal number is not part of it', () => {
  for (const [mine, heard] of [['Add three 1.5 liter bottles.', 'Add three one point five liter bottles.'], ['Buy two 2.4 GHz antennas.', 'Buy two two point four gigahertz antennas.'], ['Take one 2.5 mg pill.', 'Take one two point five milligrams pill.'], ['There are four 6.5 inch wheels.', 'There are four six point five inch wheels.']]) assert.equal(verdict(compare(mine, [heard, heard])), 'none', mine)
  assert.equal(verdict(compare('It is 52.3 degrees.', ['It is five two point three degrees.', 'It is 52.3 degrees.'])), 'none'); assert.notEqual(verdict(compare('Add three 1.5 liter bottles.', ['Add three one point six liter bottles.', 'Add three 1.6 liter bottles.'])), 'none')
})
test('the end of a sentence is no decimal point, unless that number was approved', () => {
  for (const [mine, live, read] of [['Take dose two. 50 mg is enough.', 'Take dose 2. 50 mg is enough.', 'Take dose two. Fifty milligrams is enough.'], ['I was seven. 12 km was far for me.', 'I was 7. 12 km was far for me.', 'I was seven. Twelve kilometers was far for me.'], ['She is five. 20 degrees is too cold for her.', 'She is 5. 20 degrees is too cold for her.', 'She is five. Twenty degrees is too cold for her.']]) { const r = compare(mine, [read, live]); assert.equal(verdict(r), 'none', mine); assert.ok(![r.said, r.other].some((t) => /\d\.\d/.test(t ?? '')), 'nothing is shown that no program wrote') }
  assert.equal(verdict(compare('It uses the 2.4 GHz band.', ['It uses the two point four gigahertz band.', 'It uses the 2. 4 GHz band.'])), 'none')
})
test('802.5 grams are grams: only the name of the network standard is not', () => { assert.deepEqual(compare('It weighs 802.5g.', ['It weighs 802.5 grams.']).different, []) })
test('of two readings that say the same, the one that looks like the approved line is shown', () => {
  const text = 'The 802.11n standard operates on 5.0Ghz.', r = compare(text, ['The eight zero two dot eleven n standard operates on five gigahertz.', 'The 802. 11n standard operates on 5 GHz.'])
  assert.equal(verdict(r), 'none'); assert.equal(r.said, 'The 802.11n standard operates on 5 GHz.')
})
