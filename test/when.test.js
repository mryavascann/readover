import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { whenSaid, soundsOf, regroup, sayingAt } from '../web/check/when.js'
import { compare } from '../web/check/heard.js'
import { sayingIn } from '../web/app/saying.js'
import { slower } from '../web/check/slow.js'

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

test('which word is heard: none in a silence, also not in one that lies inside a word', () => {
  const times = [{ start: 0, end: 0.5 }, { start: 0.5, end: 1.6 }, { start: 1.6, end: 2 }], pauses = [{ start: 1, end: 1.4 }], at = (t) => sayingAt(t, { voice: { start: 10, end: 12, from: 0 }, times, pauses })
  assert.deepEqual(at(9), { on: -1, past: 0 }); assert.deepEqual(at(10.2), { on: 0, past: 0 }); assert.deepEqual(at(10.7), { on: 1, past: 1 }); assert.deepEqual(at(11.2), { on: -1, past: 2 }); assert.deepEqual(at(11.7), { on: 2, past: 2 }); assert.deepEqual(at(12.5), { on: -1, past: 3 })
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

test('the row on the screen: from the recording, from the sound itself, and in a slower voice', () => {
  const samples = made([0.1, 0], [0.5, 0.5], [0.4, 0], [0.5, 0.5], [0.1, 0]), buffer = { getChannelData: () => samples, sampleRate: RATE }, line = (voice, take) => ({ placed: { voice }, take: { buffer, ...take } }), as = { start: 5, end: 6.5, from: 0.05 }
  const live = line(as, { recorded: 'nah nah', live: null }); assert.deepEqual(sayingIn(live, 'nah nah', 5.3), { on: 0, past: 0 }); assert.equal(sayingIn(live, 'nah nah', 5.75).on, -1); assert.deepEqual(sayingIn(live, 'nah nah', 6.2), { on: 1, past: 1 })
  const { samples: slow, at } = slower(samples, RATE, 1.3), calm = line({ start: 5, end: 5 + slow.length / RATE - 0.1, from: 0.05, at }, { recorded: 'nah nah', times: { recorded: [[0.1, 0.6], [1, 1.5]] } }), when = (s) => 5 + at(s) - 0.05
  assert.equal(sayingIn(calm, 'nah nah', when(0.35)).on, 0); assert.equal(sayingIn(calm, 'nah nah', when(0.8)).on, -1); assert.equal(sayingIn(calm, 'nah nah', when(1.05)).on, 1); assert.equal(sayingIn(calm, 'nah nah', when(1.45)).on, 1); assert.ok(when(1.05) > 6.05 + 0.2, 'and all of that later than in the first voice')
  assert.equal(sayingIn({ placed: null }, 'x', 1), null); assert.equal(sayingIn(live, '', 1), null)
})
