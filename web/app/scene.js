/**
 * What the page says about one sentence whose voice was checked: one finding at a time, in words, with one thing to press.
 * No markup here and no time codes; the view draws what comes out of this.
 */
import * as words from './words.js'
import { changes } from '../check/heard.js'
import { findings, keyOf } from '../check/findings.js'

const { SCENE, NEXT } = words, long = (q) => q.end - q.start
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
/** Marks with nothing but a space between them, as one. */
const joined = (marks, text) => marks.reduce((out, m) => { const last = out.at(-1); if (last && !text.slice(last.end, m.start).trim()) last.end = m.end; else out.push({ start: m.start, end: m.end }); return out }, [])
const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
/** Where in the written voice a word is missing: between the two approved words that stand around it, and only when they are written next to each other there. */
function gapIn(said, text, d) {
  const near = (t) => (t.match(/\S+/g) ?? []).filter(plain), before = near(text.slice(0, d.start)).at(-1), after = near(text.slice(d.end))[0], all = [...said.matchAll(/\S+/g)], same = (m, w) => m && w && plain(m[0]) === plain(w)
  if (!before) return same(all[0], after) ? 0 : null
  const i = all.findIndex((m, k) => same(m, before) && (after ? same(all[k + 1], after) : k === all.length - 1)); return i < 0 ? null : all[i].index + all[i][0].length
}
/** The two rows: what was approved and what the voice said, each with its marks. With two checks that disagree, the second row is the one that wrote it another way. */
function rowsOf({ verdict, result: r }, text) {
  if (!r.checks) return { label: words.SAID, said: null, marks: [], gap: null, mine: [] }
  if (verdict === 'none' || verdict === 'small') return { label: words.SAID, said: r.said, marks: [], gap: null, mine: [] }
  const lone = changes({ different: r.split }, text), ways = verdict === 'two-ways', other = ways && lone[0]?.check === 1 && r.beside, all = ways ? lone.filter((d) => d.check === lone[0].check) : changes(r, text)
  const said = other || r.said, marks = other ? r.besideMarks : ways ? lone.filter((d) => d.instead).map((d) => ({ start: said.indexOf(d.instead), end: said.indexOf(d.instead) + d.instead.length })).filter((m) => m.start >= 0) : r.saidMarks
  const lost = all.find((d) => d.text && !d.instead && !d.second)
  return { label: ways ? 'One check wrote' : r.checks === 1 ? 'The one check wrote' : words.SAID, said, marks: joined(marks, said), gap: lost && said ? gapIn(said, text, lost) : null, mine: all.filter((d) => d.text).map(({ start, end }) => ({ start, end })) }
}
/** What was wrong before is right now: the word that came back, or nothing. */
function putRight(l) {
  if (!l.before?.result || l.before === l.take || !['none', 'small'].includes(l.take.verdict) || !['different', 'two-ways'].includes(l.before.verdict)) return null
  const h = words.headline(l.before.result, l.before.approved ?? l.text); return h ? (h.was ? words.nowSays(h.was) : SCENE.gone) : null
}

/**
 * @param {object} o `line`: the open sentence; `kind`: which finding of it, 'word' or 'quiet'; `lines`: all of them; `stops`: the order they are shown in, from `tour`; `was`: the quiet seconds before the pauses grew; `can`: is there a pause that can grow?
 * @returns `main`: the one button that is filled: again, spread or next. `next`: where that button leads, or null for the whole video.
 */
export function sceneOf({ line: l, kind = 'word', lines = [l], stops = [], was = null, can = false }) {
  const { take: t, text } = l, r = t.result, key = `${l.id}:${kind}`, at = stops.indexOf(key), open = findings(lines).map(keyOf), on = stops.slice(at + 1).find((k) => k !== key && open.includes(k)) ?? null
  const base = { kind, count: at < 0 ? '' : words.thing(at + 1, stops.length), place: words.sentence(lines.indexOf(l) + 1, lines.length), next: on && { key: on, label: `Next: ${NEXT[kind === 'quiet' && kindOf(on) === 'quiet' ? 'more' : nameOf(on, lines)]}` } }
  if (kind === 'quiet') {
    const q = longest(l), s = q && long(q), wide = Boolean(l.wide) && was != null
    return { ...base, state: wide ? 'spread' : q ? 'open' : 'clear', title: wide ? SCENE.spread : q ? SCENE.quiet : SCENE.none, text: q && !can ? SCENE.tight : '', quiet: q, gap: q || wide ? words.noVoice(s, wide ? was : null) : '', main: q && can && !wide ? 'spread' : 'next' }
  }
  const rows = rowsOf(t, text), sort = sortOf(t, text), differs = words.differs(r, text, '', true), done = (state, title, more = '', main = 'next') => ({ ...base, ...rows, state, sort, title, text: more, main })
  if (l.kept) return done('kept', SCENE.kept)
  if (t.verdict === 'none' || t.verdict === 'small') { const now = putRight(l), more = t.verdict === 'none' ? SCENE.all : now ? words.differs(r, text) : `${differs} ${words.VERDICT.small.long}`; return now ? done('fixed', now, more) : done(t.verdict === 'none' ? 'clear' : 'small', SCENE[t.verdict], more) }
  const more = [sort === 'part' ? [differs, words.VERDICT[t.verdict].long].filter(Boolean).join(' ') : sort === 'ways' ? differs : '', l.noneBetter ? words.noneBetter(t.verdict) : ''].filter(Boolean).join(' ')
  return done('open', SCENE[sort], more, l.noneBetter ? 'next' : 'again')
}
/** What a finding is called on the button that leads to it. */
function nameOf(key, lines) { const l = lines.find((k) => String(k.id) === idOf(key)); return kindOf(key) === 'quiet' || !l?.take ? 'quiet' : sortOf(l.take, l.text) }
