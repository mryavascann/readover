import test from 'node:test'
import assert from 'node:assert/strict'
import { slower, stretchFor, restsIn, MOST } from '../web/check/slow.js'
import { REST } from '../web/check/rests.js'

const RATE = 24000
const made = (...parts) => { let turn = 0; return Float32Array.from(parts.flatMap(([s, loud, hz = 180]) => Array.from({ length: Math.round(s * RATE) }, () => { turn += (2 * Math.PI * hz) / RATE; return loud * (Math.sin(turn) + 0.4 * Math.sin(2 * turn)) }))) }
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`)
const ups = (x) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n / (x.length / RATE) }, jump = (x) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m }
/** Stretches of at least 30 ms in which nothing is heard. */
const silent = (x, limit = 0.01) => { const out = [], n = RATE / 100; let from = -1; for (let i = 0; i <= x.length; i += n) { const quiet = i < x.length && x.subarray(i, i + n).every((v) => Math.abs(v) < limit); if (quiet && from < 0) from = i; if (!quiet && from >= 0) { if (i - from >= 3 * n) out.push((i - from) / RATE); from = -1 } } return out }

test('a slower voice is longer by just that much, at the same pitch and without a click', () => {
  const x = made([2, 0.5]); for (const times of [1.1, 1.2, 1.3]) { const y = slower(x, RATE, times).samples; near(y.length / x.length, times, 0.01); near(ups(y), ups(x), 2); assert.ok(jump(y) < jump(x) * 1.15, `${jump(y)} against ${jump(x)}`) }
})
test('it never falls silent where the voice did not, and a pause grows only along with the words', () => {
  assert.deepEqual(silent(slower(made([1.5, 0.5], [1.5, 0.3, 240]), RATE, MOST).samples), [])
  const y = silent(slower(made([1, 0.5], [0.3, 0], [1, 0.5]), RATE, MOST).samples); assert.equal(y.length, 1); assert.ok(y[0] > 0.3 && y[0] <= 0.6, `${y[0]}`)
})
test('the start of a sound is not said twice', () => {
  const x = made([0.4, 0], [0.02, 0.9, 900], [0.05, 0], [0.5, 0.4]), y = slower(x, RATE, MOST).samples; let bursts = 0, on = false; for (let i = 0; i < y.length; i += 120) { const loud = y.subarray(i, i + 120).some((v) => Math.abs(v) > 0.75); if (loud && !on) bursts++; on = loud } assert.equal(bursts, 1)
})
test('it tells where every moment of the first voice went', () => {
  const x = made([0.5, 0], [1, 0.5], [0.4, 0], [1, 0.5]), { samples, at } = slower(x, RATE, 1.25), first = samples.findIndex((v) => Math.abs(v) > 0.05) / RATE, back = samples.length / RATE
  near(at(0), 0, 0.001); near(at(0.5), first, 0.03); near(at(2.9), back, 0.02); let last = -1; for (let t = 0; t < 2.9; t += 0.01) { assert.ok(at(t) > last); last = at(t) }
})
test('only as slow as the signing leaves room for, and never slower than sounds calm', () => {
  assert.equal(stretchFor(4, 9), MOST); assert.equal(MOST, 1.3); assert.equal(stretchFor(4, 4.8), 1.2); assert.equal(stretchFor(4, 4.1), 1, 'too little to hear'); assert.equal(stretchFor(4, 3), 1); assert.equal(stretchFor(0, 3), 1)
  for (let room = 1; room < 12; room += 0.37) assert.ok(4 * stretchFor(4, room) <= Math.max(4, room))
})
test('a very short sound comes back unharmed', () => { for (const n of [0, 1, 100, 700]) assert.ok(slower(new Float32Array(n).fill(0.1), RATE, 1.3).samples.length >= n) })

test('a rest inside a sentence grows less than the words around it, and never past 0.6 seconds', () => {
  assert.equal(REST, 0.6)
  for (const pause of [0.2, 0.35, 0.5, 0.55]) { const y = slower(made([1.5, 0.5], [pause, 0], [1.5, 0.5]), RATE, MOST).samples, [rest, ...more] = silent(y); assert.equal(more.length, 0); assert.ok(rest >= pause - 0.02 && rest <= REST, `${pause} became ${rest}`); near(y.length / RATE, (3 + pause) * MOST, 0.05) }
  const long = silent(slower(made([1.5, 0.5], [0.9, 0], [1.5, 0.5]), RATE, MOST).samples); assert.ok(long[0] < 0.95, 'one that was longer already is left alone')
})
test('the rests of a voice are the silences between its words, not the ones around it', () => {
  const all = restsIn(made([0.4, 0], [1, 0.5], [0.4, 0], [1, 0.5], [0.05, 0], [1, 0.5], [0.5, 0]), RATE); assert.equal(all.length, 1); near(all[0].start, 1.4, 0.02); near(all[0].end, 1.8, 0.02)
})
