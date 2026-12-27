import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { findings, tour, step } from '../web/check/findings.js'
import { createStudio } from '../web/app/studio.js'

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
  const was = [line(1, 'none', [[13, 16]]), line(3, 'different', [[33, 37.2]])], t = tour([], was); assert.deepEqual(t, ['3:word', '3:quiet'], 'the longest silence stands for all of them: the rest are in the whole video')
  const now = [was[0], line(3, 'small', [[33, 36.9]])], u = tour(t, now); assert.deepEqual(u, t)
  assert.deepEqual(step(u, '3:word', now), { n: 1, of: 2, open: false, next: '3:quiet' }); assert.deepEqual(step(u, '3:quiet', now), { n: 2, of: 2, open: true, next: null })
})
test('something new is added at the end, and a sentence that is gone takes its stops along', () => {
  const t = tour(['3:word', '1:quiet'], [line(1, 'two-ways', [[13, 16]])]); assert.deepEqual(t, ['1:quiet', '1:word'])
})
test('a line that is being tried again keeps its stop', () => assert.deepEqual(tour(['3:word'], [line(3, 'different', [], { busy: 'trying' })]), ['3:word']))
test('a place that is not on the tour has no number', () => assert.equal(step(['3:word'], '4:word', []), null))

/** The studio with an example in it, without a browser: each sound is loud in its words and falls off between them. */
async function opened(name, tools = {}) {
  const example = JSON.parse(readFileSync(new URL(`../web/example/${name}.json`, import.meta.url), 'utf8')), of = Object.fromEntries(example.lines.flatMap((l) => [l.take, ...(l.again ?? []), l.spread]).map((t) => [t.audio, t.times.recorded]))
  const studio = createStudio({ film: {}, ...tools }); await studio.openExample(example, { blob: {}, sound: async (n) => { const rate = 1000, data = new Float32Array(Math.ceil(of[n].at(-1)[1] * rate)); for (const [from, to] of of[n]) data.fill(0.5, from * rate, to * rate - 40); return { buffer: { getChannelData: () => data, sampleRate: rate, duration: data.length / rate } } } }); return studio
}
test('what the whole film comes to: as it first came, and as it stands now', async () => {
  const studio = await opened('wifi'), { tally } = studio.state; assert.equal(tally.sentences, 3); assert.deepEqual(tally.wrong, [3, 3]); assert.equal(tally.unclear, 0); assert.equal(tally.still[0], tally.still[1])
  await studio.again(1); assert.deepEqual(studio.state.tally.wrong, [3, 2]); await studio.again(2); await studio.again(3); assert.deepEqual(studio.state.tally.wrong, [3, 0])
  const pencil = await opened('pencil'); assert.deepEqual([pencil.state.tally.sentences, pencil.state.tally.wrong, pencil.state.tally.unclear], [4, [1, 1], 0]); await pencil.again(3); assert.deepEqual(pencil.state.tally.wrong, [1, 0])
})
test('a longer silence that turns up later does not add a second stop for silence, and a first one is added', () => { assert.deepEqual(tour(['3:word', '3:quiet'], [line(1, 'none', [[13, 18]]), line(3, 'small', [[33, 36]])]), ['3:word', '3:quiet']); assert.deepEqual(tour(['3:word'], [line(1, 'none', [[13, 18]]), line(3, 'small', [[33, 36]])]), ['3:word', '1:quiet']) })
test('every sentence at once: the recorded tries one after the other, and every silence with room in it', async () => {
  const studio = await opened('wifi'); assert.equal(studio.retry(), 3); assert.equal(studio.room(), 3); await studio.againAll(); assert.deepEqual(studio.state.tally.wrong, [3, 0]); assert.equal(studio.retry(), 0)
  await studio.spreadAll(true); assert.equal(studio.room(), 0); assert.ok(studio.state.lines.every((l) => l.wide)); const [was, now] = studio.state.tally.still; assert.ok(now < was, `${now} after, ${was} before`); await studio.spreadAll(false); assert.ok(studio.state.lines.every((l) => !l.wide)); assert.equal(studio.room(), 3)
  const pencil = await opened('pencil'); pencil.keep(3); assert.equal(pencil.retry(), 0, 'a voice that was kept is not tried again')
  const quiet = pencil.state.lines.filter((l) => l.placed.quiet.length).length; assert.ok(quiet < 4); assert.equal(pencil.room(), 4, 'also the sentence without a long silence: next to the others it would sound rushed'); await pencil.spread(3, true); assert.equal(pencil.room(), 3); await pencil.spreadAll(true); assert.ok(pencil.state.lines.every((l) => l.wide && l.plain && l.pace > 1 && l.pace <= 1.3))
})
test('a new voice is laid as it comes: what was spread was the old one', async () => {
  const tone = { duration: 2, sampleRate: 1000, getChannelData: () => new Float32Array(2000).fill(0.4) }, studio = await opened('pencil', { listen: async (b) => b.map(() => 'A.'), speak: async (t) => ({ bytes: [], buffer: { ...tone }, heard: t }) }); studio.agree()
  await studio.spreadAll(true); assert.ok(studio.state.lines.some((l) => l.wide)); await studio.revoice('default-male'); assert.ok(studio.state.lines.every((l) => l.take.voice === 'default-male' && !l.wide), JSON.stringify(studio.state.lines.map((l) => [l.take.voice, l.wide])))
})
