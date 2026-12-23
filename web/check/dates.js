/** "12/5" is a date and "1/2" is a half, unless the words around it say otherwise: "due 1/2", "Friday, 1/8". */
export const MONTHS = 'january february march april may june july august september october november december'.split(' ')
const DATE = /(?<![\d/.])(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/((?:19|20)\d\d))?(?![\d/])/g
const CUE = /(?:^|[\s("“])(?:join us|see you|come|coming|born|birthday|on|by|until|till|since|before|after|due|from|through|thru|starting|starts|begins|beginning|ends|ending|dated?|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\.?,?)\s["“(]?$/i
/** What stands before a date that has a time or a second date behind it: "The party is 1/8 at 7 pm", "open 3/4-3/8". */
const EVENT = 'meet|meets|meetings?|party|game|class|workshop|event|session|webinar|show|call|deadline|camp', LOOSE_CUE = new RegExp(`(?:\\b(?:is|are|was|were|runs?|open|closed|${EVENT})|:)\\s$`, 'i'), TIMED = /^,?\s(?:(?:at|from)\s)?(?:noon\b|\d{1,2}(?::\d\d)?\s*(?:[ap]\.?m\b|[-–]|to\b))/i
const NAMED = /\b(?:the|our|my|your|this|next|last|his|her|their)\s$/i, NAMES_IT = new RegExp(`^\\s(?:${EVENT})\\b`, 'i')
/** What may follow a date. A half is followed by what it is a half of: "1/2 tablet". */
const FREE = /^["”)]?(?:$|[.,;:!?)"”]|\s?[-–]|\s(?:at|from|to|and|or|in|for|through|thru|until|till|with|is|was|will|we|you|i|he|she|they|it|if|when|then)\b)/i
const JOINED = /^(?:\s?[-–]\s?|,?\s(?:to|through|thru|until|till|and|or)\s)$/i, CHANGE = /\b(?:cut|reduc\w*|increas\w*|gr[eo]w\w*|ris(?:e|es|en|ing)|rose|f[ae]ll\w*|drop\w*|down|up|lower\w*|rais\w*|shr[iau]nk\w*|multipl\w*|divid\w*|less|more)\b/i

/** The dates written in figures, where the other text says that month in words. `guess`: it could be a part as well, "fell by 1/2". */
export function datesIn(text, raw, facing) {
  const rows = []
  for (const m of text.matchAll(DATE)) { const last = rows.at(-1)?.at(-1), end = last && last.index + last[0].length; if (last && JOINED.test(text.slice(end, m.index))) rows.at(-1).push(m); else rows.push([m]) }
  return rows.flatMap((row) => {
    const [first, last] = [row[0], row.at(-1)], before = text.slice(0, first.index), after = text.slice(last.index + last[0].length)
    const part = ([, top, low]) => Number(top) <= Number(low) && (Number(low) <= 12 || low === '16' || low === '20') && !(top === '9' && low === '11'), share = /^\s+of\b(?!\s+(?:19|20)\d\d)/i.test(after)
    const sure = CUE.test(before) ? FREE.test(after) : (LOOSE_CUE.test(before) && (TIMED.test(after) || (row.length > 1 && FREE.test(after)))) || (NAMED.test(before) && NAMES_IT.test(after))
    if (!row.some((m) => m[3]) && (share || (row.every(part) && !sure))) return []
    const guess = row.every(part) && /\bby\s$/i.test(before) && CHANGE.test(before)
    return row.filter((m) => { const said = new RegExp(`\\b${MONTHS[m[1] - 1].slice(0, 3)}[a-z]*\\.? (?:the )?[a-z\\d]`, 'i'); return said.test(facing) && !said.test(raw) }).map((m) => ({ start: m.index, end: m.index + m[0].length, date: m, guess }))
  })
}
