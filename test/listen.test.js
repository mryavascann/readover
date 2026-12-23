import test from 'node:test'
import assert from 'node:assert/strict'
import { shareOut } from '../web/check/listen.js'
const plan = [{ start: 0.5, end: 3 }, { start: 4.5, end: 9 }, { start: 10.5, end: 12 }]
test('gives each stretch of speech to the line that was playing, whatever the clock offset', () => {
  for (const off of [-0.6, 0, 1.4, 3.2]) {
    const s = [[0.6, 2.9, 'One.'], [4.6, 6.5, 'Two begins'], [6.8, 8.9, 'and ends.'], [10.6, 11.9, 'Three.']].map(([a, b, text]) => ({ start: a + off, end: b + off, text }))
    assert.deepEqual(shareOut(s, plan), ['One.', 'Two begins and ends.', 'Three.'], `offset ${off}`)
  }
})
test('a line nobody transcribed stays null, not empty text', () => assert.deepEqual(shareOut([{ start: 0.6, end: 2.9, text: 'One.' }, { start: 4.6, end: 8.9, text: 'Two.' }], plan), ['One.', 'Two.', null]))
test('no speech at all', () => assert.deepEqual(shareOut([], plan), [null, null, null]))
