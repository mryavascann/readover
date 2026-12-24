import test from 'node:test'
import assert from 'node:assert/strict'
import { findings, tour, step } from '../web/check/findings.js'

const line = (id, verdict, quiet = [], more = {}) => ({ id, start: id * 10, end: id * 10 + 9, take: verdict ? { verdict } : null, placed: verdict ? { quiet: quiet.map(([start, end]) => ({ start, end })) } : null, ...more })
const names = (list) => list.map((f) => `${f.id}${f.kind}`)

test('a different word comes first, then the quiet part of the same sentence, then the quiet parts elsewhere', () => {
  const lines = [line(1, 'none', [[13, 16]]), line(2, 'none', [[25, 27.7]]), line(3, 'different', [[33, 37.2]]), line(4, 'none')]
  assert.deepEqual(names(findings(lines)), ['3word', '3quiet', '1quiet', '2quiet'])
})
test('one sentence is one stop for its quiet parts, and the longest one is shown', () => {
  const [f] = findings([line(1, 'none', [[11, 13], [14, 18], [18.2, 19]])]); assert.equal(f.kind, 'quiet'); assert.deepEqual(f.quiet, { start: 14, end: 18 })
})
test('checks that disagree and checks that did not run are stops too; a small difference is not', () => {
  assert.deepEqual(names(findings([line(1, 'small'), line(2, 'two-ways'), line(3, 'one-check'), line(4, 'unchecked'), line(5, 'none')])), ['2word', '3word', '4word'])
})
test('a line without a voice, or one that is being voiced, has nothing to show', () => assert.deepEqual(findings([line(1, null), line(2, 'different', [[1, 3]], { busy: 'trying' })]), []))
test('a voice someone kept is settled', () => assert.deepEqual(names(findings([line(1, 'different', [], { kept: true })])), []))

test('the count stays the same while things are put right', () => {
  const was = [line(1, 'none', [[13, 16]]), line(3, 'different', [[33, 37.2]])], t = tour([], was); assert.deepEqual(t, ['3:word', '3:quiet', '1:quiet'])
  const now = [was[0], line(3, 'small', [[33, 36.9]])], u = tour(t, now); assert.deepEqual(u, t)
  assert.deepEqual(step(u, '3:word', now), { n: 1, of: 3, open: false, next: '3:quiet' }); assert.deepEqual(step(u, '3:quiet', now), { n: 2, of: 3, open: true, next: '1:quiet' }); assert.deepEqual(step(u, '1:quiet', now), { n: 3, of: 3, open: true, next: null })
})
test('something new is added at the end, and a sentence that is gone takes its stops along', () => {
  const t = tour(['3:word', '1:quiet'], [line(1, 'two-ways', [[13, 16]])]); assert.deepEqual(t, ['1:quiet', '1:word'])
})
test('a line that is being tried again keeps its stop', () => assert.deepEqual(tour(['3:word'], [line(3, 'different', [], { busy: 'trying' })]), ['3:word']))
test('a place that is not on the tour has no number', () => assert.equal(step(['3:word'], '4:word', []), null))
