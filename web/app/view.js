/**
 * Draws the page from the studio's `state` and hands every press to an action.
 * It keeps a few things of its own: which sentence is open and which finding of it, where a mark is being dragged, and which way out was chosen.
 */
import * as words from './words.js'
import { hurried, LONGEST } from '../check/lines.js'
import { findings, tour, keyOf } from '../check/findings.js'
import { unread } from './studio.js'
import { sceneOf, wholeOf, stepsOf, rowOf, wordAt, longest, idOf, kindOf } from './scene.js'
import { peaks, levels, eased, lift, clean, colours, strands, band, look, between, rootOf } from './ribbon.js'
import { write, createVerse } from './sung.js'
import { oncePerPress } from './press.js'

const $ = (id) => document.getElementById(id)
const put = (el, text) => { if (el.textContent !== text) el.textContent = text }
const show = (el, yes) => { if (el.hidden === Boolean(yes)) el.hidden = !yes }
const make = (tag, className = '', text = '') => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el }
const button = (className, text = '') => Object.assign(make('button', className, text), { type: 'button' })
const { clock, differs, PLAY, MOMENT, SOUND } = words, seconds = (s) => words.seconds(s).replace(' ', '\u00a0'), brief = (s) => `${s.toFixed(1)}\u00a0s`
/** 0:07.1, for marks that move by a tenth. */
const exact = (s) => { const t = Math.round(s * 10); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}` }
const long = (q) => q.end - q.start
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** Marks with nothing but a space between them, as one. */
const joined = (marks, text) => marks.reduce((out, m) => { const last = out.at(-1); if (last && !text.slice(last.end, m.start).trim()) last.end = m.end; else out.push({ ...m, kind: 'off' }); return out }, [])
/** Words large enough to be read across the room, and smaller only when something would be cut. The last size may break a word. */
const SIZES = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.42], PLAYING = 'M4 2h4v16H4zM12 2h4v16h-4z', RESTING = 'M4 2 18 10 4 18Z'
function large(el, lines = Infinity, pushes = () => false) {
  el.classList.remove('wrap'); const cut = () => el.scrollWidth > el.clientWidth + 1 || (lines < Infinity && el.offsetHeight > lines * parseFloat(getComputedStyle(el).lineHeight) + 2) || pushes()
  for (const n of SIZES) { el.style.setProperty('--n', n); if (!cut()) return } el.classList.add('wrap')
}
/** Is this line still waiting for someone to try again or to keep its voice? */
const undecided = (l) => ['different', 'two-ways'].includes(l?.take?.verdict) && !l.kept && !l.busy
const DECIDE = ['different', 'two-ways', 'one-check'], KNOWN = ['waiting', 'reading', 'failed', 'empty']
const LEAST = 12 // pixels for one second of film, so the shortest quiet part is still 24 wide; a longer film slides sideways inside its own box

const heardIn = (r) => r.said || (r.checks > 1 ? 'Both checks wrote nothing.' : r.checks ? 'It wrote nothing.' : 'No check ran.')
/** Two bars, one for each check. A hole is a word that check did not write; an outline is a check that did not run. */
const BARS = { none: ['full', 'full'], small: ['nick', 'nick'], 'two-ways': ['full', 'hole'], different: ['hole', 'hole'], 'one-check': ['full', 'out'], unchecked: ['out', 'out'] }
function icon(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 26 16'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false')
  const bar = (x, y, width, out) => { const r = document.createElementNS(svg.namespaceURI, 'rect'); for (const [k, v] of Object.entries(out ? { x: x + 0.75, y: y + 0.75, width: width - 1.5, height: 4.5, class: 'out' } : { x, y, width, height: 6 })) r.setAttribute(k, v); svg.append(r) }
  BARS[kind].forEach((b, i) => { const y = i * 9 + 0.5; if (b === 'hole') { bar(0, y, 8); bar(18, y, 8) } else if (b === 'nick') { bar(0, y, 18); bar(20, y, 6) } else bar(0, y, 26, b === 'out') })
  return svg
}

/** Why something did not work, in words. In the example nothing has to be typed or read again. */
const why = (code, s) => (s.source === 'example' && s.unread && s.unread === code ? words.notReread(code) : words.problem(code))

/** Work on a sentence that has a voice already: it keeps that voice until the work is done. */
const SAID_AGAIN = ['trying', 'spreading']
/** Where a line stands, in words. */
function standing(l, s) {
  if (s.phase === 'marking') return { short: `Sentence ${s.lines.indexOf(l) + 1} of ${s.lines.length}`, long: '' }
  if (l.busy === 'voicing') return { short: 'Making the voice', long: 'The first check runs right after it.' }
  if (l.busy === 'checking') return l.take && !l.take.result.checks ? { short: 'The voice is made', long: 'The first check could not run. The second one is running.' } : { short: 'One check done', long: 'The second check is running.' }
  if (l.busy === 'spreading') return words.SPREADING[l.part - 1]
  if (l.busy === 'trying') return { short: 'Trying the voice again', long: l.tried.length ? `${count(l.tried.length, 'try', 'tries')} so far.` : 'Same English, same voice, said again.' }
  if (l.take) { const v = words.VERDICT[l.take.verdict], at = l.take.result; return { bars: l.take.verdict, short: v.short, long: l.kept ? [differs(at, l.text, '', true), 'You kept this voice.'].filter(Boolean).join(' ') : differs(at, l.text, l.noneBetter ? words.noneBetter(l.take.verdict) : v.long, true) } }
  if (l.read === 'waiting') return { short: 'Waiting to be read', long: 'Other parts are being read first.' }
  if (l.read === 'reading') return { short: 'Being read', long: `Sign-Speak is reading this part. ${clock((Date.now() - l.since) / 1000)} so far.` }
  if (l.approved) return l.unsaid ? { short: 'No voice for this sentence', long: words.problem(l.unsaid) } : { short: 'Approved', long: 'Ready for captions, or for a voice.' }
  const ask = s.source !== 'own' ? null : l.draft ? words.ASK : words.WRITE // while it is changed too, so that nothing moves under someone's hands
  if (l.text.trim()) return l.text === l.draft ? { ask, short: 'Draft', long: 'Change anything that is not what you signed. Then approve it.' } : { ask, short: 'Not approved yet', long: l.read === 'empty' ? 'Sign-Speak found no signing in this part. Approve your own English to use it.' : ask === words.WRITE ? 'Approve it when it says what you signed.' : 'Approve it to use it.' }
  if (l.draft) return { short: 'No English here', long: 'Type the English. What Sign-Speak read is below.' }
  if (l.read === 'failed') return { short: 'Not read', long: words.problem(l.code) }
  if (l.read === 'empty') return { short: 'No signing found', long: words.EMPTY }
  return { ask: words.WRITE, short: 'Not written yet', long: 'Type it yourself, or let IRIS 5 draft this part.' }
}

/** The marks on the timeline. Two sentences that touch share one mark, so moving it moves both. */
export function marksOf(lines) {
  const out = []
  lines.forEach((l, i) => {
    if (i && l.start - lines[i - 1].end < 0.05) { out.at(-1).parts.push({ id: l.id, edge: 'start' }); out.at(-1).key += `+${l.id}` } else out.push({ key: `start${l.id}`, at: l.start, parts: [{ id: l.id, edge: 'start' }] })
    out.push({ key: `end${l.id}`, at: l.end, parts: [{ id: l.id, edge: 'end' }] })
  })
  return out
}

/** Text with some of its letters marked. */
function marked(el, text, marks) {
  let at = 0; el.replaceChildren()
  for (const m of [...marks].sort((a, b) => a.start - b.start)) { if (m.end <= m.start || m.start < at) continue; el.append(text.slice(at, m.start), make('mark', m.kind ?? '', text.slice(m.start, m.end))); at = m.end }
  el.append(text.slice(at))
}

/**
 * @param {ReturnType<import('./studio.js').createStudio>} studio
 * @param {object} act what needs the network, a file or the player: own, example, read, voice, live, again, spread, get, play, pause, seek, sound, choose, harder
 */
export function createView(studio, act) {
  const video = $('video'), lines = band([$('ribbon'), $('ribbon-2')]), slow = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)'), forced = matchMedia('(forced-colors: active)')
  let state = studio.state, before = null, open = null, way = null, local = null, now = { t: 0, playing: false }, drag = null, loading = true, painted = '', building = false, opening = false, coming = 0, noFilm = false, chosen = null, seen = null, owed = '', part = false, asked = false // `part`: only the open sentence, or its quiet part, is what plays now
  let watching = false // the last step: the scene speaks of the whole video, also while it is paused, until a sentence is opened again
  let kind = 'word', stops = [], anew = false, resume = false, keyHeld = false // which finding of the open sentence; every stop in the order it is shown; `anew`: every sentence is getting a new voice; `resume`: the whole video goes on from where it stands
  const quietWas = new WeakMap(), quietWide = new WeakMap(), compared = new WeakSet() // how long a voice leaves its sentence quiet, as it came and spread; and the voices that were seen both ways
  const line = () => state.lines.find((l) => l.id === open) ?? state.lines[0]
  const quiets = () => state.lines.flatMap((l) => (l.placed?.quiet ?? []).map((q) => ({ ...q, id: l.id })))
  const openNow = () => findings(state.lines).map(keyOf)
  /** The finding a sentence is opened with: the first one that is still open, or the first it had. */
  const kindFor = (id) => { const mine = stops.filter((k) => idOf(k) === String(id)), now = openNow(); return kindOf(mine.find((k) => now.includes(k)) ?? mine[0] ?? now.find((k) => idOf(k) === String(id)) ?? `${id}:word`) }
  /** The film starts a little before the voice: the first word of a sentence is over before the eye has found its row. Not so early that the sentence before it is heard. */
  const LEAD = 0.5
  /** What the button under the film plays: the whole sentence, so that its words are seen to end while the hands go on. It ends when both have stopped: hands at rest are not counted as silence, and nobody should wait through them. */
  const target = () => { const l = line(); if (!l) return [0, undefined]; const v = l.placed?.voice, free = Math.max(0, ...state.lines.slice(0, state.lines.indexOf(l)).map((k) => k.placed?.voice?.end ?? 0)); return v ? [Math.max(free, Math.min(l.start, v.start - LEAD)), Math.max(l.placed.stop, v.end)] : [l.start, l.end] }
  const spokenAll = () => state.lines.some((l) => l.placed)
  /** Nobody has said yet whether they want the voice with its sound. Until then that is the one thing to press. */
  const asking = () => act.sound() === null && Boolean(watching ? spokenAll() : line()?.placed)
  const marking = () => state.phase === 'marking' || (state.source === 'own' && state.phase === 'editing' && !state.busy && $('marks').open)

  /* What a screen reader is told: a few changes at a time, never one by one. What someone has to act on comes first and is never cut short. */
  const NOTE = 1, ACT = 2, END = 3
  let round = [] // the lines that were sent to be read
  let trial = [] // the takes that were there when the last "try again" began
  let queue = [], timer = 0, spoke = 0
  /** `still`: is it still true when its turn comes? */
  function say(text, rank = NOTE, still = () => true) { if (text) { queue.push({ text, rank, still }); timer ||= setTimeout(tellAll, 900) } }
  function tellAll() {
    const all = queue.filter((q) => q.still()).sort((a, b) => b.rank - a.rank), first = all.filter((q) => q.rank > NOTE), rest = all.slice(first.length), more = Math.max(0, rest.length - 3); queue = []; timer = 0
    if (all.length) { spoke = Date.now(); $('live-text').textContent = [...first, ...rest.slice(more)].map((q) => q.text).join(' ') + (more ? ` ${count(more, 'more change')}.` : '') }
  }
  /** Something went wrong: said at once and whole, before anything that waits. */
  function warn(text) { if (!text) return; $('warn-text').textContent = ''; setTimeout(() => { $('warn-text').textContent = text }, 60) }

  // ---------- timeline ----------
  const rule = $('rule'), lanes = $('lanes'), head = $('head'), scrub = $('scrub')
  const rem = () => (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16 // 1, or more when the visitor's own text is larger
  /** Read when something changes its size, never while the film runs. */
  const dims = { wide: 0, slide: 0, strip: 0 }
  function measure() { dims.wide = rule.clientWidth; dims.slide = $('slide').clientWidth; dims.strip = $('strip-voice').clientWidth; lines.measure() }
  const wide = () => dims.wide, x = (t) => `${(100 * t) / (state.seconds || 1)}%`

  function paint(force) {
    const s = state; if (!s.seconds || !s.moves.length || !$('slide').clientWidth) return
    const room = $('slide').clientWidth, need = s.seconds * LEAST * rem(); rule.style.width = need > room ? `${Math.ceil(need)}px` : '100%'; dims.wide = rule.clientWidth; dims.slide = room
    const mine = subject(), key = JSON.stringify([mine?.id, wide(), devicePixelRatio, s.moves.length, s.seconds, forced.matches, s.lines.map((l) => [l.placed?.voice?.start, l.placed?.voice?.end, l.placed?.quiet, l.take?.recorded])]); if (key === painted && !force) return
    painted = key
    const hue = colours(forced.matches), px = wide() / s.seconds, env = voiced(), board = (id) => { const [g, w, h] = clean($(id)) ?? []; if (g && mine) { g.fillStyle = hue.lift; g.fillRect(mine.start * px, 0, (mine.end - mine.start) * px, h) } return [g, w, h] }

    // The signing: how much the picture moves, as one shape. The open sentence stands out.
    { const [g, w, h] = board('signing'); if (!g) return; g.fillStyle = hue.ink; g.globalAlpha = 0.45; moving(g, 0, w, h, px); g.globalAlpha = 1; if (mine) { g.save(); g.beginPath(); g.rect(mine.start * px, 0, (mine.end - mine.start) * px, h); g.clip(); moving(g, 0, w, h, px); g.restore() } }

    // The voice, where the page laid it: the same lines as behind the film, straight where nothing is said.
    { const [g, w] = board('voice'); if (g) slabs(g, hue, 0, px, 4 * rem(), 36 * rem()); if (g && s.lines.some((l) => l.placed?.voice)) strands(g, 0, w, { y: 22 * rem(), gap: 2.4 * rem(), high: 20 * rem(), most: 13 * rem(), wave: 46, thick: 1.5, colour: hue.voice, rise: (at) => lift(env, at / px) }) }
  }
  /** The pieces of the voice, as the page laid them: a soft field behind the lines, so that it can be seen how one piece becomes several. */
  function slabs(g, hue, from, px, top, high) { if (forced.matches) return; g.fillStyle = hue.voice; g.globalAlpha = 0.17; for (const { placed } of laid()) if (placed?.voice) g.fillRect((placed.voice.start - from) * px, top, long(placed.voice) * px, high); g.globalAlpha = 1 }
  /** How much the picture moves, as a filled shape. `from`: the second at the left edge. */
  function moving(g, from, w, h, px) {
    const s = state, top = [...s.moves].sort((a, b) => a - b)[Math.floor(s.moves.length * 0.98)] || 1, v = (i) => s.moves[i] ?? 0, first = Math.max(0, Math.floor(from * s.hz)), last = Math.min(s.moves.length - 1, Math.ceil((from + w / px) * s.hz)), at = (i) => (i / s.hz - from) * px
    g.beginPath(); g.moveTo(at(first), h); for (let i = first; i <= last; i++) g.lineTo(at(i), h - 1 - Math.min(1, (v(i - 1) * 0.25 + v(i) * 0.5 + v(i + 1) * 0.25) / top) * (h - 6)); g.lineTo(at(last), h); g.closePath(); g.fill()
  }

  // ---------- one sentence, the signing over the voice ----------
  let striped = ''
  /** Both on the same scale, so that it can be seen where one goes on without the other. */
  function drawStrips(l, sc, force) {
    const on = mode === 'quiet'; show($('strips'), on); if (!on || !l) return; dims.strip = $('strip-voice').clientWidth; put($('strip-name'), words.laneName(state.source))
    const key = JSON.stringify([l.id, l.start, l.end, dims.strip, devicePixelRatio, forced.matches, l.placed?.voice?.start, l.placed?.voice?.end, l.take?.recorded]); if (key === striped && !force) return tellQuiet(); striped = key
    const px = dims.strip / long(l), hue = colours(forced.matches), a = clean($('strip-signing')), b = clean($('strip-voice')); if (a) { a[0].fillStyle = hue.ink; a[0].beginPath(); a[0].rect(0, 0, a[1], a[2]); a[0].clip(); moving(a[0], l.start, a[1], a[2], px) }
    if (b) { const [g, w, h] = b, list = voiced(); slabs(g, hue, l.start, px, h - 42 * rem(), 38 * rem()); if (l.placed?.voice) strands(g, 0, w, { y: h - 23 * rem(), gap: 3.6 * rem(), high: 26 * rem(), most: 15 * rem(), wave: 74, thick: 2, colour: hue.voice, rise: (at) => lift(list, l.start + at / px) }) }
    tellQuiet()
  }
  let hushed = ''
  /** The silence of the open sentence: counted second by second while it lasts, and told as a whole before and after. */
  function tellQuiet() {
    const l = line(); if (mode !== 'quiet' || !l) return; const px = dims.strip / long(l), q = (now.playing && l.placed?.quiet.find((k) => now.t >= k.start && now.t < k.end)) || null, all = q ?? scene?.quiet, text = q ? words.counted(Math.max(0.1, now.t - q.start)) : scene?.gap ?? '', name = $('gap-name'), field = $('hush')
    show(name, text); show(field, all); put(name, text); name.classList.toggle('counts', Boolean(q)); if (all) field.style.cssText = `left:${(all.start - l.start) * px}px;width:${((q ? now.t : all.end) - all.start) * px}px`
    const key = `${striped} ${all?.start} ${q ? 'counts' : text}`; if (hushed !== key) { hushed = key; name.style.left = all ? `${Math.max(0, Math.min((all.start - l.start) * px, dims.strip - name.offsetWidth))}px` : '0' } // its width is only read when it changes, not with every picture
    needle()
  }
  function needle() { const l = line(); if (mode !== 'quiet' || !l) return; const at = (now.t - l.start) / long(l), out = at < 0 || at > 1; if ($('needle').hidden !== out) $('needle').hidden = out; if (!out) $('needle').style.transform = `translateX(${at * dims.strip}px)` }

  /** A voice grows to the length it has now, all of them together, when it is spread or put back. */
  let slide = null
  const GLIDE = 900, laid = () => (slide ? between(slide.from, state.lines, slide.k) : state.lines)
  function glide() {
    if (!slide) return; const k = Math.min(1, (performance.now() - slide.t0) / GLIDE); slide.k = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; slide.list = null; if (k >= 1) slide = null
    drawStrips(line(), scene, true); paint(true); if (slide) requestAnimationFrame(glide); else ribbon()
  }

  // ---------- the large lines behind the film ----------
  /** How loud the voice is, for the whole film. Made again only when a line or its place changed. */
  let held = { of: null, list: null }
  const voiced = () => { if (slide) return (slide.list ??= eased(levels(laid(), state.seconds))); if (held.of !== state.lines) held = { of: state.lines, list: eased(levels(state.lines, state.seconds)) }; return held.list }
  const broad = matchMedia('(min-width: 68.01rem) and (min-height: 33.01rem)'), roomy = matchMedia('(min-width: 40.01rem), (min-height: 46.01rem)') // `roomy`: three sentences can stand there together
  let hue = null, stir = 0, beat = 0, last = 0, about = null // `stir`: 0 at rest, 1 while the film plays; `about`: the sentence the lines stood for last
  /** The sentence the lines speak of: the open one, or the one at this moment while all of it is watched. */
  const subject = () => (watching ? state.lines.find((l) => l.placed?.voice && now.t >= l.placed.voice.start && now.t < l.placed.voice.end) ?? state.lines.findLast((l) => l.start <= now.t) ?? state.lines[0] : line()), moves = () => !slow.matches && (now.playing || watching)
  /** At rest the lines show where the open sentence goes wrong: how its voice starts, or how it stops. While the film plays they follow it: what was just said comes out from behind the film. */
  function ribbon() {
    const h = lines.high; if (!h) return; const l = $('line').hidden ? null : subject(), voice = l?.placed?.voice; about = l; if (state.phase === 'marking' || !state.lines.some((k) => k.placed?.voice) || (!voice && !stir)) return void lines.draw(null)
    hue ??= colours(forced.matches); const side = broad.matches, w = lines.wide, left = side ? lines.first : w, list = voiced(), q = watching ? null : longest(l), speed = side ? w * 0.34 : Math.max(350, w * 0.6), now0 = side ? left + w * 0.05 : w
    const still = (x) => (q && kind === 'quiet' ? q.start + (x - left * 0.42) / speed : (voice?.start ?? 0) + (x - left * 0.06) / speed), run = (x) => now.t + (x - now0) / speed
    lines.draw({ ...look(h, !side), phase: slow.matches ? 0 : now.t / 9, colour: hue.voice, rise: (x) => (voice && stir < 1 ? lift(list, still(x)) * (1 - stir) : 0) + (stir ? lift(list, run(x)) * stir : 0) })
  }
  /** From rest to following the film and back, in half a second. With less motion the lines stay at rest. */
  function flow(at) { stir = Math.max(0, Math.min(1, stir + ((moves() ? 1 : -1) * Math.min(60, at - last || 16)) / 500)); last = at; ribbon(); beat = 0; settle() }
  function settle() { const to = moves() ? 1 : 0; if (stir !== to && !beat) { if (slow.matches) { stir = 0; ribbon() } else { if (!stir || stir === 1) last = performance.now(); beat = requestAnimationFrame(flow) } } }

  const segs = new Map(), gaps = [], edges = new Map()
  /** Takes the first size in which nothing is cut off, also when the visitor's own letters are wider than ours. */
  function fit(el, all, then = () => {}) { for (const size of all) { for (const k of ['bare', 'tight', 'mute', 'short', 'tiny']) el.classList.toggle(k, k === size || (k === 'bare' && ['tight', 'num', 'mute'].includes(size)) || (k === 'tight' && size === 'num')); then(size); if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return } }
  const sizes = new ResizeObserver(() => { if (state.moves.length) { drawSegs(); drawGaps() } })
  function drawSegs() {
    const keep = new Set()
    for (const l of state.lines) {
      let b = segs.get(l.id); keep.add(l.id)
      if (!b) { b = button('seg'); b.tabIndex = -1; b.append(make('span', 'icon'), make('span', 'at')); b.addEventListener('click', () => pick(l.id, { seek: true })); segs.set(l.id, b) }
      b.style.left = x(l.start); b.style.width = x(l.end - l.start); b.classList.toggle('on', l === subject()); b.dataset.n = state.lines.indexOf(l) + 1; { const v = l.take && !l.busy ? l.take.verdict : null; setIcon(b.firstChild, v); b.dataset.more = v && v !== 'none' ? `, ${words.VERDICT[v].short.replace(/^The /, '').toLowerCase()}` : '' }
      if (b.parentNode !== $('segs')) { $('segs').append(b); sizes.observe(b.lastChild) }
    }
    const all = [...segs].filter(([id]) => keep.has(id)).map(([, b]) => b), named = (size) => all.every((b) => { put(b.lastChild, words.sentence(b.dataset.n) + (size === 'full' ? b.dataset.more : '')); for (const k of ['bare', 'tight', 'mute']) b.classList.toggle(k, k === size || (k === 'bare' && size === 'tight')); return b.scrollWidth <= b.clientWidth })
    if (!['full', '', 'bare', 'tight'].some(named)) for (const b of all) fit(b, ['', 'bare', 'tight', 'num', 'mute'], (size) => put(b.lastChild, size === 'num' ? b.dataset.n : words.sentence(b.dataset.n)))
    for (const [id, b] of segs) if (!keep.has(id)) { b.remove(); segs.delete(id) }
    const lined = marksOf(state.lines), box = $('cuts'); while (box.children.length > lined.length) box.lastChild.remove(); while (box.children.length < lined.length) box.append(make('i')); lined.forEach((m, i) => { box.children[i].style.left = x(m.at) })
  }
  function drawGaps() {
    const all = quiets(), box = $('gaps')
    while (gaps.length > all.length) gaps.pop().li.remove()
    while (gaps.length < all.length) { const li = make('li'), b = button('gap'); b.append(make('span', 'said-for', 'No voice'), make('b')); b.addEventListener('click', () => { const q = quiets()[gaps.findIndex((g) => g.b === b)]; if (q) { pick(q.id, { kind: 'quiet' }); play(q.start, q.end, true) } }); li.append(b); box.append(li); gaps.push({ li, b }); sizes.observe(b.lastChild) }
    all.forEach((q, i) => { const { li, b } = gaps[i], scale = wide() / state.seconds / rem(), own = long(q) * scale, px = Math.max(own, Math.min(70, (q.end - (all[i - 1]?.end ?? 0)) * scale - 4)); li.style.left = x(q.end - (px / scale)); li.style.width = x(px / scale); put(b.lastChild, brief(long(q))); for (const size of ['', 'short', 'tiny']) { for (const k of ['short', 'tiny']) b.classList.toggle(k, k === size); if ([...b.children].reduce((n, c) => n + c.offsetWidth, size ? 0 : 4 * rem()) <= px * rem()) break } /* by the width it is going to have, not the one it is sliding from */ b.setAttribute('aria-label', `No voice for ${seconds(long(q))} in sentence ${state.lines.findIndex((l) => l.id === q.id) + 1}, while the signing goes on. Play this part.`) })
    show(box, all.length)
  }

  /* Marks that can be moved: with the pointer, or with the arrow keys. */
  const nudge = (parts, by) => studio.move(parts, by)
  const placeOf = (parts) => { const l = state.lines.find((k) => k.id === parts[0].id); return l?.[parts[0].edge] ?? 0 }
  const timeAt = (e) => { const r = rule.getBoundingClientRect(); return Math.max(0, Math.min(state.seconds, ((e.clientX - r.left) / r.width) * state.seconds)) }
  function drawEdges() {
    const box = $('edges'), on = marking(); show(box, on); show($('cut'), on); if (!on) return
    const list = drag ? [...edges.values()].map((e) => e.mark) : marksOf(state.lines), keep = new Set(list.map((m) => m.key)); let held = null
    for (const [key, e] of edges) if (!keep.has(key)) { if (e.el === document.activeElement) held = e.mark; e.el.remove(); edges.delete(key) }
    for (const m of list) {
      let e = edges.get(m.key)
      if (!e) {
        const el = make('div', 'edge'); e = { el, mark: m }; edges.set(m.key, e); el.setAttribute('role', 'slider'); el.tabIndex = 0; el.setAttribute('aria-valuemin', '0')
        el.addEventListener('keydown', (k) => { const by = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -1, PageUp: 1 }[k.key]; if (!by) return; k.preventDefault(); nudge(e.mark.parts, by); act.seek(placeOf(e.mark.parts)) })
        el.addEventListener('pointerdown', (p) => { p.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(p.pointerId); drag = e; pick(e.mark.parts.at(-1).id) })
        el.addEventListener('pointermove', (p) => { if (drag !== e) return; const by = Math.round((timeAt(p) - placeOf(e.mark.parts)) * 10) / 10; if (by) { nudge(e.mark.parts, by); act.seek(placeOf(e.mark.parts)) } })
        for (const over of ['pointerup', 'pointercancel']) el.addEventListener(over, () => { if (drag === e) { drag = null; draw(state) } })
      }
      const place = box.children[list.indexOf(m)]; if (!drag && place !== e.el) box.insertBefore(e.el, place ?? null) // in the order of the film, so Tab goes from left to right
      e.mark = m; const at = placeOf(m.parts), n = (id) => state.lines.findIndex((l) => l.id === id) + 1, [a, b] = m.parts
      e.el.className = `edge ${b ? 'both' : a.edge}`; e.el.style.left = x(at); e.el.setAttribute('aria-valuemax', String(state.seconds)); e.el.setAttribute('aria-valuenow', at.toFixed(1)); e.el.setAttribute('aria-valuetext', exact(at)); e.el.setAttribute('aria-label', b ? `End of sentence ${n(a.id)} and start of sentence ${n(b.id)}` : `${a.edge === 'start' ? 'Start' : 'End'} of sentence ${n(a.id)}`)
    }
    if (held) [...edges.values()].find((e) => e.mark.parts.some((p) => held.parts.some((h) => h.id === p.id && h.edge === p.edge)))?.el.focus({ preventScroll: true }) // two marks that met are one mark now
  }

  // ---------- the film: called on every frame while it plays ----------
  /** The line that is heard at `t`, and how loud. */
  const spoken = (t) => { for (const l of state.lines) { const v = l.placed?.voice; if (v && t >= v.start && t < v.end) return [(peaks(v.buffer)[Math.floor((v.from + t - v.start) * 100)] ?? 0) * 1.6 || 0.05, l] } return [0, null] }
  let whole = false, told = -1, below = true // `whole`: the whole video plays, not one part of it; `told`: the place a screen reader was given last; `below`: the timeline is on the screen
  function time(t, playing) {
    const moved = t !== now.t, turned = playing !== now.playing; part = playing && (now.playing ? part : asked); now = { t, playing }; const s = state, total = s.seconds || 0; if (!total) return
    whole = playing && !part; const is = playing ? (part ? 'part' : 'whole') : ''; if ((document.body.dataset.playing ?? '') !== is) { if (is) document.body.dataset.playing = is; else delete document.body.dataset.playing; covered() }
    if (whole && !watching && s.phase === 'editing') watch()
    if (below) head.style.transform = `translateX(${(Math.min(t, total) / total) * wide()}px)`; if (mode === 'quiet' && (moved || turned)) tellQuiet()
    if (moved && stir === 1 && moves() && !beat) ribbon(); else { settle(); if (watching && !stir && about !== subject()) ribbon() }
    if (watching && lit !== subject()) light()
    if (turned || !playing || drawnAs !== is) { drawnAs = is; drawPlay(); put($('play-word'), whole ? PLAY.pause : PLAY.whole); $('play-shape').setAttribute('d', whole ? PLAYING : RESTING) }
    if (below || !playing) put($('time'), `At ${clock(t)} of ${clock(total)}`)
    sing(t, playing); meter(t, playing); if (whole || !playing) under(t, playing, total); if (moved && stuck?.till < performance.now()) { stuck = null; put($('steps-more'), '') }
    if (moved && !scrub.held && !drag && dims.wide > dims.slide) { const at = (t / total) * wide(), box = $('slide'); if (at < box.scrollLeft || at > box.scrollLeft + dims.slide - 40) box.scrollLeft = at - 40 }
  }
  let drawnAs = ''
  /** The button under the film says what it will do: hold what plays, or play what the scene is about. */
  function drawPlay() { const on = part || (watching && now.playing); put($('line-word'), on ? PLAY.pause : watching ? PLAY.whole : PLAY.word); $('line-shape').setAttribute('d', on ? PLAYING : RESTING); if (watching) show($('next'), !spokenAll() && !now.playing) }
  /** With or without sound: asked in large letters until one of the two is pressed, and in sight from then on. */
  let silent = null
  function drawSound() {
    const s = state, has = Boolean(watching ? spokenAll() : line()?.placed) && s.phase === 'editing', is = act.sound(), asks = asking(), box = $('sound'); show(box, has); box.classList.toggle('asks', asks)
    for (const [id, k, yes] of [['sound-on', 0, is === 'on' || is === 'stuck'], ['sound-off', 1, is === 'off']]) { put($(k ? 'sound-off' : 'sound-on-word'), (asks ? SOUND.ask : SOUND.is)[k]); if (asks) $(id).removeAttribute('aria-pressed'); else $(id).setAttribute('aria-pressed', String(yes)) }
    $('sound-on').classList.toggle('solid', asks); show($('line-play'), s.lines.length && ['marking', 'editing'].includes(s.phase) && !asks); show($('stuck'), has && is === 'stuck'); if (is !== silent) { silent = is; if (is === 'stuck') say(SOUND.stuck, ACT) }
  }
  /** How loud the voice is at this moment, for someone who wants to see that it is heard. */
  let bars = ''
  function meter(t, playing) {
    const on = playing && act.sound() === 'on', loud = on ? spoken(t)[0] : 0, all = !on ? '' : slow.matches ? (loud ? '1' : '0') : loud.toFixed(2); if (all === bars) return; bars = all; $('meter').classList.toggle('on', on)
    ;[...$('meter').children].forEach((b, i) => { b.style.transform = on ? `scaleY(${Math.max(0.14, Math.min(1, (slow.matches && loud ? 0.8 : loud) * [0.6, 0.9, 1, 0.8, 0.5][i])).toFixed(2)})` : '' })
  }
  /** All of it plays now. What stood there spoke of one sentence, and the film is somewhere else: the scene makes room for the moment. */
  function watch() {
    const from = document.activeElement, choosing = scrub.held || from === scrub, at = scrub.getBoundingClientRect().top; watching = true; placedFor = null; drawnAs = null; drawAround(); drawLine(); if (from === $('play')) { $('line-play').focus({ preventScroll: true }); pressed.set('moved', performance.now()) }
    if (choosing) stay(at); else if (away($('line-title'))) reveal($('line'))
  }
  /** The timeline stays under the hand that moves along it, however much shorter the page above it has become. Where there is nothing left to scroll, the room is kept free. */
  function stay(at) {
    const off = () => scrub.getBoundingClientRect().top - at; if (Math.abs(off()) > 0.5) scrollBy({ top: off(), behavior: 'instant' }); const short = off(); if (short < -0.5) $('tracks').style.marginTop = `${-short}px`
  }
  /** The sentence of this moment stands out on the timeline and in the list too. */
  let lit = null
  function light() { lit = subject(); for (const [id, m] of moments) m.li.classList.toggle('here', id === lit?.id); for (const [id, b] of segs) b.classList.toggle('on', id === lit?.id); for (const [id, { b }] of rows) if (id === lit?.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); paint() }
  function unwatch() { if (!watching) return; watching = false; placedFor = null; drawnAs = null; drawAround(); drawLine(); light(); settle() }
  /** What the voice does at this moment of the whole video, where the rows do not show it: that it is silent. The place on the timeline is told with it, for a screen reader. */
  function under(t, playing, total) {
    const s = state, over = watching && !playing && t > total - 0.3, [loud, from] = spoken(t), odd = from?.take.verdict === 'unchecked' ? MOMENT.unchecked : DECIDE.includes(from?.take.verdict) ? words.brief(from.take.result, from.text) : '', q = quiets().find((g) => t >= g.start && t < g.end), any = spokenAll()
    const text = q ? MOMENT.quiet : loud ? odd || MOMENT.speaks : any ? MOMENT.none : '', near = stuck?.till > performance.now(), seen_ = over ? '' : q ? text : loud ? (odd === MOMENT.unchecked ? odd : '') : watching && !s.lines.some((l) => l.text.trim()) ? MOMENT.wordless : ''
    if ($('now').dataset.kind !== (q ? 'quiet' : '')) $('now').dataset.kind = q ? 'quiet' : ''; put($('now-text'), near ? stuck.text : seen_)
    if (!playing || (document.activeElement !== scrub && Math.abs(t - told) > 0.5)) { told = t; scrub.setAttribute('aria-valuenow', t.toFixed(1)); scrub.setAttribute('aria-valuetext', `${clock(t)} of ${clock(total)}${q ? `. No voice for ${seconds(long(q))}. The signing goes on.` : text ? `. ${text}` : ''}`) }
  }

  // ---------- the words, as they are heard ----------
  const verse = createVerse($('ghost'), $('said')), moments = new Map()
  /** The word that is heard lights up in the rows that stand there. Silence lights none. */
  function sing(t, playing) { if (mode === 'whole') { const on = subject(); for (const [id, m] of moments) m.verse.sing(on, t, playing && id === on?.id) } else verse.sing(line(), t, playing && mode !== 'mark') }
  /** The two rows of one sentence, whatever is told about it now. */
  const rowFor = (l) => (l.take && l.placed && !l.busy ? sceneOf({ line: l, lines: state.lines }) : rowOf(l))
  /** The rows of the whole video. Three sentences or fewer stand there together, to be read at one glance; of more, only the one of this moment is seen, and the place is as high as the highest, so that nothing moves when the next one comes. */
  let landed = 0 // when the last of the new rows has come in
  /** @returns how many seconds it takes until every new row stands there */
  function drawMoments() {
    const s = state, box = $('moment'), on = mode === 'whole' && s.lines.some((l) => l.text.trim()), first = box.hidden, t0 = performance.now(); show(box, on); if (!on) return 0
    for (const [id, m] of moments) if (m.film !== s.film || !s.lines.some((l) => l.id === id)) { m.li.remove(); moments.delete(id) }
    { const few = s.lines.length < 4 && spokenAll() && roomy.matches; box.classList.toggle('few', few); if (document.body.hasAttribute('data-few') !== few) { document.body.toggleAttribute('data-few', few); measure() } } lit = subject()
    s.lines.forEach((l, i) => {
      let m = moments.get(l.id)
      if (!m) { const li = make('li'), row = (kind) => { const p = make('p', kind), label = make('span', 'label'), w = make('span', 'words'), text = make('span', 'fresh'); w.append(text); p.append(label, ' ', w); li.append(p); return { p, label, text } }, a = row('mine'), b = row('said'); m = { li, a, b, film: s.film, key: '', take: null, verse: createVerse(a.text, b.text) }; moments.set(l.id, m) }
      put(m.a.label, l.approved ? words.APPROVED : l.text === l.draft ? 'Draft' : 'Your English'); const row = rowFor(l), text = l.text.trim(), said = row?.said || '', key = JSON.stringify([text, said, row?.marks, row?.mine, row?.gap])
      if (m.key !== key) {
        const old = m.take && l.take && m.take !== l.take && !first && !slow.matches ? [...m.b.text.childNodes] : null; m.key = key; m.b.p.querySelector('.old')?.remove(); m.verse.mine(write(m.a.text, text, row?.mine ?? [])); m.verse.said(write(m.b.text, said, marksIn(row), dressed(row, text)), said)
        m.b.text.classList.remove('turned'); if (old) { void m.b.text.offsetWidth; m.b.text.classList.add('turned'); // from the start, also when this row changed before
           const e = make('span', 'old'); e.setAttribute('aria-hidden', 'true'); e.append(...old); const wait = Math.max(0, landed - t0); landed = t0 + wait + 450; m.b.p.style.setProperty('--wait', `${wait}ms`); m.b.text.before(e); e.addEventListener('animationend', () => e.remove()) } // one after the other, in the order of the film
      }
      m.take = l.take; put(m.b.label, row?.label ?? words.SAID); show(m.b.p, row?.said != null); m.li.classList.toggle('here', l.id === lit?.id); if (box.children[i] !== m.li) box.insertBefore(m.li, box.children[i] ?? null)
    })
    return Math.max(0, landed - t0) / 1000
  }
  const marksIn = (sc) => (sc ? [...sc.marks, ...(sc.gap == null ? [] : [{ start: sc.gap, end: sc.gap, kind: 'lost' }])] : [])
  /** Two words that stand in the same place start and end there. */
  const dressed = (sc, text) => { const was = sc && pairOf(sc, text); return (m, k) => { if (was && k.start === sc.marks[0].start && !k.kind) { m.dataset.for = was; const i = make('i'); i.append(...m.childNodes); m.append(i) } } }

  // ---------- the open line ----------
  const setIcon = (el, kind) => { if (el.dataset.kind === (kind ?? '')) return; el.dataset.kind = kind ?? ''; el.replaceChildren(...(kind ? [icon(kind)] : [])) }
  const fill = (el, key, build) => { if (el.dataset.key === key) return; el.dataset.key = key; el.replaceChildren(...build()) }

  /** Five ways to stand: the marks; the English that is worked on, beside the film; the two rows under the film; the two strips; or, while the whole video is watched, only what happens now. It never moves while someone types: only when another sentence or finding is opened, or a voice comes. */
  let mode = 'write', placedFor = null, scene = null
  function arrange(l, mark) {
    // On a narrow screen what leads on comes first, and the fine work on one mark stands under it.
    { const box = $('line'), last = mark && !broad.matches ? $('intro-ways') : $('intro'); if (box.previousElementSibling !== last) { const held = box.contains(document.activeElement) ? document.activeElement : null; last.after(box); held?.focus({ preventScroll: true }) } }
    const at = `${l.id}:${kind}`; if (watching && !mark) mode = 'whole'; else if (placedFor?.film !== state.film || placedFor.at !== at || (l.placed && mode === 'write') || mark || ['mark', 'whole'].includes(mode)) { mode = mark ? 'mark' : !l.placed ? 'write' : kind; placedFor = { film: state.film, at } }
    if ($('line').dataset.mode !== mode) { $('line').dataset.mode = document.body.dataset.scene = mode; measure() }
    // The buttons stand where they are read: beside the film on a wide screen, under what they are about on a narrow one.
    // What a button does stands beside the row on a wide screen, and right under that button on a narrow one.
    if (broad.matches !== ($('again-more').parentNode === $('acts-box'))) { if (broad.matches) $('undo-box').before($('again-more'), $('spread-more'), $('harder-more')); else for (const [id, note] of [['lead', 'harder-more'], ['again', 'again-more'], ['both', 'spread-more']]) $(id).after($(note)) }
    const acts = $('acts-box'), above = $(mode === 'write' ? 'pair' : mode === 'mark' || broad.matches ? 'event' : mode === 'whole' ? 'moment' : mode === 'quiet' ? 'strips' : 'pair'); if (acts.previousElementSibling === above) return
    const at_ = document.activeElement, held = acts.contains(at_) || $('pair').contains(at_) ? at_ : null, from = held?.selectionStart, to = held?.selectionEnd; above.after(acts); if (held && document.activeElement !== held) { held.focus({ preventScroll: true }); if (from != null) held.setSelectionRange(from, to) }
  }
  const titled = (title) => title.replace(/\. (?=[A-Z])/, '.\n')
  /** Two sentences take a line each, or three lines where the window is high, and words that would push the film down are smaller. In the whole video there is room for a second sentence from the start: when it comes, the first one keeps its size. */
  const size = () => { if (!$('line').clientWidth || mode === 'mark') return; const el = $('line-short'), text = el.textContent, two = text.includes('\n'), later = mode === 'whole' && !two && spokenAll(); if (later) el.textContent = `${text}\n1`; large(el, innerWidth < 288 * rem() ? 5 : (two || later) && !(mode === 'whole' && broad.matches && $('film').clientHeight > 544 * rem()) ? 2 : 3, () => broad.matches && $('film').offsetTop > 1); if (later) el.textContent = text }
  /** Two words that stand in the same place start and end there, so that what comes after them stays in line. */
  const pairOf = (sc, text) => { const [a, b] = [sc.mine[0], sc.marks[0]]; if (!a || !b) return null; const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), was = text.slice(a.start, a.end); return plain(text.slice(0, a.start)) === plain(sc.said.slice(0, b.start)) && was.length < 24 && b.end - b.start < 24 ? was : null }
  /** The row the voice wrote. A word that is missing leaves a straight line in its place; one that came back takes the place of the wrong one. */
  let wrong = null
  function drawSaid(l, sc, one) {
    if (!sc) return; const key = JSON.stringify([l.id, sc.said, sc.marks, sc.gap, sc.state]), el = $('said'); if (el.dataset.key === key) return; el.dataset.key = key
    const back = one && sc.state === 'fixed' && wrong?.id === l.id && !slow.matches ? wrong : null, at = back ? wordAt(sc.said, back.word, back.at) : -1
    if (sc.said === '') { verse.said(write(el, ''), ''); el.append(make('span', 'lost', 'nothing')) }
    else if (at >= 0) { const row = write(el, sc.said, [{ start: at, end: at + back.word.length, tag: 'span', kind: 'swap' }], (m) => { m.dataset.was = back.came; const w = make('span'); w.append(...m.childNodes); m.append(w) }); verse.said({ ...row, marks: [], of: new Map() }, sc.said) }
    else verse.said(write(el, sc.said, marksIn(sc), dressed(sc, l.text)), sc.said)
    const h = l.take && sc.state === 'open' ? words.headline(l.take.result, l.text) : null; wrong = h?.was ? { id: l.id, word: h.was, came: h.came[0].text, at: sc.mine[0]?.start ?? 0 } : sc.state === 'open' ? null : wrong
  }
  /** The way through the example stands over the large words, and says where on it the visitor is. */
  function drawWay(key) {
    const all = state.source === 'example' && state.phase === 'editing' ? stepsOf(stops, key) : [], list = $('way-list'), on = all.length > 1; show($('way'), on); if (!on) return false
    while (list.children.length > all.length) list.lastChild.remove(); while (list.children.length < all.length) { const li = make('li'), b = button('btn link'); b.addEventListener('click', () => { if (twice('way')) return; if (b.dataset.key) visit(b.dataset.key); else toWhole() }); li.append(b); list.append(li) }
    all.forEach((w, i) => { const b = list.children[i].firstChild; put(b, `${i + 1} ${w.label}`); b.dataset.key = w.key ?? ''; if (w.on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current') }); return true
  }
  /** The large words. New ones come in, so that it is seen that they changed. `wait`: what has to be seen before them, in seconds. */
  let due = null, worked = false // `worked`: the open sentence was being voiced or checked until now, and the large words said so
  function name(title, wait = 0) {
    const el = $('line-short'), text = titled(title), old = el.textContent; if (old === text) { due = null; $('event').classList.remove('due'); return }
    if (old && wait && due?.text !== text) { due = { text, at: performance.now() + wait * 1000 }; setTimeout(drawLine, wait * 1000 + 5) } $('event').classList.toggle('due', due?.text === text && performance.now() < due.at); if ($('event').classList.contains('due')) return
    due = null; const h = $('line-title'); h.classList.remove('new'); put(el, text); if (old && !slow.matches) requestAnimationFrame(() => h.classList.add('new'))
  }

  function drawLine() {
    if (!watching) $('tracks').style.marginTop = ''
    const l = line(), s = state, box = $('line'); show(box, l && ['marking', 'editing'].includes(s.phase)); if (!l || box.hidden) { scene = null; return }
    const mark = s.phase === 'marking', st = standing(l, s), t = l.take, r = t?.result, can = Boolean(t) && studio.canSpread(l.id); arrange(l, mark)
    if (mode === 'whole') {
      scene = null; const some = spokenAll(), sum = some ? wholeOf({ tally: s.tally, retry: studio.retry(), room: studio.room(), harder: s.source === 'example' && !act.isHarder(), source: s.source }) : null, back = MOMENT.back(s.lines.indexOf(l) + 1), led = drawWay(null), turned = drawMoments()
      name(sum?.title ?? MOMENT.title, turned); put($('line-long'), sum?.text ?? ''); put($('line-count'), ''); put($('line-at'), ''); show($('prev'), some && !(led && stops.includes(`${l.id}:${kind}`))); $('prev').setAttribute('aria-label', back)
      show($('lead'), sum); if (sum) { $('lead').dataset.what = sum.main; put($('lead'), words.lead(sum.main, sum.main === 'spread' ? studio.room() : studio.retry(), s.tally.sentences, s.lines.some((k) => k.wide))); $('lead').classList.toggle('solid', !asking()); $('lead').disabled = Boolean(s.busy) && sum.main !== 'finish' } put($('next'), back); $('next').classList.add('solid'); show($('to-files'), sum && ['harder', 'own'].includes(sum.main)); put($('to-files'), words.lead('finish')); $('to-files').classList.remove('solid')
      const ask = sum?.main === 'spread' && studio.asks(), note = ask || (s.source === 'example' && act.isHarder()); show($('harder-more'), note); if (note) put($('harder-more'), ask ? words.spreadMore({ asks: true, all: true }) : [words.harderNote({ wrong: s.tally.wrong[1], room: studio.room(), still: s.tally.still[1], tries: Math.max(0, ...s.lines.map((k) => k.tried?.length ?? 0)) }), s.recorded ? words.exampleLabel(s.recorded) : ''].filter(Boolean).join(' ')); drawSound(); drawPlay(); return size()
    }
    show($('lead'), false); show($('to-files'), false); show($('harder-more'), false); drawMoments()
    const q = longest(l), seen_ = Boolean(t) && (l.wide || compared.has(rootOf(l)))
    scene = !mark && t && l.placed && !l.busy ? sceneOf({ line: l, kind, lines: s.lines, stops, was: l.wide ? quietWas.get(rootOf(l))?.long || null : null, first: quietWas.get(l.before)?.long || null, can, compared: seen_ }) : null
    const sc = scene, waits = s.busy === 'voicing', row = mode === 'word' ? sc ?? (l.busy ? rowOf(l) : null) : mode === 'quiet' ? rowFor(l) : null, key = `${l.id}:${kind}`, led = drawWay(waits ? '' : key)
    put($('line-count'), sc && !waits && !led ? sc.count : ''); put($('line-at'), mark ? '' : words.sentence(s.lines.indexOf(l) + 1, s.lines.length)); $('line-at').classList.toggle('vh', led ? stops.includes(key) && !act.isHarder() : Boolean($('line-count').textContent)) // one count at a time is enough to look at
    show($('prev'), sc?.prev && !waits && !led); if (sc?.prev) $('prev').setAttribute('aria-label', sc.prev.label)
    name(sc ? sc.title : st.ask ?? st.short, sc?.state === 'fixed' && !slow.matches && !worked && $('line-short').textContent ? 0.5 : 0); worked = Boolean(l.busy); put($('line-long'), sc ? sc.text : st.long) // first the word changes in its row, then the large words say so

    show($('pair'), !mark); show($('said-box'), row?.said != null)
    const text = $('text'); if (text.value !== l.text) text.value = l.text; text.spellcheck = !t // the marks under a checked sentence are ours alone
    text.placeholder = 'Type the English for this part.'
    put($('mine-label'), l.approved ? words.APPROVED : l.text && l.text === l.draft ? 'Draft by Sign-Speak’s IRIS 5' : 'Your English')
    const own = row?.mine ?? []; $('ghost').classList.toggle('faint', own.length > 0); $('ghost').classList.toggle('none', !l.text)
    { const g = $('ghost'), is = JSON.stringify([l.text, own]); if (g.dataset.key !== is) { g.dataset.key = is; verse.mine(write(g, `${l.text || text.placeholder} `, own)) } }
    if (row) put($('said-label'), row.label); drawSaid(l, row, mode === 'word')
    drawStrips(l, sc)

    // the buttons: one of them is filled, and it is the one that leads on
    const main = sc?.main, ask = !mark && !(t && l.approved) && !l.busy && !l.approved, asks = asking(), solid = (id, yes) => $(id).classList.toggle('solid', Boolean(yes) && !asks), word = kind === 'word'
    show($('approve'), !mark && !(t && l.approved) && !l.busy); solid('approve', ask); put($('approve'), l.approved ? 'Undo approval' : 'Approve'); $('approve').disabled = !l.text.trim()
    show($('again'), sc && word && t.verdict !== 'none' && !l.noneBetter && !l.kept && (!s.recorded || l.again)); solid('again', main === 'again'); show($('again-more'), !$('again').hidden && s.source === 'example'); put($('again-more'), s.recorded ? words.AGAIN_TAPED : words.AGAIN_MORE); $('again').disabled = Boolean(s.busy) // what was recorded can be used once
    show($('keep'), sc && word && DECIDE.includes(t.verdict)); put($('keep'), l.kept ? 'Undo keep' : 'Keep this voice'); $('keep').classList.toggle('link', l.kept)
    const two = sc && !word && can && seen_, sum = (map) => words.silentFor(map.get(rootOf(l))?.still ?? 0), live = studio.asks(l.id); show($('spread'), sc && !word && can && (two || q)); solid('spread', main === 'spread'); show($('came'), two); $('both').classList.toggle('versus', Boolean(two)); put($('spread-word'), two ? words.WAYS.wide : 'Spread the voice')
    put($('came-quiet'), two ? sum(quietWas) : ''); put($('spread-quiet'), two ? sum(quietWide) : ''); for (const [id, yes] of [['came', !l.wide], ['spread', l.wide]]) if (two) $(id).setAttribute('aria-pressed', String(yes)); else $(id).removeAttribute('aria-pressed'); $('spread').disabled = Boolean(s.busy) && live; show($('spread-more'), !$('spread').hidden && !two); put($('spread-more'), words.spreadMore({ asks: live, taped: rootOf(l)?.rested?.taped }))
    show($('next'), sc && !waits); solid('next', main === 'next'); put($('next'), sc?.next ? sc.next.label : words.WHOLE)
    show($('voice-one'), !mark && l.approved && !t && !s.busy && !chosen && // while another voice is chosen, every sentence is made in it, together
      (l.unsaid || s.lines.some((k) => k.placed)))
    show($('reread'), !mark && s.source === 'own' && !t && !l.approved && !s.busy && ['failed', 'empty', 'no'].includes(l.read)); put($('reread'), l.read === 'no' ? 'Draft the English for this part' : 'Draft it again')

    if (!mark && s.source === 'own' && l.approved && !t && !s.busy && $('voice-one').hidden) { const n = s.lines.indexOf(unapproved()) + 1; put($(n ? 'next' : 'to-files'), words.onward(n, way === 'captions')); show($(n ? 'next' : 'to-files'), true); solid(n ? 'next' : 'to-files', true) }

    drawHow(l, s, q)
    show($('undo-box'), s.undo && !s.busy); if (s.undo) put($('undo-text'), { split: 'Split into two sentences.', joined: 'Joined into one sentence.', removed: 'One sentence was removed.' }[s.undo.what])
    show($('marks'), s.source === 'own' && !s.busy); if (mark) $('marks').open = true
    $('marks').classList.toggle('plain', mark); put($('from'), exact(l.start)); put($('to'), exact(l.end)); const i = s.lines.indexOf(l); $('join').disabled = i === s.lines.length - 1; $('remove').disabled = s.lines.length < 2; put($('steps-more'), stuck?.of === s.lines && stuck.id === l.id && (!stuck.till || !mark) ? stuck.text : '')
    drawSound(); drawPlay(); size()
  }
  /** Everything behind the finding: what each check wrote, what differs, the tries, and what a check cannot do. */
  function drawHow(l, s, q) {
    const mark = s.phase === 'marking', t = l.take, r = t?.result, both = t && l.busy !== 'checking'; show($('how'), !mark && both) // while the second check runs there is only the row above
    const written = (el, text, marks, none) => fill($(el), JSON.stringify([text, marks]), () => { const i = document.createElement('i'); marked(i, text || none, text ? joined(marks, text) : []); return i.childNodes })
    if (both) {
      show($('one-box'), r.checks); put($('one-label'), r.checks === 1 ? 'The one check wrote' : r.beside == null ? 'Both checks wrote' : 'One check wrote'); written('one', r.said, r.saidMarks, 'nothing'); show($('other-box'), r.beside != null); if (r.beside != null) written('other', r.beside, r.besideMarks, 'nothing')
      put($('differs'), [r.checks ? '' : heardIn(r), l.take.verdict === 'none' && !differs(r, l.text, '', true) ? `${words.VERDICT.none.short}. ${words.VERDICT.none.long}` : differs(r, l.text, l.kept ? words.VERDICT[t.verdict].kept : l.noneBetter ? words.noneBetter(t.verdict) : words.VERDICT[t.verdict].long, true)].filter(Boolean).join(' '))
    }
    const notes = (l.placed?.quiet ?? []).filter((k) => mode === 'write' || mode === 'word' || k !== q).map((k) => `No voice for ${seconds(long(k))}, while the signing goes on. It starts at ${clock(k.start)}.`)
    const told = mark ? [] : [l.placed?.late > 1 && `The voice starts ${seconds(l.placed.late)} after the signing.`, rushed.has(l.id) && `This caption goes by fast, ${rushed.get(l.id)} letters a second. Shorter English is easier to read.`].filter(Boolean) // these two can be put right, so they stand where they are seen
    for (const [id, list] of [['hush-list', notes], ['told', told]]) fill($(id), JSON.stringify(list), () => list.map((n) => make('li', '', n))); show($('told'), told.length)
    const tried = l.busy ? [] : l.tried; show($('tried-box'), tried.length); show($('before-box'), l.before && t && l.before !== t)
    put($('tried-title'), l.noneBetter ? `${count(tried.length, 'try', 'tries')}. None passed` : `${count(tried.length, 'try', 'tries')}`)
    fill($('tried'), JSON.stringify([l.noneBetter, tried.map((k) => [k.result.said, k.verdict])]), () => [...(l.noneBetter ? [make('li', 'fine', words.noneBetter(t?.verdict))] : []), ...tried.map((k) => { const li = make('li'), p = make('p', 'quote'), v = make('p', 'fine', `${words.VERDICT[k.verdict].short}. ${differs(k.result, k.approved ?? l.text)}`.trim()); marked(p, heardIn(k.result), joined(k.result.saidMarks, k.result.said)); li.append(p, v); return li })])
    if (l.before && l.before.result) fill($('before'), JSON.stringify([l.before.result.said, l.before.result.saidMarks, l.before.verdict, l.before.approved]), () => { const i = document.createElement('i'); marked(i, l.before.result.said, joined(l.before.result.saidMarks, l.before.result.said)); put($('before-more'), `${words.VERDICT[l.before.verdict].short}. ${differs(l.before.result, l.before.approved ?? l.text)}`.trim()); return i.childNodes })
    const again = t && s.source === 'example' && KNOWN.includes(l.read), at = `${l.id}${again}${l.readNow}${l.beside}`; // only the example is read again after it has a voice
    const draft = $('draft-box'), first = Boolean(t) && !again && !(l.readNow && s.source === 'example'); if (first && draft.parentNode === $('folds')) $('before-box').after(draft); else if (!first && draft.parentNode !== $('folds')) $('folds').prepend(draft)
    show(draft, !mark && (again || (t && l.readNow) || (l.draft && l.draft !== l.text)))
    put($('draft-title'), again ? { failed: 'The new reading did not work', empty: 'The new reading' }[l.read] ?? 'Reading the signing again' : l.readNow ? (s.source === 'example' ? 'What IRIS 5 read just now' : 'What IRIS 5 read') : 'What IRIS 5 drafted')
    put($('draft'), again ? { waiting: 'Other parts are being read first.', reading: `Sign-Speak is reading this part. ${clock((Date.now() - l.since) / 1000)} so far.`, failed: words.NOT_REREAD, empty: 'Sign-Speak found no signing in this part this time.' }[l.read] : l.draft ?? '')
    if (draft.dataset.at !== at) { draft.dataset.at = at; draft.open = Boolean(again || first || (l.beside && !l.approved) || (t && l.readNow && s.source === 'example')) }; show($('draft-more'), first && l.approved)
  }

  let stuck = null // why a join or a cut was refused, and the lines as they were then; `till`: until when it is told at least, although the place has changed
  // ---------- all lines ----------
  const rows = new Map()
  function drawList() {
    const s = state, on = ['marking', 'editing'].includes(s.phase); show($('all'), on && s.lines.length); if (!on) return
    const box = $('list'), approved = s.lines.filter((l) => l.approved).length, own = s.source === 'own'
    for (const [id, r] of rows) if (!s.lines.some((l) => l.id === id)) { r.li.remove(); rows.delete(id) }
    s.lines.forEach((l, i) => {
      let row = rows.get(l.id)
      if (!row) { const li = make('li'), b = button('row-line'); const at = make('span', 'at'), text = make('span', 'text'), st = make('span', 'state'), ic = make('span', 'icon'), sh = make('span', 'short'), more = make('span', 'more'), nth = make('span', 'nth'), when = make('span', 'when'); at.append(nth, ' ', when); st.append(ic, sh, more); b.append(at, ' ', text, ' ', st); li.append(b); b.addEventListener('click', () => pick(l.id, { seek: true, look: true })); row = { li, b, nth, when, text, ic, sh, more }; rows.set(l.id, row) }
      const st = standing(l, s), quiet = words.silences((l.placed?.quiet ?? []).map(long)).replace(/ (?=seconds)/, '\u00a0')
      put(row.nth, words.sentence(i + 1)); put(row.when, s.phase === 'marking' ? `starts at ${exact(l.start)}, ends at ${exact(l.end)}` : `starts at ${clock(l.start)}`); put(row.text, s.phase === 'marking' ? '' : l.text || 'No English yet.'); row.text.classList.toggle('none', !l.text); setIcon(row.ic, st.bars ?? null)
      put(row.sh, s.phase === 'marking' ? `${seconds(l.end - l.start)} long` : l.kept ? `${st.short}, kept` : st.short); put(row.more, [l.busy || !l.take ? '' : words.brief(l.take.result, l.text), quiet, s.recorded && l.take && !l.take.taped ? 'Voiced live.' : '', l.take && ['waiting', 'reading'].includes(l.read) ? 'Being read again.' : l.take && l.readNow && s.source === 'example' ? 'Read live.' : ''].filter(Boolean).join(' '))
      row.b.classList.toggle('timed', s.phase === 'marking'); if (l === subject()) row.b.setAttribute('aria-current', 'true'); else row.b.removeAttribute('aria-current')
      if (box.children[i] !== row.li) box.insertBefore(row.li, box.children[i] ?? null)
    })
    const rest = unread(s.lines).length
    put($('all-more'), s.recorded ? `Recorded example, ${s.recorded}${s.live ? '. New voices were made live' : ''}` : s.source === 'example' ? (s.live ? `The example, ${s.lines.some((l) => l.readNow) ? 'voiced and read live' : 'voiced live'}, in the ${words.voiceName(s.voice)} voice` : 'The example, changed by you') : s.phase === 'marking' ? s.name : `${approved} of ${s.lines.length} approved`)
    show($('read-rest'), own && s.phase === 'editing' && rest && !s.busy); put($('read-rest'), `Draft ${count(rest, 'part')}`)
    show($('limits'), s.phase === 'editing'); show($('approve-all'), s.phase === 'editing' && s.lines.filter((l) => l.text.trim() && !l.approved).length > 1 && s.busy !== 'reading') // for one there is Approve
  }

  // ---------- above and below the lines ----------
  function drawAround() {
    const s = state, own = s.source === 'own', filled = s.lines.filter((l) => l.text.trim()), voiced = s.lines.filter((l) => l.placed).length, missing = filled.filter((l) => !l.placed).length, wordless = s.lines.length - filled.length, unclear = words.unclear(s.lines)
    document.body.dataset.phase = loading ? 'loading' : s.phase; document.body.toggleAttribute('data-voiced', voiced > 0)
    show($('empty'), !loading && s.phase === 'empty'); show(video, s.phase !== 'empty' || loading); show($('tracks'), s.moves.length); $('play').disabled = s.phase === 'empty' || s.phase === 'opening'
    if (['empty', 'opening'].includes(s.phase)) for (const id of ['now-text', 'time']) put($(id), ''); show($('panel'), s.phase !== 'empty')
    const example = !own && !loading, over = example && !s.busy && (!s.recorded || s.touched); show($('to-example'), !loading && !s.busy && (own || s.phase === 'empty')); show($('over'), over)
    for (const id of ['own', 'to-example', 'over', 'key', 'key-here', 'last-own']) $(id).disabled = Boolean(s.busy) && !(id === 'own' && seen === 'first') // on the first screen the press is answered in words
    show($('key'), keyHeld || own); show($('live-box'), example && s.phase === 'editing'); show($('live'), example && s.recorded && !s.busy); show($('key-here'), example)
    for (const id of ['taped', 'credit-made']) { show($(id), s.recorded); put($(id), s.recorded ? words.exampleLabel(s.recorded) : '') }
    show($('whole'), s.phase === 'editing' && !watching); show($('play'), !watching); show($('total'), !watching) // the button under the film plays and holds it then
    { const all = [$('line-play'), $('sound')], held = document.activeElement; if (broad.matches) all.reverse(); if ($('panel').firstElementChild !== all[0]) { $('panel').prepend(...all); if (all.some((e) => e.contains(held))) held.focus({ preventScroll: true }) } } // beside the words, the one that holds the film stands where it stood on the first screen
    const at = stepOf(s); show($('step'), at); put($('step'), at === 4 && !voiced ? words.STEP_CAPTIONS : at ? words.STEPS[at - 1] : ''); show($('ways-more'), !keyHeld); put($('ways-more'), words.NEEDS_KEY.read); { const home = s.phase === 'marking' ? $('intro') : $('place'); if ($('step').parentNode !== home) home.prepend($('step')) } show($('credit-film'), !own); put($('signing-name'), words.laneName(s.source))
    drawSound(); put($('total'), [voiced && s.signing.length ? words.longestIs(s.tally.still[1]) : '', voiced && voiced < s.lines.length && !s.busy ? `${count(s.lines.length - voiced, 'part')} with no voice` : ''].filter(Boolean).join(', '))
    put($('voice-name'), voiced ? 'The voice' : 'No voice yet')

    // what is happening right now
    const left = undone(s); show($('job'), s.busy || building || opening)
    if (opening) put($('job-text'), words.OPENING)
    if (s.busy || building) put($('job-text'), building ? 'Putting the voice into your video. Keep this page open.' : stopping ? 'Stopping. This can take a few seconds.' : `${s.step ? `Step ${s.step} of 2. ` : ''}${{ reading: 'Reading the signing', voicing: 'Making the voice and checking it twice', trying: 'Trying the voice of this sentence again', spreading: 'Saying this sentence again, with short pauses, and checking it' }[s.busy] ?? ''}. ${SAID_AGAIN.includes(s.busy) ? '' : `${count(left, 'sentence')} left. `}${clock((Date.now() - since) / 1000)} so far.`); show($('stop'), s.busy); put($('job-warn'), s.busy && s.trouble ? noSecond(s.trouble) : '')

    // before there are lines
    const intro = { opening: ['Opening your video', 'Readover looks for where your signing starts and stops. It does this inside the page, and nothing is sent.'], marking: ['Mark your sentences', `${s.signing.length ? `${count(s.lines.length, 'part')} with signing found` : s.seconds > LONGEST ? `The first ${LONGEST} seconds are one part for now` : 'The whole video is one part for now'}. Each one should hold one sentence. If a mark is wrong, move it, join two parts, or press “End a sentence here”.${s.hasSound ? ' The film’s own sound stays off here.' : ''}`], empty: ['Start with a video', 'Open one of yours, or go back to the recorded example. Your video stays in this page until you agree to have it read.'] }[loading && s.phase === 'empty' ? '' : s.phase] ?? (loading && s.phase === 'empty' ? ['Opening the recorded example…', ''] : null)
    show($('intro'), intro); if (intro) { put($('intro-title'), intro[0]); put($('intro-text'), intro[1]) }
    show($('intro-bar'), s.phase === 'opening'); $('intro-bar').value = s.progress; show($('intro-ways'), s.phase === 'marking')

    // the way out
    const done = s.phase === 'editing' && s.lines.length > 0, approved = s.lines.filter((l) => l.approved).length, making = s.busy === 'voicing', all = done && !missing && voiced > 0 && !making
    if (all) way = null
    const partly = done && !all && !making && voiced > 0; if (partly) way = 'voice'
    show($('finish'), done && (voiced || filled.length)); show($('two'), !all && !partly && !making); put($('finish-title'), making ? 'Making the voice' : all ? 'Download' : 'Finish your video')
    put($('finish-more'), making ? 'Your files will be here when both checks are done.' : all ? [s.back && !s.recorded ? BACK : '', unclear || 'The captions hold the approved English.', wordless ? `${count(wordless, 'part')} without English: no caption and no voice there.` : ''].filter(Boolean).join(' ') : partly ? `${count(missing, 'sentence')} ${missing === 1 ? 'has' : 'have'} no voice yet. A video you download now stays silent there.${unclear ? ` ${unclear}` : ''}` : !approved ? words.NOT_YET : `${approved} of ${count(s.lines.length, 'sentence')} approved. Captions and the voice use approved sentences only.${keyHeld ? '' : ' Captions need no key.'}${wordless ? ` ${count(wordless, 'part')} still without English.` : ''}`)
    for (const [id, w] of [['way-captions', 'captions'], ['way-voice', 'voice']]) $(id).setAttribute('aria-expanded', String(way === w))
    const choose = way === 'voice' || (all && own); show($('voices'), choose && !s.busy); if (!choose || chosen === s.voice) chosen = null; for (const r of document.getElementsByName('voice')) r.checked = r.value === (chosen ?? s.voice)
    put($('voices-name'), all ? 'Change the voice' : 'Which voice?'); put($('voices-more'), (keyHeld ? '' : `${words.NEEDS_KEY.voice} `) + (voiced ? `Your sentences have the ${words.voiceName(s.voice)} voice now. Another voice means every sentence is voiced and checked again.` : `A synthetic voice. Each sentence is voiced, then checked twice.${s.hasSound ? ' It takes the place of the sound in your video.' : ''}`)); show($('voice-all'), !all || chosen); put($('voice-all'), !voiced ? 'Make the voice' : chosen ? `Voice ${count(filled.length, 'sentence')} again` : `Voice ${count(missing, 'more sentence')}`)
    const silent = s.lines.length - voiced, warns = partly || (all && Boolean(unclear || silent)), next = all || partly ? s.lines.find(undecided) : null; $('finish-more').classList.toggle('fine', !warns); show($('go-open'), next); if (next) put($('go-open'), `Go to ${words.sentence(s.lines.indexOf(next) + 1).toLowerCase()}`)
    put($('get-film'), `Video with the voice (MP4)${silent ? `, ${count(silent, 'part')} silent` : ''}`); if (warns) $('get-film').setAttribute('aria-describedby', 'finish-more'); else $('get-film').removeAttribute('aria-describedby')
    show($('downloads'), all || partly || (way === 'captions' && !making)); show($('get-film'), all || partly); show($('get-wav'), (all || partly) && noFilm); show($('get-sheet'), all || partly); for (const id of ['get-film', 'get-wav', 'get-vtt', 'get-srt', 'get-sheet']) $(id).setAttribute('aria-disabled', String(building || (!approved && /vtt|srt/.test(id)))) // still reachable, so the focus stays where it is
    if (savedOf && savedOf !== s.film) { savedOf = null; show($('saved'), false) }
    drawAlarm()
  }

  const noSecond = (code) => (code === 'no_second_check' ? '' : 'The second check did not run. ') + words.problem(code)
  const BACK = 'The voice you had is back.', NEXT = { not_approved: ['Go to the next sentence to approve', () => toApprove()], daily_limit: ['Open the example', () => act.example()], closed: ['Open the example', () => act.example()], out_of_credit: ['Open the example', () => act.example()] }
  for (const c of ['needs_key', 'bad_key', 'wrong_key', 'too_many_keys', 'key_out_of_credit']) NEXT[c] = [c === 'needs_key' ? 'Enter your key' : 'Enter another key', () => act.key()]
  for (const c of ['not_a_video', 'cannot_open', 'film_too_long', 'film_too_big']) NEXT[c] = ['Choose another video', () => $('file').click()]
  function drawAlarm() {
    const code = local ?? state.problem ?? (state.trouble === quietTrouble ? null : state.trouble); if (code !== named) { named = code; unseen = pushed = Boolean(code) } show($('alarm'), code); if (!code) return
    const second = code !== local && code !== state.problem, next = second || (state.recorded && NEXT[code]?.[0] === 'Open the example') ? null : NEXT[code]; put($('alarm-text'), second ? noSecond(code) : code === local ? words.problem(code) : why(code, state)); show($('alarm-act'), next); if (next) put($('alarm-act'), next[0]); $('alarm-act').onclick = next ? () => { hush(); next[1]() } : null
  }
  const sticks = (el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position)
  let named = null, unseen = false, pushed = false // the warning that is up, whether it still has to be brought into sight, and whether it has just moved the page down
  /** In a very low window the warning does not stick, and it may stand far above the line. Then the focus goes there; Close leads back. While work is running, the strip says it, except that something has to wait for that work: this answers a press. */
  function present() {
    if (pushed) { pushed = false; if (state.busy && $('job').contains(document.activeElement)) reveal($('job')) }
    if (!unseen || (state.busy && local !== 'working')) return false; unseen = false; const el = $('alarm'), { top, bottom } = el.getBoundingClientRect(); if (sticks(el) || (top >= 0 && bottom <= innerHeight) || document.activeElement === $('text')) return false
    el.scrollIntoView({ block: 'start' }); $($('alarm-act').hidden ? 'alarm-close' : 'alarm-act').focus({ preventScroll: true }); return true
  }
  let quietTrouble = null
  const hush = () => { local = null; quietTrouble = state.trouble; studio.dismiss(); show($('alarm'), false) }

  // ---------- every change ----------
  let since = Date.now(), ticking = 0, stopping = false, rushed = new Map()
  /** Own film: which of the four steps is next. */
  const stepOf = (s) => { if (s.source !== 'own' || !['marking', 'editing'].includes(s.phase)) return 0; if (s.phase === 'marking') return 1; const said = s.lines.filter((l) => l.text.trim()); if (s.busy === 'reading' || !said.length || said.some((l) => !l.approved) || (said.length < s.lines.length && !way && !s.busy && !said.some((l) => l.placed))) return 2; return said.every((l) => l.placed) && s.busy !== 'voicing' || (way === 'captions' && !s.busy) ? 4 : 3 }
  const undone = (s) => s.lines.filter((l) => l.busy || ['waiting', 'reading'].includes(l.read)).length
  /** The button that was pressed is gone or cannot be used now: the focus goes where the work is, or where its result is. */
  const gone = (e) => e && e !== document.body && (!e.isConnected || e.disabled || (e.checkVisibility ? !e.checkVisibility() : e.offsetParent === null))
  /** Where the focus goes in the open sentence: its large words, when they say what was found. */
  const heading = () => $(scene || watching ? 'line-title' : 'line')
  function land(was, from) {
    const to = !$('line').contains(was) && (state.busy || building) ? 'job' : watching ? 'line' : was.id === 'approve-all' || (from.busy === 'voicing' && !state.back && state.lines.some((l) => l.placed)) ? 'finish' : 'line'
    const el = (seen === 'first' ? ['see'] : [to, 'line', 'own']).map($).find((e) => !e.hidden && !e.disabled); (el?.id === 'line' ? heading() : el)?.focus({ preventScroll: true }); if (el) reveal(el)
  }
  /** Is the top of a block out of sight? */
  const away = (el) => { const { top } = el.getBoundingClientRect(), over = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; return top < over - 16 || top > innerHeight - Math.min(160, innerHeight / 2) }
  /** The open line is shown together with its film, where the window is high enough for both. In a very low window the running work goes to the upper edge, so that a warning above it does not push it out. */
  function reveal(el) { if (el.id === 'line' && (broad.matches || innerHeight >= 544 * rem())) el = $('page'); if (!sticks(el) && (away(el) || el.id === 'job')) el.scrollIntoView({ block: 'start', behavior: slow.matches ? 'auto' : 'smooth' }) }
  function draw(s) {
    before = state; state = s; if (s.lines !== before.lines) rushed = hurried(s.lines)
    if (s.trouble !== before.trouble) quietTrouble = null
    for (const l of s.lines) if (l.take && l.placed) { const q = longest(l); (l.wide ? quietWide : quietWas).set(rootOf(l), { long: q ? long(q) : 0, still: l.placed.still }) }
    if (s.film !== before.film) slide = null; else if (!slow.matches && s.lines.some((l) => { const o = before.lines.find((k) => k.id === l.id); return o && l.take && rootOf(o) === rootOf(l) && o.wide !== l.wide })) { const runs_ = Boolean(slide); slide = { from: slide ? between(slide.from, before.lines, slide.k) : before.lines, t0: performance.now(), k: 0, list: null }; if (!runs_) requestAnimationFrame(glide) }
    const runs = now.playing && !video.paused; if (s.film !== before.film || s.phase !== before.phase) watching = s.source === 'example' && s.phase === 'editing' && act.isHarder(); else if (s.busy && !SAID_AGAIN.includes(s.busy) && !before.busy && !runs) watching = false // the second film is looked at as a whole from the start
    if ((s.problem && s.problem !== before.problem) || (s.trouble && s.trouble !== before.trouble)) local = null // what went wrong last is what is said
    if (before.phase === 'marking' && s.phase === 'editing') $('marks').open = false
    if (s.film !== before.film) local = null; if (s.film !== before.film || s.phase === 'empty') { painted = ''; way = chosen = null; noFilm = false }
    if (before.busy && !s.busy && local === 'working') local = null // nothing has to wait any more
    if (s.busy && s.busy !== before.busy) { since = Date.now(); local = null } // new work: what went wrong before it is over
    const stopped = stopping; if (!s.busy) stopping = false
    if (Boolean(s.busy) !== Boolean(ticking)) { clearInterval(ticking); ticking = s.busy ? setInterval(() => { drawAround(); drawLine(); drawList(); if (Date.now() - spoke > 15_000) say(`Still working. ${count(undone(state), 'sentence')} left.`, NOTE, () => Boolean(state.busy)) }, 1000) : 0 }
    if (s.film !== before.film || (s.busy === 'voicing' && !s.lines.some((l) => l.take))) anew = true; stops = tour(anew ? [] : stops, s.lines); if (!s.busy) anew = false // the order holds until every voice is new
    if (s.film !== before.film || !s.lines.some((l) => l.id === open)) { const first = stops[0] ? s.lines.find((l) => String(l.id) === idOf(stops[0])) : s.lines[0]; open = first?.id ?? null; kind = open === null ? 'word' : kindFor(open); resume = false }
    else if (line()?.take && !before.lines.find((l) => l.id === open)?.take) kind = kindFor(open)
    document.documentElement.style.setProperty('--ar', String(s.width && s.height ? s.width / s.height : 4 / 3)); document.body.toggleAttribute('data-upright', s.height > s.width)
    // The checks are done: someone who was waiting for them is taken to the first sentence that needs a decision, or else to the first one that has something to look at.
    const was = document.activeElement, from = before, waited = from.busy && !s.busy && !(watching && runs) && (from.busy === 'voicing' || from.step) && (!was || was === document.body || $('job').contains(was)), first = waited && !s.back ? s.lines.find(undecided) ?? s.lines.find((l) => stops[0] && String(l.id) === idOf(stops[0])) : null
    if (first) watching = false
    if (first && !undecided(line())) { open = first.id; kind = kindFor(open) }
    // Whatever else was found is open too, without taking anyone away from what they are doing.
    else if (from.busy === 'voicing' && !s.busy && line()?.take && was !== $('text')) { if (waited && stops[0]) open = s.lines.find((l) => String(l.id) === idOf(stops[0])).id; if (!undecided(line())) kind = kindFor(open) }
    drawAround(); drawLine(); drawList(); covered() // before anything is scrolled into sight, a new warning has to have its height
    lit = subject(); if (s.moves.length) { paint(); drawSegs(); drawGaps(); drawEdges(); $('scrub').setAttribute('aria-valuemax', String(s.seconds)) }
    if (seen === 'work' && (s.film !== from.film || (from.phase === 'marking' && s.phase === 'editing'))) scrollTo({ top: 0, behavior: 'instant' }) // another film, or its first sentence: seen from the top
    time(now.t, now.playing && !video.paused); if (!beat) ribbon(); tell(before, s, stopped)
    if (present()) return; if (first && seen === 'work') { if (!now.playing) act.seek(rest()); heading().focus({ preventScroll: true }); reveal($('line')) } else if (gone(was) && (document.activeElement === was || document.activeElement === document.body)) land(was, from)
  }
  /** Says aloud, for a screen reader, what a sighted visitor sees change. */
  function tell(a, s, stopped) {
    if (a === s) return
    if (s.problem && s.problem !== a.problem) warn(why(s.problem, s)); else if (s.trouble && s.trouble !== a.trouble) warn(noSecond(s.trouble))
    const hold = (text, ...more) => { if (seen === 'first') owed = text; else say(text, ...more) } // the first screen has its own words; the example is told when it is opened
    if ((s.phase !== a.phase || s.film !== a.film) && !s.problem) hold({ opening: 'Opening your video.', marking: s.signing.length ? `${count(s.lines.length, 'part')} with signing found. Check the marks.` : '', editing: s.source === 'example' ? `The recorded example is open. ${s.lines.map((l) => (l.take ? differs(l.take.result, l.text) : '')).filter(Boolean).join(' ')} ${s.quiet ? `There is no voice for ${seconds(s.quiet)} while the signing goes on.` : ''}` : '' }[s.phase], NOTE, () => state.phase === s.phase)
    if (a.film !== s.film) return
    if (a.phase === s.phase && s.recorded && !a.recorded) return say('The recorded example is back.')
    if (s.busy === 'reading' && undone(s) && (!undone(a) || a.busy !== s.busy)) round = s.lines.filter((l) => ['waiting', 'reading'].includes(l.read)).map((l) => l.id)
    if (s.busy && undone(s) && (!undone(a) || a.busy !== s.busy)) { const n = undone(s), { busy } = s; say({ reading: `Reading the signing, ${count(n, 'part')}.`, voicing: `Making the voice, ${count(n, 'sentence')}. Each one is checked twice.`, trying: 'Trying the voice of this sentence again.', spreading: 'Saying this sentence again, with short pauses. Then it is checked.' }[busy], NOTE, () => state.busy === busy) }
    if (a.phase !== s.phase) return
    if (SAID_AGAIN.includes(s.busy) && a.busy !== s.busy) trial = s.lines.map((l) => l.take)
    const toCheck = s.lines.filter((l) => l.text && !l.approved).length, got = s.lines.some((l) => round.includes(l.id) && l.read === 'done')
    if (a.busy && a.busy !== s.busy) say({ reading: [stopped ? 'Stopped.' : '', 'Reading ended.', got ? '' : 'Nothing was read.', toCheck ? `${count(toCheck, 'sentence')} to check.` : ''].filter(Boolean).join(' '), voicing: s.back ? `${stopped ? 'Stopped. ' : ''}${s.recorded ? '' : BACK}`.trim() : words.outcome(s.lines, stopped), trying: stopped ? 'Stopped.' : '', spreading: stopped ? 'Stopped.' : '' }[a.busy], END)
    const turned = (l, o) => Boolean(o && l.take) && l.wide !== o.wide && rootOf(l) === rootOf(o), spread = s.lines.filter((l) => turned(l, a.lines.find((k) => k.id === l.id))); if (spread.length > 1) say(words.silence(s.tally.still))
    for (const l of s.lines) {
      const o = a.lines.find((k) => k.id === l.id); if (!o) continue; const where = `${words.sentence(s.lines.indexOf(l) + 1)}:`
      if (l.read !== o.read && ['done', 'failed', 'empty'].includes(l.read)) say(l.take ? (l.read === 'done' ? `${where} read again.` : '') : l.beside && l.read === 'done' ? `${where} read. Your own words stay, and the draft is below them.` : `${where} ${standing(l, s).short}.`)
      if (s.back && !a.back) continue // what was there before is not news
      if (l.take && !l.busy && (turned(l, o) ? l.take.verdict !== o.take.verdict : l.take !== o.take || (o.busy && !(SAID_AGAIN.includes(o.busy) && trial.includes(l.take))))) { const st = l.id === open && scene ? { short: scene.title.replace(/\.$/, ''), long: scene.text } : standing(l, s); say(l.take.verdict === 'none' ? `${where} ${st.short}.` : `${where} ${st.short}. ${st.long}`, l.take.verdict === 'none' ? NOTE : ACT) } else if (l.noneBetter && !o.noneBetter) say(`${where} ${words.noneBetter(l.take?.verdict)}`, ACT)
      else if (l.kept !== o.kept && l.take && l.take === o.take) say(l.kept ? `${where} You kept this voice.` : `${where} Not kept.`)
      if (o.take && !l.take && !l.busy && l.text !== o.text) say(`${where} The words changed, so this sentence has no voice now.`); else if (l.take && !o.take && !o.busy && l.text !== o.text) say(`${where} The same words again, so the voice is back.`)
      if (spread.length === 1 && spread[0] === l) say(`Longest silence in this sentence now: ${seconds(l.placed.still)}.`)
    }
  }

  function pick(id, { kind: which, seek = false, look = false } = {}) {
    which ??= id === open && !seek ? kind : kindFor(id); if (seek && (part || watching)) act.pause() // what was playing belonged to another place
    if (watching || id !== open || which !== kind) { watching = false; open = id; kind = which; resume = false; if (state.phase !== 'marking' && !drag) $('marks').open = false; draw(state) } // a mark that is held must not lose its box
    const l = line(); if (seek && l) act.seek(l.start + 0.01)
    if (look && away($('line'))) { reveal($('line')); $('line').focus({ preventScroll: true }) }
  }
  /** Shows a finding: its words get the focus, so that they are read aloud, and its part of the film plays once. */
  function visit(key) { const l = state.lines.find((k) => String(k.id) === idOf(key)); if (!l) return; pick(l.id, { kind: kindOf(key) }); $('line-title').focus({ preventScroll: true }); reveal($('line')); replay() }
  /** Shows the open sentence as it is now. A press asked for it, so it also plays for someone who wants less motion; without a choice about its sound the film waits. */
  const replay = () => (act.sound() ? playPart() : stand())
  /** The last step: the film as a whole, from its start. */
  function toWhole() { act.pause(); part = false; resume = false; if (watching) drawLine(); else watch(); $('line-title').focus({ preventScroll: true }); reveal($('line')); if (act.sound()) playWhole(); else act.seek(0) }
  /** From the whole video back to what was open. */
  function back() { watching = resume = false; draw(state); if (scene) return visit(`${open}:${kind}`); stand(); $('line-title').focus({ preventScroll: true }); reveal($('line')) }
  /** The picture that says most about the open sentence: the middle of its quiet part, or the first word. */
  const rest = () => { const l = line(), q = kind === 'quiet' ? longest(l) : null; return q ? (q.start + q.end) / 2 : l.start + Math.min(1.4, long(l) / 3) }
  const stand = () => { act.pause(); act.seek(rest()) }
  /** The sentence to approve next: one that has its English, else one that needs it. */
  function unapproved() { const i = state.lines.findIndex((l) => l.id === open), all = [...state.lines.slice(i + 1), ...state.lines.slice(0, i + 1)]; return all.find((l) => !l.approved && l.text.trim()) ?? all.find((l) => !l.approved && l.read !== 'waiting' && l.read !== 'reading') }
  const toApprove = () => { const next = unapproved(); if (next) pick(next.id, { seek: true, look: true }); return next }

  /** Plays, with the film in sight: nobody should hear about a picture they cannot see. On a phone it sticks to the upper edge while it runs. */
  const playPart = () => { resume = false; const [from, to] = target(); play(from, to, true) }
  const playWhole = () => play(resume ? undefined : 0)
  function play(from, to, mine = false) {
    if (act.sound() === null && spokenAll()) act.choose(false) // played without a word about its sound: then it is silent, and the page says so
    asked = mine; if (now.playing) part = mine; if (mine) unwatch(); drawSound(); act.play(from, to); const el = $('bay'); if (getComputedStyle(el).position === 'sticky' || (!broad.matches && innerHeight >= 544 * rem())) return
    const { top, bottom } = $('film').getBoundingClientRect(), lid = $('alarm').hidden || !sticks($('alarm')) ? 0 : $('alarm').offsetHeight; if (top < lid || bottom > innerHeight) (broad.matches ? $('page') : el).scrollIntoView({ block: 'start', behavior: slow.matches ? 'auto' : 'smooth' }) // side by side, the film has no box of its own around it
  }

  // ---------- presses ----------
  oncePerPress()
  const on = (id, f, type = 'click') => $(id).addEventListener(type, f)
  /** A second press right after the first is a shaking hand, not a wish to take it back. */
  const pressed = new Map(), twice = (what) => { const t = performance.now(), soon = t - (pressed.get(what) ?? -1e6) < 600; if (!soon) pressed.set(what, t); return soon } // the time runs from the press that counted
  put($('limits'), words.LIMITS); put($('live'), words.LIVE); put($('live-more'), words.LIVE_MORE)
  on('skip', (e) => { e.preventDefault(); const el = $('line').hidden ? $('page') : $('line'); if (el === $('page')) el.tabIndex = -1; el.focus({ preventScroll: true }); reveal(el) })
  for (const id of ['own', 'choose', 'last-own']) on(id, () => (state.busy ? fail('working') : $('file').click())); on('file', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) act.own(f) }, 'change')
  for (const id of ['to-example', 'over']) on(id, () => act.example()); on('play', () => { if (!twice('play')) whole ? hold() : playWhole() })
  const hold = () => { resume = whole; act.pause() }, start = () => (watching || $('line').hidden ? playWhole() : playPart()); on('line-play', () => { if (performance.now() - (pressed.get('moved') ?? -1e6) < 600) return; now.playing && (part || watching) ? hold() : start() }); // the focus has just come here from the button that started it
  video.addEventListener('click', () => (now.playing ? hold() : start())); video.addEventListener('ended', () => { resume = false })
  /** With or without sound. The press itself opens the sound: some browsers allow it only there. It also plays: there is nothing else to press. Sound that is turned off does not stop the film. */
  const wants = (loud) => { act.choose(loud); if (!now.playing || (loud && !whole)) start(); drawAround(); drawLine(); time(now.t, now.playing && !video.paused) }
  on('sound-on', () => wants(true)); on('sound-off', () => wants(false)); on('sound-retry', () => wants(true))
  on('alarm-close', () => { const back = seen === 'first' ? $('see') : $('line').hidden ? $('own') : $('line'), far = !sticks($('alarm')); hush(); back.focus({ preventScroll: true }); if (far) reveal(back) })
  on('stop', () => { stopping = true; studio.stop(); drawAround() }); on('read-all', () => act.read()); on('write', () => studio.write()); on('read-rest', () => act.read()); on('reread', () => act.read(open)); on('live', () => act.live(chosen ?? undefined)); for (const id of ['key', 'key-here']) on(id, () => act.key())
  on('text', (e) => { const one = (t) => t.replace(/\s*\n+\s*/g, ' ').trimStart(), flat = one(e.target.value); if (flat !== e.target.value) { const at = one(e.target.value.slice(0, e.target.selectionStart)).length; e.target.value = flat; e.target.setSelectionRange(at, at) } studio.setText(open, flat) }, 'input')
  $('approve').addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault() }); $('text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) e.preventDefault() }) // one press, one line
  on('approve', (e) => { const l = line(); if (e.detail > 1 || twice(`approve${l.id}`)) return; if (l.approved) { studio.approve(l.id, false); return say('Not approved any more.') } studio.approve(l.id); if (state.source !== 'own') say('Approved.'); else { const next = toApprove(), rest = undone(state); say(next ? `Approved. Next, ${words.sentence(state.lines.indexOf(next) + 1).toLowerCase()}.` : rest ? `Approved. ${count(rest, 'sentence')} still being read.` : 'Approved. Every sentence is approved.'); if (next || !rest) $(next ? (touch.matches ? 'line' : 'text') : 'finish').focus({ preventScroll: Boolean(next) }) } })
  on('approve-all', () => { studio.approveAll(); say(state.lines.every((l) => l.approved) ? 'Every sentence is approved.' : 'Every sentence that has English is approved.') })
  on('again', async () => { const id = open, old = line().take; if (twice(`again${id}`)) return; await act.again(id); if (open !== id || line().take === old || watching || scrub.held) return; if ($('line').contains(document.activeElement) || document.activeElement === document.body) reveal($('line')); replay() }) // the new voice is shown at once, from the start of its sentence
  on('next', () => { if (twice('next')) return; if (watching) return back(); if (!scene) { if (toApprove()) $(touch.matches ? 'line' : 'text').focus({ preventScroll: true }); return } if (scene.next) visit(scene.next.key); else toWhole() })
  const toFiles = () => { $('finish').focus({ preventScroll: true }); $('finish').scrollIntoView({ block: 'start', behavior: slow.matches ? 'auto' : 'smooth' }) }; on('to-files', toFiles)
  /** The one press of the whole video. What it changed is shown at once: from the first sentence that has a new voice, or all of it. */
  on('lead', async () => {
    if (twice('lead')) return; const { what } = $('lead').dataset, was = state.lines, { film } = state
    if (what === 'own') return void (state.busy ? fail('working') : $('file').click()); if (what === 'harder') return void act.harder(); if (what === 'finish') return toFiles()
    if (what === 'again') await act.againAll(); else { await act.spread(); for (const l of state.lines) if (l.wide) compared.add(rootOf(l)) }
    const first = what === 'again' ? state.lines.find((l) => l.take !== was.find((o) => o.id === l.id)?.take) : state.lines.some((l) => l.wide && !was.find((o) => o.id === l.id)?.wide) ? state.lines[0] : null; if (!first || !watching || state.film !== film || state.busy) return
    resume = false; reveal($('line')); if (act.sound()) play(Math.max(0, first.start - LEAD))
  })
  on('prev', () => { if (twice('prev')) return; if (watching) back(); else if (scene?.prev) visit(scene.prev.key) })
  // The answer to Keep stands in the large words, so those have to be in sight.
  on('keep', () => { if (twice(`keep${open}`)) return; studio.keep(open, !line().kept); if (away($('line-title'))) reveal($('line')) }); on('go-open', () => { const l = state.lines.find(undecided); if (l) { pick(l.id, { kind: 'word', seek: true }); heading().focus({ preventScroll: true }); reveal($('line')) } }); for (const [id, yes] of [['came', false], ['spread', true]]) on(id, async () => { const mine = open; if (twice(`${id}${mine}`)) return; await (yes ? act.spread(mine) : studio.spread(mine, false)); const l = line(); if (l?.wide) compared.add(rootOf(l)); if (open !== mine || l.wide !== yes || watching || scrub.held) return; reveal($('line')); replay() }); on('voice-one', () => act.voice(open))
  on('marks', () => draw(state), 'toggle')
  const step = (edge, by) => { const m = marksOf(state.lines).find((k) => k.parts.some((p) => p.id === line().id && p.edge === edge)); nudge(m.parts, by); act.seek(placeOf(m.parts)); say(`${edge === 'start' ? 'Starts' : 'Ends'} ${exact(placeOf(m.parts))}.`) }
  on('from-less', () => step('start', -0.1)); on('from-more', () => step('start', 0.1)); on('to-less', () => step('end', -0.1)); on('to-more', () => step('end', 0.1))
  on('join', () => { if (twice('join')) return; const n = state.lines.length; studio.join(line().id); if (state.lines.length === n) { stuck = { of: state.lines, id: line().id, text: words.TOO_LONG }; drawLine(); say(words.TOO_LONG) } else say('Joined. You can undo this.') }); on('remove', () => { if (twice('remove')) return; studio.remove(line().id); pressed.set('undo', performance.now()); $('undo').focus({ preventScroll: true }); reveal($('undo-box')); say('Removed. You can undo this.') }); on('undo', () => { if (twice('undo')) return; studio.undo(); say('Undone.') })
  on('cut', () => { if (twice('cut')) return; const n = state.lines.length, t = now.t; studio.cut(t); const made = state.lines.length > n && state.lines.find((l) => Math.abs(l.start - t) < 0.001); if (made) { pick(made.id); say(`Split at ${exact(t)}. You can undo this.`) } else { const why = state.lines.some((l) => t >= l.start && t <= l.end) ? words.TOO_NEAR : words.NO_PART; stuck = { of: state.lines, id: line().id, text: why, till: performance.now() + 3000 }; drawLine(); say(why) } put($('now-text'), made ? '' : stuck.text) })
  on('way-captions', () => { way = way === 'captions' ? null : 'captions'; drawAround(); drawLine() }); on('way-voice', () => { way = way === 'voice' ? null : 'voice'; drawAround(); drawLine() })
  for (const r of document.getElementsByName('voice')) r.addEventListener('change', () => { if (!state.lines.some((l) => l.take)) { chosen = null; return studio.choose(r.value) } chosen = r.value === state.voice ? null : r.value; drawAround(); drawLine(); if (chosen && state.lines.some((l) => l.placed)) say(`Nothing has changed yet. The next button is: ${$('voice-all').textContent}.`, NOTE, () => chosen === r.value && !state.busy) }); on('voice-all', () => act.voice(undefined, chosen))
  for (const kind of ['film', 'wav', 'vtt', 'srt', 'sheet']) on(`get-${kind}`, () => { if (building) return; if (/vtt|srt/.test(kind) && !state.lines.some((l) => l.approved)) return say(words.NOT_YET, ACT); act.get(kind) })

  /** Someone who picks a place in the film wants the film from there, not the one part that was playing, and wants to know what happens there: the scene tells that moment, also while nothing plays. With the marks open it is only a place, to end a sentence at. */
  const free = () => { if (part && state.phase === 'editing' && marking()) act.pause(); resume = true; part = asked = false; if (stuck?.till) { stuck = null; put($('steps-more'), '') } if (state.phase === 'editing' && !watching && !marking()) watch() }
  let wanted = null, finger = null, opened = false // `finger`: one that has just come down, and may still move the page; `opened`: the scene was another one before this press
  const choose = () => { wanted = null; free(); act.seek(scrub.last) }
  const follow = (e, now = false) => { scrub.last = timeAt(e); head.style.transform = `translateX(${(scrub.last / state.seconds) * wide()}px)`; if (now) choose(); else wanted ??= requestAnimationFrame(choose) }
  const hold_ = (e) => { finger = null; scrub.held = true; follow(e, true) }
  scrub.addEventListener('pointerdown', (e) => { if (e.button) return; opened = !watching; if (e.pointerType === 'touch') { finger = e; return } scrub.setPointerCapture(e.pointerId); hold_(e) })
  scrub.addEventListener('pointermove', (e) => { if (scrub.held) follow(e); else if (finger && Math.abs(e.clientX - finger.clientX) > Math.max(6, Math.abs(e.clientY - finger.clientY))) hold_(e) }) // more up or down than along it: that finger moves the page
  const near = (e) => Math.hypot(e.clientX - finger.clientX, e.clientY - finger.clientY) < 10
  scrub.addEventListener('pointerup', (e) => { if (finger && near(e)) hold_(e); finger = null; if (!scrub.held) return; scrub.held = false; if (!opened || !watching) return; if ($('film').getBoundingClientRect().top < -1) $('page').scrollIntoView({ block: 'start', behavior: slow.matches ? 'auto' : 'smooth' }); else if (away($('line-title'))) reveal($('line')); $('tracks').style.marginTop = '' }) // now that the hand is off, the page may move to the picture and to what is told
  scrub.addEventListener('pointercancel', () => { finger = null; scrub.held = false })
  scrub.addEventListener('keydown', (e) => { const to = { ArrowLeft: now.t - 0.5, ArrowDown: now.t - 0.5, ArrowRight: now.t + 0.5, ArrowUp: now.t + 0.5, PageDown: now.t - 5, PageUp: now.t + 5, Home: 0, End: state.seconds }[e.key]; if (to === undefined) return; e.preventDefault(); free(); act.seek(to) })
  new ResizeObserver(() => { paint(); drawSegs(); drawGaps(); time(now.t, now.playing) }).observe($('slide')); forced.addEventListener('change', () => { hue = null; paint(true); drawStrips(line(), scene, true); ribbon() })
  { const widths = new Map(), o = new ResizeObserver((all) => { let other = false; for (const { target: t } of all) { const w = t.clientWidth; if (widths.get(t) !== w) { widths.set(t, w); other = true } } measure(); if (other) { size(); drawStrips(line(), scene) } ribbon() }); for (const id of ['page', 'line', 'event', 'film', 'ribbon', 'ribbon-2', 'strips']) o.observe($(id)) } // the large words fit their column again
  for (const q of [broad, roomy]) q.addEventListener('change', () => { drawAround(); drawLine() }); new IntersectionObserver(([e]) => { below = e.isIntersecting; if (below) time(now.t, now.playing) }).observe($('tracks'))
  document.fonts?.ready.then(() => { size(); drawStrips(line(), scene, true); measure(); ribbon() }); slow.addEventListener('change', () => { stir = 0; ribbon() })

  /* What sticks to an edge covers what is under it. The page keeps that much room free when it scrolls to the focus. */
  const strips = [$('alarm'), $('bay'), $('job')], covered = () => { const [a, b, c] = strips.map((e) => (e.hidden || !sticks(e) ? 0 : e.offsetHeight)), main = document.querySelector('.page .solid:not([hidden], #sound-on, #choose)'), d = main?.offsetHeight && sticks(main) ? main.offsetHeight + 24 : 0; for (const [k, v] of [['--alarm', a], ['--over', a + b], ['--under', c], ['--foot', d]]) document.documentElement.style.setProperty(k, `${v}px`) }
  { const o = new ResizeObserver(covered); for (const e of strips) o.observe(e) }

  let over = 0
  const holds = (e) => e.dataTransfer?.types.includes('Files')
  addEventListener('dragenter', (e) => { if (holds(e) && !document.querySelector('dialog[open]')) { over++; put($('drop-text'), state.busy ? words.DROP.busy : words.DROP.free); show($('drophint'), true) } }); addEventListener('dragleave', (e) => { if (holds(e) && --over <= 0) { over = 0; show($('drophint'), false) } })
  addEventListener('dragover', (e) => { if (holds(e)) e.preventDefault() }); addEventListener('drop', (e) => { if (!holds(e)) return; e.preventDefault(); over = 0; show($('drophint'), false); if (document.querySelector('dialog[open]')) return; // the answer is about the film that is open
    if (state.busy) return fail('working'); const f = e.dataTransfer.files[0]; if (f) act.own(f) })

  function fail(code) { local = code; named = null; if (code === 'no_sound_encoder') noFilm = true; warn(words.problem(code)); drawAround(); present() }

  // ---------- windows ----------
  /** Opens a window and waits. The focus goes back to where it was. */
  function ask(dialog, yes, no, ok = () => true) {
    if (dialog.open || performance.now() - refused < 600) return Promise.resolve(false) // a second press right after Cancel lands on the button that opened the window
    return new Promise((done) => {
      const back = document.activeElement
      let over = false
      const finish = (answer) => { if (over) return; over = true; dialog.removeEventListener('close', left); $(yes).onclick = $(no).onclick = null; if (dialog.open) dialog.close(); if (!answer) refused = performance.now(); if (back?.isConnected) (back.offsetParent !== null ? back : $('own')).focus({ preventScroll: true }); done(answer) } // the link to the key leaves the top row with the key
      const left = () => { if (!dialog.open) finish(false) } // Esc. The browser tells this late: by then the window may be open again
      $(yes).onclick = async () => { if (await ok()) finish(true) }; $(no).onclick = () => finish(false); dialog.addEventListener('close', left); dialog.showModal()
    })
  }
  let refused = -1e6
  let quitKey = () => {}
  const drawKey = (held) => { keyHeld = held; for (const id of ['key-link', 'key-here-link']) put($(id), held ? words.KEY.held : words.KEY.link); drawAround() }
  let savedOf = null, saving = null // the button that was pressed: what became of it is said right under it
  $('downloads').addEventListener('click', (e) => { const b = e.target.closest('.btn'); if (b) { saving = b; show($('saved'), false) } }, true) // before the button does its work
  return {
    video, draw, time, say,
    /** A browser may save a file without a sign. The page says it, and under which name. */
    saved(name) { savedOf = state.film; (saving ?? $('downloads').lastElementChild).after($('saved')); put($('saved'), words.saved(name)); show($('saved'), true); $('saved').scrollIntoView({ block: 'nearest', behavior: slow.matches ? 'auto' : 'smooth' }); say(words.saved(name)) },
    /** The first screen, or the work. `led`: someone asked for it, so the focus comes along. Says whether that is a change. */
    show(name, led = false) {
      if (name === seen) return false; const was = seen; seen = name; document.body.dataset.view = name; if (name === 'first') { act.pause(); watching = false; $('own').disabled = false } else { if (state.source === 'example' && state.phase === 'editing' && act.isHarder()) watching = true; draw(state); say(owed); owed = '' } if (was === null) return true
      scrollTo({ top: 0, behavior: 'instant' }); if (led || gone(document.activeElement)) (name === 'first' ? $('see') : $('line').hidden || state.source === 'own' ? $('own') : heading()).focus({ preventScroll: true }); return true
    },
    /** The place in the film to stand on. */
    openOn: () => (line() ? rest() : 0),
    /** Someone just came to the example. Once they chose to have it with or without the voice, what is wrong with its first sentence plays once and stops; the second film plays as a whole. */
    arrive() {
      if (seen !== 'work' || state.phase !== 'editing' || state.source !== 'example' || !act.sound() || now.playing) return
      if (watching && document.activeElement === $('lead')) $('line-title').focus({ preventScroll: true }); if (watching) { resume = false; playWhole() } else playPart()
    },
    ready() { if (loading) { loading = false; draw(state) } },
    /** A recorded film is on its way. Said only when it takes a moment. */
    opening(yes) { clearTimeout(coming); const was = opening; opening = false; if (yes) { local = null; coming = setTimeout(() => { opening = true; say(words.OPENING); drawAround() }, 400) } if (yes || was) drawAround() },
    /** `own`: the visitor's own key pays for it. */
    notice(kind, own = false) {
      const n = words.NOTICE; put($('notice-title'), n.title); $('notice-list').replaceChildren(...[...(kind === 'example' ? n.example(state.lines.length) : n[kind]), n.both[0], `${n.both[1]} ${own ? n.ownKey : n.shared}`].map((t) => make('li', '', t))); put($('notice-words'), kind === 'film' ? n.tick : n.tickExample); $('notice-eula').href = n.eula; $('notice-privacy').href = n.privacy; $('notice-tick').checked = false; put($('notice-miss'), '')
      return ask($('notice'), 'notice-yes', 'notice-no', () => { const yes = $('notice-tick').checked; if (!yes) { put($('notice-miss'), 'Tick the box first. No video and no text has been sent.'); $('notice-tick').focus() } return yes })
    },
    /** Asks for the visitor's own key. `take` tries it and keeps it; what was typed is wiped from the field as soon as the window closes, and closing it always means no. `write`: offers to write the English instead; that answer is 'write'. */
    async key({ holds, take, forget }, write = false) {
      const field = $('key-field'), box = $('key-box'), stop = new AbortController(); let trying = false, last = 0, writes = false
      if (document.querySelector('dialog[open]')) return false
      const tell = (text, wrong = false) => { const mine = ++last; put($('key-miss'), ''); field.setAttribute('aria-invalid', String(wrong)); if (text) setTimeout(() => { if (mine === last) put($('key-miss'), text) }, 60) } // emptied first: the same words twice are told twice
      const refuse = (text) => { tell(text, true); field.focus(); field.select() }
      field.value = ''; tell(''); show($('key-forget'), holds()); show($('key-write'), write); quitKey = () => stop.abort(); box.oncancel = $('key-no').onpointerdown = quitKey
      $('key-write').onclick = () => { writes = true; quitKey(); box.close() }
      $('key-forget').onclick = () => { quitKey(); forget(); drawKey(false); box.close(); say(words.KEY.gone) }; field.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('key-yes').click() } }
      const taken = await ask(box, 'key-yes', 'key-no', async () => {
        if (trying) return false; if (!field.value.trim()) { refuse(words.KEY.empty); return false }
        trying = true; tell(words.KEY.trying)
        try { await take(field.value, stop.signal); return true } catch (e) { if (!stop.signal.aborted) refuse(words.problem(e.code)); return false } finally { trying = false }
      })
      quitKey(); field.value = ''; tell(''); drawKey(holds()); if (taken) { hush(); say(words.KEY.taken) }; return writes ? 'write' : taken
    },
    /** The page is being left: the key is gone already, and nothing here may say otherwise if the page comes back. */
    keyless() { quitKey(); $('key-field').value = ''; drawKey(false) },
    leaving: () => ask($('leave'), 'leave-yes', 'leave-no'),
    fail,
    /** Takes an open question away, as if it was answered with no. */
    close() { quitKey(); for (const d of document.querySelectorAll('dialog[open]')) d.close() },
    building(yes) { building = yes; if (yes) local = null; since = Date.now(); if (yes) say('Putting the voice into your video.'); drawAround() },
  }
}
