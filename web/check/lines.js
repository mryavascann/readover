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

const ROW = 42
function rows(words) { const out = ['']; for (const w of words) { const r = out.length - 1; if (!out[r]) out[r] = w; else if (out[r].length + 1 + w.length <= ROW) out[r] += ` ${w}`; else out.push(w) } return out }
/** Lines as caption cues: at most two rows of 42 letters; a long line becomes several cues that share its time by length. */
export function cues(lines) {
  return lines.filter((l) => l.text?.trim()).flatMap((l) => {
    const all = rows(l.text.trim().split(/\s+/)), parts = []; for (let i = 0; i < all.length; i += 2) parts.push(all.slice(i, i + 2).join('\n'))
    const letters = parts.reduce((n, p) => n + p.length, 0); let at = l.start, sum = 0
    return parts.map((text, i) => { sum += text.length; const start = at; at = i === parts.length - 1 ? l.end : l.start + (l.end - l.start) * sum / letters; return { start, end: at, text } })
  })
}
const stamp = (s, dot) => { const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${dot}${p(ms % 1000, 3)}` }
export const toVtt = (lines) => `WEBVTT\n\n${cues(lines).map((c, i) => `${i + 1}\n${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}\n`).join('\n')}`
export const toSrt = (lines) => cues(lines).map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text.replaceAll('-->', '->')}\n`).join('\n')
