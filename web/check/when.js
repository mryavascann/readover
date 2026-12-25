/**
 * When each written word is heard, worked out from the sound itself. The letters say what kinds of sound a word is made of: open vowels, hissing s and sh, the short stop of a p or t,
 * a soft m or l. The sound says where such stretches are, and where it falls silent. The words are laid along it so that the two agree best.
 */
import { pausesIn, audible } from './timing.js'
import { inWords } from './ways.js'

const STEP = 0.01, round = (x) => Math.round(x * 100) / 100
/** Kinds of sound: how long one usually lasts, in steps of 10 ms, and how loud and how hissing it is, from 0 to 1. */
const KINDS = { V: [9, 0.85, 0.1], W: [13, 0.9, 0.08], N: [6, 0.6, 0.08], S: [10, 0.45, 0.85], F: [6, 0.3, 0.4], T: [6, 0.15, 0.3], D: [5, 0.35, 0.12] }
const RULES = [[/^(?:tion|sion|cian)/, 'SVN'], [/^(?:tch|sch|sh|ch)/, 'S'], [/^ph/, 'F'], [/^th/, 'F'], [/^ck/, 'T'], [/^ng/, 'N'], [/^wh/, 'N'], [/^(?:kn|wr|gn)/, 'N'], [/^igh/, 'W'], [/^gh/, ''], [/^qu/, 'TN'], [/^x/, 'TS'], [/^c(?=[eiy])/, 'S'], [/^g(?=[eiy])/, 'D'], [/^(?:ee|ea|oo|ou|ow|ai|ay|oa|oi|oy|au|aw|ie|ei|ey|ue|ew|ar|er|ir|or|ur)/, 'W'], [/^([a-z])\1/, null], [/^[aeiou]/, 'V'], [/^y(?=[aeiou])/, 'N'], [/^y/, 'V'], [/^[sz]/, 'S'], [/^j/, 'D'], [/^[fh]/, 'F'], [/^v/, 'D'], [/^[ptkcq]/, 'T'], [/^[bdg]/, 'D'], [/^[mnlrw]/, 'N']]
const NAMES = { a: 'ay', b: 'bee', c: 'see', d: 'dee', e: 'ee', f: 'ef', g: 'jee', h: 'aych', i: 'ie', j: 'jay', k: 'kay', l: 'el', m: 'em', n: 'en', o: 'oh', p: 'pee', q: 'kew', r: 'ar', s: 'es', t: 'tee', u: 'yoo', v: 'vee', w: 'dubelyoo', x: 'eks', y: 'wie', z: 'zee' }
/** The kinds of sound in one written word. */
export function soundsOf(word) {
  let w = word.toLowerCase().normalize('NFD').replace(/[^a-z0-9.]/g, '').replace(/\.+$/, '')
  if (/\d/.test(w)) w = w.replace(/\d+/g, (d) => (d.length < 4 ? inWords(Number(d)).replace(/[^a-z]/g, '') : [...d].map((c) => inWords(Number(c))).join(''))).replace(/\./g, 'point')
  else if (/^[a-z]$/.test(w) && w !== 'a' && w !== 'i') w = NAMES[w]; else if (w && !/[aeiouy]/.test(w)) w = [...w.replace(/\./g, '')].map((c) => NAMES[c]).join('')
  w = w.replace(/\./g, '').replace(/([aeiouy].*[^aeiouy])e$/, '$1').replace(/([^aeiouytd])ed$/, '$1d').replace(/([^aeiouyszx])es$/, (m, c, i) => (i > 1 ? `${c}s` : m)); let out = ''
  while (w) { const [rule, kinds] = RULES.find(([r]) => r.test(w)) ?? [/^./, '']; if (kinds === null) { w = w.slice(1); continue } out += kinds; w = w.slice(w.match(rule)[0].length) }
  return out || 'V'
}

/** Loudness and hiss for every step of 10 ms. */
function look(samples, rate) {
  const size = Math.floor(rate * STEP), n = Math.floor(samples.length / size), loud = new Float32Array(n), hiss = new Float32Array(n), far = Math.max(1, Math.round(rate / 11000)) // the difference between samples this far apart is large only for high sounds
  for (let i = 0; i < n; i++) { let e = 0, h = 0; for (let k = i * size; k < (i + 1) * size; k++) { const v = samples[k], d = v - (samples[k - far] ?? 0); e += v * v; h += d * d } loud[i] = Math.sqrt(e / size); hiss[i] = e > 0 ? Math.min(1, h / (e * 2.4)) : 0 }
  return { loud, hiss }
}

/**
 * @param {string} text the words that were written down for this sound
 * @param {Float32Array} samples one channel
 * @returns {{start:number,end:number}[]} one for every word of `text`, as split at its spaces
 */
export function whenSaid(text, samples, rate, tune = {}) {
  const { fit = 0.7, last = 1.2, stretch = 0.43, still = 3, torn = 47, comma = 4.4, edge = 0.4 } = tune
  const words = text.split(/\s+/).filter(Boolean); if (!words.length || !samples.length) return []
  const { from, to } = audible(samples, rate, { pad: 0 }), pauses = pausesIn(samples, rate, { shortest: 0.08 }).filter((p) => p.start > from && p.end < to), { loud, hiss } = look(samples, rate)
  // Time without the silences. `at[v]`: the real step of its v-th one; `gap[v]`: how long it was silent just before that.
  const at = [], gap = []; let p = 0, silent = 0
  for (let i = Math.round(from / STEP); i < Math.min(loud.length, Math.round(to / STEP)); i++) { const t = i * STEP; while (p < pauses.length && t >= pauses[p].end - 1e-6) p++; if (p < pauses.length && t >= pauses[p].start - 1e-6) { silent += STEP; continue } at.push(i); gap.push(silent); silent = 0 }
  const n = at.length, sounds = words.flatMap((w, i) => [...soundsOf(w)].map((k, j) => ({ k, word: i, first: !j }))), M = sounds.length; if (n < M) return []
  const top = [...at.map((i) => loud[i])].sort((a, b) => a - b)[Math.floor(n * 0.9)] || 1, db = at.map((i) => Math.max(0, Math.min(1, 1 + Math.log10(Math.max(loud[i] / top, 1e-4)) / 1.7))), hs = at.map((i) => hiss[i])
  const cost = Object.fromEntries(Object.entries(KINDS).map(([k, [, l, h]]) => { const sum = new Float64Array(n + 1); for (let v = 0; v < n; v++) sum[v + 1] = sum[v] + fit * (Math.min(1, ((db[v] - l) / 0.35) ** 2) + Math.min(1.6, ((hs[v] - h) / 0.35) ** 2)) * 0.5; return [k, sum] }))
  const scale = n / sounds.reduce((s, x) => s + KINDS[x.k][0], 0), tear = [0]; for (let v = 0; v < n; v++) tear.push(tear[v] + (gap[v] > 0.13 ? torn * (gap[v] - 0.1) : 0))
  const border = (v, i) => { const mark = /[.,;:!?]["”)]?$/.test(words[i - 1]); return (gap[v] > 0.1 ? -still * Math.min(1, gap[v] / 0.25) - (mark ? comma : 0) : mark ? comma : 0) + edge * (db[v] + db[v - 1]) * 0.5 }
  let before = new Float64Array(n + 1).fill(Infinity); before[0] = 0; const back = []
  sounds.forEach(({ k }, i) => {
    const now = new Float64Array(n + 1).fill(Infinity), from_ = new Int32Array(n + 1), want = KINDS[k][0] * scale, most = Math.ceil(want * 3 + 6), sum = cost[k], next = sounds[i + 1]
    for (let a = i; a < n; a++) { const so = before[a]; if (so === Infinity) continue
      for (let b = a + 1; b <= Math.min(n - (M - i - 1), a + most); b++) { if (!next && b !== n) continue; const d = Math.log((b - a) / want) / stretch, c = so + sum[b] - sum[a] + last * d * d * 0.5 + tear[b] - tear[a + 1] + (next?.first ? border(b, next.word) : 0) + (next && !next.first && gap[b] > 0.13 ? torn * (gap[b] - 0.1) : 0); if (c < now[b]) { now[b] = c; from_[b] = a } } }
    back.push(from_); before = now
  })
  if (before[n] === Infinity) return []
  const cuts = [n]; for (let i = M - 1; i >= 0; i--) cuts.unshift(back[i][cuts[0]])
  return words.map((_, w) => { const a = cuts[sounds.findIndex((s) => s.word === w)], b = cuts[sounds.findLastIndex((s) => s.word === w) + 1]; return { start: round(at[a] * STEP), end: round((at[b - 1] + 1) * STEP) } })
}

/** Times that were taken for `raw`, for the same letters with other spaces between them: "802. 11n" is shown as "802.11n". Null when the letters are not the same. */
export function regroup(raw, times, text) {
  const pieces = raw.split(/\s+/).filter(Boolean), out = []; let i = 0
  for (const w of text.split(/\s+/).filter(Boolean)) { let got = '', start = null, end = null; while (got.length < w.length && i < pieces.length) { got += pieces[i]; start ??= times[i]?.[0]; end = times[i]?.[1]; i++ } if (got !== w || start == null) return null; out.push({ start, end }) }
  return i === pieces.length ? out : null
}
/**
 * The word that is heard at one moment of the film. In a silence it is none, also in one that lies inside what was timed as a word.
 * @param {{parts:{at:number,from:number,to:number}[],times:{start:number,end:number}[],pauses:{start:number,end:number}[]}} voice the placed voice, the times in its file, and the silences in its file
 * @returns {{on:number,past:number}} `on`: its number, or -1; `past`: how many words were said before this moment
 */
export function sayingAt(t, { parts, times, pauses }) {
  const now = parts.find((p) => t >= p.at && t < p.at + p.to - p.from), last = parts.filter((p) => p.at + p.to - p.from <= t).at(-1), file = now ? now.from + t - now.at : (last?.to ?? -1)
  const quiet = !now || pauses.some((p) => file >= p.start && file < p.end), i = times.findIndex((w) => file >= w.start && file < w.end)
  if (!quiet && i >= 0) return { on: i, past: i }
  const until = pauses.find((p) => file >= p.start && file < p.end)?.start ?? file; return { on: -1, past: times.filter((w) => w.end <= file + 1e-6 || (quiet && w.start < until - 0.02)).length }
}
