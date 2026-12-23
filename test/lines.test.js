import test from 'node:test'
import assert from 'node:assert/strict'
import { cutAt, joinNext, moveEdge, cues, hurried, toVtt, toSrt } from '../web/check/lines.js'
const L = [{ id: 1, start: 0, end: 6, text: 'One.' }, { id: 2, start: 6.5, end: 12, text: 'Two.' }]

test('a sentence can be cut where the signer says it ends, but not into slivers', () => {
  const r = cutAt(L, 3); assert.deepEqual(r.map((l) => [l.start, l.end]), [[0, 3], [3, 6], [6.5, 12]]); assert.equal(new Set(r.map((l) => l.id)).size, 3)
  assert.equal(cutAt(L, 0.3), L); assert.equal(cutAt(L, 6.2), L); assert.equal(cutAt(L, 99), L)
})
test('two sentences can be joined, unless the result is too long to read', () => {
  assert.deepEqual(joinNext(L, 1).map((l) => [l.start, l.end]), [[0, 12]]); assert.equal(joinNext(L, 2), L); assert.equal(joinNext([{ id: 1, start: 0, end: 15 }, { id: 2, start: 15, end: 30 }], 1).length, 2)
})
test('an edge moves without crossing its neighbour or leaving the film', () => {
  assert.equal(moveEdge(L, 2, 'start', -3, 12)[1].start, 6); assert.equal(moveEdge(L, 1, 'end', 9, 12)[0].end, 6.5); assert.equal(moveEdge(L, 2, 'end', 5, 12)[1].end, 12); assert.equal(moveEdge(L, 1, 'start', 5.9, 12)[0].start, 5)
})
test('captions keep to two short rows and split long lines over time', () => {
  const c = cues([{ start: 0, end: 9, text: 'Sadly, as newer methods of writing have emerged, the pencil has been relegated to lesser status and uses.' }, { start: 10, end: 11, text: '' }])
  assert.equal(c.length, 2); assert.equal(c[0].start, 0); assert.equal(c.at(-1).end, 9); assert.equal(c[0].end, c[1].start)
  for (const x of c) { const rows = x.text.split('\n'); assert.ok(rows.length <= 2); assert.ok(rows.every((r) => r.length <= 42), x.text) }
  assert.equal(c.map((x) => x.text.replace('\n', ' ')).join(' '), 'Sadly, as newer methods of writing have emerged, the pencil has been relegated to lesser status and uses.')
})
test('writes valid WebVTT and SubRip, with markup made harmless', () => {
  const l = [{ start: 61.5, end: 3661.25, text: 'A <b> & C --> D' }]
  assert.equal(toVtt(l), 'WEBVTT\n\n1\n00:01:01.500 --> 01:01:01.250\nA &lt;b&gt; &amp; C --&gt; D\n'); assert.equal(toSrt(l), '1\n00:01:01,500 --> 01:01:01,250\nA <b> & C -> D\n')
})
test('no caption is left with one short word, and none flashes by while there is room to stay', () => {
  const c = cues([{ start: 0, end: 7, text: 'He took a small knife and made the end of the pencil sharp, and then he lost his little sharpener.' }]); assert.ok(c.length > 1); const lengths = c.map((x) => x.text.length); assert.ok(Math.min(...lengths) > 0.6 * Math.max(...lengths), lengths.join())
  const rows = cues([{ start: 0, end: 5, text: 'It was a long time before anyone else heard of it.' }])[0].text.split('\n'); assert.equal(rows.length, 2); assert.ok(Math.abs(rows[0].length - rows[1].length) < 12, rows.join('|'))
  const text = 'This sentence is far too long for one second of film.', [a, b] = cues([{ start: 0, end: 1, text }, { start: 2.5, end: 5, text: 'Next.' }]); assert.equal(a.end, 2.5); assert.equal(b.start, 2.5); assert.equal(cues([{ start: 0, end: 1, text: 'Short.' }, { start: 2.5, end: 5, text: 'Next.' }])[0].end, 1)
})
test('a caption that goes by too fast to read is named, with its speed', () => {
  const text = 'This sentence is far too long for one second of film.', l = [{ id: 1, start: 0, end: 1, text }, { id: 2, start: 1, end: 6, text: 'Fine.' }]; assert.deepEqual([...hurried(l).keys()], [1]); assert.equal(hurried(l).get(1), text.length); assert.equal(hurried([{ id: 1, start: 0, end: 5, text }]).size, 0)
})
