import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sceneOf, wholeOf, longest, rowOf, wordAt } from '../web/app/scene.js'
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
  const s = at(example(), 3, 'word'); assert.equal(s.label, 'The voice said'); assert.equal(s.said, 'Gibel now write messages on computer screens.'); assert.deepEqual(marked(s), ['Gibel']); assert.deepEqual(mine(s, PEOPLE), ['People']); assert.equal(s.main, 'again'); assert.equal(s.text, '')
})
test('a word that was left out leaves its place open, a word that was added is marked only where it was said', () => {
  const lost = sceneOf({ line: line(1, A, ['We signed the on Monday.', 'We signed the on Monday.']) }); assert.equal(lost.title, 'The voice left out a word.'); assert.deepEqual(mine(lost, A), ['lease']); assert.equal(lost.said.slice(0, lost.gap), 'We signed the')
  const first = sceneOf({ line: line(1, 'Anna signed the lease.', ['signed the lease.', 'signed the lease.']) }); assert.equal(first.gap, 0); const last = sceneOf({ line: line(1, 'We signed the lease.', ['We signed the', 'We signed the']) }); assert.equal(last.gap, 'We signed the'.length)
  const added = sceneOf({ line: line(1, A, ['We signed the purple lease on Monday.', 'We signed the purple lease on Monday.']) }); assert.equal(added.title, 'The voice added a word.'); assert.deepEqual(marked(added), ['purple']); assert.deepEqual(added.mine, []); assert.equal(added.gap, null)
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
test('the quiet part has its length in words, and what became of it when the pauses grow', () => {
  const lines = example(); assert.equal(at(lines, 3, 'quiet').gap, 'No voice for 4.2 seconds'); assert.equal(at(lines, 3, 'quiet').main, 'spread'); assert.equal(at(lines, 3, 'quiet', { can: false }).main, 'next')
  lines[2] = { ...lines[2], wide: true, placed: { quiet: [{ start: 22, end: 24.7 }] } }; const s = at(lines, 3, 'quiet', { was: 4.2, stops: ['3:word', '3:quiet', '1:quiet'] }); assert.equal(s.title, 'The voice now has longer pauses.'); assert.equal(s.gap, 'No voice for 2.7 seconds, 4.2 before'); assert.equal(s.main, 'next')
  lines[2].placed.quiet = []; assert.equal(at(lines, 3, 'quiet', { was: 4.2 }).gap, 'No long quiet part now, 4.2 seconds before')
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
test('a quiet part that is gone is told as that, whatever the words of the sentence did', () => { const lines = example(), stops = tour([], lines); lines[2].placed.quiet = []; const s = at(lines, 3, 'quiet', { stops }); assert.equal(s.title, 'No long quiet part now.'); assert.equal(s.main, 'next') })
test('from the second thing on there is a way back to the one before it, also when that one was kept or put right', () => {
  const lines = example(), stops = tour([], lines); assert.equal(at(lines, 3, 'word').prev, null); assert.deepEqual(at(lines, 3, 'quiet').prev, { key: '3:word', label: 'Back to 1 of 2 things to look at' }); assert.equal(at(lines, 2, 'quiet').prev, null, 'the other silences are reached from the whole video'); assert.equal(at(lines, 4, 'word').prev, null, 'not one of the things to look at')
  lines[2] = { ...lines[2], kept: true }; assert.equal(at(lines, 3, 'quiet', { stops }).prev.key, '3:word')
})
test('no caption of the recorded example goes by too fast, so its scene has no note about that', () => { const { lines } = JSON.parse(readFileSync(new URL('../web/example/pencil.json', import.meta.url), 'utf8')); assert.equal(hurried(lines.map((l, i) => ({ id: i + 1, ...l }))).size, 0) })

/* The first screen is written into the page, so that it can be read before any script runs. It has to say what words.js says, and its two rows have to be the example’s own. */
test('the first screen says the same in the page and in words.js, and its two rows come from the recorded example', () => {
  const page = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'), { lines } = JSON.parse(readFileSync(new URL('../web/example/pencil.json', import.meta.url), 'utf8')), c = words.COVER
  for (const t of [...c.title, c.about, c.was, c.came, c.rest, c.see, c.own, c.film, c.voice, words.APPROVED, words.SAID]) assert.ok(page.includes(t), t)
  const l = lines[2], r = compare(l.text, [l.take.recorded, l.take.live]); assert.ok(l.text.startsWith(`${c.was} ${c.rest}`)); assert.ok(r.said.startsWith(`${c.came} ${c.rest}`)); assert.equal(verdict(r), 'different')
})
test('no short form of sign language on the first screen, and no claim in the scene that a check cannot keep', () => { assert.doesNotMatch(JSON.stringify(words.COVER), /\bASL\b/); assert.doesNotMatch(JSON.stringify([words.SCENE, words.NEXT, words.PLAY, words.COVER]), /correct|accurate|verified|listen|hear\b/i) })

test('the whole video: how many sentences came out wrong and how long nothing was said, as it came and as it is now, and one thing to press', () => {
  const tally = (wrong, quiet, sentences = 4) => ({ sentences, wrong, places: wrong, quiet }), of = (o) => { const w = wholeOf({ source: 'example', ...o }); return [w.title, w.text, w.main] }
  assert.deepEqual(of({ tally: tally([1, 1], [11.6, 11.6]), retry: 1, room: 3 }), ['1 of 4 sentences came out wrong.', 'No voice for 11.6 seconds while the signing goes on.', 'again'])
  assert.deepEqual(of({ tally: tally([1, 0], [11.6, 8.2]), retry: 0, room: 2 }), ['1 of 4 sentences came out wrong. Now none does.', 'No voice for 8.2 seconds while the signing goes on. It was 11.6.', 'spread'])
  assert.deepEqual(of({ tally: tally([1, 0], [11.6, 0]), retry: 0, room: 0, harder: true }), ['1 of 4 sentences came out wrong. Now none does.', 'The voice has no long silence now. It was 11.6 seconds.', 'harder'])
  assert.deepEqual(of({ tally: tally([3, 3], [24, 24], 3), retry: 3, room: 3 }).slice(0, 1), ['All 3 sentences came out wrong.']); assert.equal(of({ tally: tally([3, 0], [24, 24], 3), retry: 0, room: 0 })[0], 'All 3 sentences came out wrong. Now none does.'); assert.equal(of({ tally: tally([3, 1], [24, 24], 3), retry: 0, room: 0 })[0], 'All 3 sentences came out wrong. Now 1 does.')
  assert.equal(of({ tally: tally([1, 1], [0, 0], 1), retry: 1, room: 0 })[0], 'The sentence came out wrong.'); assert.deepEqual(of({ tally: tally([0, 0], [0, 0]), retry: 0, room: 0 }), ['No different word found in 4 sentences.', '', 'own'])
  assert.equal(of({ tally: tally([0, 0], [0, 0]), retry: 0, room: 0, source: 'own' })[2], 'finish'); assert.equal(wholeOf({ source: 'own', tally: tally([0, 0], [0, 0], 0), retry: 0, room: 0 }).title, 'The whole video')
  assert.equal(of({ tally: tally([0, 0], [0, 0]), retry: 0, room: 0, unclear: true })[0], 'The whole video', 'a sentence that was not fully checked is not counted as one without a difference')
})
