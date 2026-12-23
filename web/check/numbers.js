/** Finds the numbers in an English sentence and what they are worth: "ten million" = "10 million", "twenty sixteen" = 2016. */
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
const SCALE = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 }
const ORDINAL = { fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30, fortieth: 40, fiftieth: 50, sixtieth: 60, seventieth: 70, eightieth: 80, ninetieth: 90 }
const ORDINAL_TAIL = { first: 1, second: 2, third: 3, ...ORDINAL } // only inside "twenty first"
const MONEY = { dollar: 'USD', dollars: 'USD', buck: 'USD', bucks: 'USD', euro: 'EUR', euros: 'EUR', pound: 'pound', pounds: 'pound', lb: 'lb', lbs: 'lb', percent: '%', '%': '%', cent: 'cent', cents: 'cent', yen: 'JPY', usd: 'USD', eur: 'EUR', gbp: 'GBP', lira: 'TRY', liras: 'TRY', rupee: 'INR', rupees: 'INR' }
const SIGN = { $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₺': 'TRY', '₹': 'INR', '¢': 'cent' }, OTHER_DOLLAR = { A: 'AUD', C: 'CAD', australian: 'AUD', canadian: 'CAD' }, SHORT_SCALE = { k: 1e3, m: 1e6, b: 1e9 }

const PARTS = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4, fifth: 5, fifths: 5, sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10 }
const GLYPH = { '½': [1, 2], '⅓': [1, 3], '⅔': [2, 3], '¼': [1, 4], '¾': [3, 4], '⅕': [1, 5], '⅖': [2, 5], '⅗': [3, 5], '⅘': [4, 5], '⅙': [1, 6], '⅚': [5, 6], '⅛': [1, 8], '⅜': [3, 8], '⅝': [5, 8], '⅞': [7, 8] }
const FRACTION = new RegExp(`(?:(?<![\\d/.,])(?<before>\\d{1,3}) ?)?(?<glyph>[${Object.keys(GLYPH).join('')}])|(?<![\\d/.,])(?:(?<whole>\\d{1,3})[ -])?(?<top>\\d{1,2})/(?<low>\\d{1,2})(?![\\d/])|\\b(?<count>one|two|three|four|five|six|seven|eight|nine|a(?= quarter\\b| (?:third|fifth|sixth|eighth|tenth) of\\b))[ -](?<part>${Object.keys(PARTS).join('|')})\\b`, 'gi')
const OUT_OF = new RegExp(`\\b(\\d{1,2}|${Object.keys(ONES).join('|')}) out of (\\d{1,2}|${Object.keys(ONES).join('|')})\\b`, 'gi')
/** "1/5", "one fifth", "three quarters", "7 out of 10". Dates such as 9/11 are read the same way on both sides, so they still compare. */
export function fractions(text) {
  const said = [...[...text.matchAll(/\bone and (a|one|two|three|four|five|seven) (thirds?|quarters?|fourths?|fifths?|eighths?)\b/gi)].map((m) => [m, ONES[m[1].toLowerCase()] ?? 1, PARTS[m[2].toLowerCase()]]).map(([m, top, low]) => ({ value: 1 + top / low, whole: 1, top, low, share: true, text: m[0], start: m.index, end: m.index + m[0].length })), ...[...text.matchAll(OUT_OF)].map((m) => { const [top, low] = [m[1], m[2]].map((w) => ONES[w.toLowerCase()] ?? Number(w)); return { value: top / low, whole: 0, top, low, share: true, text: m[0], start: m.index, end: m.index + m[0].length } })]
  return [...said, ...text.matchAll(FRACTION)].flatMap((m) => {
    if (m.share) return [m]
    if (said.some((w) => m.index < w.end && m.index + m[0].length > w.start)) return []
    if (m.groups.glyph) { const [top, low] = GLYPH[m.groups.glyph], whole = Number(m.groups.before ?? 0); return [{ value: whole + top / low, whole, top, low, text: m[0], start: m.index, end: m.index + m[0].length }] }
    const g = m.groups, top = g.top ? Number(g.top) : (ONES[g.count.toLowerCase()] ?? 1), low = g.low ? Number(g.low) : PARTS[g.part.toLowerCase()]
    if (!low || (g.part && top > 1 && !/s$/i.test(g.part))) return [] // "two third" is not a fraction
    const whole = top < low ? Number(g.whole ?? 0) : 0, start = m.index + (g.whole && !whole ? g.whole.length + 1 : 0)
    return [{ value: whole + top / low, whole, top, low, text: text.slice(start, m.index + m[0].length), start, end: m.index + m[0].length }]
  })
}

const DECADES = { twenties: 20, thirties: 30, forties: 40, fifties: 50, sixties: 60, seventies: 70, eighties: 80, nineties: 90 }
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 }, COUNTED = /\b(?:chapter|part|volume|act|section|phase|stage|type|class|level|article|title|book|grade)\s$/i
const NOT_COUNTED = /\b(?:The|My|An|Her|His|Your|Our|Their|This|That|Some|No|Any|Every|Start|Stop|Get|Give|Need|Put|Remove|Insert|With|Is)\s$/ // "The IV hurts" is about a drip
/** "Chapter IV", "World War II", not "Take IV fluids". A single letter counts only after a word like "chapter". */
const roman = (word, before, after = '') => (ROMAN[word] && !(/(?:^|[.!?:]\s+)[A-Z][a-z]+\s$/.test(before) && !COUNTED.test(before) && /^\s+(?!(?:is|was|has|had|and|or|ruled|came|died|will|of|in|to|by|from|at|on|starts?|began|ended)\b)[a-z]/.test(after)) && (COUNTED.test(before) || (word.length > 1 && /\b[A-Z][a-z]+\s$/.test(before) && !NOT_COUNTED.test(before))) ? ROMAN[word] : 0)

/** "five K", "10 K": the letter was said, so "5K" is not five thousand there. */
const SAID_K = /(?:\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred))[ -]k\b/i
function split(text, facing) {
  // "2,500" is two thousand five hundred, "2,5" is two and a half.
  const out = [], pattern = /(?<figure>(?:(?:US|A|C)?[$€£¥₺₹])?(?:(?<![\d,.])\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d+)?|(?<![\d,.])\d{1,3},\d{1,2}(?![\d,])|\d+(?:\.\d+)?|(?<![\d.])\.\d+))(?<tail>%|st\b|nd\b|rd\b|th\b|'?s\b)?|(?<word>[A-Za-z]+(?:'[a-z]+)?)|(?<mark>%|[^\sA-Za-z0-9])/g
  let done = 0
  for (const m of text.matchAll(pattern)) {
    const g = m.groups, start = m.index; let end = start + m[0].length; if (start < done) continue
    if (g.figure) {
      // The digits in "A1GP" and "COVID-19" belong to a name.
      if (/[A-Za-z]/.test(text[start - 1] ?? '') || /(?:\b(?:covid|sars|cov)|(?<!\d ?)\b\p{Lu}[\p{L}\d]*)[-–]$/u.test(text.slice(0, start))) { out.push({ type: 'name', start, end }); continue }
      const plain = /,\d{1,2}$/.test(g.figure) ? g.figure.replace(',', '.') : g.figure, digits = plain.replace(/[^\d.]/g, ''), sign = g.figure.match(/([A-Z]*)([$€£¥₺₹])/)
      let unit = sign ? OTHER_DOLLAR[sign[1]] ?? SIGN[sign[2]] : g.tail === '%' ? '%' : undefined, value = Number(digits), more, scaled = false
      if (sign && !g.tail && (more = text.slice(end).match(/^(?:([kmb])|mn|bn)(?![A-Za-z0-9])/i))) { value *= SHORT_SCALE[more[0][0].toLowerCase()]; end += more[0].length } // "$5M"
      else if (!unit && !g.tail && (more = text.slice(end).match(/^[kKM](?![A-Za-z0-9])(?! (?:fun|run|race|walk|jog|swim|ride|course|route|video|tv|resolution|display|monitor|camera|footage)\b)/)) && !(more[0] !== 'M' && SAID_K.test(facing)) && !(/^[48]$/.test(digits) && /\bin $/i.test(text.slice(0, start)))) { value *= SHORT_SCALE[more[0].toLowerCase()]; end += 1; scaled = true } // "300K"
      else if (!unit && !g.tail && (more = text.slice(end).match(/^ ?([$€£¥₺₹¢])(?!\d)/))) { unit = SIGN[more[1]]; end += more[0].length } // "50€"
      done = end
      const minus = /[-−–‑]/.test(text[start - 1] ?? '') && /^$|[\s(]/.test(text[start - 2] ?? '') && !/\d {3}$/.test(text.slice(0, start - 1)) ? 1 : 0 // "9:00-5:00" comes here as "9   -5   "
      if (minus) out.pop()
      out.push({ type: 'figure', value: value * (minus ? -1 : 1), digits: (more && sign) || scaled ? undefined : digits, plural: /s$/.test(g.tail ?? ''), unit, ordinal: /st|nd|rd|th/.test(g.tail ?? ''), start: start - minus, end })
    } else if (roman(g.word, text.slice(0, start), text.slice(end))) out.push({ type: 'figure', value: ROMAN[g.word], roman: true, start, end })
    else if (g.word) out.push({ type: 'word', word: g.word.toLowerCase(), start, end })
    else out.push({ type: g.mark === '%' ? 'word' : 'mark', word: g.mark, start, end })
  }
  return out
}

/** @returns {{value:number, digits?:string, unit?:string, ordinal?:true, plural?:true, roman?:true, text:string, start:number, end:number}[]} */
export function numbers(text, facing = '') {
  const parts = split(text, facing), out = [], shown = (pattern) => new Set([...facing.matchAll(pattern)].map((m) => m.slice(1).join(' '))) // figures of the other text that are said as two numbers
  const clocks = shown(/(?<!\d)(\d{1,2}):(\d\d)(?!\d)/g), prices = shown(/\$(\d{1,2})\.(\d\d)(?!\d)/g), glued = shown(/(?<![\d:.,/-])(\d{1,2})(\d\d)(?:(?=\/\d{2,3}(?!\d))|(?![\d:]|[.,/-]\d))/g)
  const word = (i) => (parts[i]?.type === 'word' ? parts[i].word : undefined)
  const andAHalf = (i) => word(i) === 'and' && word(i + 1) === 'a' && word(i + 2) === 'half'
  // A hyphen is skipped only between two number words: "twenty-four".
  const next = (i) => (parts[i + 1]?.word === '-' && (word(i + 2) in TENS || word(i + 2) in ONES || word(i + 2) in ORDINAL_TAIL) ? i + 2 : i + 1)
  const underHundred = (i) => {
    const w = word(i)
    if (w in TENS) { const j = next(i), u = word(j); if (ONES[u] > 0 && ONES[u] < 10) return [TENS[w] + ONES[u], j + 1]; if (ORDINAL_TAIL[u] < 10) return [TENS[w] + ORDINAL_TAIL[u], j + 1, true]; return [TENS[w], i + 1] }
    if (w in ONES) return [ONES[w], i + 1]
    if (w in ORDINAL) return [ORDINAL[w], i + 1, true]
    return null
  }
  const underThousand = (i) => {
    let a = underHundred(i)
    if (!a && (word(i) === 'a' || word(i) === 'an') && word(i + 1) === 'hundred') a = [1, i + 1]
    if (!a || a[2]) return a
    let [v, j] = a
    if (word(j) === 'hundred') { v *= 100; j++; const k = word(j) === 'and' ? j + 1 : j, b = underHundred(k); if (b && word(b[1]) !== 'hundred') { v += b[0]; j = b[1]; if (b[2]) return [v, j, true] } }
    return [v, j]
  }
  for (let i = 0; i < parts.length; ) {
    const from = i, { plural, roman } = parts[i]; let v, j, unit, ordinal = false, scaled = false
    const plainly = (value, j, more) => { out.push({ value, ...more, text: text.slice(parts[i].start, parts[j - 1].end), start: parts[i].start, end: parts[j - 1].end, i, j }); i = j }
    if (word(i) in DECADES) { plainly(DECADES[word(i)], i + 1, { plural: true }); continue } // "the nineties"
    { const age = ONES[word(i)] ?? (word(i) === 'twenty' ? 20 : 0), k = parts[i + 1]?.word === '-' ? i + 2 : i + 1; if (age > 10 && word(k) in DECADES) { plainly(age * 100 + DECADES[word(k)], k + 1, { plural: true }); continue } if (age > 10 && word(k) === 'hundreds') { plainly(age * 100, k + 1, { plural: true }); continue } if (age === 2 && word(k) === 'thousands') { plainly(2000, k + 1, { plural: true }); continue } } // "the nineteen eighties"
    if (word(i) === 'point' && ONES[word(i + 1)] < 10) { let digits = '', k = i + 1; while (ONES[word(k)] < 10) digits += ONES[word(k++)]; const share = /^(?:percent|%)$/.test(word(k) ?? ''); plainly(Number(`0.${digits}`), share ? k + 1 : k, share && { unit: '%' }); continue }
    if (/^(covid|sars|cov)$/.test(word(i) ?? '')) { i++; while (parts[i]?.word === '-' || word(i) === 'cov') i++; const h = underThousand(i); i = parts[i]?.type === 'figure' ? i + 1 : h ? h[1] : i; continue } // "covid nineteen" names an illness
    if (parts[i].type === 'figure') {
      v = parts[i].value; unit = parts[i].unit; ordinal = parts[i].ordinal; j = i + 1
      if (andAHalf(j) && !ordinal) { v += 0.5; j += 3 }
      const k = parts[j]?.word === '-' ? j + 1 : j
      if (word(k) === 'hundred') { v *= 100; j = k + 1 } else if (word(k) in SCALE) { v *= SCALE[word(k)]; j = k + 1; scaled = true; if (andAHalf(j)) { v += SCALE[word(k)] / 2; j += 3 } } else if (word(k) === 'dozen') { v *= 12; j = k + 1 }
    } else if (word(i) === 'half' && word(i + 1) === 'a' && word(i + 2) in SCALE) { v = SCALE[word(i + 2)] / 2; j = i + 3; scaled = true
    } else {
      let a = underThousand(i)
      if (!a && word(i) === 'a' && (word(i + 1) in SCALE || word(i + 1) === 'dozen' || (word(i + 1) === 'dollar' && /\$1(?![\d,])/.test(facing)))) a = [1, i + 1]
      if (!a) { i++; continue }
      ;[v, j, ordinal] = a; let sum = 0, big = false
      const oh = /^(?:oh|o)$/.test(word(j) ?? '') && ONES[word(j + 1)] < 10, low = ordinal || !(v < 100) ? null : oh ? [ONES[word(j + 1)], j + 2] : underHundred(j), pair = low && !low[2] && (oh || low[0] > 9) && `${v} ${String(low[0]).padStart(2, '0')}`
      // "eleven thirty" is a year, unless the other text has 11:30. "one twenty-three" is 123 when that is what stands there, "three fifty" is $3.50.
      if (pair && clocks.has(pair)) { plainly(v, j, { digits: String(v) }); i = low[1]; const at = out.at(-1).j; out.push({ value: low[0], digits: pair.split(' ')[1], text: text.slice(parts[at].start, parts[i - 1].end), start: parts[at].start, end: parts[i - 1].end, i: at, j: i }); continue }
      if (pair && (prices.has(pair) || glued.has(pair))) { v = prices.has(pair) ? v + low[0] / 100 : v * 100 + low[0]; if (prices.has(pair)) unit = 'USD'; j = low[1] } else
      // Spoken years: "seventeen fifty nine", "nineteen oh five".
      if (!ordinal && v >= 11 && v <= 20 && j === i + 1) {
        if ((word(j) === 'oh' || word(j) === 'o') && ONES[word(j + 1)] < 10) { v = v * 100 + ONES[word(j + 1)]; j += 2 }
        else { const b = underHundred(j); if (b && b[0] >= 10 && !b[2]) { v = v * 100 + b[0]; j = b[1] } }
      }
      if (word(j) === 'point') { let digits = '', k = j + 1; while (ONES[word(k)] < 10) digits += ONES[word(k++)]; if (digits) { v = Number(`${v}.${digits}`); j = k } }
      if (!ordinal && andAHalf(j)) { v += 0.5; j += 3 }
      while (!ordinal && word(j) in SCALE) {
        const c = SCALE[word(j)]; sum += v * c; v = 0; j++; big = scaled = true
        if (andAHalf(j)) { sum += c / 2; j += 3; break }
        const b = underThousand(word(j) === 'and' ? j + 1 : j)
        if (b) { v = b[0]; j = b[1]; ordinal = Boolean(b[2]) }
      }
      v += sum
      if (!ordinal && word(j) === 'dozen') { v *= 12; j++ }
      if (!big && v === 1 && j === i + 1 && !(word(j) in MONEY) && !/^(?:minus|negative)$/.test(word(i - 1) ?? '') && !(/^(?:to|or)$/.test(word(j) ?? '') && word((underHundred(j + 1) ?? [])[1]) in SCALE)) { i++; continue } // "no one", "one of"
      if (!big && v === 0) { i++; continue }
    }
    const before = out.at(-1)
    // "340 to 500 million": the scale belongs to both.
    if (scaled && before && !before.scaled && !before.ordinal && !before.unit && before.value < 1000 && from - before.j === 1 && (word(before.j) === 'to' || word(before.j) === 'or' || (word(before.j) === 'and' && word(before.i - 1) === 'between'))) { const by = Object.values(SCALE).reverse().find((x) => v >= x); if (before.value < v / by) before.value *= by } // not "500 to 1 thousand"
    const digits = j === from + 1 ? parts[from].digits : undefined
    if (word(j) in OTHER_DOLLAR && /^dollars?$/.test(word(j + 1) ?? '')) { unit = OTHER_DOLLAR[word(j)]; j += 2 } else if (word(j) in MONEY) { unit = MONEY[word(j)]; j++ } else if (word(j) === 'us' && word(j + 1) in MONEY) { unit = MONEY[word(j + 1)]; j += 2 }
    if (/^[A-Z]{3}$/.test(unit ?? '') && Number.isInteger(v)) { const q = word(j) === 'and' ? j + 1 : j, c = parts[q]?.type === 'figure' && parts[q].digits && !parts[q].unit ? [parts[q].value, q + 1] : underHundred(q), cents = c && /^cents?$/.test(word(c[1]) ?? ''); if (c && !c[2] && c[0] < 100 && (cents || prices.has(`${v} ${String(c[0]).padStart(2, '0')}`))) { v += c[0] / 100; j = c[1] + (cents ? 1 : 0) } } // "three dollars and fifty cents"
    // "$40-50" and "5 to 10%": so does the unit.
    if (before && !before.ordinal && !ordinal && Boolean(before.unit) !== Boolean(unit) && from - before.j === 1 && /^(?:to|-|–)$/.test(parts[before.j]?.word ?? '')) { if (unit) before.unit = unit; else unit = before.unit }
    const sign = /^(minus|negative)$/.test(word(from - 1) ?? '') ? 1 : 0, first = parts[from - sign].start; if (sign) v = -v
    out.push({ value: v, ...(digits && { digits }), ...(unit && { unit }), ...(ordinal && { ordinal: true }), ...(plural && { plural }), ...(roman && { roman }), text: text.slice(first, parts[j - 1].end), start: first, end: parts[j - 1].end, i: from, j, scaled })
    i = j
  }
  return out.map(({ i, j, scaled, ...x }) => x)
}
