/**
 * Other ways to voice the same line when the voice got a word wrong. The approved English never changes, only what is handed to the voice:
 * numbers, fractions, codes and units written out, or a breath next to the word that was lost. Nobody has to spell a sound by ear.
 */
import { numbers, fractions } from './numbers.js'
import { MONTHS, slashes } from './dates.js'

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = ', ,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',')
const PART = { 2: 'half', 3: 'third', 4: 'quarter', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth' }
const UNITS = { mph: 'miles per hour', kph: 'kilometers per hour', 'km/h': 'kilometers per hour', mm: 'millimeters', cm: 'centimeters', km: 'kilometers', kg: 'kilograms', ft: 'feet', lbs: 'pounds', 'sq mi': 'square miles', GHz: 'gigahertz', MHz: 'megahertz', 'Mbit/s': 'megabits per second', 'Mbps': 'megabits per second' }
const EACH = /inch|foot|yard|mile|cup|pound|ounce|hour/

export function inWords(n) {
  if (n < 20) return ONES[n]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
  for (const [size, name] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand'], [100, 'hundred']]) if (n >= size) return `${inWords(Math.floor(n / size))} ${name}${n % size ? ` ${inWords(n % size)}` : ''}`
}
const nth = (n) => `${n}${n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
const digits = (s) => [...s].map((c) => ONES[c]).join(' ')

/** Fractions, dates in figures, codes such as 802.11n, and units, written the way they are said. What can be a date or a part stays as it is. */
function spellOut(text, code = (a, b, c) => `${digits(a)} point ${digits(b)} ${c}`) {
  let out = text; const dates = slashes(text), day = new Set(dates.filter((d) => d.kind !== 'part').map((d) => d.end))
  const parts = fractions(text).filter((f) => f.top && PART[f.low] && /\//.test(f.text) && !day.has(f.end)), sure = dates.filter((d) => d.kind === 'date')
  for (const f of [...parts, ...sure].sort((a, b) => b.start - a.start)) {
    if (f.date) { const [, month, date, year] = f.date, name = MONTHS[month - 1]; out = out.slice(0, f.start) + `${name[0].toUpperCase()}${name.slice(1)} ${nth(Number(date))}${year ? `, ${year}` : ''}` + out.slice(f.end); continue }
    const word = f.low === 2 && f.top > 1 ? 'halves' : PART[f.low] + (f.top > 1 ? 's' : ''), after = text.slice(f.end).match(/^\s*([a-z]+)/)?.[1] ?? ''
    out = out.slice(0, f.start) + `${inWords(f.top)} ${word}${EACH.test(after) ? (/^[aeiou]|^hour/.test(after) ? ' of an' : ' of a') : ''}` + out.slice(f.end)
  }
  out = out.replace(/\b(\d{2,4})\.(\d{1,3})([A-Za-z])\b/g, (_, a, b, c) => code(a, b, c.toUpperCase()))
  for (const [short, long] of Object.entries(UNITS)) out = out.replace(new RegExp(`(?<=\\d\\s?)${short.replace('/', '\\/')}(?![\\w/])`, 'g'), ` ${long}`)
  return out.replace(/ {2,}/g, ' ')
}
/** A code the way people say it: "eight oh two dot eleven N". */
const aloud = (a, b, c) => `${digits(a).replaceAll('zero', 'oh')} dot ${/^[1-9]\d$/.test(b) ? inWords(Number(b)) : digits(b).replaceAll('zero', 'oh')} ${c}`
/** The whole text with its codes, fractions and units the way people say them. */
export const asSaid = (text) => spellOut(text, aloud)
/** Plain whole numbers in words; money, years, decimals and ordinals are left as written. */
function numbersInWords(text) {
  let out = text
  for (const n of numbers(text).reverse()) if (/^\d[\d,]*$/.test(n.text) && text[n.start - 1] !== '/' && text[n.end] !== '/' && !n.unit && !n.ordinal && Number.isInteger(n.value) && (n.value < 1100 || n.value > 2100 || n.text.includes(','))) out = out.slice(0, n.start) + inWords(n.value) + out.slice(n.end)
  return out
}

/** @param {{start:number,end:number}[]} different from `compare` · @returns {string[]} at most four texts to hand to the voice, best first */
export function waysToSay(approved, different) {
  if (!different.length) return []
  const { start, end } = different[0], list = [], spelled = spellOut(approved), counted = numbersInWords(spelled), said = numbersInWords(spellOut(approved, aloud))
  if (counted !== approved) list.push(counted)
  if (said !== counted) list.push(said)
  if (spelled !== approved && spelled !== counted) list.push(spelled)
  const after = approved.slice(end), before = approved.slice(0, start)
  const best = said !== counted ? (t) => numbersInWords(spellOut(t, aloud)) : (t) => t // a code the voice cannot read stays written out in every try
  if (/^ \w/.test(after)) list.push(best(`${approved.slice(0, end)},${after}`))
  if (/\w $/.test(before)) list.push(best(`${before.trimEnd()}, ${approved.slice(start)}`))
  list.push(best(`... ${approved}`))
  return [...new Set(list)].filter((t) => t !== approved).slice(0, 4)
}
