/** When each written word is heard, worked out from the sound itself: where it falls silent, where it is weak between two words, and how long such a word takes to say. */
import { pausesIn, audible } from './timing.js'

const STEP = 0.01, round = (x) => Math.round(x * 100) / 100
const vowels = (w) => (w.replace(/(?:[^aeiouy]|^)e$|(?<=[^aeiouytd])ed$|(?<=[^aeiouyszx])es$/, (m) => m.replace('e', '')).match(/[aeiouy]+/g) ?? []).length || 1
/** How long a word takes to say, in seconds, in a voice of ordinary speed. Only what it is worth next to the others counts: the whole is fitted to the sound. */
export function worth(word) {
  const w = word.toLowerCase().normalize('NFD').replace(/[^a-z0-9.]/g, '').replace(/\.+$/, ''); if (!w) return 0.05
  const figures = w.match(/\d/g)?.length ?? 0, letters = w.replace(/[^a-z]/g, ''); if (figures) return 0.24 * figures + (w.includes('.') ? 0.2 : 0) + (letters ? 0.18 * Math.max(1, letters.length < 4 && !/[aeiou]/.test(letters) ? letters.length : vowels(letters)) : 0)
  return 0.045 + 0.1 * vowels(letters) + 0.028 * letters.length
}

/**
 * @param {string} text the words that were written down for this sound
 * @param {Float32Array} samples one channel
 * @returns {{start:number,end:number}[]} one for every word of `text`, as split at its spaces; no word lies over a silence that stands between two words
 */
export function whenSaid(text, samples, rate, tune = {}) {
  const { dip = 1.6, still = 2.2, comma = 1.2, torn = 24, loose = 0.32 } = tune
  const words = text.split(/\s+/).filter(Boolean); if (!words.length || !samples.length) return []
  const { from, to } = audible(samples, rate, { pad: 0 }), pauses = pausesIn(samples, rate, { shortest: 0.05 }).filter((p) => p.start > from && p.end < to), size = Math.floor(rate * STEP)
  // Time without the silences. `at[v]`: the real second of its v-th step; `gap[v]`: how long it was silent just before that step.
  const at = [], gap = [], level = []; let p = 0, silent = 0
  for (let i = Math.round(from / STEP); i * STEP < to - 1e-6; i++) {
    const t = i * STEP; while (p < pauses.length && t >= pauses[p].end - 1e-6) p++
    if (p < pauses.length && t >= pauses[p].start - 1e-6) { silent += STEP; continue }
    let sum = 0; const a = Math.floor(t * rate); for (let k = a; k < a + size && k < samples.length; k++) sum += samples[k] ** 2
    at.push(t); gap.push(silent); level.push(Math.sqrt(sum / size)); silent = 0
  }
  const n = at.length; if (n < words.length) return []
  const soft = level.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) { s += level[k]; c++ } return s / c }), loud = [...soft].sort((a, b) => a - b)[Math.floor(n * 0.8)] || 1
  const near = soft.map((v, i) => { let top = 0; for (let k = Math.max(0, i - 12); k <= Math.min(n - 1, i + 12); k++) top = Math.max(top, soft[k]); return Math.min(1, v / Math.max(top, loud * 0.3)) }) // 0 where the sound is weak next to what surrounds it
  const raw = words.map(worth), scale = (n * STEP) / raw.reduce((a, b) => a + b, 0), want = raw.map((w) => (w * scale) / STEP)
  const tear = [0]; for (let v = 0; v < n; v++) tear.push(tear[v] + (gap[v] > 0.12 ? torn * (gap[v] - 0.1) : 0)) // what it costs to have the silences before the steps 0..v inside a word
  const border = (v, i) => (gap[v] ? -still * Math.min(1, gap[v] / 0.25) : dip * near[v]) + (/[.,;:!?]["”)]?$/.test(words[i - 1]) ? (gap[v] > 0.1 ? -comma : comma) : 0)
  const M = words.length, best = Array.from({ length: M + 1 }, () => new Float64Array(n + 1).fill(Infinity)), back = Array.from({ length: M + 1 }, () => new Int32Array(n + 1)); best[0][0] = 0
  for (let i = 0; i < M; i++) {
    const most = Math.ceil(want[i] * 3 + 12), spread = loose * want[i] + 4
    for (let a = i; a < n; a++) {
      const so = best[i][a]; if (so === Infinity) continue
      for (let b = Math.min(n, a + 3); b <= Math.min(n - (M - i - 1), a + most); b++) {
        if (i === M - 1 && b !== n) continue
        const cost = so + ((b - a - want[i]) / spread) ** 2 + tear[b] - tear[a + 1] + (b < n ? border(b, i + 1) : 0)
        if (cost < best[i + 1][b]) { best[i + 1][b] = cost; back[i + 1][b] = a }
      }
    }
  }
  if (best[M][n] === Infinity) return []
  const cuts = [n]; for (let i = M; i > 0; i--) cuts.unshift(back[i][cuts[0]])
  return words.map((_, i) => ({ start: round(at[cuts[i]]), end: round(at[cuts[i + 1] - 1] + STEP) }))
}
