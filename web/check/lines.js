/** Editing the sentence marks, and writing the approved lines out as captions. */
export const LONGEST = 20   // seconds of signing that are read in one go
const SHORTEST = 1
const next = (lines) => Math.max(0, ...lines.map((l) => l.id)) + 1

/** Ends a sentence at `t`; both halves need reading again. Unchanged when that would leave a sliver. */
export function cutAt(lines, t) {
  const i = lines.findIndex((l) => t - l.start >= SHORTEST && l.end - t >= SHORTEST); if (i < 0) return lines
  const l = lines[i]; return [...lines.slice(0, i), { id: l.id, start: l.start, end: t }, { id: next(lines), start: t, end: l.end }, ...lines.slice(i + 1)]
}
/** Joins a sentence with the one after it. */
export function joinNext(lines, id) {
  const i = lines.findIndex((l) => l.id === id), a = lines[i], b = lines[i + 1]; if (!a || !b || b.end - a.start > LONGEST) return lines
  return [...lines.slice(0, i), { id: a.id, start: a.start, end: b.end }, ...lines.slice(i + 2)]
}
export function moveEdge(lines, id, edge, by, seconds) {
  const i = lines.findIndex((l) => l.id === id), l = lines[i]; if (!l) return lines
  const to = edge === 'start' ? Math.min(l.end - SHORTEST, Math.max(lines[i - 1]?.end ?? 0, l.end - LONGEST, l.start + by)) : Math.max(l.start + SHORTEST, Math.min(lines[i + 1]?.start ?? seconds, l.start + LONGEST, l.end + by))
  return lines.map((x) => (x === l ? { ...l, [edge]: to } : x))
}
/** Moves a mark. When two sentences share it, both edges go together, and only as far as both can. `parts`: the edges, in the order of the film. */
export function moveMark(lines, parts, by, seconds) {
  const at = (all, p) => all.find((l) => l.id === p.id)?.[p.edge] ?? 0, step = (n) => (n > 0 ? [...parts].reverse() : parts).reduce((all, p) => moveEdge(all, p.id, p.edge, n, seconds), lines)
  const tried = step(by), least = parts.map((p) => at(tried, p) - at(lines, p)).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (parts.length < 2) return tried
  const out = step(least), meet = at(out, parts[0]); return out.map((l) => { const p = parts.slice(1).find((k) => k.id === l.id); return p && Math.abs(l[p.edge] - meet) < 1e-6 ? { ...l, [p.edge]: meet } : l })
}

const ROW = 42, EASY = 17, FASTEST = 20 // letters in a row; letters a second that are easy to read; more than this is hard
/** Words in `n` groups of about the same length. */
function even(words, n) {
  const all = words.reduce((k, w) => k + w.length + 1, 0), out = Array.from({ length: n }, () => []); let at = 0
  for (const w of words) { out[Math.min(n - 1, Math.floor(((at + (w.length + 1) / 2) / all) * n))].push(w); at += w.length + 1 }
  return out.filter((g) => g.length)
}
/** One caption: a single row when it fits, else two rows of about the same length. Null when it does not fit. */
function rows(words) {
  const one = words.join(' '); if (one.length <= ROW) return one; let best = null
  for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), most = Math.max(a.length, b.length); if (most <= ROW && (!best || most < best.most)) best = { most, text: `${a}\n${b}` } }
  return best?.text ?? null
}
function split(text) {
  const words = text.trim().split(/\s+/)
  for (let n = 1; n < words.length; n++) { const parts = even(words, n).map(rows); if (parts.every(Boolean)) return parts }
  return words
}
/** Lines as caption cues: at most two even rows of 42 letters. A long line becomes several cues that share its time by length. A crowded line may stay up until the next one starts. */
export function cues(lines) {
  const all = lines.filter((l) => l.text?.trim())
  return all.flatMap((l, k) => {
    const parts = split(l.text), letters = parts.reduce((n, p) => n + p.length, 0), end = Math.max(l.end, Math.min(all[k + 1]?.start ?? l.end, l.start + letters / EASY)); let at = l.start, sum = 0
    return parts.map((text, i) => { sum += text.length; const start = at; at = i === parts.length - 1 ? end : l.start + ((end - l.start) * sum) / letters; return { id: l.id, start, end: at, text } })
  })
}
/** Lines whose caption goes by too fast to read, with their letters a second. */
export function hurried(lines) { const out = new Map(); for (const c of cues(lines)) { const speed = Math.round(c.text.length / (c.end - c.start)); if (speed > FASTEST) out.set(c.id, Math.max(speed, out.get(c.id) ?? 0)) } return out }
const stamp = (s, dot) => { const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${dot}${p(ms % 1000, 3)}` }
export const toVtt = (lines) => `WEBVTT\n\n${cues(lines).map((c, i) => `${i + 1}\n${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}\n`).join('\n')}`
export const toSrt = (lines) => cues(lines).map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text.replaceAll('-->', '->')}\n`).join('\n')
