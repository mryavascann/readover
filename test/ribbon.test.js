import test from 'node:test'
import assert from 'node:assert/strict'
import { peaks, levels, level, LEVELS, strands, eased, look } from '../web/app/ribbon.js'

/** A sound whose loudness is given for every tenth of a second. */
const sound = (tenths, rate = 1000) => { const d = new Float32Array(tenths.length * rate / 10); d.forEach((_, i) => { d[i] = tenths[Math.floor(i / (rate / 10))] * (i % 2 ? -1 : 1) }); return { sampleRate: rate, getChannelData: () => d } }
const line = (buffer, voice) => ({ take: { buffer }, placed: { voice: { buffer, ...voice } } })
const at = (env, t) => env[Math.round(t * LEVELS)]

test('the loudest sample of every hundredth of a second, also below zero', () => { const p = peaks(sound([0, 0.5])); assert.equal(p.length, 20); assert.equal(p[3], 0); assert.equal(p[13], 0.5) })
test('the line is only alive where the page laid the voice, and silent everywhere else', () => {
  const env = levels([line(sound(Array(20).fill(0.4)), { start: 3, end: 4, from: 0.5 }), { take: null, placed: null }], 10)
  assert.equal(at(env, 1), 0); assert.ok(at(env, 3.5) > 0.9); assert.equal(at(env, 4.2), 0); assert.equal(at(env, 9), 0); assert.ok(env.length >= 10 * LEVELS)
})
test('a pause inside the voice stays a pause, and a quiet voice is drawn as high as a loud one', () => {
  const speech = (v) => [...Array(10).fill(v), ...Array(10).fill(0), ...Array(10).fill(v)], of = (v) => levels([line(sound(speech(v)), { start: 0, end: 3, from: 0 })], 3)
  assert.ok(at(of(0.1), 0.5) > 0.9); assert.equal(at(of(0.1), 1.5), 0); assert.ok(Math.abs(at(of(0.1), 0.5) - at(of(0.8), 0.5)) < 0.01)
})
test('a film without a voice has a flat line, and asking before the start or after the end is safe', () => { const env = levels([], 5); assert.ok(env.every((v) => v === 0)); assert.equal(level(env, -3), 0); assert.equal(level(env, 99), 0) })
test('between two values the level moves evenly', () => { const env = levels([line(sound(Array(20).fill(0.4)), { start: 1, end: 3, from: 0 })], 4); assert.ok(level(env, 2) > 0.95); const rise = [0.9, 0.95, 1, 1.05, 1.1].map((t) => level(env, t)); assert.deepEqual(rise, [...rise].sort((a, b) => a - b)) })

test('for the drawing a word comes and goes without a jump, and real silence stays silent', () => {
  const env = new Float32Array(200); env.fill(1, 50, 120); const e = eased(env); for (let i = 1; i < e.length; i++) assert.ok(Math.abs(e[i] - e[i - 1]) < 0.12, `${i}`)
  assert.equal(e[30], 0); assert.equal(e[140], 0); assert.ok(e[85] > 0.99); assert.equal(e.length, env.length)
})
/** Every line that is drawn, as its points. */
const drawn = (from, to, o) => { const lines = [], g = { beginPath: () => lines.push([]), lineTo: (x, y) => lines.at(-1).push([x, y]), stroke() {} }; strands(g, from, to, { y: 50, gap: 8, high: 60, most: 30, wave: 90, thick: 2, rise: () => 0, colour: 'voice', ...o }); return { lines, g } }
test('seven lines in one colour: straight where nothing is said, and moving where something is', () => {
  const still = drawn(0, 400); assert.equal(still.lines.length, 7); assert.equal(still.g.strokeStyle, 'voice'); for (const l of still.lines) assert.ok(l.every(([, y]) => y === l[0][1])); assert.deepEqual(still.lines.map((l) => l[0][1]), [26, 34, 42, 50, 58, 66, 74])
  const loud = drawn(0, 400, { rise: () => 1 }); for (const l of loud.lines) assert.ok(new Set(l.map(([, y]) => Math.round(y))).size > 10); assert.notDeepEqual(loud.lines, drawn(0, 400, { rise: () => 1, phase: 0.3 }).lines)
})
test('one full turn looks like none, so a film that goes round shows no jump in the lines', () => { const a = drawn(0, 200, { rise: () => 1 }).lines.flat(2), b = drawn(0, 200, { rise: () => 1, phase: 1 }).lines.flat(2); assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-3)) })
test('only the stretch that is asked for is drawn, and a straight stretch takes few points', () => { const { lines } = drawn(500, 900); for (const l of lines) { assert.ok(l[0][0] >= 490 && l.at(-1)[0] <= 910); assert.ok(l.length <= 3) } })
test('the large lines stay inside their band, however loud the voice is and wherever they have swung', () => {
  for (const [h, small] of [[56, true], [64, true], [90, false], [109, false], [160, false]]) for (let loud = 0.1; loud <= 1.001; loud += 0.1) for (let phase = 0; phase < 1; phase += 0.09) {
    const o = look(h, small), all = drawn(0, 1200, { ...o, phase, rise: () => loud }).lines.flat().map(([, y]) => y), half = o.thick / 2; assert.ok(Math.min(...all) - half * 0.6 >= 0 && Math.max(...all) + half * 0.6 <= h, `${h} high, ${loud.toFixed(1)} loud: ${Math.min(...all).toFixed(1)} to ${Math.max(...all).toFixed(1)}`)
  }
})
