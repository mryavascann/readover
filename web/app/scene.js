/**
 * What the page says about one sentence whose voice was checked: one finding at a time, in words, with one thing to press.
 * No markup here and no time codes; the view draws what comes out of this.
 */
import * as words from './words.js'
import { changes } from '../check/heard.js'
import { findings, keyOf } from '../check/findings.js'

const { SCENE, NEXT, WAY } = words, long = (q) => q.end - q.start
/** The longest stretch of a sentence in which the signing goes on without the voice. */
export const longest = (l) => (l?.placed?.quiet ?? []).reduce((a, q) => (!a || long(q) > long(a) ? q : a), null)
export const idOf = (key) => key.slice(0, key.lastIndexOf(':')), kindOf = (key) => key.slice(key.lastIndexOf(':') + 1)

/** Which of the word findings this is. */
function sortOf({ verdict, result: r }, text) {
  if (verdict === 'one-check' || verdict === 'unchecked') return 'part'
  if (verdict === 'two-ways') return 'ways'
  if (r.empty && r.empty === r.checks) return 'silent'
  const d = changes(r, text)[0]; return !d?.text ? 'added' : d.instead || d.second ? 'different' : 'lost'
}
/** Marks with nothing but a space between them, or nothing but a sign like the hyphen of a code, as one. */
const joined = (marks, text) => marks.reduce((out, m) => { const last = out.at(-1), gap = last && text.slice(last.end, m.start); if (last && (!gap.trim() || !/[\p{L}\p{N}\s]/u.test(gap))) last.end = m.end; else out.push({ start: m.start, end: m.end }); return out }, [])
const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
/** Where in the written voice a word is missing: between the two approved words that stand around it, and only when they are written next to each other there. */
function gapIn(said, text, d) {
  const near = (t) => (t.match(/\S+/g) ?? []).filter(plain), before = near(text.slice(0, d.start)).at(-1), after = near(text.slice(d.end))[0], all = [...said.matchAll(/\S+/g)], same = (m, w) => m && w && plain(m[0]) === plain(w)
  if (!before) return same(all[0], after) ? 0 : null
  if (!after) return all.length ? all.at(-1).index + all.at(-1)[0].length : 0 // the end is missing, and that is always after the last word that was written
  const i = all.findIndex((m, k) => same(m, before) && same(all[k + 1], after)); return i < 0 ? null : all[i].index + all[i][0].length
}
/** Where a word stands by itself, not as a part of another one: the place closest to `near`, or -1. */
export function wordAt(text, word, near = 0) {
  const alone = (i) => !/[\p{L}\p{N}]/u.test(text[i - 1] ?? '') && !/[\p{L}\p{N}]/u.test(text[i + word.length] ?? ''), all = []; for (let i = word ? text.indexOf(word) : -1; i >= 0; i = text.indexOf(word, i + 1)) if (alone(i)) all.push(i)
  return all.sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0] ?? -1
}
/** Two checks ran, and one of them wrote nothing: what the other wrote is not said of both. */
const blank = (r) => r.checks > 1 && r.empty === 1
/** The two rows: what was approved and what the voice said, each with its marks. With two checks that disagree, the second row is the one that wrote it another way (`from`: which one that is). */
function rowsOf({ verdict, result: r }, text) {
  if (!r.checks) return { label: words.SAID, said: null, marks: [], gap: null, mine: [], from: 0 }
  if (verdict === 'none' || verdict === 'small') return { label: words.SAID, said: r.said, marks: [], gap: null, mine: [], from: 0 }
  const lone = changes({ different: r.split }, text), ways = verdict === 'two-ways', other = ways && lone[0]?.check === 1 && r.beside, all = ways ? lone.filter((d) => d.check === lone[0].check) : changes(r, text)
  const said = other || r.said, marks = other ? r.besideMarks : ways ? r.saidOdd : r.saidMarks
  const lost = all.find((d) => d.text && !d.instead) // the reading that is shown has nothing there, whatever the other one wrote
  return { label: ways || blank(r) ? 'One check wrote' : r.checks === 1 ? 'The one check wrote' : words.SAID, said, marks: joined(marks, said), gap: lost && said ? gapIn(said, text, lost) : null, mine: all.filter((d) => d.text).map(({ start, end }) => ({ start, end })), from: other ? 1 : 0 }
}
/** The second row while there is no finding to tell: what the one check wrote as long as the other still runs, or the voice there was while a new one is tried. Null when there is nothing to write. */
export function rowOf({ take, text, busy }) {
  const r = take?.result; if (!r?.checks) return null; if (busy !== 'checking') return rowsOf(take, text)
  return r.said ? { label: 'One check wrote', said: r.said, marks: [], gap: null, mine: [] } : null
}
/** The approved words that neither of two programs wrote. Null when it was not two that wrote something else. */
const missed = ({ verdict, result: r }, text) => (verdict === 'different' && r.checks > 1 && !r.empty ? [...new Set(changes(r, text).map((d) => d.text).filter((w) => w && text.split(w).length === 2))] : null) // a word that stands there twice may have been written once
/** What the two programs wrote for the one word that is wrong, each in its turn. */
const instead = (r, text) => { const [d, ...more] = changes(r, text); return d?.text && !more.length ? (d.second === undefined ? [d.instead, d.instead] : [d.instead, d.second]) : [] }
/** One little word that one of two checks wrote another way, and nothing else. */
const last = ({ checks, small: [d, ...more] }) => (checks > 1 && d && !more.length && d.check != null && d.text && d.instead ? d : null)
/** The voice this sentence had before, when its words came out wrong: before it was spread, or before it was tried again. */
const wrongBefore = (l) => [l.plain?.take, l.before].find((t) => t?.result && t !== l.take && ['different', 'two-ways'].includes(t.verdict)) ?? null
/** What was wrong before is right now: the word that came back, or nothing. */
function putRight(l) {
  const old = wrongBefore(l); if (!old || !['none', 'small'].includes(l.take.verdict)) return null
  const h = words.headline(old.result, old.approved ?? l.text); return h ? (h.was ? words.nowSays(h.was) : SCENE.gone) : null
}

/**
 * @param {object} o `line`: the open sentence; `kind`: which finding of it, 'word' or 'quiet'; `lines`: all of them; `stops`: the order they are shown in, from `tour`; `was`: the quiet seconds before the voice was spread; `can`: does the signing leave room for a slower voice? `first`: how long the voice before this one was silent, when it was tried again; `compared`: this voice was seen spread already
 * @returns `main`: the one button that is filled: again, spread or next. `next`: where that button leads, or null for the whole video. `prev`: the stop before this one, also when nothing is open there any more, or null on the first.
 */
export function sceneOf({ line: l, kind = 'word', lines = [l], stops = [], was = null, first = null, can = false, compared = false }) {
  const { take: t, text } = l, r = t.result, key = `${l.id}:${kind}`, at = stops.indexOf(key), open = findings(lines).map(keyOf), on = stops.slice(at + 1).find((k) => k !== key && open.includes(k)) ?? null
  const base = { kind, count: at < 0 ? '' : words.thing(at + 1, stops.length), place: words.sentence(lines.indexOf(l) + 1, lines.length), next: on && { key: on, label: `Next: ${NEXT[kind === 'quiet' && kindOf(on) === 'quiet' ? 'more' : nameOf(on, lines)]}` }, prev: at > 0 ? { key: stops[at - 1], label: words.backTo(at, stops.length) } : null }
  if (kind === 'quiet') {
    const q = longest(l), s = q && long(q), wide = Boolean(l.wide) && was != null
    return { ...base, state: wide ? 'spread' : q ? 'open' : 'clear', title: wide ? (was == null || (l.placed.still ?? s) < was ? SCENE.spread : SCENE.pauses) : q ? SCENE.quiet : SCENE.calm, text: wide ? (l.plain ? SCENE.rested : SCENE.slowed) : q && !can ? SCENE.tight : q && first != null && first.toFixed(1) !== s.toFixed(1) ? words.firstVoice(s, first) : '', quiet: q, gap: wide ? words.noVoice(l.placed.still ?? s, was) : q ? words.noVoice(s) : '', main: q && can && !wide && !compared ? 'spread' : 'next' }
  }
  const rows = rowsOf(t, text), sort = sortOf(t, text), differs = words.differs(r, text, '', true), done = (state, title, more = '', main = 'next') => ({ ...base, ...rows, state, sort, title, text: more, main })
  if (l.kept) return done('kept', SCENE.kept)
  if (t.verdict === 'none' || t.verdict === 'small') { const now = putRight(l), more = t.verdict === 'none' ? SCENE.all : now ? (last(r) ? words.smallLeft(last(r), words.headline(wrongBefore(l).result, wrongBefore(l).approved ?? l.text)?.was) : words.differs(r, text)) : `${differs} ${l.noneBetter ? words.noneBetter('small') : words.VERDICT.small.long}`; return now ? done('fixed', now, more) : done(t.verdict === 'none' ? 'clear' : 'small', SCENE[t.verdict], more) }
  // Only one reading stands on the screen here. And once no try was better, nothing asks for another one: that button is gone.
  const lost = missed(t, text), more = [lost ? words.neither(lost.slice(0, 3), instead(r, text)) : '', sort === 'part' ? differs : sort === 'ways' ? words.differs(r, text, '', false, rows.from) : blank(r) ? 'The other check wrote nothing.' : '', l.noneBetter ? words.noneBetter(t.verdict) : sort === 'part' ? words.VERDICT[t.verdict].long : ''].filter(Boolean).join(' ')
  return done('open', SCENE[sort], more, l.noneBetter ? 'next' : 'again')
}
/**
 * The last step: the film as a whole, as it first came and as it stands now.
 * @param {object} o `tally`: from the studio; `retry`, `room`: how many sentences can still be tried again, or have a silence the voice can be spread into; `harder`: is there another example to show
 * @returns `main`: the one button that is filled: again, spread, harder, own (a film of one's own) or finish (the downloads)
 */
export function wholeOf({ tally: { sentences, wrong, unclear = 0, still }, retry, room, harder = false, source = 'example' }) {
  return { title: !sentences ? words.MOMENT.title : words.cameOut(wrong, sentences, unclear), text: words.silence(still), main: retry ? 'again' : room ? 'spread' : harder ? 'harder' : source === 'own' ? 'finish' : 'own' }
}
/**
 * The way through the example. A step with nothing to show is left out. `key`: the finding that is open, or null for the whole video.
 * @returns {{label:string,key:string|null,on:boolean}[]}
 */
export function stepsOf(stops, key) {
  const first = (kind) => stops.find((k) => kindOf(k) === kind), on = key !== null && stops.includes(key) && kindOf(key)
  return [...['word', 'quiet'].filter(first).map((kind) => ({ label: WAY[kind], key: first(kind), on: on === kind })), { label: WAY.whole, key: null, on: key === null }]
}
/** What a finding is called on the button that leads to it. */
function nameOf(key, lines) { const l = lines.find((k) => String(k.id) === idOf(key)); return kindOf(key) === 'quiet' || !l?.take ? 'quiet' : sortOf(l.take, l.text) }
