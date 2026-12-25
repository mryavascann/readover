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
test('a line without a voice is left alone', () => { const [a, b] = layOut([line(0, 5), line(5, 9)], [null, whole(3)]); assert.equal(a.voice, null); assert.equal(b.voice.start, 5) })
test('finds the pause inside a sentence, not the silence around it', () => {
  const rate = 8000, s = new Float32Array(rate * 3); for (let i = 0; i < s.length; i++) { const t = i / rate; if ((t > 0.3 && t < 1.2) || (t > 1.5 && t < 2.6)) s[i] = Math.sin(t * 900) * 0.4 }
  const p = pausesIn(s, rate); assert.equal(p.length, 1); assert.ok(Math.abs(p[0].start - 1.2) < 0.03 && Math.abs(p[0].end - 1.5) < 0.03)
})
test('spreading grows the pauses only as far as sounds natural', () => {
  assert.deepEqual(spread(4, 6, [{ start: 1.9, end: 2.1 }]), [{ from: 0, to: 2, wait: 0 }, { from: 2, to: 4, wait: 1.5 }])
  assert.equal(spread(4, 6, []), null); assert.equal(spread(4, 4.1, [{ start: 2, end: 2.2 }]), null)
})
import { audible, piecesOf, wholeTake } from '../web/check/timing.js'
test('silence around the spoken words does not count as voice', () => {
  const rate = 1000, s = new Float32Array(3000); for (let i = 500; i < 2200; i++) s[i] = Math.sin(i / 3) * 0.3
  const a = audible(s, rate); assert.ok(Math.abs(a.from - 0.45) < 0.03 && Math.abs(a.to - 2.25) < 0.03, JSON.stringify(a)); assert.deepEqual(audible(new Float32Array(1000), rate), { from: 0, to: 1 })
})
test('a line is played as one piece, or spread over its pauses when asked', () => {
  const v = { from: 0.05, to: 3.05, pauses: [{ start: 1, end: 1.2 }, { start: 2, end: 2.2 }] }
  assert.deepEqual(piecesOf(v, 6, false), [{ from: 0.05, to: 3.05, wait: 0, pauses: v.pauses }], 'its silent stretches come along, so they can be counted as quiet'); const p = piecesOf(v, 6, true); assert.equal(p.length, 3); assert.equal(p[0].from, 0.05); assert.equal(p.at(-1).to, 3.05); assert.ok(p[1].wait > 1)
  assert.deepEqual(piecesOf({ from: 0, to: 3, pauses: [] }, 6, true), [{ from: 0, to: 3, wait: 0 }])
})
test('nothing of the checked voice is cut off: the whole file is played, however faint it starts', () => {
  const [p] = layOut([{ start: 5, end: 9, text: 'a' }], [[{ from: 0.4, to: 2, wait: 0 }]]); assert.equal(p.voice.start, 5); const whole = wholeTake(p.voice.parts, 2.3); assert.deepEqual(whole, [{ at: 4.6, from: 0, to: 2.3 }])
  const [q] = layOut([{ start: 0.1, end: 9, text: 'a' }], [[{ from: 0.4, to: 2, wait: 0 }]]); assert.equal(q.voice.start, 0.4, 'a line at the very start waits for its own lead-in'); assert.equal(wholeTake(q.voice.parts, 2)[0].at, 0)
  const two = wholeTake([{ at: 5, from: 0.4, to: 1 }, { at: 7, from: 1, to: 2 }], 2.3); assert.deepEqual(two, [{ at: 4.6, from: 0, to: 1 }, { at: 7, from: 1, to: 2.3 }])
})
test('a long silence inside the voice counts as quiet, also when spreading made it longer', () => {
  const sound = { from: 0, to: 3, pauses: [{ start: 0.5, end: 2.5 }] }, line = [{ start: 0, end: 4.5, text: 'a b' }]
  assert.deepEqual(layOut(line, [piecesOf(sound, 4.5, false)])[0].quiet, [{ start: 0.5, end: 2.5 }]); const [w] = layOut(line, [piecesOf(sound, 4.5, true)]); assert.equal(w.quiet.length, 1); assert.ok(w.quiet[0].end - w.quiet[0].start >= 3.4)
})
test('the total is the sum of the lengths that are shown', () => assert.equal(totalQuiet([{ quiet: [{ start: 0, end: 3.54 }] }, { quiet: [{ start: 0, end: 3.04 }, { start: 5, end: 9.64 }] }]), 11.1))
test('the longest silence of a sentence is measured also when it is too short to be shown as a stop, and only while the signing goes on', () => {
  const lines = [{ start: 0, end: 10, text: 'a' }], voice = [[{ from: 0, to: 6, wait: 0, pauses: [{ start: 2, end: 3.4 }] }]]
  const [all] = layOut(lines, voice, [{ start: 0, end: 7 }]); assert.deepEqual(all.quiet, []); assert.equal(all.still, 1.4)
  assert.equal(layOut(lines, voice, [{ start: 0, end: 10 }])[0].still, 4); assert.equal(layOut(lines, [null])[0].still, 0)
})
