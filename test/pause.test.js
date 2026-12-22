import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pauseDetector, motion } from '../web/live/pause.js'
const run = (values, options) => { const d = pauseDetector(options), out = []; values.forEach((v, i) => { const x = d.frame(v, i / 10); if (x) out.push([x, i / 10]) }); return out }
const n = (v, k) => Array(k).fill(v)

test('says moving once and still once', () => assert.deepEqual(run([...n(0, 20), ...n(5, 30), ...n(0, 30)]).map((x) => x[0]), ['moving', 'still']))
test('one jumpy frame or a half-second hold is neither', () => {
  assert.deepEqual(run([...n(0, 20), 40, ...n(0, 20)]), [])
  assert.deepEqual(run([...n(0, 10), ...n(5, 20), ...n(0, 5), ...n(5, 20)]).map((x) => x[0]), ['moving'])
})
test('a noisy camera sets its own limit', () => {
  const g = (k, t) => Array.from({ length: k }, (_, i) => t + ((i * 7) % 5) / 10)
  assert.deepEqual(run([...g(40, 2), ...g(40, 9), ...g(40, 2)]).map((x) => x[0]), ['moving', 'still'])
})
test('a very long stretch is closed even without a pause', () => assert.deepEqual(run([...n(0, 10), ...n(6, 400)], { longest: 25 }).map((x) => x[0]).slice(0, 3), ['moving', 'still', 'moving']))
test('real signers: finds the rest between every two sentences', () => {
  const samples = JSON.parse(readFileSync(new URL('./motion-samples.json', import.meta.url))); let gaps = 0
  for (const [name, { e, ara }] of Object.entries(samples)) {
    const stops = run(e).filter((x) => x[0] === 'still').map((x) => x[1]); gaps += ara.length
    assert.deepEqual(ara.filter(([from, to]) => !stops.some((t) => t > from + 2 && t < to + 1.45)), [], name)
  }
  assert.ok(gaps >= 20, `only ${gaps} gaps in the samples`)
})
test('motion is the share of changed pixels', () => {
  const a = new Uint8ClampedArray(400), b = new Uint8ClampedArray(400); for (let i = 0; i < 40; i++) b[i] = 200
  assert.equal(motion(a, b, 1), 10); assert.equal(motion(a, a, 1), 0)
})
