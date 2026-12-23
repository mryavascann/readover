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
/** What stands before a part and never before a date: "The answer was 1/2", "Take 1/2", "2 1/2". "About", "than" and "add" can stand before both. */
const AMOUNT = new RegExp(`(?:\\b(?:answer|score|rating|ratio|share|rest|size|odds|chances?|width|height|depth|length|total|amount|level|scale|value|pain|tank|rate|probability|fraction|slope|thickness)s? (?:${BE}|to|from)|\\b(?:take|takes|took)|\\b(?:(?:mix|stir|fold)(?: in)?|eat|ate|drink|drank|pour|plus|minus|equals|rated it|scored)|\\d\\s?-?)\\s?["“(]?$`, 'i')
/** What it is a part of, right after it: "3/2 cups", "1/2 in.", "3/4 full". */
const MEASURE = /^[\s-](?:an? |of an? )?(?:cups?|inch(?:es)?|teaspoons?|tablespoons?|tsps?\b|tbsps?\b|miles?|hours?|minutes?|seconds?|days?|weeks?|months?|years?|pounds?|lbs?\b|ounces?|oz\b|feet|foot|ft\b|yards?|acres?|(?:centi|milli|kilo)?(?:meters?|metres?|grams?)|kilos?|pints?|quarts?|gallons?|lit(?:er|re)s?|tablets?|pills?|capsules?|dos(?:es?|age)|scoops?|slices?|servings?|portions?|sticks?|dozen|million|billion|full|empty|done|finished|complete|completed|price|size|speed|way)\b|^[\s-]in\./i
const NAMED = /\b(?:the|our|my|your|this|next|last|his|her|their)\s$/i, NAMES_IT = new RegExp(`^\\s(?:${EVENT})\\b`, 'i')
/** What may follow a date that has a clear sign before it. */
const FREE = /^["”)]?(?:$|[.,;:!?)"”]|\s?[-–]|\s\(|\s(?:on|online|by|via|early|late|only|sharp|please|instead|again|too|also|no|this|that|as|at|from|to|and|or|but|so|for|through|thru|until|till|with|is|was|will|we|you|i|he|she|they|it|if|when|then|there|here|after|before|because|since|during|near|next|outside|in(?=\s))\b)/i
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
      if (!row.every(canBePart)) return /\b(?:multipl|divid)\w+\b[^.!?]{0,20}\sby\s$/i.test(before) ? 'either' : 'date'
      if (NAMED.test(before) && NAMES_IT.test(after)) return /^\s(?:vote|show)/i.test(after) ? 'either' : 'date' // "the 2/3 vote"
      if (CUE.test(before)) return free && !(/^\sin\b/i.test(after) && new RegExp(`${BE}\\s$`, 'i').test(before)) ? 'date' : 'either'
      if (AMOUNT.test(before)) return /^\soff\b/i.test(after) ? 'either' : 'part' // "take 3/4 off" is a day off
      if (LOOSE.test(before) && !/:\s["“(]?$/.test(before) && (TIMED.test(after) || (row.length > 1 && new RegExp(`\\b(?:${OPEN}|${EVENT})\\s$`, 'i').test(before)))) return 'date'
      return 'either'
    }
  })
}
/** The dates written in figures, where the other text says that month in words. `guess`: it could be a part as well. */
export function datesIn(text, raw, facing) {
  return slashes(text).filter(({ date: [, month], kind }) => { const name = `\\b(?:${MONTHS[month - 1]}|${MONTHS[month - 1].slice(0, 3)}${month === '9' || month === '09' ? 't?' : ''})\\b\\.? (?:the )?`; return kind !== 'part' && new RegExp(`${name}[a-z\\d]`, 'i').test(facing) && !new RegExp(`${name}\\d`, 'i').test(raw) }).map((s) => ({ ...s, guess: s.kind === 'either' }))
}
