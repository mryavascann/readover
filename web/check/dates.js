/** Is "3/4" the fourth of March or three quarters? The words around it say so: "due 3/4", "3/4 cup". Where they do not, it is "either" and nothing is decided here. */
export const MONTHS = 'january february march april may june july august september october november december'.split(' ')
const SLASH = /(?<![\d/.])(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/((?:19|20)\d\d))?(?![\d/])/g
const EVENT = 'meet|meets|meetings?|party|game|class|workshop|event|session|webinar|show|call|deadline|camp|birthday|anniversary|appointment|date|exam|interview|trip|flight|wedding|concert|vote|election|holiday|launch|surgery|reunion|gala'
const FIXED = 'deadline|birthday|anniversary|appointment|date|wedding|surgery|reunion|gala|next (?:meeting|event|class|session|game|show|workshop)'
const BE = '(?:is|are|was|were|will be)', OPEN = 'runs?|open|opens|closed|closes'
/** What stands before a date and before nothing else. Everything weaker is "either": a wrong verdict here would make "Try again" say the wrong thing. */
const CUE = new RegExp(`(?:^|[\\s("“])(?:join us|see you|come|coming|born|on|until|till|since|before|due|starting|starts|begins|beginning|ends|ending|dated?|(?:rsvp|reply|respond|register|sign up|submit|apply|pay|return)\\b[^.!?]{0,40}? by|(?:${FIXED})(?: ${BE}|:)|closed|(?:open|closed|runs?) from|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?)\\s["“(]?$`, 'i')
/** What can stand before a date as well as before a part: "The fair is 1/2", "Stop after 1/2". */
const LOOSE = new RegExp(`(?:\\b(?:${BE}|${OPEN}|from|to|after|end|through|thru|${EVENT})|:)\\s["“(]?$`, 'i'), TIMED = /^,?\s(?:(?:at|from)\s)?(?:noon\b|\d{1,2}(?::\d\d)?\s*(?:[ap]\.?m\b|[-–]|to\b))/i
/** What stands before a part and never before a date: "The answer was 1/2", "Take 1/2", "about 3/4", "2 1/2". */
const AMOUNT = new RegExp(`(?:\\b(?:answer|score|rating|ratio|share|rest|dose|dosage|size|odds|chances?|width|height|depth|length|total|amount|level|scale|result|value|pain|tank|rate|probability|fraction|part|slope|thickness)s? (?:${BE}|to|from)|\\b(?:take|takes|took|give|gives|gave)(?: (?:me|us|him|her|them|you))?|\\b(?:add|adds|added|(?:mix|stir|fold|put)(?: in)?|use|used|eat|ate|drink|drank|pour|about|almost|nearly|roughly|only|just|another|than|plus|minus|equals|rated it|scored|got)|\\d\\s?-?)\\s?["“(]?$`, 'i')
/** A measure right after it: "3/2 cups", "1/2 in." */
const MEASURE = /^[\s-](?:cups?|inch(?:es)?|in\.|teaspoons?|tablespoons?|tsps?\b|tbsps?\b|miles?|hours?|pounds?|lbs?\b|ounces?|oz\b|feet|foot|ft\b|yards?|pints?|quarts?|gallons?|tablets?|pills?)/i
const NAMED = /\b(?:the|our|my|your|this|next|last|his|her|their)\s$/i, NAMES_IT = new RegExp(`^\\s(?:${EVENT})\\b`, 'i')
/** What may follow a date. A half is followed by what it is a half of: "1/2 tablet", "1/2 in." */
const FREE = /^["”)]?(?:$|[.,;:!?)"”]|\s?[-–]|\s(?:at|from|to|and|or|but|so|for|through|thru|until|till|with|is|was|will|we|you|i|he|she|they|it|if|when|then|there|here|after|before|because|since|during|near|next|this|outside|in(?=\s))\b)/i
const JOINED = /^(?:\s?[-–]\s?|,?\s(?:to|through|thru|until|till|and|or)\s)$/i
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
      if (/^\s+of\b(?!\s+(?:19|20)\d\d)/i.test(after) || MEASURE.test(after)) return 'part'
      if (!row.every(canBePart)) return AMOUNT.test(before) && !/\b(?:about|only|just|got)\s$/i.test(before) ? 'part' : 'date'
      if (NAMED.test(before) && NAMES_IT.test(after)) return 'date'
      if (CUE.test(before)) return free && !(/^\sin\b/i.test(after) && new RegExp(`${BE}\\s$`, 'i').test(before)) ? 'date' : 'either'
      if (AMOUNT.test(before) || !(free || TIMED.test(after))) return 'part'
      if (LOOSE.test(before) && !/:\s["“(]?$/.test(before) && (TIMED.test(after) || (row.length > 1 && new RegExp(`\\b(?:${OPEN}|${EVENT})\\s$`, 'i').test(before)))) return 'date'
      return 'either'
    }
  })
}
/** The dates written in figures, where the other text says that month in words. `guess`: it could be a part as well. */
export function datesIn(text, raw, facing) {
  return slashes(text).filter(({ date: [, month], kind }) => { const said = new RegExp(`\\b${MONTHS[month - 1].slice(0, 3)}[a-z]*\\.? (?:the )?[a-z\\d]`, 'i'); return kind !== 'part' && said.test(facing) && !said.test(raw) }).map((s) => ({ ...s, guess: s.kind === 'either' }))
}
