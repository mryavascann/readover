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
/** The stops in the order they were first shown. One that was put right stays, so "2 of 4" does not turn into "1 of 3" under someone's hand. */
export function tour(before, lines) {
  const now = findings(lines).map(keyOf), there = new Set(lines.filter((l) => l.take).map((l) => String(l.id)))
  const kept = before.filter((k) => there.has(k.slice(0, k.lastIndexOf(':')))); return [...kept, ...now.filter((k) => !kept.includes(k))]
}
/** Where one stop stands: its number, whether it is still open, and what comes after it. */
export function step(stops, key, lines) {
  const i = stops.indexOf(key); return i < 0 ? null : { n: i + 1, of: stops.length, open: findings(lines).some((f) => keyOf(f) === key), next: stops[i + 1] ?? null }
}
