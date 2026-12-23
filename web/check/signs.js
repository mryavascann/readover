/**
 * What stands between the words: the dash of "9-5", the colon of "1:10", the underscore in an address, a star.
 * The words are compared elsewhere; here every sign that was approved has to come back, as a sign or as the word it is said as.
 */

/** What a sign is said as. */
const SAID = { '-': 'to through until till thru dash hyphen', ':': 'to colon', '/': 'over slash forward per or out of a an', '.': 'dot point period', '_': 'underscore', '*': 'star asterisk', '#': 'hashtag hash number pound', "'": 'feet foot', '"': 'inches inch in', '★': 'star stars' }
const says = (sign, key) => Boolean(SAID[sign]?.split(' ').includes(key))
const ADDRESS = /[^\s,;!?"“”()]*(?:@[\p{L}\d]|:\/\/|\bwww\.)[^\s,;!?"“”()]*|(?<![\p{L}\d._-])[\p{L}\d_-]+(?:\.[\p{L}\d_-]+)*\.(?:com|org|net|edu|gov|info|app|dev|tv|io|co|us|uk|ca|au|de|eu|me)\b(?:\/[^\s,;!?"“”()]*)?|#\p{L}[\p{L}\d_]*|[\p{L}\d]+_[\p{L}\d_]+/giu
/** Addresses, handles and tags, without the full stop that ends the sentence. */
export const addresses = (text) => [...text.matchAll(ADDRESS)].map((m) => ({ start: m.index, end: m.index + m[0].replace(/[.:'’]+$/, '').length }))

/** The signs in text[from, to), with their places. `skip`: words standing there that are counted on their own. */
function signsIn(text, from, to, skip, zones) {
  const out = []
  for (let k = from; k < to; k++) {
    if (skip.some((w) => k >= w.start && k < w.end)) continue
    const c = text[k].replace(/[−–‑—]/, '-').replace(/[’′]/, "'").replace('″', '"').replace('☆', '★'), before = text[k - 1] ?? ' ', after = text[k + 1] ?? ' ', tight = /\S/.test(before) && /\S/.test(after), inside = zones.some((z) => k >= z.start && k < z.end)
    const counts = c === '-' ? tight || /\s/.test(before + after) : c === ':' ? inside || (tight && /[\p{L}\d]/u.test(after)) : c === '.' ? inside : c === '/' || c === '_' ? true : c === '*' ? /\d/.test(before + after) : c === '#' ? /[\p{L}\d]/u.test(after) : c === "'" ? /\d/.test(before) : c === '"' ? /\d/.test(before) && !((text.slice(0, k).match(/["“]/g) ?? []).length % 2) : c === '★' ? /[\d★☆]/.test(before) : false
    if (counts && !(c === '★' && out.at(-1)?.sign === '★')) out.push({ sign: c, at: k, wide: c === '-' && !tight })
  }
  return out
}

const feet = (text, u) => figure(u) && /\d\s?['’′]\s?$/.test(text.slice(0, u.start))
const DAY = /^(?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/, HOUR = /^[ap]m$/
const figure = (u) => u?.kind === 'number' || u?.key === 'one', ranges = (u) => figure(u) || (u?.kind === 'word' && (DAY.test(u.key) || HOUR.test(u.key)))
const PHONE = /\b(?:call|text|phone|fax|tel|telephone|dial|ring|number|vp|videophone|hotline|voice|reach|contact|sms)\b/i
/** A telephone number or a whole date: seven figures or more, however they are grouped. Two years are not, and neither is "500-1000 mg". */
const PEOPLE = /^\s*(?!(?:today|tonight|tomorrow|now|for|or|to|and|at|if|when|before|after|by|from|with|in|on|is|was|during|until|anytime|instead|then|so|because)\b)(?:\p{Ll}|Deaf\b)/u // "reach 500-1000 families"
function many(text, from, to) { while (from > 0 && /[\d\-–./ ]/.test(text[from - 1])) from--; while (to < text.length && /[\d\-–./ ]/.test(text[to])) to++; const row = text.slice(from, to).trim().replace(/\.$/, ''); if (/^\d{1,2}([-/.])\d{1,2}\1\d{2,4}$/.test(row)) return true
  const groups = row.match(/\d+/g) ?? [], [p, q] = groups; if (/[,$€£%]/.test(row) || groups.join('').length < 7) return false
  if (groups.length !== 2) return true
  if (p.length > 4 || q.length > 4) return p.length < 5 && q.length > 5
  return p.length !== q.length && ((PHONE.test(text) && !(Number(q) > Number(p) && /0$/.test(p) && /0$/.test(q) && PEOPLE.test(text.slice(to)))) || !(Number(q) > Number(p) && /0$/.test(p) && /0$/.test(q)))
}
const MIXED = /\b(?:mix|ratio|dilut\w*|bleach|soap|solution|vinegar|shampoo|concentrat\w*|strength)\b/i, COUNTED = /\b(?:scale|odds|score|won|lost|beat|parts?|slope|ramp|map|model)\b/i
const LEADS = /\b(?:at|by|from|until|till|before|after|around|about|since|past|between|and|to|or|noon|o'clock|leaves|starts|ends|opens|closes|it is|it's|it was|time is|john|matthew|mark|luke|acts|romans|genesis|exodus|psalms?|proverbs|isaiah|corinthians|ephesians|hebrews|james|peter|revelation|verses?|chapter)\s+(?:about\s+|around\s+)?$/i
/** "Meet at 6:30" and "the 2:30 slot" are times; "mix bleach 1:10" is not. `sure`: only when the words around it say so. */
export function isTime(text, start, end, sure) {
  if (/^(?::\d\d)?\s*(?:[ap]\.?m\b|o'clock|sharp|tonight|tomorrow|today)/i.test(text.slice(end)) || /^(?:[-–]|\s+(?:to|until|till|and)\s+)\d{1,2}(?::\d\d)?\s*[ap]\.?m\b/i.test(text.slice(end))) return true
  if (MIXED.test(text)) return false
  return LEADS.test(text.slice(0, start)) || (!sure && !COUNTED.test(text) && /^(?:1?\d|2[0-3])[: ][0-5]\d(?!\d)/.test(text.slice(start)) && !/^1[: ][125]0/.test(text.slice(start)))
}

/**
 * Looks at every place where two matched words follow each other in both texts.
 * @param {{text:string, units:object[]}} a approved
 * @param {{text:string, units:object[]}} b what a check wrote
 * @param {{a:[number, number], b:[number, number]}[]} pairs which units stand for which, in order
 * @returns {{spokenA:number[], spokenB:number[], turned:object[]}} units that only name a sign the other text shows, and the places where a sign was lost or changed. `heavy`: another figure or time was said.
 */
export function between(...texts) {
  const pairs = texts.pop(), [a, b] = texts.map((t) => ({ ...t, text: t.text.replace(/(\d):00(?![\d:])/g, '$1   ') })) // "5:00 p.m." and "5 PM"
  const zonesA = addresses(a.text), zonesB = addresses(b.text), out = { spokenA: [], spokenB: [], turned: [] }
  const steps = [{ a: [-1, -1], b: [-1, -1] }, ...pairs, { a: [a.units.length, a.units.length], b: [b.units.length, b.units.length] }]
  const look = (from, to, inner) => {
    const [i, j] = inner ? [from.a[0], from.a[1]] : [from.a[1], to.a[0]], [p, q] = inner ? [from.b[0], from.b[1]] : [from.b[1], to.b[0]], [X, Y] = [a.units[i], a.units[j]], [P, Q] = [b.units[p], b.units[q]]
    const skipA = a.units.slice(i + 1, j), skipB = b.units.slice(p + 1, q), area = (t, x, y) => [inner ? x.start : x?.end ?? 0, inner ? y.end : y?.start ?? t.length]
    const [a0, a1] = area(a.text, X, Y), [b0, b1] = area(b.text, P, Q), own = (skip, x, y) => (inner ? [...skip, x, y].filter((u) => u.kind === 'number' || u.kind === 'word') : skip)
    let A = signsIn(a.text, a0, a1, own(skipA, X, Y), zonesA), B = signsIn(b.text, b0, b1, own(skipB, P, Q), zonesB)
    const inA = zonesA.find((z) => A.some((s) => s.at >= z.start && s.at < z.end)), inB = zonesB.find((z) => B.some((s) => s.at >= z.start && s.at < z.end)), address = inA ?? inB
    const range = (ranges(X) && ranges(Y)) || (/^[A-Z]$/.test(X?.text ?? '') && /^\d/.test(Y?.text ?? '')) || (/^\p{Lu}/u.test(X?.text ?? '') && /^\p{Lu}/u.test(Y?.text ?? '')), clock = figure(X) && a.text[X.end] === ':' && isTime(a.text, X.start, Y?.end ?? X.end, inner && (i === j || p === q))
    if (!inner) { // "dot", "to", "star": the word for a sign the other text shows
      const explain = (signs, words, first, spoken) => { const named = new Set(); words.forEach((w, k) => { const s = signs.find((x) => says(x.sign, w.key) && !(/^(?:to|through|until|till|thru)$/.test(w.key) && ((x.sign === '-' && !range && !x.wide) || (x.sign === ':' && clock)))); if (s) { named.add(s); spoken.push(first + 1 + k) } }); return signs.filter((s) => !named.has(s)) }
      const restA = explain(A, skipB, p, out.spokenB), restB = explain(B, skipA, i, out.spokenA); A = restA; B = restB
      if (skipA.some((_, k) => !out.spokenA.includes(i + 1 + k)) || skipB.some((_, k) => !out.spokenB.includes(p + 1 + k))) return // other words stand here, and they are shown already
    }
    const [x, y] = [A, B].map((s) => s.map((t) => t.sign).join('')); if (x === y) return
    const all = x + y, leads = /^[*#]+$/.test(all) && Y, tails = /^['"★]+$/.test(all) && X // "*67" belongs to what follows, "4★" to what came before
    const spot = (first, second, signs, zone) => (zone ? { start: zone.start, end: zone.end } : { start: Math.min(...[!leads && first?.start, (leads || !first) && second?.start, signs[0]?.at].filter(Number.isInteger)), end: Math.max(...[!tails && second?.end, (tails || !second) && first?.end, signs.length && signs.at(-1).at + 1].filter(Number.isInteger)) })
    const turn = (heavy) => { const unit = leads || !X ? j : i; out.turned.push({ unit, last: tails || !Y ? i : j, ...spot(X, Y, A, inA), instead: { ...spot(P, Q, B, inB), words: [P, Q].filter(Boolean) }, heavy }) }
    if ((X?.date && Y?.date) || (P?.date && Q?.date)) return // "12/5" and "December 5th"
    if (address) return turn(false)
    if (figure(X) && figure(Y) && P && !/[:*#]/.test(x + y) && ((many(a.text, X.start, Y.end) && (many(b.text, P.start, (Q ?? P).end) || !y)) || (many(b.text, P.start, (Q ?? P).end) && !x))) return // a telephone number
    if (figure(X) && figure(Y) && (figure(P) || inner)) {
      const [u, v] = [x, y].map((s) => s.replace(/['"★*#_]/g, ''))
      if (/['"]/.test(x) && !y) return // "five ten"
      const solid = inner && p === q
      if (clock && !v) return // "6:30", "6 30", "630"
      if (solid) return turn(true)
      if (u === ':' && v === '-' && !clock) return // "won 3:1", "won 3-1"
      if (!x && v === ':' && isTime(b.text, P.start, Q.end, inner && (i === j || p === q))) return // "6 30" and "6:30"
      return turn(v === ':' && u !== ':')
    }
    const loose = /^[-/:]*$/
    if (loose.test(x) && loose.test(y) && !((ranges(X) && ranges(Y)))) return // "3-year-old", "he/she", "12-B"
    if ((/^['"]+$/.test(x) && !y && feet(a.text, X)) || (/^['"]+$/.test(y) && !x && feet(b.text, P))) return // the inches of 5'4"
    turn(false)
  }
  for (let k = 1; k < steps.length; k++) {
    const [last, next] = [steps[k - 1], steps[k]]; if (last.b[1] < next.b[0]) look(last, next)
    if (a.units[next.a[0]] && (next.a[0] !== next.a[1] || next.b[0] !== next.b[1])) look(next, next, true) // several words that were read as one
  }
  return out
}
