/** Where the voice sits against the signing: when it is quiet while someone is still signing and when it runs late. */
export const QUIET = 2      // seconds of silence, while the signing goes on, before it is worth showing
export const GAP = 0.15            // breath between two lines
const round = (x) => Math.round(x * 1000) / 1000

/** The parts of [from, to] that fall inside `spans`. */
const inside = (from, to, spans) => spans.map((s) => ({ start: Math.max(from, s.start), end: Math.min(to, s.end) })).filter((s) => s.end > s.start)

/**
 * @param {{start:number,end:number,text:string}[]} lines signed lines, in order
 * @param {({from:number,to:number,pauses?:{start:number,end:number}[]}|null)[]} sounds per line: where its words start and end in its own sound, and the silent stretches inside; null when the line has no voice
 * @param {{start:number,end:number}[]} [signing] when hands were moving; the lines themselves when unknown
 */
export function layOut(lines, sounds, signing = lines) {
  let free = 0
  const placed = lines.map((line, i) => {
    const s = sounds[i]; if (!s) return { ...line, voice: null, quiet: [], still: 0, late: 0 }
    const start = Math.max(line.start, free, s.from), end = start + s.to - s.from; free = end + GAP // never before the silence that the sound itself opens with
    return { ...line, voice: { start: round(start), end: round(end), from: s.from }, late: round(start - line.start) }
  })
  const spoken = placed.flatMap((p, i) => (p.voice ? sounding(p.voice, sounds[i]) : []))
  return placed.map((p) => { if (!p.voice) return p; const all = silences(p, spoken, signing); return { ...p, quiet: all.filter((g) => g.end - g.start >= QUIET), still: round(Math.max(0, ...all.map((g) => g.end - g.start))) } })
}
/** One placed voice without the silent stretches inside it. */
function sounding({ start }, { from, to, pauses = [] }) {
  const out = []; let last = from
  for (const p of [...pauses.filter((p) => p.end > from && p.start < to), { start: to, end: to }]) { if (p.start > last) out.push({ start: start + last - from, end: start + p.start - from }); last = Math.max(last, p.end) }
  return out
}
/** Every silence in one line while the signing goes on, the short ones too. */
function silences(line, spoken, signing) {
  const out = []; let at = line.start
  for (const s of [...spoken.filter((s) => s.end > line.start && s.start < line.end), { start: line.end, end: line.end }]) {
    for (const g of inside(at, Math.min(s.start, line.end), signing)) out.push({ start: round(g.start), end: round(g.end) })
    at = Math.max(at, s.end)
  }
  return out
}
/** The sum of the lengths as they are shown, so a visitor who adds them up gets the same number. */
export const totalQuiet = (placed) => round(placed.flatMap((p) => p.quiet).reduce((n, q) => n + Number((q.end - q.start).toFixed(1)), 0))

/** Silent stretches inside a voiced line. */
export function pausesIn(samples, rate, { shortest = 0.09, step = 0.01, below = 0.04 } = {}) { // `below`: this share of a loud word still counts as silence
  const n = Math.floor(rate * step), level = []
  for (let i = 0; i + n <= samples.length; i += n) { let sum = 0; for (let k = i; k < i + n; k++) sum += samples[k] ** 2; level.push(Math.sqrt(sum / n)) }
  const loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.95)] ?? 0, limit = Math.max(loud * below, 1e-4), out = []
  let from = -1, spoke = false
  level.forEach((v, i) => {
    if (v > limit) { if (spoke && from >= 0 && (i - from) * step >= shortest) out.push({ start: round(from * step), end: round(i * step) }); spoke = true; from = -1 } else if (from < 0) from = i
  })
  return out
}
/** Where the words start and end inside a voiced file; the silence a voice adds around them is not speech. */
export function audible(samples, rate, { pad = 0.05, step = 0.01 } = {}) {
  const n = Math.floor(rate * step), level = []; for (let i = 0; i + n <= samples.length; i += n) { let sum = 0; for (let k = i; k < i + n; k++) sum += samples[k] ** 2; level.push(Math.sqrt(sum / n)) }
  const loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.95)] ?? 0, limit = Math.max(loud * 0.04, 1e-4), first = level.findIndex((v) => v > limit), last = level.findLastIndex((v) => v > limit), whole = samples.length / rate
  return first < 0 ? { from: 0, to: whole } : { from: round(Math.max(0, first * step - pad)), to: round(Math.min(whole, (last + 1) * step + pad)) }
}
