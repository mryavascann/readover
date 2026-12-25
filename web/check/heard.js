/**
 * Compares the English someone approved with what speech-to-text wrote down from the voice.
 * A word is marked only when none of the separate checks heard it: a single check often mishears a name that was said correctly.
 * "No difference found" is said only when both checks wrote every approved word, the little ones too.
 */
import { numbers, fractions } from './numbers.js'
import { soundOf, alike } from './sounds.js'
import { stands, one, known, ending } from './spelling.js'
import { LONG, ALSO, DAYS, short, inFull, capitals, recast, road } from './short.js'
import { between } from './signs.js'
import { MONTHS, datesIn, slashes } from './dates.js'

const list = (s) => s.split(' ')
/** Little words. A voice swallows them and a check guesses them, so a lost one is a small difference. "must", "may", "if" and "or" are not among them: they carry the meaning. */
const SMALL = new Set(list('a an the of and for to in on at by with from as is was were be been are am has have had do does did that this these those there here it its he she i you they them him his her their we our your my me us so then than but when while who whom whose which what where how about into onto over under also just very s'))
const NEGATIVE = /^(?:not|no|none|nobody|nothing|nowhere|never|neither|nor|without)$/
/** A little word that turned into another one of its kind is a different word: "he" and "she", "on" and "under". Words with the same number say the same person or place. */
const KIND = [{ i: 1, me: 1, my: 1, we: 2, us: 2, our: 2, you: 3, your: 3, he: 4, him: 4, his: 4, she: 5, her: 5, they: 6, them: 6, their: 6 }, { in: 1, into: 1, on: 2, onto: 2, to: 3, under: 4, over: 5, from: 6 }]
const swapped = (u, w) => KIND.some((k) => k[u.key] && k[w.key] && k[u.key] !== k[w.key])
const TAIL = { "'re": ['are'], "'ve": ['have'], "'ll": ['will'], "'m": ['am'], "'d": ['would', 'had'], "'s": ['is', 'has'] }, STANDS_IN = /^(?:it|he|she|that|there|here|what|who|where|how|when)$/
/** A small raised figure and the word it is said as. */
const RAISED = { '²': /^squared?$/, '³': /^cub(?:ed|ic)$/ }
const TWIN_OF = { "it's": ['its'], "they're": ['their', 'there'], "you're": ['your'], "who's": ['whose'] }
const SAME_SOUND = { 0: ['zero', 'oh'], 1: ['one', 'won'], 2: ['to', 'too'], 4: ['for'], 8: ['ate'] }, PLACE = { 1: 'first', 2: 'second', 3: 'third' }
const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?', AFTER_MONTH = new RegExp(`\\b(?:${MONTH})\\.?\\s+(?:the\\s+)?(?:[a-z\\d]+(?:\\s?[-–]\\s?|\\s(?:to|through|and)\\s(?:the\\s)?))?$`, 'i'), BEFORE_MONTH = new RegExp(`^\\s+(?:of\\s+)?(?:${MONTH})\\b`, 'i')
const bare = (w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f._]/g, ''), straight = (t) => t.replace(/[’‘]/g, "'")
/** Is all of it written in capitals? */
const loud = (t) => { const words = t.match(/\p{L}{2,}/gu) ?? [], big = words.filter((w) => /^\p{Lu}+$/u.test(w)); return big.length > words.length - big.length }
const tokens = (t) => new Set((straight(t).toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? []))

/** The words and numbers of a sentence, in order, with where they stand. `facing`: the text it will be compared with; "it's" stays whole when that says "its". */
export function units(raw, facing = '') {
  // Same length, so every place still fits the text as it was written.
  const answer = (before) => /(?:^|[.?!:]["”)]?|["“])\s*$/.test(before) // "Did they help? No. 3 people left."
  const text = straight(raw).replace(/'n'(?=\s)/gi, 'and').replace(/(\d):00(?![\d:])/g, '$1   ').replace(/\bo'clock\b/gi, '       ').replace(/\bper cent\b/gi, 'percent ').replace(/\bNo\.(?= ?\d)|\bNo(?= \d)/g, (m, i, all) => ((!answer(all.slice(0, i)) || (!/["“]\s*$/.test(all.slice(0, i)) && /^No\.? ?\d+ (?:is|was|has|will|can)\b/.test(all.slice(i)))) && /\bNo\. ?\d/.test(`${raw} ${facing}`) ? '№'.padEnd(m.length, '_') : m)).replace(/([KMG])bit\/s\b/g, '$1bps  ').replace(/\bkm\/h\b/gi, 'kph ')
  const out = [], there = tokens(facing), here = tokens(raw), spans = (facing.match(/\b(?:to|through|until)\b/gi) ?? []).length > (raw.match(/\b(?:to|through|until)\b/gi) ?? []).length, shouted = loud(text), either = shouted || loud(facing); let at = 0, raised = -1
  const words = (from, to) => {
    const pattern = /\bw\/o?(?![\p{L}\d])|\bb\/c\b|\b(?:e\.g|i\.e)\b|\p{L}[\p{L}\p{M}]*(?:\.[A-Za-z](?=\.|\b))*(?:'\p{L}+)?|\d[\d.,]*|№_*|[°&=@≥≤±×÷≈]|[+]|(?<=(?:^|[^\p{L}])(?:AB|[A-DFO]|\p{Lu}{2,3}|Rh))[-−–](?=$|[\s.,;:!?)"])(?! (?:and|or) \p{L}+-)|[<>](?= ?[$€£]?\d)|#(?=\d)|~(?=[$€£]?\d)|§|(?<=\p{L})#|(?<=^|[\s("“'])[#*](?=$|[\s.,;:!?)"”'])(?! ?\d)|(?<=\d ?)#(?=$|[\s.,;:!?)"”'])(?! ?\d)|(?<=\d%?(?: {3})?)[-–](?=[$€£]?\d)|(?<=\d):(?=\d(?!\d))|(?<=[\p{L}\d])\.(?=\p{L}{2,})|(?![|~^<>+=])[\p{No}\p{Nl}\p{Sm}\p{Sc}]/gu; pattern.lastIndex = from
    for (let m = pattern.exec(text); m && m.index < to; m = pattern.exec(text)) {
      const start = m.index, end = start + m[0].length, name = !shouted && /^\p{Lu}/u.test(m[0]) && !/^(?:\p{Lu}{2,}s?|Deaf)$/u.test(m[0]) && /[^.!?:"“\s]["”)]?\s+["“(]?$|[^\s]-$|\b(?:Dr|Mr|Mrs|Ms|St|Mt|Prof|[A-Z])\.\s+$/.test(text.slice(0, start)) // a capital inside a sentence
      const add = (k, more) => { const last = out.at(-1), also = short(m[0], k, text.slice(0, start), text.slice(end), last?.kind === 'number' && /^[\s-]*$/.test(text.slice(last.end, start)), last && /^degrees?$/.test(last.key)); out.push({ kind: 'word', text: raw.slice(start, end), key: k, name, sound: soundOf(k), start, end, ...(also && { also }), ...(k.length === 1 && /\d\.\d+$/.test(text.slice(0, start)) && { code: true }), ...more }) }
      if (start === raised) continue
      if (m[0] === '.') { if (there.has('dot') && !here.has('dot')) add('dot'); continue } // "deaf dot org"
      if (/^[#*]$/.test(m[0]) && !/\p{L}/u.test(text[start - 1] ?? '') && !/\d/.test(text[end] ?? '')) { // "Press # to continue"; a star that only opens a line of a list is not said
        if (m[0] === '#') add('pound', { also: ['hash', 'hashtag'] }); else if (/\b(?:press|dial|hit|push|enter|type|tap|touch|use|the|then|or|and|a)\s["“']?$/i.test(text.slice(0, start)) || /^["”']?\s(?:key|sign|button|symbol)\b/i.test(text.slice(end))) add('star', { also: ['asterisk'] })
        continue
      }
      if (/^[+−–:-]$/.test(m[0])) { // "O+" is said "O positive", "B-" "B minus", "9-5" "nine to five"
        if (m[0] !== '+' && /[\d%](?: {3})?$/.test(text.slice(0, start))) { if (spans) add('to', { also: ['through', 'until'] }) } else add(m[0] === '+' ? 'plus' : 'minus', { also: [m[0] === '+' ? 'positive' : 'negative'] }); continue
      }
      if (/^[\p{No}\p{Nl}\p{Sm}\p{Sc}]$/u.test(m[0]) && !LONG[m[0]]) { add(m[0], { kind: 'sign' }); continue } // a sign with no word of its own is still never dropped in silence
      const key = bare(m[0]), tail = key.match(/'[a-z]+$/)?.[0], base = tail ? key.slice(0, -tail.length) : key
      if (/^[²³]/.test(text.slice(end)) && ['square', 'cubic'].some((w) => there.has(w) && !here.has(w))) { add(text[end] === '²' ? 'square' : 'cubic', { end: end + 1 }); add(key, { also: ALSO[key] ?? LONG[key] }); raised = end; continue } // "30 m²" and "30 square meters"
      const before = text.slice(0, start), full = inFull(m[0], before, facing, raw, text.slice(end)), capital = either ? null : capitals(m[0], before), way = /^(?:dr|st)$/.test(key) && road(key, before, text.slice(end))
      if (full) full.words.forEach((k) => add(k, !full.sure && { guess: true }))
      else if (way) add(way.is, { short: key, ...(!way.sure && { perhaps: { doctor: 'drive', drive: 'doctor', saint: 'street', street: 'saint' }[way.is] }) })
      else if (LONG[key] && !(key === 'mi' && !/\d\s?$/.test(before)) && m[0] !== 'IM' && m[0] !== 'MT') LONG[key].forEach((k) => add(k, { ...(ALSO[key] && { also: ALSO[key] }), ...(LONG[key].length < 2 && { capital }) }))
      else if (/n't$/.test(key)) { add(key.slice(0, -3)); add('not') }
      else if (TWIN_OF[key]?.some((t) => there.has(t) && !here.has(t))) add(key)
      else if (TAIL[tail] && (tail !== "'s" || STANDS_IN.test(base))) { add(base); add(TAIL[tail][0], { also: TAIL[tail].slice(1) }) }
      else if (/^[fc]$/.test(key) && /^degrees?$/.test(out.at(-1)?.key ?? '')) add(key, { scale: true }) // "75 degrees" without Fahrenheit is a small thing
      else if (key === 'nineteen' && out.at(-1)?.key === 'covid') add('19')
      else add(tail === "'s" ? base : key, { ...(tail === "'s" && { owns: true }), ...(DAYS[key] && /^\p{Lu}/u.test(m[0]) && (text[end] === '.' || /[-–]$/.test(before) || /^(?:\s?[-–]| \d)/.test(text.slice(end))) && { also: DAYS[key] }), ...(key === 'no' && /^\.? ?\d/.test(text.slice(end)) && { perhaps: 'number' }), capital })
    }
  }
  const without = (t, some) => some.reduce((x, f) => x.slice(0, f.start) + ' '.repeat(f.end - f.start) + x.slice(f.end), t), place = (m) => ({ start: m.index, end: m.index + m[0].length })
  const always = PAIRS.flatMap(([written, spoken, shown]) => (!(written === '9/11' && /\bsept?(?:ember)?\.? (?:the )?(?:11|eleven)/i.test(facing)) && [text, facing].some((t) => (shown ? shown.test(t) : t.includes(written))) ? [...text.matchAll(spoken)].map((m) => ({ ...place(m), value: written })) : [])), spelled = [...without(text, always).matchAll(SPELLED)].map((m) => { const digits = m[0].toLowerCase().split(/[ -]/).map(digit).join(''); return { ...place(m), value: Number(digits), digits, spelled: digits } }).filter((m) => /^\d*$|^\d{3}/.test(m.digits) || facing.includes(m.digits)) // "three one point five liter bottles" are three of them // "nine one one", "eight zero two point one one", "eight oh two dot eleven"
  const dated = datesIn(without(text, [...always, ...spelled]), raw, facing) // "12/5" and "December 5th"
  const plain = without(text, [...always, ...spelled, ...dated]), parts = fractions(plain), dates = new Map(slashes(plain).map((d) => [d.end, d.kind]))
  const found = [...always, ...spelled, ...dated, ...numbers(without(plain, parts), facing), ...parts.map((f) => ({ ...f, value: f.whole ? f.value : `${f.top}/${f.low}`, part: !f.whole && !f.share && f.top < f.low && f.value, day: !f.whole && /\//.test(f.text) && dates.get(f.end), told: /[a-z]/i.test(f.text) && !f.share }))].sort((a, b) => a.start - b.start)
  for (let i = found.length - 1; i > 0; i--) { const [n, f] = [found[i - 1], found[i]]; if (f.part && Number.isInteger(n.value) && !n.unit && !n.ordinal && /^ and $/i.test(text.slice(n.end, f.start))) found.splice(i - 1, 2, { ...n, digits: undefined, value: n.value + f.part, end: f.end }) } // "three and a quarter"
  for (const n of found) {
    words(at, n.start); at = n.end
    if (n.date) {
      const [, month, day, year] = n.date, part = (value, from, size, more) => out.push({ text: raw.slice(from, from + size), key: String(value), sound: '', start: from, end: from + size, date: true, ...more }), days = n.start + month.length + 1
      part(MONTHS[month - 1], n.start, month.length, { kind: 'word', sound: soundOf(MONTHS[month - 1]), also: [MONTHS[month - 1].slice(0, 3)], ...(n.guess && { guess: true }) }); part(Number(day), days, day.length, { kind: 'number', value: Number(day), either: true, order: false, plural: false }); if (year) part(Number(year), n.end - 4, 4, { kind: 'number', value: Number(year), digits: year, order: false, plural: false })
      continue
    }
    out.push({ kind: 'number', text: raw.slice(n.start, n.end).replace(/[,.]+$/, ''), value: n.value, digits: n.digits, spelled: n.spelled, day: n.day, told: n.told, unit: n.unit, order: Boolean(n.ordinal), either: Boolean(n.roman) || AFTER_MONTH.test(text.slice(0, n.start)) || BEFORE_MONTH.test(text.slice(n.end)), plural: Boolean(n.plural), key: String(n.value), sound: '', start: n.start, end: n.end, clock: /^:\d\d(?!\d)/.test(text.slice(n.end)), time: text[n.end] === ':' || text[n.start - 1] === ':' })
  }
  words(at, text.length); return out
}

/** 'same', 'near', 'like', 'cut' or null; see spelling.js. */
function stand(a, b) {
  if (a.kind === 'number' && b.kind === 'number') {
    if (a.plural && b.plural) { const [x, y] = [a.value, b.value].sort((p, q) => p - q); return x === y || (x < 100 && x === y % 100 && y >= 1900 && y < 2000) ? 'same' : x < 100 && x === y % 100 && y >= 2000 ? 'near' : null } // "the 1990s" and "the nineties"
    if ([a, b].some((n) => n.unit === 'cent') && [a, b].some((n) => n.unit === 'USD') && Math.round(a.value * (a.unit === 'USD' ? 100 : 1)) === Math.round(b.value * (b.unit === 'USD' ? 100 : 1))) return 'same' // "$0.50" and "50 cents"
    if (a.value !== b.value || (a.unit !== b.unit && !([a.unit, b.unit].includes('pound') && [a.unit, b.unit].some((x) => x === 'lb' || x === 'GBP')))) return null // "pounds" can be money and weight
    if (a.day && b.told) { if (a.day === 'date') return null; if (a.day === 'either') return 'near' } // "due 3/4" is a date, not three quarters
    if (b.day === 'date' && a.told) return 'near'
    const [x, y] = [a, b].map((n) => (n.digits ?? '').replace(/^0(?=\.)/, '')), zero = /^0\d/ // the same worth, other figures: "0472" and "472", "version 3.10" and "3.1"
    if (x !== y && !a.time && !b.time) { if ((zero.test(x) || zero.test(y)) && !a.either && !b.either) return Math.max(x.length, y.length) > 2 ? null : 'near'; if (x && y && x.length > 15) return null; if (x.includes('.') && y.includes('.') && !a.unit) return 'near' }
    return a.plural !== b.plural || (a.order !== b.order && !a.either && !b.either) ? 'near' : 'same'
  }
  if (a.kind === 'number' || b.kind === 'number') { const [n, w] = a.kind === 'number' ? [a, b] : [b, a]; if (n.key === '1/2' && w.key === 'half' && n.day === 'either') return 'near'; return (!n.order && !n.unit && !n.plural && (SAME_SOUND[n.value]?.includes(w.key) || w.key === (n.digits ?? n.key) || (n.key === '1/2' && w.key === 'half' && !/date|either/.test(n.day)))) || ((n.order || n.either) && PLACE[n.value] === w.key) ? 'same' : null }
  if (a.kind === 'sign' || b.kind === 'sign') return a.key.normalize('NFKC') === b.key.normalize('NFKC') || RAISED[a.key]?.test(b.key) || RAISED[b.key]?.test(a.key) ? 'same' : null
  if (a.key !== b.key && (a.perhaps === b.key || b.perhaps === a.key)) return a.short && a.short === b.short ? 'same' : 'near'
  if (NEGATIVE.test(a.key) || NEGATIVE.test(b.key)) return a.key === b.key ? 'same' : null
  if (a.short && a.short === b.short) return 'same'
  if (a.key === b.key && (recast(a, b) || Boolean(a.guess) !== Boolean(b.guess))) return 'near'
  return stands(a, b)
}
const WORTH = { same: 1, near: 0.9, like: 0.8, cut: 0.4 }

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

/** Letters and figures pushed together. What a figure is worth stays in: its sign, its unit and the stroke of a fraction. */
const joined = (some) => some.map((u) => (u.spelled ? u.spelled : u.kind === 'number' && u.text.includes('/') ? u.key : u.kind === 'number' ? `${u.value < 0 ? '-' : ''}${u.digits && !u.order && !u.plural ? u.digits : u.text.toLowerCase().replace(/(?<!\d)\.|\.(?!\d)|[^a-z0-9./]/g, '')}${u.unit ? `[${u.unit}]` : ''}` : u.kind === 'sign' ? u.key : u.key.replace(/[^\p{L}\d]/gu, ''))).join('')
/** Said the same in one word or two, little words and all. */
const APART = new Set(list('into onto login logon logout checkin signin plugin addon maybe awhile alot standby everyone anyone someone'))
/** May these words be read as one? "ink jet" may. "a typical", "now here" and "to get her" say something else when they are pushed together, and so do the numbers in "verses 2-3". */
const mayJoin = (some) => some.length < 2 || APART.has(joined(some)) || (some.every((u) => u.kind === 'number') ? some[0].clock || (some.length > 2 && some.every((u) => u.key.length === 1)) || joined(some).length >= 7 : some.every((u) => u.key.length === 1)) || some.every((u) => u.kind === 'word') && !(some.some((u) => SMALL.has(u.key) || NEGATIVE.test(u.key) || u.key === 'now') || some.some((u, i) => u.key === 're' && /^(?:sign|sent|cover|form|lease|creat|sort|strain|bound)/.test(some[i + 1]?.key ?? '')))
const TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const DIGITS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const DIGIT = `(?:\\d|oh|zero|${DIGITS.join('|')})`, PAIRS = [['24/7', /\b(?:24[/ -]7|twenty[ -]four[ -]seven)\b/gi], ['50/50', /\b(?:50[/ -]50|fifty[ -]fifty)\b/gi], ['9/11', /\b(?:9[/ ]11|nine[ -]eleven)\b/gi], ['401(k)', /\b(?:401|four[ -]oh[ -]one) ?\(?k(?:\)|\b)/gi, /401 ?\(?k/i], ['501(c)(3)', /\b(?:501|five[ -]oh[ -]one) ?\(?c\)? ?\(?(?:3|three)(?:\)|\b)/gi, /501 ?\(?c/i], ['20/20', /\b(?:20[/ -]?20|twenty[ -]twenty)\b/gi]], SPELLED = new RegExp(`\\b(?:${DIGIT}(?:[ -]${DIGIT})+[ -](?:point|dot)(?:(?:[ -]${DIGIT})+|[ -](?:${TEENS.join('|')}))|${DIGIT}(?:[ -]${DIGIT}){2,})\\b`, 'gi'), digit = (w) => (/\d/.test(w) ? w : w === 'point' || w === 'dot' ? '.' : w === 'oh' || w === 'zero' ? 0 : TEENS.includes(w) ? TEENS.indexOf(w) + 10 : DIGITS.indexOf(w) + 1)
/** Live speech-to-text can break a number where a phrase ends: "14. 7 billion" is 14.7 billion. */
export function mend(text, approved = '') {
  const asked = approved.toLowerCase(), unless = (to) => (m, ...g) => (asked.includes(m.toLowerCase()) ? m : to(...g)) // words that were approved just so are not broken
  return text.replace(/\b(\d{1,3}(?:,\d{3})*)\. 0(?= [a-z])/g, unless((a) => a)).replace(/\b(\d{1,3})\. (\d{1,2})(?= (?:thousand|million|billion|trillion|percent|%))/g, unless((a, b) => `${a}.${b}`)).replace(/\b(\d{1,3})\. (\d{1,2})(?= (?:[kMG]Hz|[KMG]bps|[km]g|[kcm]m|mph|kph|degrees)\b)/g, (m, a, b) => (asked.includes(`${a}.${b}`) ? `${a}.${b}` : m)) // "dose 2. 50 mg" is the end of a sentence
  .replace(/\b(\d{1,3})\. (\d{1,2}[a-z])\b/g, unless((a, b) => `${a}.${b}`)) // "802. 11n"
  .replace(/\b(\d{1,3})\. (\d{1,2}) ([a-z])\b/g, (m, a, b, c) => (asked.includes(`${a}.${b}${c}`) ? `${a}.${b}${c}` : m)) // "802. 11 g", and only where a code like that was approved
  .replace(/\b(one|two|three|four|five|six|seven|eight|nine) 1(\d\d)(?= (?:years?|people|dollars|euros|pounds|percent|miles|kilomet\w+|met\w+|days|members|students)\b)/gi, unless((a, b) => `${DIGITS.indexOf(a.toLowerCase()) + 1}${b}`))
}

/** Lines up one reading with the approved words. `level`: 0 the word is there, 1 a little word is not, 2 a word that matters is not. `note`: it is there, but written another way. */
/** Which of the words written in place of `missed` stands for which: "Maria teaches" and "Marie reaches". In order, and by sound. */
function share(missed, gap) {
  if (missed.length * gap.length > 200) return null
  const done = new Map(), best = (m, g) => {
    if (m === missed.length) return { score: g === gap.length ? 0 : -Infinity, parts: [] }
    const id = m * 1000 + g; if (done.has(id)) return done.get(id)
    let top = { score: -Infinity, parts: [] }
    for (let size = 0; size <= gap.length - g; size++) { const rest = best(m + 1, g + size), like = size ? alike(missed[m].sound || missed[m].key, soundOf(joined(gap.slice(g, g + size)))) : 0, score = rest.score + like - 0.2 * Math.abs(size - 1); if (score > top.score) top = { score, parts: [gap.slice(g, g + size), ...rest.parts] } }
    done.set(id, top); return top
  }
  return best(0, 0).parts
}
function oneCheck(approved, reading) {
  const text = mend(reading, approved), A = units(approved, text), B = units(text, approved); if (B.length) B.at(-1).last = true
  const place = align(A, B), how = place.map((p, i) => (p < 0 ? null : stand(A[i], B[p]))), there = how.map((h) => h && h !== 'cut'), used = new Set(place.map((p) => B[p]))
  const note = how.map((h, i) => (h && h !== 'same' ? { how: h, to: i, text: B[place[i]].text, key: B[place[i]].key, start: B[place[i]].start, end: B[place[i]].end } : null)), near = new Array(A.length), groups = []
  // "the dog is" and "the dog's"
  A.forEach((u, i) => {
    const w = B[place[i]], after = B[place[i] + 1]; if (note[i]?.how !== 'near' || w.key !== u.key) return
    if (w.owns && !u.owns && /^(?:is|has)$/.test(A[i + 1]?.key ?? '') && !there[i + 1]) { there[i + 1] = true; note[i] = null } else if (u.owns && !w.owns && /^(?:is|has)$/.test(after?.key ?? '') && !used.has(after)) { used.add(after); note[i] = null }
  })
  // "3/4" and "March 4th", where it could be a part too: one thing, told whole
  A.forEach((u, i) => { const w = B[place[i]], day = B[place[i + 1]]; if (note[i] && (u.guess || w.guess) && there[i + 1] && !note[i + 1] && place[i + 1] === place[i] + 1) note[i] = { ...note[i], to: i + 1, text: text.slice(w.start, day.end), end: day.end } })
  // "1/2 tablet" and "half a tablet"
  A.forEach((u, i) => { const w = B[place[i]], after = B[place[i] + 1]; if (!w || !there[i] || u.kind === w.kind || ![u.key, w.key].includes('half')) return; if (/^an?$/.test(A[i + 1]?.key ?? '')) there[i + 1] = true; if (/^an?$/.test(after?.key ?? '')) used.add(after) })
  for (let i = 0; i < A.length; i++) {
    if (there[i]) continue
    let j = i; while (j + 1 < A.length && !there[j + 1]) j++
    const from = A.slice(0, i).findLastIndex((_, k) => place[k] >= 0), to = place.findIndex((p, k) => k > j && p >= 0), gap = B.slice(from < 0 ? 0 : place[from] + 1, to < 0 ? B.length : place[to]), missed = A.slice(i, j + 1)
    for (let t = i; t <= j; t++) near[t] = gap
    // The same thing written apart or together: "inkjet" and "ink jet".
    for (let a = 0; a < missed.length; a++) for (let size = Math.min(4, missed.length - a); size > 0; size--) {
      const some = missed.slice(a, a + size), hit = mayJoin(some) && sameJoined(gap.filter((w) => !used.has(w)), some); if (!hit) continue
      for (let t = 0; t < size; t++) { there[i + a + t] = true; note[i + a + t] = null }
      if (hit.how !== 'same') note[i + a] = { how: hit.how, to: i + a + size - 1, text: text.slice(hit.words[0].start, hit.words.at(-1).end), key: joined(hit.words), start: hit.words[0].start, end: hit.words.at(-1).end }
      for (const w of hit.words) used.add(w)
      groups.push({ a: [i + a, i + a + size - 1], b: [B.indexOf(hit.words[0]), B.indexOf(hit.words.at(-1))] }); a += size - 1; break
    }
    i = j
  }
  // The signs between the words: "9-5", "1:10", "amy_ross@mail.com".
  const pairs = []; let done = -1
  for (let i = 0; i < A.length; i++) { const g = groups.find((x) => i >= x.a[0] && i <= x.a[1]) ?? (there[i] && place[i] >= 0 ? { a: [i, i], b: [place[i], place[i]] } : null); if (g && !pairs.includes(g) && g.b[0] > done) { pairs.push(g); done = g.b[1] } }
  const signs = between({ text: approved, units: A }, { text, units: B }, pairs), over = new Array(A.length)
  for (const i of signs.spokenA) { there[i] = true; note[i] = null } for (const i of signs.spokenB) used.add(B[i])
  for (const t of signs.turned) {
    const instead = text.slice(t.instead.start, t.instead.end), spot = { start: t.start, end: t.end }
    if (t.heavy) { there[t.unit] = false; note[t.unit] = null; near[t.unit] = t.instead.words; over[t.unit] = { ...spot, instead } } else if (there[t.unit] && !note[t.unit]) note[t.unit] = { how: 'near', to: Math.max(t.unit, t.last), text: instead, key: instead, start: t.instead.start, end: t.instead.end, spot }
  }
  const level = A.map((u, i) => (there[i] ? 0 : matters(u) || (near[i] ?? []).some((w) => !used.has(w) && swapped(u, w)) ? 2 : 1)), cut = how.map((h, i) => h === 'cut' && !there[i])
  // Words the voice put in on its own. Next to a missed word they are what was said instead of it, so they are not counted twice.
  const instead = (least) => new Set(near.flatMap((gap, i) => (gap && level[i] >= least ? gap : []))), big = instead(2), any = instead(1)
  const extra = B.filter((w) => !used.has(w)), twice = (w) => { const k = B.indexOf(w); return [B[k - 1], B[k + 1]].some((x) => x?.key === w.key) }
  return { text, A, level, cut, note, near, over, share: (from, to) => share(A.slice(from, to + 1), near[from].filter((w) => !used.has(w))), added: extra.filter((w) => NEGATIVE.test(w.key) || (matters(w) && !big.has(w))), little: extra.filter((w) => !matters(w) && !any.has(w) && !twice(w)) }
}
/** The words in `gap` that say the same as `some`: the same letters if there are any, otherwise, for a name, the closest sound. One word against one word was already judged. */
function sameJoined(gap, some) {
  const x = joined(some), sound = some.every((u) => u.name) && !/\d/.test(x) ? soundOf(x) : ''; let found = null, best = 0; if (x.length < 2) return null
  for (let b = 0; b < gap.length; b++) for (let size = 1; size <= 7 && b + size <= gap.length; size++) {
    const words = gap.slice(b, b + size), y = joined(words); if (!mayJoin(words) || (words.length + some.length < 3 && x !== y)) continue; if (x === y) return { how: 'same', words }
    if (sound.length < 3 || x.length < 5 || words.some((w) => SMALL.has(w.key) || w.kind === 'number') || (size !== some.length && (words.some((w) => known(w.key)) || alike(x, y) < 0.72))) continue
    const close = alike(sound, soundOf(y)); if ((close === 1 || (close >= 0.75 && x.length > 5 && sound.length > 3)) && close > best) { best = close; found = { how: close === 1 && ending(x) === ending(y) ? 'near' : 'like', words } }
  }
  return found
}
const matters = (u) => u.kind !== 'sign' && !u.scale && (u.kind === 'number' || u.code || NEGATIVE.test(u.key) || !SMALL.has(u.key)) // the "a" of 802.11a is no little word

/**
 * @param {string} approved
 * @param {(string|null)[]} readings what each separate check wrote down; null = it did not run, '' = it ran and wrote nothing
 * @returns {{ checks: number, empty: number, different: object[], small: object[], said: string, saidMarks: object[], saidOdd: object[], other: string|null, beside: string|null, besideMarks: object[], split: object[] }}
 *   `empty`: how many checks ran and wrote nothing.
 *   `different`: approved words no check heard, with `instead` = what was heard in their place, and `cut` when only their end was missing; names that every check wrote as the same other name; and words every check heard that nobody approved.
 *   `small`: little words that were lost, changed or added, names spelled another way, other forms and cut-off ends, with `by` = how many checks wrote it so, and `form` when it is the same word in another form or spelling.
 *   `second` in either of them: what the other check wrote in that place, when it is not the same.
 *   `said`: the reading closest to the approved line. `saidOdd`: where it alone says something else, when the checks do not agree. `beside`: the other reading, when it says something else about a word that is named. `other`: the same, only when the checks do not agree about a word that matters; `split`: those words, with what the one check wrote instead.
 */
export function compare(approved, readings) {
  const places = [], flat = [...approved.matchAll(/\s+|\S/g)].map((m) => { places.push(m.index); return /\s/.test(m[0]) ? ' ' : m[0] }).join(''), found = compareFlat(flat, readings.map((t) => t?.replace(/\s+/g, ' ')))
  const back = (d) => { const start = places[d.start] ?? approved.length, end = d.end > d.start ? places[d.end - 1] + 1 : start; return { ...d, start, end, text: d.text && approved.slice(start, end) } }
  return flat === approved ? found : { ...found, different: found.different.map(back), small: found.small.map(back), split: found.split.map(back) }
}
const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** How many words a reading has that the approved line does not have letter for letter. "802.11n" and "eight zero two dot eleven n" say the same, but only one of them can be compared at a glance. */
const unlike = (said, approved) => { const all = plain(approved).split(' '); return plain(said).split(' ').filter((w) => !all.includes(w)).length }
function compareFlat(approved, readings) {
  const R = readings.filter((t) => t != null).map((t) => oneCheck(approved, t.trim())), end = { text: '', start: approved.length, end: approved.length }
  if (!R.length) return { checks: 0, empty: 0, different: [], small: [], said: '', saidMarks: [], saidOdd: [], other: null, beside: null, besideMarks: [], split: [] }
  // "it's" can be one word against one reading and two against the other, so a word is known by its place in the text.
  const A = R[0].A, meets = (u, w) => u.start < w.end && w.start < u.end
  /** For every word of A, the words of another reading's own list that stand in the same place; "TX" can be "texas" in one and "tx" in the other. What fits nowhere goes to the word before it, so nothing a check wrote is hidden. */
  const covers = R.map((r) => { const out = A.map(() => []); if (r !== R[0]) r.A.forEach((w, k) => { const same = A.findIndex((u) => u.start === w.start && u.key === w.key); if (same >= 0) return out[same].push(k); const over = A.flatMap((u, i) => (meets(u, w) ? [i] : [])); for (const i of over.length ? over : [Math.max(0, A.findLastIndex((u) => u.start <= w.start))]) out[i]?.push(k) }); return out })
  const at = (r, i) => {
    const all = r === R[0] ? [i] : covers[R.indexOf(r)][i]; if (!all.length) return { level: 0, near: [] }
    const k = [...all].sort((x, y) => r.level[y] - r.level[x] || Boolean(r.note[y]) - Boolean(r.note[x]) || x - y)[0], note = r.note[k]
    return { k, level: r.level[k], cut: r.cut[k], near: r.near[k] ?? [], note: note && r !== R[0] ? { ...note, to: Math.max(i, A.findLastIndex((u) => meets(u, r.A[note.to] ?? r.A[k]))) } : note, over: r.over[k] }
  }
  /** What one check wrote in the place of a word. Words that went wrong side by side are told together, unless the other check had only some of them wrong. */
  const shares = new Map(), shareOf = (r, from, to) => { const id = `${R.indexOf(r)} ${from} ${to}`; if (!shares.has(id)) shares.set(id, r.share(from, to)); return shares.get(id) }
  const inPlace = (r, i) => {
    const { k, near } = at(r, i); if (k == null || near.length < 2) return near
    let from = k, to = k; while (from && r.near[from - 1] === near && r.level[from - 1]) from--; while (r.near[to + 1] === near && r.level[to + 1]) to++
    if (from === to) return near
    const row = A.flatMap((u, t) => (meets(u, { start: r.A[from].start, end: r.A[to].end }) ? [t] : [])), apart = R.some((o) => o !== r && row.some((t) => at(o, t).level) && !row.every((t) => at(o, t).level))
    return (apart && shareOf(r, from, to)?.[k - from]) || near
  }
  const extra = (r) => r.added.filter((w) => !(NEGATIVE.test(w.key) && different.some((d) => NEGATIVE.test(d.text.toLowerCase())))), wrote = (gap) => gap.map((w) => w.text).join(' ')
  const lost = (i) => R.every((r) => at(r, i).level === 2 || at(r, i).cut), renamed = (i) => R.length > 1 && R.every((r) => at(r, i).note?.how === 'like' && at(r, i).note.key === at(R[0], i).note?.key)
  const count = (r, f) => A.filter((u, i) => f(at(r, i))).length, order = [...R].sort((a, b) => !a.text - !b.text || count(a, (x) => x.level === 2) + a.added.length - count(b, (x) => x.level === 2) - b.added.length || count(a, (x) => x.level) + a.little.length - count(b, (x) => x.level) - b.little.length || count(a, (x) => x.note) - count(b, (x) => x.note) || unlike(a.text, approved) - unlike(b.text, approved)), best = order[0], second = order.length > 1 && order[1].text ? order[1] : null, different = []
  const here = (i, to = i) => ({ text: approved.slice(A[i].start, A[to].end), start: A[i].start, end: A[to].end, kind: A[i].kind })
  /** What the second check wrote in the same place, when that is something else. */
  const apart = (one, two) => (second && plain(one) !== plain(two) ? { second: two } : {})
  A.forEach((u, i) => {
    if (different.some((d) => d.start === u.start)) return // "can't" is two words in one place
    const o = at(best, i).over; if (lost(i)) different.push({ ...here(i), text: u.text, instead: wrote(inPlace(best, i)), ...(second && apart(wrote(inPlace(best, i)), wrote(inPlace(second, i)))), ...(o && { ...o, text: approved.slice(o.start, o.end) }), ...(R.every((r) => at(r, i).cut) && { cut: true }) }); else if (renamed(i)) different.push({ ...here(i, Math.min(at(best, i).note.to, A.length - 1)), instead: at(best, i).note.text, ...(second && apart(at(best, i).note.text, at(second, i).note.text)) })
  })
  const addedByAll = R.every((r) => extra(r).length)
  const told = (words, there) => words.every((w) => there.some((d) => d.instead.split(' ').includes(w.text))) // already named as what came instead of another word
  if (addedByAll && !told(extra(best), different)) { const text = (r) => extra(r).reduce((out, w, i, all) => { const from = i && all[i - 1].end; return !i ? w.text : /[\p{L}\d]/u.test(r.text.slice(from, w.start)) ? `${out} … ${w.text}` : out + r.text.slice(from, w.end) }, ''); different.push({ ...end, kind: 'added', instead: text(best), ...(second && apart(text(best), text(second))) }) }
  const marksOf = (words) => [...new Map(words.map((w) => [w.start, { start: w.start, end: w.end }])).values()].sort((a, b) => a.start - b.start)
  const noted = (r, i) => { const n = at(r, i).note; return n ? [{ start: n.start, end: n.end }] : [] }
  /** What stands in one reading where approved words should be, in the order of the text. */
  const wrongIn = (r) => marksOf([...A.flatMap((u, i) => (at(r, i).level === 2 && !at(r, i).cut ? at(r, i).near : [])), ...extra(r)])
  const saidMarks = marksOf([...A.flatMap((u, i) => (lost(i) ? at(best, i).near : renamed(i) ? noted(best, i) : [])), ...(addedByAll ? extra(best) : [])])
  const alone = (r, i) => at(r, i).level === 2 && !at(r, i).cut && !lost(i), odd = (r) => A.some((u, i) => alone(r, i)) || (!addedByAll && extra(r).length > 0)
  // Quieter notes. Shown, but not counted as a different word.
  const small = []
  A.forEach((u, i) => {
    if (lost(i) || renamed(i)) return
    const by = order.filter((r) => !alone(r, i) && (at(r, i).level === 1 || at(r, i).note || at(r, i).cut)); if (!by.length) return
    const x = at(by[0], i), entry = { ...here(i, x.note ? Math.min(x.note.to, A.length - 1) : i), ...(x.note?.spot && { ...x.note.spot, text: approved.slice(x.note.spot.start, x.note.spot.end) }), instead: x.note?.text ?? wrote(inPlace(by[0], i)), ...(by.length > 1 && apart(x.note?.text ?? wrote(inPlace(by[0], i)), at(by[1], i).note?.text ?? wrote(inPlace(by[1], i)))), by: by.length, ...(by.length < R.length && { check: order.indexOf(by[0]) }), form: by.every((r) => at(r, i).cut || (at(r, i).note && at(r, i).note.how !== 'like')) }, last = small.at(-1); delete entry.kind
    if (last && !x.note && last.instead === entry.instead && last.second === entry.second && last.by === entry.by && last.check === entry.check && !approved.slice(last.end, entry.start).trim()) Object.assign(last, { end: entry.end, text: approved.slice(last.start, entry.end) }); else if (last && last.start === entry.start && last.end === entry.end && last.by === entry.by && last.instead !== entry.instead) last.instead += ` ${entry.instead}`; else small.push(entry)
  })
  for (const w of R.flatMap((r) => r.little)) if (!small.some((d) => !d.text && d.instead.toLowerCase() === w.text.toLowerCase())) small.push({ ...end, instead: w.text, form: false, by: R.filter((r) => r.little.some((x) => x.key === w.key)).length, ...(R.length > 1 && !R.every((r) => r.little.some((x) => x.key === w.key)) && { check: order.findIndex((r) => r.little.some((x) => x.key === w.key)) }) })
  const other = order.length > 1 && order.some(odd) ? order[1] : null
  const split = other ? order.flatMap((r, check) => { if (!r.text) return []; const changed = A.flatMap((u, i) => (alone(r, i) && !(i && A[i - 1].start === u.start && alone(r, i - 1)) ? [{ text: u.text, start: u.start, end: u.end, instead: wrote(inPlace(r, i)), ...(at(r, i).over && { ...at(r, i).over, text: approved.slice(at(r, i).over.start, at(r, i).over.end) }), check }] : [])); return [...changed, ...(addedByAll ? [] : extra(r).filter((w) => !told([w], [...changed, ...different])).map((w) => ({ ...end, instead: w.text, check })))] }) : []
  const beside = order.length > 1 && order[0].text && (other || !order[1].text || [...different, ...small].some((d) => d.second != null) || small.some((d) => d.check != null)) ? order[1].text : null
  // "when" that came out as "would": the little word is gone and the new one matters. That is one change, told in its own place, not a word that was added.
  for (const list of [different, split]) list.forEach((d, i) => {
    const k = d.text ? -1 : small.findIndex((x) => x.text && !x.form && x.check === d.check && x.instead === d.instead && x.second === d.second); if (k < 0) return
    const { by, form, ...swap } = small.splice(k, 1)[0]; list[i] = swap
  })
  different.sort((a, b) => a.start - b.start)
  return { checks: R.length, empty: R.filter((r) => !r.text).length, different, small, said: best.text, saidMarks, saidOdd: other ? wrongIn(best) : [], other: other?.text ?? null, beside, besideMarks: beside == null ? [] : wrongIn(order[1]), split }
}

/** Words that stand next to each other and changed into the same thing are one change, when it is the same check that wrote them so. */
export function changes({ different }, text) {
  const out = []
  for (const one of different) {
    if (one.text && out.at(-1)?.end >= one.end && out.at(-1).start <= one.start) continue // its letter is named with the code already
    const less = one.text && /^\p{L}$/u.test(one.text) ? text.slice(0, one.start).match(/\d+\.\d+$/)?.[0].length ?? 0 : 0, more = one.text ? rest(text, one) : 0, start = one.start - less, end = one.end + more, d = less || more ? { ...one, start, end, text: text.slice(start, end) } : one
    const last = out.at(-1); if (last && d.text && last.text && last.check === d.check && last.instead === d.instead && last.second === d.second && d.start >= last.end && !/[\p{L}\d]/u.test(text.slice(last.end, d.start))) Object.assign(last, { end: d.end, text: text.slice(last.start, d.end) }); else out.push({ ...d })
  }
  return out
}
/** What belongs to a code or a unit and is written against it: the "a" of "802.11a", the "/s" of "600Mbit/s". */
const rest = (text, d) => (/\d\.\d+$/.test(d.text) ? text.slice(d.end).match(/^\p{L}(?![\p{L}\d])/u) : /\d\s?$/.test(text.slice(0, d.start)) ? text.slice(d.end).match(/^\/(?:s|h|min|sec)\b/) : null)?.[0].length ?? 0

/** One word for the state of a line. "none" is only given when two separate checks both wrote every word that was approved. */
export function verdict({ checks, empty, different, other, small }) {
  if (!checks) return 'unchecked'
  if (checks < 2) return 'one-check' // a single check is often wrong on its own, so it never decides
  if (different.length || empty === checks) return 'different'
  return empty || other != null ? 'two-ways' : small.length ? 'small' : 'none'
}
