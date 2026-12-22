import { test } from 'node:test'
import assert from 'node:assert/strict'
import { motionMap, signerBox, outputSize } from '../web/check/framing.js'

const W = 160, H = 90
/** A motion map with energy inside one rectangle and a few stray pixels elsewhere. */
function map(x0, y0, x1, y1, stray = 0) {
  const m = new Uint32Array(W * H)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = 40
  for (let i = 0; i < stray; i++) m[(i * 7919) % (W * H)] += 2
  return m
}
test('frames a small signer with room for the head and elbows', () => {
  const b = signerBox(map(65, 15, 95, 70, 60), W, H)
  assert.ok(b.x < 65 / W && b.x > 0.2, `left ${b.x}`); assert.ok(b.x + b.w > 95 / W && b.x + b.w < 0.8); assert.ok(b.y < 15 / H - 0.05); assert.ok(b.y + b.h >= 70 / H)
})
test('a signer who fills the picture keeps the whole picture', () => {
  assert.deepEqual(signerBox(map(5, 4, 155, 88), W, H), { x: 0, y: 0, w: 1, h: 1 })
})
test('the box is never absurdly thin or tiny', () => {
  const b = signerBox(map(78, 40, 82, 50), W, H); assert.ok(b.w * W >= 30); assert.ok(b.h * H >= 40)
})
test('no motion keeps the whole picture', () => { assert.deepEqual(signerBox(new Uint32Array(W * H), W, H), { x: 0, y: 0, w: 1, h: 1 }) })
test('the box stays inside the picture', () => {
  const b = signerBox(map(120, 0, 160, 90), W, H); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1.0001 && b.y + b.h <= 1.0001)
})
test('motion map counts how often each pixel changed', () => {
  const a = Uint8Array.from([0, 0, 0, 0]), b = Uint8Array.from([50, 0, 5, 200]); const m = motionMap(4)
  m.add(a, b); m.add(b, a); assert.deepEqual([...m.counts], [2, 0, 0, 2])
})
test('small pictures are enlarged to 720 lines, large ones reduced, sides stay even', () => {
  assert.deepEqual(outputSize({ x: 0.25, y: 0, w: 0.5, h: 1 }, 854, 480), { width: 640, height: 720 })
  assert.deepEqual(outputSize({ x: 0, y: 0, w: 1, h: 1 }, 1920, 1080), { width: 1280, height: 720 })
  const p = outputSize({ x: 0, y: 0, w: 1, h: 1 }, 1080, 1920); assert.equal(p.height, 720); assert.equal(p.width % 2, 0)
  assert.ok(outputSize({ x: 0, y: 0.3, w: 1, h: 0.4 }, 1920, 1080).width <= 1280)
})
