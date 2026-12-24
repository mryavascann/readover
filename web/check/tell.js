/** What differs in one line, in sentences: the page and the text file say the same thing, from here. */
import { changes } from './heard.js'

const and = (list, word = 'and') => (list.length > 1 ? `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}` : list[0])
/** What one check wrote another way, in one sentence, so that two places never read as two checks. */
function byOne(who, diffs, quote) {
  const lost = diffs.filter((d) => d.text && !d.instead), other = diffs.filter((d) => d.text && d.instead), more = diffs.filter((d) => !d.text), once = (list) => [...new Set(list)]
  return `${who} ${and([lost.length && `did not write ${and(once(lost.map((d) => quote(d.text))), 'or')}`, other.length && `wrote ${and(once(other.map((d) => `${quote(d.instead)} for ${quote(d.text)}`)))}`, more.length && `added ${and(once(more.map((d) => quote(d.instead))))}`].filter(Boolean))}.`
}
/** What both checks wrote another way. Where they wrote two things, both are said. */
export function byBoth(d, quote) {
  if (d.second == null) return !d.text ? `${quote(d.instead)} was added.` : d.instead ? `${quote(d.text)} came out as ${quote(d.instead)}.` : `${quote(d.text)} is missing.`
  const [one, two] = d.instead ? [d.instead, d.second] : [d.second, d.instead]
  return !d.text ? `${quote(one)} or ${quote(two)} was added.` : two ? `${quote(d.text)} came out as ${quote(one)} or ${quote(two)}.` : `${quote(d.text)} came out as ${quote(one)} in one check and is missing in the other.`
}
/**
 * @param {object} r from `compare`
 * @param {{ quote: (word: string) => string, shown?: boolean, first?: number, most?: number }} how `shown`: both readings stand right above, the closest one first, so the second is "the other". `first`: the check whose reading stands above alone, so it is named first. `most`: how many places are told.
 * @returns {{ both: string[], alone: string[], left: number }} what every check wrote another way, what only one did, and how many places are not told
 */
export function tell(r, text, { quote, shown = false, first = null, most = Infinity }) {
  if (!r.checks) return { both: [], alone: [], left: 0 }
  if (r.empty === r.checks) return { both: [r.checks > 1 ? 'Neither check wrote anything.' : 'The check wrote nothing.'], alone: [], left: 0 }
  const every = changes(r, text), single = r.checks < 2, inOrder = (list) => changes({ different: [...list].sort((a, b) => a.start - b.start) }, text)
  if (single || r.empty) { // only one reading has words in it
    const all = inOrder([...r.different, ...r.split, ...r.small.filter((d) => single || d.check !== 1)].map(({ second, ...d }) => ({ ...d, check: 0 }))), some = all.slice(0, most)
    return { both: [], alone: [some.length && byOne(single ? 'The check' : 'One check', some, quote), r.empty && `${shown || first !== null || some.length ? 'The other' : 'One'} check wrote nothing.`].filter(Boolean), left: all.length - some.length }
  }
  const small = inOrder(r.small.filter((d) => d.check == null)), main = every.slice(0, most), order = first ? [1, 0] : [0, 1], lone = order.map((check) => inOrder([...r.split, ...r.small].filter((d) => d.check === check)))
  const all = lone.flat(), some = all.slice(0, most - main.length), tiny = small.slice(0, most - main.length - some.length), names = order.map((check) => some.filter((d) => d.check === check)).filter((l) => l.length)
  const both = [...new Set(main.map((d) => byBoth(d, quote)))]
  return { both, alone: [...names.map((l, n) => byOne(n || (shown && l[0].check) ? 'The other check' : 'One check', l, quote)), ...new Set(tiny.map((d) => byBoth(d, quote)))].filter((x) => !both.includes(x)), left: every.length - main.length + all.length - some.length + small.length - tiny.length }
}
