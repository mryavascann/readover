/** The two written rows of a sentence, word by word, so that the word that is heard can light up. Nothing moves and nothing changes its size: a word only changes its colours. */
import { sayingIn } from './saying.js'

/** A row in pieces: every word, every space, and where a mark starts or ends inside a word. `word`: its number, as split at the spaces; `mark`: which of the marks it lies in. A mark of no length is a place where a word is missing. */
export function pieces(text, marks = []) {
  let free = 0; const all = marks.map((m, mark) => ({ ...m, mark })).sort((a, b) => a.start - b.start || a.end - b.end).filter((m) => { const ok = m.start >= free && (m.end > m.start || m.kind === 'lost'); if (ok) free = m.end; return ok }), out = []; let word = -1
  const gap = (from, to) => { for (const m of all) if (m.start === m.end && m.start >= from && m.start < to && !m.told) { m.told = true; out.push({ text: '', word: -1, mark: m.mark }) } }
  for (const { 0: t, index: at } of text.matchAll(/\s+|\S+/g)) {
    const mine = t.trim() ? ++word : -1, cuts = [...new Set([at, at + t.length, ...all.flatMap((m) => [m.start, m.end]).filter((c) => c > at && c < at + t.length)])].sort((a, b) => a - b)
    cuts.slice(1).forEach((to, i) => { gap(cuts[i], to); out.push({ text: text.slice(cuts[i], to), word: mine, mark: all.find((m) => m.start <= cuts[i] && m.end >= to)?.mark ?? -1 }) })
  }
  gap(0, Infinity); return out
}
/** Which mark a word belongs to. The place of a missing word is reached with the word that follows it. */
export function markOf(all) {
  const out = new Map(); let open = null, last = -1
  for (const p of all) { if (p.word >= 0) { last = p.word; if (p.mark >= 0) out.set(p.word, p.mark); else if (open !== null && !out.has(p.word)) out.set(p.word, open); open = null } else if (!p.text) open = p.mark }
  if (open !== null && last >= 0 && !out.has(last)) out.set(last, open); return out
}
/** Writes a row. `dress`: what else a mark needs. Returns its words, each with the elements it is made of, and its marks. */
export function write(el, text, marks = [], dress = () => {}) {
  const all = pieces(text, marks), words = [], shown = []; let box = null, at = -1; el.replaceChildren()
  for (const p of all) {
    if (p.mark < 0) box = null; else if (at !== p.mark || !box) { box = document.createElement(marks[p.mark].tag ?? 'mark'); if (marks[p.mark].kind) box.className = marks[p.mark].kind; shown[p.mark] = box; el.append(box) } at = p.mark
    if (p.word < 0) { if (p.text) (box ?? el).append(p.text); continue }
    const w = document.createElement('span'); w.className = 'w'; w.textContent = p.text; (words[p.word] ??= []).push(w); (box ?? el).append(w)
  }
  shown.forEach((m, k) => dress(m, marks[k])); return { words, marks: shown, of: markOf(all) }
}

const HOLD = 1.1 // seconds: a wrong word is often over before the eye has found it, so it stays in front that much longer
/** The two rows of one sentence. `mine`, `said`: their elements. */
export function createVerse(mine, said) {
  let text = '', own = { marks: [] }, heard = { words: [], marks: [], of: new Map() }, shown = '', hit = -1, since = 0
  const paint = (key, on, past) => {
    if (key === shown) return; shown = key; const rest = key === ''; said.classList.toggle('sung', !rest); mine.classList.toggle('held', !rest && hit >= 0)
    heard.words.forEach((w, i) => { for (const e of w) { e.classList.toggle('on', !rest && i === on); e.classList.toggle('later', !rest && i >= past && i !== on) } })
    heard.marks.forEach((m, k) => m.classList.toggle('hit', !rest && k === hit)); const same = own.marks.length === heard.marks.length; own.marks.forEach((m, k) => m.classList.toggle('hit', !rest && hit >= 0 && (!same || k === hit)))
  }
  const still = () => { hit = -1; paint('', -1, 0) }
  return {
    /** What a row says now. The other one stays as it is. */
    mine(row) { own = row; shown = '?'; still() }, said(row, words) { heard = row; text = words; shown = '?'; still() }, still,
    /** Shows the moment `t` of the film. Whole and at rest when there is nothing to follow. */
    sing(line, t, playing) {
      const s = playing && text ? sayingIn(line, text, t) : null; if (!s) return still()
      const k = s.on < 0 ? undefined : heard.of.get(s.on); if (k !== undefined) { if (hit !== k) since = t; hit = k } else if (t - since > HOLD || t < since) hit = -1
      paint(`${s.on} ${s.past} ${hit}`, s.on, s.past)
    },
  }
}
