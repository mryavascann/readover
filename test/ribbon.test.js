import test from 'node:test'
import assert from 'node:assert/strict'
import { peaks, levels, level, LEVELS, strands } from '../web/app/ribbon.js'

/** A sound whose loudness is given for every tenth of a second. */
const sound = (tenths, rate = 1000) => { const d = new Float32Array(tenths.length * rate / 10); d.forEach((_, i) => { d[i] = tenths[Math.floor(i / (rate / 10))] * (i % 2 ? -1 : 1) }); return { sampleRate: rate, getChannelData: () => d } }
const line = (buffer, parts) => ({ take: { buffer }, placed: { voice: { parts } } })
const at = (env, t) => env[Math.round(t * LEVELS)]

test('the loudest sample of every hundredth of a second, also below zero', () => { const p = peaks(sound([0, 0.5])); assert.equal(p.length, 20); assert.equal(p[3], 0); assert.equal(p[13], 0.5) })
test('the line is only alive where the page laid the voice, and silent everywhere else', () => {
  const env = levels([line(sound(Array(20).fill(0.4)), [{ at: 3, from: 0.5, to: 1.5 }]), { take: null, placed: null }], 10)
  assert.equal(at(env, 1), 0); assert.ok(at(env, 3.5) > 0.9); assert.equal(at(env, 4.2), 0); assert.equal(at(env, 9), 0); assert.ok(env.length >= 10 * LEVELS)
})
test('a pause inside the voice stays a pause, and a quiet voice is drawn as high as a loud one', () => {
  const speech = (v) => [...Array(10).fill(v), ...Array(10).fill(0), ...Array(10).fill(v)], of = (v) => levels([line(sound(speech(v)), [{ at: 0, from: 0, to: 3 }])], 3)
  assert.ok(at(of(0.1), 0.5) > 0.9); assert.equal(at(of(0.1), 1.5), 0); assert.ok(Math.abs(at(of(0.1), 0.5) - at(of(0.8), 0.5)) < 0.01)
})
test('a film without a voice has a flat line, and asking before the start or after the end is safe', () => { const env = levels([], 5); assert.ok(env.every((v) => v === 0)); assert.equal(level(env, -3), 0); assert.equal(level(env, 99), 0) })
test('between two values the level moves evenly', () => { const env = levels([line(sound(Array(20).fill(0.4)), [{ at: 1, from: 0, to: 2 }])], 4); assert.ok(level(env, 2) > 0.95); const rise = [0.9, 0.95, 1, 1.05, 1.1].map((t) => level(env, t)); assert.deepEqual(rise, [...rise].sort((a, b) => a - b)) })

test('the second colour is only ever on a line that lies flat, also while the lines still sink', () => {
  const stops = [], g = { createLinearGradient: () => ({ addColorStop: (at, colour) => stops.push([at, colour]) }), beginPath() {}, lineTo() {}, stroke() {} }, draw = (high) => { stops.length = 0; strands(g, 400, { y: 50, gap: 8, high: 60, most: 30, wave: 90, thick: 2, rise: () => high, hot: () => true, hue: { ink: 'ink', hot: 'hot' } }); return new Set(stops.map(([, c]) => c)) }
  assert.deepEqual([...draw(0)], ['hot']); assert.deepEqual([...draw(0.5)], ['ink'])
})
