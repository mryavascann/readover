import { changes } from './heard.js'

/** What there is to look at in a voiced film, one thing at a time: a word that came out differently, or a stretch where the signing goes on without the voice. */
const WORD = ['different', 'two-ways', 'one-check', 'unchecked'], long = (q) => q.end - q.start
const ofLine = (l) => {
  if (!l.take || l.busy) return []
  const quiet = (l.placed?.quiet ?? []).reduce((a, q) => (!a || long(q) > long(a) ? q : a), null)
  return [WORD.includes(l.take.verdict) && !l.kept && { id: l.id, kind: 'word' }, quiet && { id: l.id, kind: 'quiet', quiet }].filter(Boolean)
}
/** Words first, each with the quiet part of its own sentence behind it; then the quiet parts of the other sentences, in the order of the film. */
export function findings(lines) {
  const all = lines.map(ofLine), words = (f) => f.some((k) => k.kind === 'word')
  return [...all.filter(words), ...all.filter((f) => !words(f))].flat()
}
export const keyOf = (f) => `${f.id}:${f.kind}`
/** What a visitor is led to, in order: every word that came out differently, and one silence, the longest: the others are the same thing again, and are seen and put right in the whole video. One that was put right stays, so "2 of 4" does not turn into "1 of 3" under someone's hand. */
export function tour(before, lines) {
  const all = findings(lines), silent = (k) => k.endsWith(':quiet'), top = all.filter((f) => f.kind === 'quiet').reduce((a, f) => (!a || long(f.quiet) > long(a.quiet) ? f : a), null), there = new Set(lines.filter((l) => l.take).map((l) => String(l.id)))
  const kept = before.filter((k) => there.has(k.slice(0, k.lastIndexOf(':'))))
  return [...kept, ...all.filter((f) => f.kind === 'word' || (f === top && !kept.some(silent))).map(keyOf).filter((k) => !kept.includes(k))]
}
/** Where one stop stands: its number, whether it is still open, and what comes after it. */
export function step(stops, key, lines) {
  const i = stops.indexOf(key); return i < 0 ? null : { n: i + 1, of: stops.length, open: findings(lines).some((f) => keyOf(f) === key), next: stops[i + 1] ?? null }
}
/** The stretches of approved words that came out differently in one take. Words that stand next to each other are one stretch, whatever each check wrote for them. */
export function places(take) {
  if (!['different', 'two-ways'].includes(take?.verdict)) return []
  const { result: r, approved } = take, out = []
  for (const d of changes({ different: take.verdict === 'different' ? r.different : r.split }, approved).sort((a, b) => (a.start ?? 0) - (b.start ?? 0))) { const last = out.at(-1); if (last && d.text && last.text && !/[\p{L}\d]/u.test(approved.slice(last.end, d.start)) && !/\s/.test(approved.slice(last.end, d.start))) Object.assign(last, { end: Math.max(last.end, d.end), text: approved.slice(last.start, Math.max(last.end, d.end)) }); else out.push({ start: d.start, end: d.end, text: d.text ?? '' }) }
  return out
}
