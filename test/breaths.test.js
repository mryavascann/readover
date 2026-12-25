import test from 'node:test'
import assert from 'node:assert/strict'
import { breathsIn, chosen } from '../web/check/breaths.js'

const RATE = 16000
const made = (...parts) => Float32Array.from(parts.flatMap(([s, loud]) => Array.from({ length: Math.round(s * RATE) }, (_, i) => loud * Math.sin((i * 2 * Math.PI * 180) / RATE))))
const near = (a, b, by = 0.04) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`), says = (text, ...times) => text.split(' ').map((t, i) => ({ text: t, start: times[i][0], end: times[i][1] }))

test('a voice can breathe in its own silence, and where a phrase ends in a weak moment', () => {
  const sound = made([1, 0.5], [0.2, 0], [1, 0.5], [0.04, 0.02], [1, 0.5]), all = breathsIn(sound, RATE, says('Thus, pencils on screens', [0, 1], [1.2, 2.2], [2.24, 2.5], [2.5, 3.24]))
  assert.equal(all.length, 2); near(all[0].at, 1.1, 0.02); near(all[1].at, 2.22); assert.ok(all[0].worth > all[1].worth)
})
test('never inside a word: the short silence of a p or a t is no breath', () => {
  const sound = made([0.5, 0.5], [0.1, 0], [0.5, 0.5]); assert.deepEqual(breathsIn(sound, RATE, says('computer', [0, 1.1])), []); assert.deepEqual(breathsIn(sound, RATE, says('computer screens', [0, 0.9], [0.9, 1.1])), [])
})
test('never after a word that leans on the next one, and never where the voice runs on at full strength', () => {
  const weak = made([0.5, 0.5], [0.04, 0.01], [0.5, 0.5]); for (const t of ['the pencil', 'to write', 'of paper', 'eight hundred', 'eleven N', '5 GHz', 'base station', 'what the']) assert.deepEqual(breathsIn(weak, RATE, says(t, [0, 0.52], [0.52, 1.04])), [], t)
  assert.equal(breathsIn(weak, RATE, says('screens never', [0, 0.52], [0.52, 1.04])).length, 1); assert.deepEqual(breathsIn(made([1.04, 0.5]), RATE, says('screens, never', [0, 0.52], [0.52, 1.04])), [])
})
test('as many as the room needs, the best ones, and no chopped-up words', () => {
  const all = [{ at: 1, worth: 1 }, { at: 1.3, worth: 3 }, { at: 2.6, worth: 2 }, { at: 3.9, worth: 0.5 }], at = (room) => chosen(all, { from: 0, to: 5 }, room).map((c) => c.at)
  assert.deepEqual(at(5.2), []); assert.deepEqual(at(6), [1.3]); assert.deepEqual(at(7), [1.3, 2.6]); assert.deepEqual(at(20), [1.3, 2.6, 3.9], 'the one at 1 s stands too close to a better one'); assert.deepEqual(chosen([{ at: 0.2, worth: 9 }], { from: 0, to: 5 }, 9), [])
})
