import { test } from 'node:test'
import assert from 'node:assert/strict'
import { signingSpans } from '../web/check/cuts.js'

const HZ = 10
/** [seconds, motion%] pairs → one motion value per frame. */
const curve = (...parts) => parts.flatMap(([s, m]) => Array.from({ length: Math.round(s * HZ) }, (_, i) => m + (i % 2 ? 0.05 : 0)))
const near = (a, b, d = 0.35) => assert.ok(Math.abs(a - b) <= d, `${a} is not near ${b}`)

test('splits a talk where the hands rest', () => {
  const s = signingSpans(curve([2, 0.1], [6, 8], [1.5, 0.1], [7, 9], [2, 0.1]), HZ)
  assert.equal(s.length, 2)
  near(s[0].start, 1.7); near(s[0].end, 8.4); near(s[1].start, 9.2); near(s[1].end, 16.9)
})
test('a short hold inside a sentence is not a cut', () => {
  assert.equal(signingSpans(curve([1, 0.1], [4, 8], [0.4, 0.1], [4, 8], [1, 0.1]), HZ).length, 1)
})
test('a noisy camera does not hide the pauses', () => {
  const s = signingSpans(curve([2, 2.2], [6, 9], [1.5, 2.2], [6, 9], [2, 2.2]), HZ)
  assert.equal(s.length, 2)
})
test('signing with no pause is cut at its calmest moment, never longer than the limit', () => {
  const s = signingSpans(curve([1, 0.1], [14, 8], [0.4, 3], [20, 8], [1, 0.1]), HZ, { longest: 24 })
  assert.equal(s.length, 2)
  near(s[0].end, 15.2, 0.6); assert.equal(s[1].joined, true, 'the second half belongs to the same signing'); assert.equal(s[0].joined, undefined)
  for (const x of s) assert.ok(x.end - x.start <= 24.8)
})
test('a twitch is not signing', () => {
  assert.deepEqual(signingSpans(curve([3, 0.1], [0.3, 5], [3, 0.1]), HZ), [])
})
test('no motion at all gives no spans', () => {
  assert.deepEqual(signingSpans(curve([5, 0]), HZ), []); assert.deepEqual(signingSpans([], HZ), [])
})
test('spans never overlap and stay inside the video', () => {
  const s = signingSpans(curve([5, 8], [0.7, 0.1], [5, 8], [0.7, 0.1], [5, 8]), HZ)
  assert.equal(s.length, 3); assert.equal(s[0].start, 0); near(s[2].end, 16.4, 0.01)
  for (let i = 1; i < s.length; i++) assert.ok(s[i].start >= s[i - 1].end)
})
test('for timing, the signing ends when the hands come down, not when the last small movement does', () => {
  const m = curve([1, 0.1], [5, 8], [0.7, 1.6], [2, 0.1], [4, 8], [0.6, 2], [1, 0.1]), plain = signingSpans(m, HZ, { edge: 0 }), calm = signingSpans(m, HZ, { edge: 0, calm: 0.4 })
  near(plain[0].end, 6.7, 0.15); near(calm[0].end, 6, 0.15); near(calm[1].end, 12.7, 0.15); near(calm[0].start, 1, 0.15); assert.equal(signingSpans(curve([1, 0.1], [3, 8], [0.5, 2], [3, 8], [1, 0.1]), HZ, { edge: 0, calm: 0.4 }).length, 1, 'a slow moment inside a sentence stays inside')
})
