import test from 'node:test'
import assert from 'node:assert/strict'
import { layOut, totalQuiet, pausesIn, spread } from '../web/check/timing.js'
const whole = (sec) => [{ from: 0, to: sec, wait: 0 }], line = (start, end, text = 'Nowadays people type on a screen.') => ({ start, end, text })

test('silence while the signing goes on is shown; silence after it is not', () => {
  const [a, b] = layOut([line(0, 9), line(10, 14)], [whole(4), whole(3)])
  assert.deepEqual(a.quiet, [{ start: 4, end: 9 }]); assert.deepEqual(b.quiet, []) // one second is not worth showing
  assert.equal(totalQuiet([a, b]), 5)
})
test('hands at rest are not "still signing"', () => {
  const [a] = layOut([line(0, 12)], [whole(4)], [{ start: 0, end: 5 }, { start: 9, end: 12 }])
  assert.deepEqual(a.quiet, [{ start: 9, end: 12 }])
})
test('a long voice pushes the next line late', () => {
  const [, b] = layOut([line(0, 3), line(3, 6)], [whole(4), whole(2)]); assert.equal(b.voice.start, 4.15); assert.equal(b.late, 1.15)
})
test('a line that is still voiced by the line before it is not quiet', () => {
  const [, b] = layOut([line(0, 3), line(3, 9)], [whole(6), whole(2)]); assert.deepEqual(b.quiet, [])
})
test('pace is words per minute of speech, not counting pauses', () => {
  const [a] = layOut([line(0, 9, 'one two three four five six')], [[{ from: 0, to: 1, wait: 0 }, { from: 1, to: 2, wait: 3 }]]); assert.equal(a.pace, 180)
})
test('a line without a voice is left alone', () => { const [a, b] = layOut([line(0, 5), line(5, 9)], [null, whole(3)]); assert.equal(a.voice, null); assert.equal(b.voice.start, 5) })
test('finds the pause inside a sentence, not the silence around it', () => {
  const rate = 8000, s = new Float32Array(rate * 3); for (let i = 0; i < s.length; i++) { const t = i / rate; if ((t > 0.3 && t < 1.2) || (t > 1.5 && t < 2.6)) s[i] = Math.sin(t * 900) * 0.4 }
  const p = pausesIn(s, rate); assert.equal(p.length, 1); assert.ok(Math.abs(p[0].start - 1.2) < 0.03 && Math.abs(p[0].end - 1.5) < 0.03)
})
test('spreading grows the pauses only as far as sounds natural', () => {
  assert.deepEqual(spread(4, 6, [{ start: 1.9, end: 2.1 }]), [{ from: 0, to: 2, wait: 0 }, { from: 2, to: 4, wait: 1.5 }])
  assert.equal(spread(4, 6, []), null); assert.equal(spread(4, 4.1, [{ start: 2, end: 2.2 }]), null)
})
