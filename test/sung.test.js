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

const line = (id, take, parts) => ({ id, take, placed: { voice: { parts } } }), one = { n: 1 }
test('a voice on its way from one piece to three: every sound of it is there once, and starts and ends where the page laid it', () => {
  const was = [line(1, one, [{ at: 10, from: 0, to: 4 }])], now = [line(1, one, [{ at: 10, from: 0, to: 1 }, { at: 12, from: 1, to: 3 }, { at: 15.5, from: 3, to: 4 }])], parts = (k) => between(was, now, k)[0].placed.voice.parts
  assert.deepEqual(parts(0).map((p) => p.at), [10, 11, 13]); assert.deepEqual(parts(1), now[0].placed.voice.parts); assert.deepEqual(parts(0.5).map((p) => p.at), [10, 11.5, 14.25]); for (const k of [0, 0.3, 0.9]) assert.equal(parts(k).reduce((n, p) => n + p.to - p.from, 0), 4)
  assert.deepEqual(between(now, was, 0)[0].placed.voice.parts.map((p) => p.at), [10, 12, 15.5], 'and back')
})
test('another voice, or one that is new, does not slide: it stands where it is', () => { const now = [line(1, { n: 2 }, [{ at: 3, from: 0, to: 1 }]), line(2, one, [{ at: 9, from: 0, to: 1 }]), { id: 3, take: null, placed: null }]; assert.deepEqual(between([line(1, one, [{ at: 1, from: 0, to: 1 }])], now, 0.2), now) })
