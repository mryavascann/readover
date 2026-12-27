import { pausesIn } from './timing.js'
import { REST } from './rests.js'
/** A calmer voice: the same words at the same pitch, said more slowly. Nothing is cut and no silence is put between the words; short pieces of the sound are said again, mostly inside held vowels and pauses, and hardly where a sound starts. */
export const MOST = 1.3 // beyond this a slowed voice begins to drag
const LEAST = 1.05, STEP = 0.01
/** The rests of a voice as an ear finds them: a breath counts as silence, and closed lips do not. */
export const restsIn = (x, rate) => pausesIn(x, rate, { shortest: 0.18, below: 0.1 })

/** How many times as long a voice of `seconds` may take in `room` seconds of signing. 1 when there is nothing to gain. */
export function stretchFor(seconds, room, most = MOST) { const times = Math.floor(Math.min(most, seconds > 0 ? room / seconds : 1) * 100 + 1e-6) / 100; return times >= LEAST ? times : 1 }

/** How much of the stretching each step of 10 ms can take: 1 for a held sound or a pause, near 0 where a sound starts. */
function holds(x, rate, size) {
  const far = Math.max(1, Math.round(rate / 24000)), n = Math.floor(x.length / size), level = new Float32Array(n), hiss = new Float32Array(n)
  for (let k = 0; k < n; k++) { let e = 0, h = 0; for (let i = k * size; i < (k + 1) * size; i++) { e += x[i] ** 2; h += (x[i] - (x[i - far] ?? 0)) ** 2 } level[k] = Math.sqrt(e / size); hiss[k] = Math.sqrt(h / size) }
  const loud = [...level].sort((a, b) => a - b)[Math.floor(n * 0.95)] || 1e-6
  const own = level.map((v, k) => { const rise = (Math.max(v, level[k + 1] ?? 0) - Math.min(level[k - 1] ?? 0, level[k - 2] ?? 0)) / loud; return Math.max(0.05, Math.min(1, 1.1 - 3 * Math.max(0, rise - 0.08))) * (hiss[k] / (v + loud * 0.02) > 0.9 ? 0.45 : 1) })
  return own.map((v, k) => (own[Math.max(0, k - 1)] + 2 * v + own[Math.min(n - 1, k + 1)]) / 4)
}

/**
 * @param {Float32Array} x one channel · @param {number} times how many times as long it gets
 * @returns {{ samples: Float32Array, at: (seconds: number) => number }} `at`: where a moment of the first sound is in the new one
 */
export function slower(x, rate, times) {
  const size = Math.round(rate * STEP), own = holds(x, rate, size), n = own.length; if (n < 5) return { samples: x, at: (s) => s }
  // Every step gets its own share, never more than 0.7 of itself, so that all of them together come to `times`.
  const share = (w, by) => Math.min(0.7, w * by), map = new Float64Array(n + 1)
  const plan = (weight) => { let low = 0, high = 20; for (let i = 0; i < 40; i++) { const by = (low + high) / 2; if (weight.reduce((s, w) => s + share(w, by), 0) < n * (times - 1)) low = by; else high = by } weight.forEach((w, k) => { map[k + 1] = map[k] + size * (1 + share(w, low)) }) }
  // A rest takes less than the words around it, and as little as it needs to stay a rest.
  const rests = restsIn(x, rate).map((r) => [Math.round(r.start / STEP), Math.round(r.end / STEP)]), room = (REST - 0.02) * rate
  for (let part = 0.7; ; part -= 0.1) { const less = Math.max(0, part); plan(own.map((w, k) => (rests.some(([a, b]) => k >= a && k < b) ? w * less : w))); if (less < 0.05 || rests.every(([a, b]) => map[b] - map[a] <= room)) break }
  // Overlapping pieces of 30 ms. Each one goes on where the last one ended as long as it can; when it has run too far ahead it steps back to where the wave looks the same.
  const out = new Float32Array(Math.ceil(map[n] + x.length - n * size)), half = Math.round(rate * 0.015), long = 2 * half, window = Float32Array.from({ length: long }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / long))
  const pad = 2 * long, y = new Float32Array(x.length + 2 * pad); y.set(x, pad) // silence on both sides, so that no piece reaches past the sound
  const alike = (a, b, skip) => { let dot = 0, p = 1e-9, q = 1e-9; for (let i = 0; i < long; i += skip) { const u = y[pad + a + i], v = y[pad + b + i]; dot += u * v; p += u * u; q += v * v } return dot / Math.sqrt(p * q) }
  const closest = (goal, middle, reach, jump, skip) => { let best = -Infinity, found = middle; for (let c = middle - reach; c <= middle + reach; c += jump) { const s = alike(goal, c, skip); if (s > best) { best = s; found = c } } return found }
  const reach = Math.round(rate * 0.0125), jump = Math.max(1, Math.round(rate / 6000)), skip = Math.max(1, Math.round(rate / 12000)); let k = 0, last = null
  for (let o = -half; o < out.length; o += half) {
    const middle = Math.max(0, o + half); while (k < n - 1 && map[k + 1] <= middle) k++
    const wanted = Math.round((k + (middle - map[k]) / (map[k + 1] - map[k])) * size) - half, on = last === null ? wanted : last + half
    last = Math.abs(wanted - on) < rate * 0.004 ? on : closest(on, closest(on, wanted, reach, jump, skip), jump - 1, 1, Math.max(1, skip >> 1))
    for (let i = Math.max(0, -o); i < long && o + i < out.length; i++) out[o + i] += y[pad + last + i] * window[i]
  }
  return { samples: out, at: (s) => { const p = (s * rate) / size, i = Math.max(0, Math.min(n - 1, Math.floor(p))); return (map[i] + (p - i) * (map[i + 1] - map[i])) / rate } }
}
