import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sceneOf, wholeOf, stepsOf, longest, rowOf, wordAt } from '../web/app/scene.js'
import { READINGS } from '../web/check/takes.js'
import * as words from '../web/app/words.js'
import { compare, verdict } from '../web/check/heard.js'
import { tour } from '../web/check/findings.js'
import { hurried } from '../web/check/lines.js'

const take = (text, ...read) => { const result = compare(text, read); return { approved: text, result, verdict: verdict(result) } }
const line = (id, text, read, { quiet = [], ...more } = {}) => ({ id, text, take: take(text, ...read), placed: { quiet: quiet.map(([start, end]) => ({ start, end })) }, ...more })
const A = 'We signed the lease on Monday.', PEOPLE = 'People now write messages on computer screens.'
/** The recorded example, as the studio lays it out. */
const example = (more = {}) => [line(1, 'One.', ['One.', 'One.'], { quiet: [[4, 6.9]] }), line(2, 'Two.', ['Two.', 'Two.'], { quiet: [[13, 15.7]] }), line(3, PEOPLE, ['Gibel now write messages on computer screens.', 'Gi now write messages on computer screens.'], { quiet: [[20.6, 24.8]], ...more }), line(4, 'Four.', ['Four.', 'Four.'])]
const at = (lines, id, kind, o = {}) => sceneOf({ line: lines.find((l) => l.id === id), kind, lines, stops: tour([], lines), can: true, ...o })
const marked = (s) => s.marks.map((m) => s.said.slice(m.start, m.end)), mine = (s, text) => s.mine.map((m) => text.slice(m.start, m.end))

test('the example has two things to look at, the word and the silence of the same sentence, and then the whole video', () => {
  const lines = example(), seen = []; let key = '3:word'
  while (key) { const [id, kind] = key.split(':'), s = at(lines, Number(id), kind); seen.push([s.count, s.place, s.title, s.next?.label ?? null]); key = s.next?.key }
  assert.deepEqual(seen, [['1 of 2 things to look at', 'Sentence 3 of 4', 'The voice said a different word.', 'Next: where the voice stopped'], ['2 of 2 things to look at', 'Sentence 3 of 4', 'The voice stopped. The signing went on.', null]])
})
test('a different word: both rows, the difference marked in each, and Try again is the thing to press', () => {
  const s = at(example(), 3, 'word'); assert.equal(s.label, 'The voice said'); assert.equal(s.said, 'Gibel now write messages on computer screens.'); assert.deepEqual(marked(s), ['Gibel']); assert.deepEqual(mine(s, PEOPLE), ['People']); assert.equal(s.main, 'again'); assert.equal(s.text, 'Two speech-to-text checks wrote down what they heard: “Gibel” and “Gi”, not “People”.')
})
test('the end that is missing is marked at the end, also when the number before it is written in words, or the other check wrote something there', () => {
  const s = sceneOf({ line: line(1, 'It sends up to 600Mbit/s.', ['It sends up to six hundred', 'It sends up to 600 MB.']) }); assert.equal(s.said, 'It sends up to six hundred'); assert.deepEqual(mine(s, 'It sends up to 600Mbit/s.'), ['Mbit/s']); assert.equal(s.gap, s.said.length)
})
test('a word that was left out leaves its place open, a word that was added is marked only where it was said', () => {
  const lost = sceneOf({ line: line(1, A, ['We signed the on Monday.', 'We signed the on Monday.']) }); assert.equal(lost.title, 'The voice left out a word.'); assert.deepEqual(mine(lost, A), ['lease']); assert.equal(lost.said.slice(0, lost.gap), 'We signed the')
  const first = sceneOf({ line: line(1, 'Anna signed the lease.', ['signed the lease.', 'signed the lease.']) }); assert.equal(first.gap, 0); const last = sceneOf({ line: line(1, 'We signed the lease.', ['We signed the', 'We signed the']) }); assert.equal(last.gap, 'We signed the'.length)
  const added = sceneOf({ line: line(1, A, ['We signed the purple lease on Monday.', 'We signed the purple lease on Monday.']) }); assert.equal(added.title, 'The voice added a word.'); assert.deepEqual(marked(added), ['purple']); assert.deepEqual(added.mine, []); assert.equal(added.gap, null)
})
test('what two checks did not write is only said where two of them ran and neither wrote it', () => {
  const said = (text, read, o) => sceneOf({ line: line(1, text, read, o) }).text, both = /Neither wrote/
  assert.equal(said(A, ['We signed the on Monday.', 'We signed the on Monday.']), 'Two speech-to-text checks wrote down what they heard. Neither wrote “lease”.')
  assert.equal(said('Anna signed the lease on Monday.', ['Otto signed the least on Monday.', 'Otto signed the least on Monday.']), 'Two speech-to-text checks wrote down what they heard. Neither wrote “Anna” or “lease”.')
  for (const read of [[A], [], [A, A.replace('lease', 'least')], [A.replace('lease', 'least'), ''], ['', ''], ['We signed the purple lease on Monday.', 'We signed the purple lease on Monday.'], [A, A]]) assert.doesNotMatch(said(A, read), both, JSON.stringify(read))
  assert.doesNotMatch(said(A, ['We signed the least on Monday.', 'We signed the least on Monday.'], { kept: true }), both)
})
test('one wrong word: what each of the two checks wrote for it is said, not only that it was not the word', () => {
  const both = (one, two) => sceneOf({ line: line(1, A, [one, two]) }).text, start = 'Two speech-to-text checks wrote down what they heard'
  assert.equal(both(A.replace('lease', 'least'), A.replace('lease', 'least')), `${start}: “least” both times, not “lease”.`); assert.equal(both(A.replace('lease', 'least'), A.replace('lease', 'beast')), `${start}: “least” and “beast”, not “lease”.`)
  assert.equal(both(A.replace('lease', 'least'), A.replace('lease ', '')), `${start}. Neither wrote “lease”.`)
})
test('one small thing that is left after a word was put right is told in a plain sentence', () => {
  const was = take(PEOPLE, 'Gibel now write messages on computer screens.', 'Gibel now write messages on computer screens.'), now = (...read) => sceneOf({ line: { ...line(1, PEOPLE, read), before: was } })
  for (const read of [[PEOPLE, PEOPLE.replace('screens', 'screen')], [PEOPLE.replace('screens', 'screen'), PEOPLE]]) { const s = now(...read); assert.equal(s.title, 'Now the voice says “People”.'); assert.equal(s.text, 'Both checks wrote “People”. Only one wrote “screens” in full: a small difference.') }
  assert.equal(now(PEOPLE.replace('screens', 'screen'), PEOPLE.replace('screens', 'screen')).text, words.differs(compare(PEOPLE, [PEOPLE.replace('screens', 'screen'), PEOPLE.replace('screens', 'screen')]), PEOPLE), 'both wrote it: that is not said of one')
})
test('two checks that disagree: the second row is the one that wrote it another way, and it is not called the voice', () => {
  for (const read of [[A, A.replace('lease', 'least')], [A.replace('lease', 'least'), A]]) { const s = sceneOf({ line: line(1, A, read) }); assert.equal(s.title, 'The two checks disagree.'); assert.equal(s.said, 'We signed the least on Monday.'); assert.deepEqual(marked(s), ['least']); assert.deepEqual(mine(s, A), ['lease']); assert.equal(s.label, 'One check wrote') }
})
test('one check, or none, is never shown as checked', () => {
  const one = sceneOf({ line: line(1, A, [A]) }); assert.equal(one.title, 'This voice was not fully checked.'); assert.match(one.text, /could not run/); assert.equal(one.label, 'The one check wrote'); assert.equal(one.main, 'again')
  const none = sceneOf({ line: line(1, A, []) }); assert.equal(none.title, one.title); assert.equal(none.said, null); assert.match(none.text, /Neither check could run/)
  const odd = sceneOf({ line: line(1, PEOPLE, ['Gi now write messages on computer screens.']) }); assert.match(odd.text, /The check wrote “Gi” for “People”/); assert.deepEqual(marked(odd), ['Gi'])
})
test('nothing that both checks wrote: that is said, not guessed', () => { const s = sceneOf({ line: line(1, A, ['', '']) }); assert.equal(s.title, 'Neither check wrote a word.'); assert.equal(s.said, '') })
test('after Try again the word that came back is named, nothing is marked, and the way on is the thing to press', () => {
  const lines = example(), stops = tour([], lines), old = lines[2]; lines[2] = { ...old, take: take(PEOPLE, PEOPLE, PEOPLE), before: old.take }
  const s = sceneOf({ line: lines[2], kind: 'word', lines, stops }); assert.equal(s.title, 'Now the voice says “People”.'); assert.deepEqual([s.marks, s.mine, s.main, s.count], [[], [], 'next', '1 of 2 things to look at']); assert.match(s.text, /Both checks wrote every important word/)
  const gone = { ...line(1, A, [A, A]), before: take(A, 'We signed the purple lease on Monday.', 'We signed the purple lease on Monday.') }; assert.equal(sceneOf({ line: gone }).title, 'The extra word is gone.')
})
test('no try was better: the page says so, and does not offer the same press again', () => { const s = at(example({ noneBetter: true }), 3, 'word'); assert.match(s.text, /No new try passed both checks/); assert.equal(s.main, 'next'); assert.equal(s.title, 'The voice said a different word.') })
test('a voice someone kept is told as kept, with its difference still marked', () => { const s = at(example({ kept: true }), 3, 'word'); assert.equal(s.title, 'You kept this voice.'); assert.equal(s.main, 'next'); assert.deepEqual(marked(s), ['Gibel']) })
test('the quiet part has its length in words, and what became of it when the voice is spread', () => {
  const lines = example(); assert.equal(at(lines, 3, 'quiet').gap, 'No voice for 4.2 seconds while signing'); assert.equal(at(lines, 3, 'quiet').main, 'spread'); assert.equal(at(lines, 3, 'quiet', { can: false }).main, 'next'); assert.equal(at(lines, 3, 'quiet', { can: false }).text, 'This voice already takes as long as the signing leaves room for.')
  assert.equal(at(lines, 3, 'quiet', { compared: true }).main, 'next', 'whoever saw it spread, and looks at how it came, is led on')
  lines[2] = { ...lines[2], wide: true, placed: { quiet: [{ start: 22, end: 24.7 }], still: 2.7 } }; const s = at(lines, 3, 'quiet', { was: 4.2, stops: ['3:word', '3:quiet', '1:quiet'] }); assert.equal(s.title, 'Now the silence is shorter.'); assert.equal(s.gap, 'Longest silence while signing: 2.7 s. Before: 4.2 s'); assert.equal(s.main, 'next'); assert.equal(s.text, 'This is the voice you had, a little slower.')
  assert.equal(at([lines[0], lines[1], { ...lines[2], plain: { take: lines[2].take } }], 3, 'quiet', { was: 4.2 }).text, 'The same voice said it again, with short pauses, a little slower.')
  lines[2].placed = { quiet: [], still: 1.86 }; assert.equal(at(lines, 3, 'quiet', { was: 4.2 }).gap, 'Longest silence while signing: 1.9 s. Before: 4.2 s')
  lines[2].placed = { quiet: [{ start: 22, end: 26.2 }], still: 4.2 }; assert.equal(at(lines, 3, 'quiet', { was: 4.2 }).title, 'The voice is slower now.', 'not shorter: then it is not said')
})
test('a sentence with nothing to look at is not counted, and never called right', () => { const s = at(example(), 4, 'word'); assert.equal(s.title, 'No difference found.'); assert.equal(s.count, ''); assert.equal(s.text, 'Both checks wrote every important word you approved.'); assert.equal(s.next.key, '3:word'); assert.equal(sceneOf({ line: line(1, A, ['We signed the least on Monday.', 'We signed the least on Monday.']), stops: ['1:word'] }).count, '1 thing to look at') })
test('something that was put right already is not offered as the next stop', () => { const lines = example(), stops = tour([], lines); lines[2] = { ...lines[2], placed: { quiet: [] } }; assert.equal(at(lines, 3, 'word', { stops }).next, null) })
test('the longest quiet part of a sentence', () => { assert.deepEqual(longest({ placed: { quiet: [{ start: 1, end: 3 }, { start: 4, end: 8 }] } }), { start: 4, end: 8 }); assert.equal(longest({ placed: null }), null) })

test('while the second check runs, the row holds what the one check wrote, without a mark, and says so', () => {
  const l = line(1, A, ['We signed the least on Monday.']), row = rowOf({ ...l, busy: 'checking' }); assert.equal(row.label, 'One check wrote'); assert.equal(row.said, 'We signed the least on Monday.'); assert.deepEqual([row.marks, row.mine, row.gap], [[], [], null])
  assert.equal(rowOf({ ...line(1, A, ['']), busy: 'checking' }), null, 'nothing to show'); assert.equal(rowOf({ id: 1, text: A, take: null, busy: 'voicing' }), null)
  const old = rowOf({ ...line(1, A, ['We signed the least on Monday.', 'We signed the least on Monday.']), busy: 'trying' }); assert.equal(old.label, 'The voice said'); assert.deepEqual(old.marks.map((m) => old.said.slice(m.start, m.end)), ['least'], 'while a new voice is tried, the old one keeps its marks')
})
test('two checks that disagree: the words above speak of the reading that stands on the screen, and never of another one', () => {
  for (const read of [[A, A.replace('lease', 'least')], [A.replace('lease', 'least'), A]]) assert.equal(sceneOf({ line: line(1, A, read) }).text, 'One check wrote “least” for “lease”.')
  const s = sceneOf({ line: line(1, A, ['We signed a lease on Monday.', 'We signed the least on Monday.']) }); assert.equal(s.said, 'We signed the least on Monday.'); assert.equal(s.text, 'One check wrote “least” for “lease”. The other check wrote “a” for “the”.', 'the reading on the screen is named first')
  for (const read of [[A, ''], ['', A]]) { const e = sceneOf({ line: line(1, A, read) }); assert.equal(e.said, A); assert.equal(e.text, 'The other check wrote nothing.', 'not the one whose words stand there') }
})
test('one check wrote another word and the other wrote nothing: the row does not speak for both, and the words say so', () => {
  for (const read of [[A.replace('lease', 'least'), ''], ['', A.replace('lease', 'least')]]) { const s = sceneOf({ line: line(1, A, read) }); assert.equal(s.title, 'The voice said a different word.'); assert.equal(s.label, 'One check wrote'); assert.equal(s.said, 'We signed the least on Monday.'); assert.equal(s.text, 'The other check wrote nothing.') }
})
test('a mark stands on the word itself, not on letters inside another one', () => {
  const text = 'In 2010 we bought 12 dogs.', s = sceneOf({ line: line(1, text, ['In 2010 we bought 10 dogs.', text]) }); assert.equal(s.sort, 'ways'); assert.equal(s.said, 'In 2010 we bought 10 dogs.'); assert.deepEqual(s.marks, [{ start: 18, end: 20 }])
  const twice = 'We saw two cats and ten dogs.', t = sceneOf({ line: line(1, twice, ['We saw two cats and two dogs.', twice]) }); assert.deepEqual(t.marks, [{ start: 20, end: 23 }], 'the second “two”, not the first')
  assert.equal(wordAt('In 2010 we bought 10 dogs.', '10'), 18); assert.equal(wordAt('two cats and two dogs', 'two', 13), 13); assert.equal(wordAt('two cats and two dogs', 'two'), 0); assert.equal(wordAt('In 2010.', '10'), -1)
})
test('no try was better: no text asks for a press that is not there', () => {
  const none = /No new try/, press = /try again/i, one = sceneOf({ line: line(1, A, [A], { noneBetter: true }) }), no = sceneOf({ line: line(1, A, [], { noneBetter: true }) }), odd = sceneOf({ line: line(1, PEOPLE, ['Gi now write messages on computer screens.'], { noneBetter: true }) })
  const tiny = line(1, 'We signed the lease on Monday.', ['We signed a lease on Monday.', 'We signed a lease on Monday.'], { noneBetter: true }); assert.equal(tiny.take.verdict, 'small')
  for (const s of [one, no, odd, sceneOf({ line: tiny })]) { assert.match(s.text, none); assert.doesNotMatch(s.text, press); assert.equal(s.main, 'next') } assert.match(odd.text, /The check wrote “Gi” for “People”/); assert.match(sceneOf({ line: { ...tiny, noneBetter: false } }).text, press)
})
test('a quiet part that is gone is told as that, whatever the words of the sentence did', () => { const lines = example(), stops = tour([], lines); lines[2].placed.quiet = []; const s = at(lines, 3, 'quiet', { stops }); assert.equal(s.title, 'No silence over 2 seconds now.'); assert.equal(s.main, 'next') })
test('from the second thing on there is a way back to the one before it, also when that one was kept or put right', () => {
  const lines = example(), stops = tour([], lines); assert.equal(at(lines, 3, 'word').prev, null); assert.deepEqual(at(lines, 3, 'quiet').prev, { key: '3:word', label: 'Back to 1 of 2 things to look at' }); assert.equal(at(lines, 2, 'quiet').prev, null, 'the other silences are reached from the whole video'); assert.equal(at(lines, 4, 'word').prev, null, 'not one of the things to look at')
  lines[2] = { ...lines[2], kept: true }; assert.equal(at(lines, 3, 'quiet', { stops }).prev.key, '3:word')
})
test('no caption of the recorded example goes by too fast, so its scene has no note about that', () => { const { lines } = JSON.parse(readFileSync(new URL('../web/example/pencil.json', import.meta.url), 'utf8')); assert.equal(hurried(lines.map((l, i) => ({ id: i + 1, ...l }))).size, 0) })

/* The first screen is written into the page, so that it can be read before any script runs. It has to say what words.js says, and its two rows have to be the example’s own. */
test('the first screen says the same in the page and in words.js, and its two rows come from the recorded example', () => {
  const page = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8').replace(/<span class="whole-name">([^<]+)<\/span>/g, '$1').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'), { lines } = JSON.parse(readFileSync(new URL('../web/example/pencil.json', import.meta.url), 'utf8')), c = words.COVER
  for (const t of [...c.title, c.about, c.was, c.came, c.rest, c.see, c.loud, c.quiet, c.own, c.film, c.voice, c.stopped, words.APPROVED, words.SAID]) assert.ok(page.includes(t), t)
  const l = lines[2], r = compare(l.text, [l.take.recorded, l.take.live]); assert.ok(l.text.startsWith(`${c.was} ${c.rest}`)); assert.ok(r.said.startsWith(`${c.came} ${c.rest}`)); assert.equal(verdict(r), 'different')
})
test('the way through the example: where the visitor is, and where each step leads', () => {
  const lines = example(), stops = tour([], lines), at = (key) => stepsOf(stops, key).map((s) => [s.label, s.key, s.on])
  assert.deepEqual(at('3:word'), [['The wrong word', '3:word', true], ['Where it stopped', '3:quiet', false], ['The whole video', null, false]]); assert.deepEqual(at('3:quiet').map((s) => s[2]), [false, true, false]); assert.deepEqual(at(null).map((s) => s[2]), [false, false, true])
  assert.deepEqual(at('4:word').map((s) => s[2]), [false, false, false], 'a sentence that is not one of the steps'); assert.deepEqual(stepsOf(['1:quiet'], '1:quiet').map((s) => s.label), ['Where it stopped', 'The whole video'], 'no wrong word, no such step'); assert.deepEqual(stepsOf(['1:word', '2:word', '1:quiet'], '2:word').map((s) => [s.key, s.on]), [['1:word', true], ['1:quiet', false], [null, false]])
})
test('no short form of sign language on the first screen, and no claim in the scene that a check cannot keep', () => { assert.doesNotMatch(JSON.stringify(words.COVER), /\bASL\b/); assert.doesNotMatch(JSON.stringify([words.SCENE, words.NEXT, words.PLAY, words.COVER]), /correct|accurate|verified|listen|hear\b/i) })

test('the whole video: how many sentences came out wrong and how long nothing was said, as it came and as it is now, and one thing to press', () => {
  const tally = (wrong, still, sentences = 4, unclear = 0) => ({ sentences, wrong, unclear, still }), of = (o) => { const w = wholeOf({ source: 'example', ...o }); return [w.title, w.text, w.main] }
  assert.deepEqual(of({ tally: tally([1, 1], [11.6, 11.6]), retry: 1, room: 3 }), ['1 of 4 sentences came out wrong.', 'Longest silence while signing: 11.6 s.', 'again'])
  assert.deepEqual(of({ tally: tally([1, 0], [11.6, 8.2]), retry: 0, room: 2 }), ['1 of 4 sentences came out wrong. Now none.', 'Longest silence while signing: 8.2 s. At first: 11.6 s.', 'spread'])
  assert.deepEqual(of({ tally: tally([1, 0], [4.2, 1.86]), retry: 0, room: 0, harder: true }), ['1 of 4 sentences came out wrong. Now none.', 'Longest silence while signing: 1.9 s. At first: 4.2 s.', 'harder'])
  assert.deepEqual(of({ tally: tally([3, 3], [24, 24], 3), retry: 3, room: 3 }).slice(0, 1), ['All 3 sentences came out wrong.']); assert.equal(of({ tally: tally([3, 0], [24, 24], 3), retry: 0, room: 0 })[0], 'All 3 sentences came out wrong. Now none.'); assert.equal(of({ tally: tally([3, 1], [24, 24], 3), retry: 0, room: 0 })[0], 'All 3 sentences came out wrong. Now 1 does.')
  assert.equal(of({ tally: tally([1, 1], [0, 0], 1), retry: 1, room: 0 })[0], 'The sentence came out wrong.'); assert.deepEqual(of({ tally: tally([0, 0], [0, 0]), retry: 0, room: 0 }), ['No different word found in 4 sentences.', '', 'own'])
  assert.equal(of({ tally: tally([0, 0], [0, 0]), retry: 0, room: 0, source: 'own' })[2], 'finish'); assert.equal(wholeOf({ source: 'own', tally: tally([0, 0], [0, 0], 0), retry: 0, room: 0 }).title, 'The whole video')
  const title = (...a) => of({ tally: tally(...a), retry: 0, room: 0 })[0] // a sentence that no two checks agree on is neither wrong nor right
  assert.equal(title([0, 0], [0, 0], 4, 1), '1 of 4 sentences is unclear.'); assert.equal(title([0, 0], [0, 0], 4, 2), '2 of 4 sentences are unclear.'); assert.equal(title([0, 0], [0, 0], 1, 1), 'The sentence is unclear.'); assert.equal(title([0, 0], [0, 0], 3, 3), 'All 3 sentences are unclear.')
  assert.equal(title([1, 0], [0, 0], 2, 1), '1 of 2 sentences came out wrong. Now 1 is unclear.'); assert.equal(title([3, 1], [0, 0], 4, 2), '3 of 4 sentences came out wrong. Now 1 does, and 2 are unclear.'); assert.equal(title([1, 1], [0, 0], 4, 1), '1 of 4 sentences came out wrong, and 1 is unclear.')
})
test('the silence has one measure everywhere: the longest one, as it came and now', () => { assert.equal(words.silence([4.2, 2.9]), 'Longest silence while signing: 2.9 s. At first: 4.2 s.'); assert.equal(words.silence([4.2, 4.21]), 'Longest silence while signing: 4.2 s.', 'the same when it is shown as the same'); assert.equal(words.silence([0, 0]), '') })
test('the one thing to press in the whole video has its own words, and names how many sentences it is about', () => {
  assert.deepEqual([words.lead('again', 3), words.lead('again', 1), words.lead('spread', 3, 3), words.lead('spread', 2, 4), words.lead('spread', 1, 4), words.lead('harder'), words.lead('own'), words.lead('finish')], ['Try all 3 again', 'Try it again', 'Spread the voice in all 3 sentences', 'Spread the voice in 2 sentences', 'Spread the voice in 1 sentence', 'Next: a film with more wrong words', 'Use my own video', 'Get the video and captions'])
  assert.equal(words.counted(2.34), 'No voice: 2.3 s'); assert.equal(words.longestIs(1.86), 'Longest silence while signing 1.9 s')
  for (const w of [words.SOUND, words.WAYS, words.HARDER, words.EITHER]) assert.doesNotMatch(JSON.stringify(w), /listen|you can hear|correct|accurate|verified/i)
})
test('a code that a check wrote with a hyphen is one thing that is marked, and codes in a list stay apart', () => {
  const one = 'The 802.11n standard is new.', s = sceneOf({ line: line(1, one, ['The 802-1700 standard is new.', 'The 802-1700 standard is new.']) }); assert.deepEqual(marked(s), ['802-1700']); assert.deepEqual(mine(s, one), ['802.11n'])
  const list = 'We met Ann, Bob and Joe.', t = sceneOf({ line: line(1, list, ['We met Anna, Rob and Joe.', 'We met Anna, Rob and Joe.']) }); assert.ok(marked(t).every((m) => !m.includes(',')), marked(t).join('|'))
})
test('a word that stands twice in the sentence is not said to be missing from what was written down', () => {
  const twice = 'The bank is near the river bank.', heard = 'The tank is near the river bank.', s = sceneOf({ line: line(1, twice, [heard, heard]) }); assert.doesNotMatch(s.text, /Neither wrote|not “bank”/); assert.match(s.text, /^Two speech-to-text checks wrote down what they heard\./)
})
test('a small difference: a missed end is told as that, and another word as another word', () => {
  assert.equal(words.smallLeft({ text: 'sharpener', instead: 'sharpen' }, 'People'), 'Both checks wrote “People”. Only one wrote “sharpener” in full: a small difference.')
  assert.equal(words.smallLeft({ text: 'reuse', instead: 'use' }), 'One wrote “use” for “reuse”: a small difference.')
})
test('the note of the second film says what each state needs: why this text, how it was put right, why some silence stays', () => {
  assert.equal(words.harderNote({ wrong: 3, room: 3, still: 11.6, tries: 0 }), words.HARDER); assert.equal(words.harderNote({ wrong: 0, room: 3, still: 10.1, tries: 3 }), `It took up to 3 tries. ${words.EITHER}`); assert.equal(words.harderNote({ wrong: 0, room: 3, still: 10.1, tries: 1 }), words.EITHER)
  assert.equal(words.harderNote({ wrong: 0, room: 0, still: 4.1, tries: 3 }), words.STAYS); assert.equal(words.harderNote({ wrong: 0, room: 0, still: 1.9, tries: 3 }), words.EITHER)
})
test('the list names every silence of a sentence, as the lines above it do', () => { assert.equal(words.silences([3.9]), 'No voice for 3.9 seconds.'); assert.equal(words.silences([3.5, 2.4]), 'No voice for 3.5 and 2.4 seconds.'); assert.equal(words.silences([3.5, 2.4, 2]), 'No voice for 3.5, 2.4 and 2.0 seconds.'); assert.equal(words.silences([]), '') })
test('where the voice stopped: whoever tried again reads there how long the first voice was silent, so that the number of the whole film can be found', () => {
  const l = { ...example()[2] }, of = (more) => sceneOf({ line: l, kind: 'quiet', lines: example(), can: true, ...more }), now = longest(l), s = now.end - now.start
  assert.equal(of({}).text, ''); assert.equal(of({ first: s + 0.3 }).text, `This voice: ${s.toFixed(1)} seconds. The first one: ${(s + 0.3).toFixed(1)}.`); assert.equal(of({ first: s }).text, '', 'the same length is not told twice'); assert.equal(of({ line: { ...l, wide: true }, first: s + 0.3, was: s }).text, 'This is the voice you had, a little slower.', 'once it is spread, the lines compare it with what was there before')
})
test('the button that spreads says how many sentences are left to spread', () => { assert.equal(words.lead('spread', 2, 4), 'Spread the voice in 2 sentences'); assert.equal(words.lead('spread', 2, 4, true), 'Spread the voice in 2 more sentences'); assert.equal(words.lead('spread', 1, 4, true), 'Spread the voice in 1 more sentence'); assert.equal(words.lead('spread', 3, 3), 'Spread the voice in all 3 sentences') })

test('a calmer reading that says the right word again is told as put right, and so is one that was tried again before', () => {
  const lines = example(), bad = lines[2].take; lines[2] = { ...lines[2], take: take(PEOPLE, PEOPLE, PEOPLE), wide: true, plain: { take: bad } }; const s = at(lines, 3, 'word'); assert.equal(s.state, 'fixed'); assert.equal(s.title, 'Now the voice says “People”.')
  const second = take(PEOPLE, PEOPLE, PEOPLE); lines[2] = { ...lines[2], before: bad, plain: { take: second } }; assert.equal(at(lines, 3, 'word').title, 'Now the voice says “People”.')
})
test('before Spread is pressed the page says what it does: new readings and how many, a recording, or only a slower voice', () => {
  assert.equal(words.spreadMore({ asks: true }), 'Spread has the same voice say this three more times, with short pauses. The one that fits best and passes both checks is used, a little slower.')
  assert.equal(words.spreadMore({ asks: true, all: true }), 'Spread has the same voice say each sentence three more times, with short pauses. The one that fits best and passes both checks is used, a little slower.')
  assert.equal(words.spreadMore({ taped: true }), 'Recorded example: Spread opens another recording of the same synthetic voice, with short pauses, a little slower. The checks heard it at its first speed.')
  assert.equal(words.spreadMore({}), 'Spread slows this voice down a little and cuts nothing.'); assert.equal(READINGS, 3, 'the number in these words')
})
