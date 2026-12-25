import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { whenSaid, soundsOf, regroup, sayingAt } from '../web/check/when.js'
import { compare } from '../web/check/heard.js'
import { sayingIn, wordsOf } from '../web/app/saying.js'

const RATE = 16000
/** A sound made of plain stretches: [seconds, loudness, hiss?]. */
const made = (...parts) => Float32Array.from(parts.flatMap(([s, loud, hiss]) => Array.from({ length: Math.round(s * RATE) }, (_, i) => loud * (hiss ? (i % 2 ? 1 : -1) : Math.sin((i * 2 * Math.PI * 180) / RATE)))))
const near = (a, b, by = 0.08) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`)

test('no word lies over a silence that stands between two words, however long the words are', () => {
  const [a, b] = whenSaid('extraordinarily, no', made([0.2, 0], [0.9, 0.5], [1, 0], [0.2, 0.5], [0.1, 0]), RATE)
  near(a.start, 0.2); near(a.end, 1.1); near(b.start, 2.1); near(b.end, 2.3)
})
test('a hissing sound is where the word with an s is', () => {
  const [now, sea] = whenSaid('now sea', made([0.5, 0.5], [0.15, 0.2, true], [0.2, 0.5]), RATE); near(now.end, 0.5); near(sea.start, 0.5)
})
test('one time for every written word, in order, and nothing for no words or no sound', () => {
  const sound = made([2, 0.5]), all = whenSaid('It is 802.11n, "really".', sound, RATE); assert.equal(all.length, 4)
  all.forEach((w, i) => { assert.ok(w.end > w.start); if (i) assert.ok(w.start >= all[i - 1].end - 1e-6) })
  assert.deepEqual(whenSaid('', sound, RATE), []); assert.deepEqual(whenSaid('word', new Float32Array(0), RATE), []); assert.deepEqual(whenSaid('one two three four five six', made([0.05, 0.5]), RATE), [])
})
test('codes, single letters and silent letters are known', () => { assert.equal(soundsOf('n'), soundsOf('en')); assert.equal(soundsOf('the').at(-1), 'V'); assert.equal(soundsOf('come'), soundsOf('com')); assert.ok(soundsOf('802.11n').length > 12); assert.ok(soundsOf('—').length) })

test('times follow the words when two written pieces were put together', () => {
  assert.deepEqual(regroup('The 802. 11n standard.', [[0, 1], [1, 2], [2, 3], [3, 4]], 'The 802.11n standard.'), [{ start: 0, end: 1 }, { start: 1, end: 3 }, { start: 3, end: 4 }])
  assert.equal(regroup('one 1400 miles', [[0, 1], [1, 2], [2, 3]], '1400 miles'), null)
})

test('which word is heard: none in a silence, also not in the breath that was made longer', () => {
  const times = [{ start: 0, end: 0.5 }, { start: 0.5, end: 1.6 }, { start: 1.6, end: 2 }], pauses = [{ start: 1, end: 1.4 }], whole = [{ at: 10, from: 0, to: 2 }]
  const at = (t, parts = whole) => sayingAt(t, { parts, times, pauses })
  assert.deepEqual(at(9), { on: -1, past: 0 }); assert.deepEqual(at(10.2), { on: 0, past: 0 }); assert.deepEqual(at(10.7), { on: 1, past: 1 }); assert.deepEqual(at(11.2), { on: -1, past: 2 }); assert.deepEqual(at(11.7), { on: 2, past: 2 }); assert.deepEqual(at(12.5), { on: -1, past: 3 })
  const wide = [{ at: 10, from: 0, to: 1.2 }, { at: 13.2, from: 1.2, to: 2 }]; assert.deepEqual(at(12, wide), { on: -1, past: 2 }); assert.deepEqual(at(13.3, wide), { on: -1, past: 2 }); assert.deepEqual(at(13.7, wide), { on: 2, past: 2 })
})

for (const name of ['pencil', 'wifi']) test(`${name}: every recorded voice has a real time for every word that a check wrote`, () => {
  const example = JSON.parse(readFileSync(new URL(`../web/example/${name}.json`, import.meta.url), 'utf8'))
  for (const l of example.lines) for (const t of [l.take, ...(l.again ?? [])]) {
    for (const which of ['recorded', 'live']) { if (!t[which]) continue; const times = t.times[which]; assert.equal(times.length, t[which].split(/\s+/).length); times.forEach(([a, b], i) => assert.ok(b >= a && (!i || a >= times[i - 1][0]), `${t.audio} ${i}`)) }
    const letters = t.recorded.split(/\s+/).map((w) => w.length), even = letters.map((_, i) => (t.times.recorded.at(-1)[1] * letters.slice(0, i).reduce((n, x) => n + x, 0)) / letters.reduce((n, x) => n + x, 0))
    assert.ok(Math.max(...t.times.recorded.map(([a], i) => Math.abs(a - even[i]))) > 0.1, 'these are not simply the length cut in even parts')
    const { said } = compare(l.text, [t.recorded, t.live].filter((x) => x != null)); assert.ok([[t.recorded, t.times.recorded], [t.live, t.times.live]].some(([raw, times]) => raw && regroup(raw, times, said)), 'the row that is shown has its times')
  }
})

test('the row on the screen: from the recording, from the sound itself, and after the pauses grew', () => {
  const samples = made([0.1, 0], [0.5, 0.5], [0.4, 0], [0.5, 0.5], [0.1, 0]), buffer = { getChannelData: () => samples, sampleRate: RATE }, line = (parts, take) => ({ placed: { voice: { parts } }, take: { buffer, ...take } })
  const live = line([{ at: 5, from: 0.05, to: 1.55 }], { recorded: 'nah nah', live: null }); assert.deepEqual(sayingIn(live, 'nah nah', 5.3), { on: 0, past: 0 }); assert.equal(sayingIn(live, 'nah nah', 5.75).on, -1); assert.deepEqual(sayingIn(live, 'nah nah', 6.2), { on: 1, past: 1 })
  const taped = line([{ at: 5, from: 0.05, to: 0.8 }, { at: 7, from: 0.8, to: 1.55 }], { recorded: 'nah nah', times: { recorded: [[0.1, 0.6], [1, 1.5]] } }); assert.equal(sayingIn(taped, 'nah nah', 6.5).on, -1); assert.equal(sayingIn(taped, 'nah nah', 7.3).on, 1)
  assert.equal(sayingIn({ placed: null }, 'x', 1), null); assert.equal(sayingIn(live, '', 1), null)
})
test('where a voice can breathe is looked for in the reading with the most words, whichever one is shown', () => {
  const times = (n) => Array.from({ length: n }, (_, i) => [i / n, (i + 1) / n]), recorded = 'eight zero two and eleven b', live = '802 and 11b', buffer = { sampleRate: 1000, getChannelData: () => new Float32Array(1000).fill(0.5) }
  for (const said of [recorded, live]) assert.deepEqual(wordsOf({ buffer, recorded, live, times: { recorded: times(6), live: times(3) }, result: { said }, approved: live }).map((w) => w.text), recorded.split(' '))
  assert.deepEqual(wordsOf({ buffer, recorded: null, live: null, result: { said: live }, approved: live }).map((w) => w.text), live.split(' '), 'a voice without times of its own')
})
test('a word that starts just before a pause that was made longer is said after it, and one that ends just after it is said before', () => {
  const line = (cut) => ({ placed: { voice: { parts: [{ at: 5, from: 0, to: cut }, { at: 8, from: cut, to: 1.5 }] } }, take: { buffer: { sampleRate: 1000, getChannelData: () => new Float32Array(1500).fill(0.5) }, recorded: 'close to a', times: { recorded: [[0, 0.5], [0.5, 1], [1, 1.5]] } } })
  assert.deepEqual(sayingIn(line(0.55), 'close to a', 5.53), { on: 0, past: 0 }, 'still the word before'); assert.deepEqual(sayingIn(line(0.55), 'close to a', 6), { on: -1, past: 1 }); assert.deepEqual(sayingIn(line(0.55), 'close to a', 8.1), { on: 1, past: 1 })
  assert.deepEqual(sayingIn(line(0.95), 'close to a', 5.9), { on: 1, past: 1 }); assert.deepEqual(sayingIn(line(0.95), 'close to a', 6.5), { on: -1, past: 2 }); assert.deepEqual(sayingIn(line(0.95), 'close to a', 8.01), { on: 2, past: 2 })
})
