/** Is "3/4" the fourth of March or three quarters? The words around it say so: "due 3/4", "3/4 cup". Where they do not, it is "either" and nothing is decided here. */
export const MONTHS = 'january february march april may june july august september october november december'.split(' ')
const SLASH = /(?<![\d/.])(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/((?:19|20)\d\d))?(?![\d/])/g
const EVENT = 'meet|meets|meetings?|party|game|class|workshop|event|session|webinar|show|call|deadline|camp|birthday|anniversary|appointment|date|exam|interview|trip|flight|wedding|concert|vote|election|holiday|launch|surgery|reunion|gala'
const BE = '(?:is|are|was|were|will be)', OPEN = 'runs?|open|opens|closed|closes'
/** What stands before a date and before nothing else. */
const CUE = new RegExp(`(?:^|[\\s("“])(?:join us|see you|come|coming|born|on|by|until|till|since|before|due|starting|starts|begins|beginning|ends|ending|dated?|(?:${EVENT})(?: ${BE}|:)|closed|(?:open|closed|runs?) from|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?)\\s["“(]?$`, 'i')
/** What can stand before a date as well as before a part: "The fair is 1/2", "Stop after 1/2". */
const LOOSE = new RegExp(`(?:\\b(?:${BE}|${OPEN}|from|to|after|end|through|thru|${EVENT})|:)\\s["“(]?$`, 'i'), TIMED = /^,?\s(?:(?:at|from)\s)?(?:noon\b|\d{1,2}(?::\d\d)?\s*(?:[ap]\.?m\b|[-–]|to\b))/i
/** "The answer was 1/2" is an amount. */
const AMOUNT = new RegExp(`\\b(?:answer|score|rating|ratio|share|rest|dose|dosage|size|odds|chances?|width|height|depth|length|total|amount|level|scale|result|value|pain|tank|rate|probability|fraction|part|slope|thickness)s? (?:${BE}|to|from) ["“(]?$`, 'i')
const NAMED = /\b(?:the|our|my|your|this|next|last|his|her|their)\s$/i, NAMES_IT = new RegExp(`^\\s(?:${EVENT})\\b`, 'i')
/** What may follow a date. A half is followed by what it is a half of: "1/2 tablet", "1/2 in." */
const FREE = /^["”)]?(?:$|[.,;:!?)"”]|\s?[-–]|\s(?:at|from|to|and|or|for|through|thru|until|till|with|is|was|will|we|you|i|he|she|they|it|if|when|then|there|in(?=\s))\b)/i
const JOINED = /^(?:\s?[-–]\s?|,?\s(?:to|through|thru|until|till|and|or)\s)$/i, CHANGE = /\b(?:cut|reduc\w*|increas\w*|gr[eo]w\w*|ris(?:e|es|en|ing)|rose|f[ae]ll\w*|drop\w*|down|up|lower\w*|rais\w*|shr[iau]nk\w*|multipl\w*|divid\w*|less|more|trim\w*|short\w*|length\w*|extend\w*|wid\w*|narrow\w*|move\w*|shift\w*)\b/i
/** Not every date can be a part of something: 12/5 and 3/22 cannot. */
const canBePart = ([, top, low]) => Number(top) <= Number(low) && (Number(low) <= 12 || low === '16' || low === '20') && !(top === '9' && low === '11')

/** Every "3/4" in the text with what it is: 'date', 'part' or 'either'. Two that belong together, "3/4-3/8", are judged together. */
export function slashes(text) {
  const rows = []
  for (const m of text.matchAll(SLASH)) { const last = rows.at(-1)?.at(-1), end = last && last.index + last[0].length; if (last && JOINED.test(text.slice(end, m.index))) rows.at(-1).push(m); else rows.push([m]) }
  return rows.flatMap((row) => {
    const [first, last] = [row[0], row.at(-1)], before = text.slice(0, first.index), after = text.slice(last.index + last[0].length), free = FREE.test(after)
    return row.map((m) => ({ start: m.index, end: m.index + m[0].length, date: m, kind: kindOf() }))
    function kindOf() {
      if (row.some((m) => m[3])) return 'date'
      if (/^\s+of\b(?!\s+(?:19|20)\d\d)/i.test(after)) return 'part'
      if (!row.every(canBePart) || (NAMED.test(before) && NAMES_IT.test(after))) return 'date'
      if (/\bby\s$/i.test(before) && CHANGE.test(before)) return free ? 'either' : 'part'
      if (CUE.test(before) && free) return 'date'
      if (!LOOSE.test(before) || AMOUNT.test(before)) return 'part'
      if (!/:\s["“(]?$/.test(before) && (TIMED.test(after) || (row.length > 1 && free && new RegExp(`\\b(?:${OPEN}|${EVENT})\\s$`, 'i').test(before)))) return 'date'
      return free || TIMED.test(after) ? 'either' : 'part'
    }
  })
}
/** The dates written in figures, where the other text says that month in words. `guess`: it could be a part as well. */
export function datesIn(text, raw, facing) {
  return slashes(text).filter(({ date: [, month], kind }) => { const said = new RegExp(`\\b${MONTHS[month - 1].slice(0, 3)}[a-z]*\\.? (?:the )?[a-z\\d]`, 'i'); return kind !== 'part' && said.test(facing) && !said.test(raw) }).map((s) => ({ ...s, guess: s.kind === 'either' }))
}
