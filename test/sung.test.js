import test from 'node:test'
import assert from 'node:assert/strict'
import { pieces, markOf } from '../web/app/sung.js'
import { between } from '../web/app/ribbon.js'

const at = (text, word, n = 0) => { let i = -1; for (let k = 0; k <= n; k++) i = text.indexOf(word, i + 1); return { start: i, end: i + word.length } }
const shown = (list) => list.map((p) => `${p.text}/${p.word}/${p.mark}`)

test('a row falls apart into its words, numbered as they stand between spaces, and nothing of it is lost', () => {
  for (const text of ['People now write.', '  two  spaces ', 'one', '', 'line\nbreak here']) { const all = pieces(text); assert.equal(all.map((p) => p.text).join(''), text); assert.deepEqual([...new Set(all.filter((p) => p.word >= 0).map((p) => p.word))], text.split(/\s+/).filter(Boolean).map((_, i) => i)) }
})
test('a mark may cover a part of a word, or several words with the space between them', () => {
  const a = 'Gibel, now write.'; assert.deepEqual(shown(pieces(a, [at(a, 'Gibel')])), ['Gibel/0/0', ',/0/-1', ' /-1/-1', 'now/1/-1', ' /-1/-1', 'write./2/-1'])
  const b = 'with eight hundred two one.'; assert.deepEqual(shown(pieces(b, [at(b, 'eight hundred two')])).slice(2, 7), ['eight/1/0', ' /-1/0', 'hundred/2/0', ' /-1/0', 'two/3/0'])
})
test('a word that is missing keeps its place, also at the start and at the end, and belongs to the word that follows it', () => {
  const a = 'We signed the on Monday.', gap = 'We signed the'.length, all = pieces(a, [{ start: gap, end: gap, kind: 'lost' }]); assert.deepEqual(all.filter((p) => p.mark === 0).map((p) => p.text), ['']); assert.equal(all.map((p) => p.text).join(''), a); assert.equal(markOf(all).get(3), 0, 'when “on” is heard, the word before it should have been')
  assert.equal(markOf(pieces('signed the lease.', [{ start: 0, end: 0, kind: 'lost' }])).get(0), 0); assert.equal(markOf(pieces('We signed the', [{ start: 13, end: 13, kind: 'lost' }])).get(2), 0)
})
test('marks that lie over each other or come in the wrong order are never shown twice', () => { const a = 'one two three', all = pieces(a, [at(a, 'two three'), at(a, 'one'), at(a, 'three')]); assert.equal(all.map((p) => p.text).join(''), a); assert.deepEqual([...markOf(all)], [[0, 1], [1, 0], [2, 0]]) })

const line = (id, take, start, end) => ({ id, take, placed: { voice: { start, end, from: 0 } } }), one = { n: 1 }
test('a voice that was made slower grows from its old length to its new one, and back', () => {
  const was = [line(1, one, 10, 14)], now = [line(1, one, 10, 15.2)], at = (k, a = was, b = now) => between(a, b, k)[0].placed.voice
  assert.deepEqual(at(1), now[0].placed.voice); assert.equal(at(0).end, 14); assert.ok(Math.abs(at(0.5).end - 14.6) < 1e-9); assert.equal(at(0, now, was).end, 15.2)
  for (const k of [0, 0.3, 0.9]) assert.ok(Math.abs((at(k).end - at(k).start) * at(k).speed - 5.2) < 1e-9, 'all of the sound is there at every moment')
})
test('another voice, or one that is new, does not grow: it stands where it is', () => { const now = [line(1, { n: 2 }, 3, 4), line(2, one, 9, 10), { id: 3, take: null, placed: null }]; assert.deepEqual(between([line(1, one, 1, 2)], now, 0.2), now) })

test('a calmer reading grows out of the voice it was made for, and shrinks back into it', () => {
  const calm = { ...line(1, { n: 2 }, 10, 16), plain: { take: one } }, first = line(1, one, 10, 14), half = between([first], [calm], 0.5)[0].placed.voice; assert.ok(Math.abs(half.end - 15) < 1e-9); assert.ok(Math.abs((half.end - half.start) * half.speed - 6) < 1e-9); assert.equal(between([calm], [first], 0)[0].placed.voice.end, 16)
})
