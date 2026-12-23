/**
 * Compares the English someone approved with what speech-to-text wrote down from the voice.
 * A word is marked only when none of the separate checks heard it: a single check often mishears a name that was said correctly.
 */
import { numbers, fractions } from './numbers.js'
import { soundOf, alike } from './sounds.js'
import { stands } from './spelling.js'

const SMALL = new Set('a an the of and or for to in on at by with from as is was were be been are am has have had do does did will would can could should may might must that this these those there here it its he she they them his her their we our you your i my me us so then than but if when while who whom whose which what where how about into onto over under also just very s t re ve ll d m'.split(' '))
const NEGATIVE = /^(?:not|no|none|nobody|nothing|nowhere|never|neither|nor|without)$/
/** "cannot", "can't" and "can not" are the same two words. */
const APART = { cannot: 'can', "can't": 'can', "won't": 'will', "shan't": 'shall' }
const SPOKEN = { mph: 'miles per hour', kph: 'kilometers per hour', 'km/h': 'kilometers per hour', mm: 'millimeters', cm: 'centimeters', km: 'kilometers', kg: 'kilograms', ft: 'feet', sq: 'square', mi: 'miles', lb: 'pounds', lbs: 'pounds', am: 'am', pm: 'pm', st: 'saint', mt: 'mount', dr: 'doctor', mr: 'mister', mrs: 'missus', jr: 'junior', sr: 'senior', vs: 'versus', etc: 'et cetera', usd: 'dollars', '%': 'percent', '&': 'and' }
const SAME_SOUND = { 1: ['won'], 2: ['to', 'too'], 4: ['for'], 8: ['ate'] }

/** The words and numbers of a sentence, in order, with where they stand. */
export function units(text) {
  text = text.replace(/[’‘]/g, "'").replace(/(\d):00\b/g, '$1   ')
  const out = []; let at = 0
  const words = (from, to) => { 
    for (const m of text.slice(from, to).matchAll(/[A-Za-zÀ-ɏ]+(?:\.[A-Za-z](?=\.|\b))*(?:'[A-Za-z]+)?|\d[\d.,]*/g)) {
      const key = m[0].toLowerCase().replace(/\./g, '').replace(/'s$/, ''), start = from + m.index, name = /^[A-ZÀ-Þ]/.test(m[0]) && /[^.!?:"“\s]["”)]?\s+["“(]?$|[^\s]-$/.test(text.slice(0, start)) // a capital inside a sentence
      for (const k of /(?:^cannot|n't)$/.test(key) ? [APART[key] ?? key.slice(0, -3), 'not'] : [key]) out.push({ kind: 'word', text: m[0], key: k, name, sound: soundOf(k), start, end: start + m[0].length })
    }
  }
  const parts = fractions(text), rest = parts.reduce((t, f) => t.slice(0, f.start) + ' '.repeat(f.text.length) + t.slice(f.end), text)
  for (const n of [...numbers(rest), ...parts.map((f) => ({ ...f, value: `${f.top}/${f.low}` }))].sort((a, b) => a.start - b.start)) { words(at, n.start); out.push({ kind: 'number', text: n.text.replace(/[,.]+$/, ''), value: n.value, unit: n.unit, key: String(n.value), sound: '', start: n.start, end: n.end }); at = n.end }
  words(at, text.length); return out
}

/** 'same', 'near', 'cut' or null; see spelling.js. */
function stand(a, b) {
  if (a.kind === 'number') return (b.kind === 'number' ? a.value === b.value && a.unit === b.unit : SAME_SOUND[a.value]?.includes(b.key)) ? 'same' : null
  if (b.kind === 'number') return SAME_SOUND[b.value]?.includes(a.key) ? 'same' : null
  if (NEGATIVE.test(a.key) || NEGATIVE.test(b.key)) return a.key === b.key ? 'same' : null
  return stands(a, b)
}
const WORTH = { same: 1, near: 0.9, cut: 0.4 }

/** Best match that keeps the order; result[i] is a place in B, or -1. */
function align(A, B) {
  const n = A.length, m = B.length, score = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)), step = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1))
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const how = stand(A[i - 1], B[j - 1]), worth = how ? WORTH[how] * (A[i - 1].kind === 'number' ? 3 : SMALL.has(A[i - 1].key) ? 1 : 2) : -Infinity
    const pair = score[i - 1][j - 1] + worth, up = score[i - 1][j], left = score[i][j - 1], best = Math.max(pair, up, left)
    score[i][j] = best; step[i][j] = best === pair ? 1 : best === up ? 2 : 3
  }
  const place = new Array(n).fill(-1); let i = n, j = m
  while (i && j) { if (step[i][j] === 1) { place[i - 1] = j - 1; i--; j-- } else if (step[i][j] === 2) i--; else j-- }
  return place
}

const joined = (list) => list.map((u) => (u.kind === 'number' ? u.text : (SPOKEN[u.key] ?? u.key)).toLowerCase().replace(/(?<!\d)\.|\.(?!\d)|[^a-z0-9.]/g, '')).join('')
const DIGITS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** Live speech-to-text can break a number where a phrase ends: "14. 7 billion" is 14.7 billion. */
export const mend = (text) => text.replace(/\b(\d{1,3}(?:,\d{3})*)\. 0(?= [a-z])/g, '$1').replace(/\b(\d{1,3})\. (\d{1,2})(?= (?:thousand|million|billion|trillion|percent|%))/g, '$1.$2')
  .replace(/\b(\d{1,3})\. (\d{1,2}[a-z])\b/g, '$1.$2') // "802. 11n"
  .replace(/\b(one|two|three|four|five|six|seven|eight|nine) 1(\d\d)(?= (?:years?|people|dollars|euros|pounds|percent|miles|kilomet\w+|met\w+|days|members|students)\b)/gi, (_, a, b) => `${DIGITS.indexOf(a.toLowerCase()) + 1}${b}`)

function oneCheck(A, reading) {
  const text = mend(reading), B = units(text), place = align(A, B), how = place.map((p, i) => (p < 0 ? null : stand(A[i], B[p]))), heard = how.map((h) => h === 'same' || h === 'near'), near = new Array(A.length), by = place.map((p) => B[p]), used = new Set(place.map((p) => B[p]))
  for (let i = 0; i < A.length; i++) {
    if (heard[i]) continue
    let j = i; while (j + 1 < A.length && !heard[j + 1]) j++
    const gap = B.slice(i ? place[i - 1] + 1 : 0, j + 1 < A.length ? place[j + 1] : B.length), missed = A.slice(i, j + 1)
    for (let t = i; t <= j; t++) near[t] = gap
    // The same thing written apart or together: "inkjet" and "ink jet", "mph" and "miles per hour".
    for (let a = 0; a < missed.length; a++) for (let size = Math.min(4, missed.length - a); size > 0; size--) {
      const some = missed.slice(a, a + size), x = joined(some), sound = some.some((u) => u.kind === 'number') || /\d/.test(x) ? '' : soundOf(x)
      const found = x.length > 1 && matches(gap, x, some.some((u) => u.name) ? sound : '', size); if (!found) continue
      for (let t = 0; t < size; t++) heard[i + a + t] = true
      for (const w of found) used.add(w)
      if (size === 1 && some[0].kind === 'word' && found.length === 1 && found[0].kind === 'word') by[i + a] = found[0]
      break
    }
    i = j
  }
  const as = A.map((u, i) => (by[i] && ['near', 'cut'].includes(stand(u, by[i])) ? by[i].text : null)), cut = how.map((h) => h === 'cut')
  // Words the voice put in on its own. Next to a missed word they are what was said instead of it, so they are not counted twice.
  const instead = new Set(near.flatMap((gap, i) => (gap && !heard[i] ? gap : [])))
  const respelled = A.filter((u, i) => by[i] && by[i].key !== u.key).length
  return { text, heard, cut, near, as, respelled, added: B.filter((u) => !used.has(u) && (NEGATIVE.test(u.key) || (matters(u) && !instead.has(u)))) }
}
/** The words in `gap` that say `x`: the same letters if there are any, otherwise, for a name, the closest sound. One word against one word was already judged. */
function matches(gap, x, sound, words) {
  let found = null, best = 0
  for (let b = 0; b < gap.length; b++) for (let size = 1; size <= 7 && b + size <= gap.length; size++) {
    const y = joined(gap.slice(b, b + size)); if (x === y) return gap.slice(b, b + size)
    const near = sound.length > 2 && x.length > 4 && words + size > 2 ? alike(sound, soundOf(y)) : 0
    if ((near === 1 || (near >= 0.75 && x.length > 5 && sound.length > 3)) && near > best) { best = near; found = gap.slice(b, b + size) }
  }
  return found
}
const matters = (u) => u.kind === 'number' || NEGATIVE.test(u.key) || !SMALL.has(u.key)

/**
 * @param {string} approved
 * @param {string[]} readings what each separate check wrote down
 * @returns {{ checks: number, different: object[], small: object[], said: string, saidMarks: object[], other: string|null, otherMarks: object[], split: object[] }}
 *   `different`: approved words no check heard, with `instead` = what was heard in their place, and `cut` when only their end was missing; and words every check heard that nobody approved.
 *   `small`: little words no check wrote; and names spelled another way, other forms and cut-off ends, with `by` = how many checks wrote it so.
 *   `said`: the reading closest to the approved line. `other`: a second reading, when the checks do not agree about a word that matters; `split`: those words, with what the one check wrote instead.
 */
export function compare(approved, readings) {
  const A = units(approved), R = readings.filter((t) => t?.trim()).map((t) => oneCheck(A, t))
  if (!R.length) return { checks: 0, different: [], small: [], said: '', saidMarks: [], other: null, otherMarks: [], split: [] }
  const misses = (r) => A.filter((u, i) => matters(u) && !r.heard[i]).length + r.added.length
  const order = [...R].sort((a, b) => misses(a) - misses(b) || a.respelled - b.respelled), best = order[0], different = []
  A.forEach((u, i) => { if (matters(u) && R.every((r) => !r.heard[i])) different.push({ text: u.text, start: u.start, end: u.end, kind: u.kind, instead: (best.near[i] ?? []).map((w) => w.text).join(' '), ...(R.every((r) => r.cut[i]) && { cut: true }) }) })
  const lost = (i) => R.every((r) => !r.heard[i]), extra = (r) => r.added.filter((w) => !(NEGATIVE.test(w.key) && different.some((d) => NEGATIVE.test(d.text.toLowerCase()))))
  const addedByAll = R.every((r) => extra(r).length)
  if (addedByAll) { const list = extra(best), from = list[0].start, to = list.at(-1).end; different.push({ text: '', start: approved.length, end: approved.length, kind: 'added', instead: best.text.slice(from, to) }) }
  /** What stands in one reading where approved words should be, in the order of the text. */
  const wrongIn = (r) => { const out = new Map(); A.forEach((u, i) => { if (matters(u) && !r.heard[i] && !r.cut[i]) for (const w of r.near[i] ?? []) out.set(w.start, { start: w.start, end: w.end }) }); for (const w of extra(r)) out.set(w.start, { start: w.start, end: w.end }); return [...out.values()].sort((a, b) => a.start - b.start) }
  const marks = new Map()
  A.forEach((u, i) => { if (matters(u) && R.every((r) => !r.heard[i])) for (const w of best.near[i] ?? []) marks.set(w.start, { start: w.start, end: w.end }) })
  if (addedByAll) for (const w of extra(best)) marks.set(w.start, { start: w.start, end: w.end })
  // Quieter notes. Shown, but not counted as a different word.
  const small = A.flatMap((u, i) => {
    const at = { text: u.text, start: u.start, end: u.end }
    if (!matters(u) && (u.key.length > 1 || /^[ai]$/.test(u.key)) && R.every((r) => !r.heard[i])) return [{ ...at, instead: (best.near[i] ?? []).map((w) => w.text).join(' '), by: R.length }]
    const by = R.filter((r) => r.as[i]); return by.length && !lost(i) ? [{ ...at, instead: by[0].as[i], by: by.length }] : []
  })
  const alone = (r) => A.some((u, i) => matters(u) && !r.heard[i] && !r.cut[i] && !lost(i)) || (!addedByAll && extra(r).length > 0)
  const other = order.length > 1 && order.some(alone) ? order[1] : null
  const split = other ? order.flatMap((r) => [...A.flatMap((u, i) => (matters(u) && !r.heard[i] && !r.cut[i] && !lost(i) ? [{ text: u.text, start: u.start, end: u.end, instead: (r.near[i] ?? []).map((w) => w.text).join(' ') }] : [])), ...(addedByAll ? [] : extra(r).map((w) => ({ text: '', start: approved.length, end: approved.length, instead: w.text })))]) : []
  return { checks: R.length, different, small, said: best.text, saidMarks: [...marks.values()].sort((a, b) => a.start - b.start), other: other?.text ?? null, otherMarks: other ? wrongIn(other) : [], split }
}

/** One word for the state of a line. "none" is only given when two separate checks both wrote every important word that was approved. */
export function verdict({ checks, different, other, small }) {
  if (!checks) return 'unchecked'
  if (checks < 2) return 'one-check' // a single check is often wrong on its own, so it never decides
  if (different.length) return 'different'
  return other ? 'two-ways' : small.length ? 'small' : 'none'
}
