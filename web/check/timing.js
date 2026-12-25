import { chosen } from './breaths.js'

/** Where the voice sits against the signing: when it is quiet while someone is still signing and when it runs late. */
export const QUIET = 2      // seconds of silence, while the signing goes on, before it is worth showing
const GAP = 0.15            // breath between two lines
const round = (x) => Math.round(x * 1000) / 1000

/** The parts of [from, to] that fall inside `spans`. */
const inside = (from, to, spans) => spans.map((s) => ({ start: Math.max(from, s.start), end: Math.min(to, s.end) })).filter((s) => s.end > s.start)

/**
 * @param {{start:number,end:number,text:string}[]} lines signed lines, in order
 * @param {{from:number,to:number,wait:number,pauses?:{start:number,end:number}[]}[][]} voices per line: pieces of its audio, each after `wait` seconds of silence, with the silent stretches inside them; null when the line has no voice
 * @param {{start:number,end:number}[]} [signing] when hands were moving; the lines themselves when unknown
 */
export function layOut(lines, voices, signing = lines) {
  let free = 0
  const placed = lines.map((line, i) => {
    const pieces = voices[i]; if (!pieces?.length) return { ...line, voice: null, quiet: [], still: 0, late: 0 }
    const start = Math.max(line.start, free, pieces[0].from); let at = start // room for the silence the file opens with
    const parts = pieces.map((p) => { at += p.wait ?? 0; const part = { at: round(at), from: p.from, to: p.to }; at += p.to - p.from; return part })
    free = at + GAP
    return { ...line, voice: { start: round(start), end: round(at), parts }, late: round(start - line.start) }
  })
  const spoken = placed.flatMap((p, i) => p.voice?.parts.flatMap((v, k) => sounding(v, voices[i][k].pauses ?? [])) ?? [])
  return placed.map((p) => { if (!p.voice) return p; const all = silences(p, spoken, signing); return { ...p, quiet: all.filter((g) => g.end - g.start >= QUIET), still: round(Math.max(0, ...all.map((g) => g.end - g.start))) } })
}
/** One placed piece without the silent stretches inside it. */
function sounding({ at, from, to }, pauses) {
  const out = []; let last = from
  for (const p of [...pauses.filter((p) => p.end > from && p.start < to), { start: to, end: to }]) { if (p.start > last) out.push({ start: at + last - from, end: at + p.start - from }); last = Math.max(last, p.end) }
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

/** Silent stretches inside a voiced line: the only places where a pause can grow without cutting a word. */
export function pausesIn(samples, rate, { shortest = 0.09, step = 0.01 } = {}) {
  const n = Math.floor(rate * step), level = []
  for (let i = 0; i + n <= samples.length; i += n) { let sum = 0; for (let k = i; k < i + n; k++) sum += samples[k] ** 2; level.push(Math.sqrt(sum / n)) }
  const loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.95)] ?? 0, limit = Math.max(loud * 0.04, 1e-4), out = []
  let from = -1, spoke = false
  level.forEach((v, i) => {
    if (v > limit) { if (spoke && from >= 0 && (i - from) * step >= shortest) out.push({ start: round(from * step), end: round(i * step) }); spoke = true; from = -1 } else if (from < 0) from = i
  })
  return out
}
/**
 * Lets one line's voice breathe so it ends nearer to the signing. Longer pauses only; the words keep their speed.
 * @returns pieces for `layOut`, or null when the line has no pause to grow
 */
export function spread(seconds, room, pauses, { longest = 1.5 } = {}) {
  const spare = room - seconds; if (spare <= 0.3 || !pauses.length) return null
  const cuts = pauses.map((p) => (p.start + p.end) / 2), wait = Math.min(longest, spare / cuts.length)
  return [0, ...cuts].map((from, i) => ({ from: round(from), to: round(cuts[i] ?? seconds), wait: i ? round(wait) : 0 }))
}

/** Where the words start and end inside a voiced file; the silence a voice adds around them is not speech. */
export function audible(samples, rate, { pad = 0.05, step = 0.01 } = {}) {
  const n = Math.floor(rate * step), level = []; for (let i = 0; i + n <= samples.length; i += n) { let sum = 0; for (let k = i; k < i + n; k++) sum += samples[k] ** 2; level.push(Math.sqrt(sum / n)) }
  const loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.95)] ?? 0, limit = Math.max(loud * 0.04, 1e-4), first = level.findIndex((v) => v > limit), last = level.findLastIndex((v) => v > limit), whole = samples.length / rate
  return first < 0 ? { from: 0, to: whole } : { from: round(Math.max(0, first * step - pad)), to: round(Math.min(whole, (last + 1) * step + pad)) }
}
/** A voiced line as pieces for `layOut`. `sound`: { from, to, pauses, breaths } inside its file, `breaths` being the places where it can be opened; `room`: seconds of signing it belongs to. */
export function piecesOf(sound, room, wide) {
  const pauses = sound.pauses.filter((p) => p.start > sound.from && p.end < sound.to), whole = [{ from: sound.from, to: sound.to, wait: 0, ...(pauses.length && { pauses }) }]; if (!wide) return whole
  const inner = chosen(sound.breaths ?? pauses.map((p) => ({ at: (p.start + p.end) / 2, worth: p.end - p.start })), sound, room).map((b) => ({ start: b.at - sound.from, end: b.at - sound.from }))
  return spread(sound.to - sound.from, room, inner)?.map((p) => ({ ...p, from: round(p.from + sound.from), to: round(p.to + sound.from), pauses })) ?? whole
}
/** The same placed pieces, now with the very start and end of the file: what goes into the film is the whole sound that was checked. */
export const wholeTake = (parts, seconds) => parts.map((p, i) => ({ at: i ? p.at : round(p.at - p.from), from: i ? p.from : 0, to: i === parts.length - 1 ? seconds : p.to }))
