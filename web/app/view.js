/**
 * Draws the page from the studio's `state` and hands every press to an action.
 * It keeps three things of its own: which line is open, where a mark is being dragged, and which way out was chosen.
 */
import * as words from './words.js'
import { changes } from '../check/heard.js'
import { cues, hurried } from '../check/lines.js'
import { unread } from './studio.js'

const $ = (id) => document.getElementById(id)
const put = (el, text) => { if (el.textContent !== text) el.textContent = text }
const show = (el, yes) => { if (el.hidden === Boolean(yes)) el.hidden = !yes }
const make = (tag, className = '', text = '') => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el }
const button = (className, text = '') => Object.assign(make('button', className, text), { type: 'button' })
const { clock, differs } = words, seconds = (s) => words.seconds(s).replace(' ', '\u00a0'), brief = (s) => `${s.toFixed(1)}\u00a0s`
/** 0:07.1, for marks that move by a tenth. */
const exact = (s) => { const t = Math.round(s * 10); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}` }
const long = (q) => q.end - q.start
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** Marks with nothing but a space between them, as one. */
const joined = (marks, text) => marks.reduce((out, m) => { const last = out.at(-1); if (last && !text.slice(last.end, m.start).trim()) last.end = m.end; else out.push({ ...m, kind: 'off' }); return out }, [])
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

/** Where a line stands, in words. */
function standing(l, s) {
  if (s.phase === 'marking') return { short: `Sentence ${s.lines.indexOf(l) + 1} of ${s.lines.length}`, long: '' }
  if (l.busy === 'voicing') return { short: 'Making the voice', long: 'The first check runs right after it.' }
  if (l.busy === 'checking') return { short: 'One check done', long: 'The second check is running.' }
  if (l.busy === 'trying') return { short: 'Trying the voice again', long: l.tried.length ? `${count(l.tried.length, 'try', 'tries')} so far.` : 'Same English, same voice, said again.' }
  if (l.take) { const v = words.VERDICT[l.take.verdict], at = l.take.result; return { bars: l.take.verdict, short: v.short, long: l.kept ? [differs(at, l.text, '', true), 'You kept this voice.'].filter(Boolean).join(' ') : differs(at, l.text, l.noneBetter ? words.noneBetter(l.take.verdict) : v.long, true) } }
  if (l.read === 'waiting') return { short: 'Waiting to be read', long: 'Other parts are being read first.' }
  if (l.read === 'reading') return { short: 'Being read', long: `Sign-Speak is reading this part. ${clock((Date.now() - l.since) / 1000)} so far.` }
  if (l.approved) return l.unsaid ? { short: 'No voice for this line', long: words.problem(l.unsaid) } : { short: 'Approved', long: 'Ready for captions, or for a voice.' }
  if (l.text.trim()) return l.text === l.draft ? { short: 'Draft', long: 'Change anything that is not what you signed. Then approve it.' } : { short: 'Not approved yet', long: l.read === 'empty' ? 'Sign-Speak found no signing in this part. Approve your own English to use it.' : 'Approve it to use it.' }
  if (l.draft) return { short: 'No English here', long: 'Type the English. What Sign-Speak read is below.' }
  if (l.read === 'failed') return { short: 'Not read', long: words.problem(l.code) }
  if (l.read === 'empty') return { short: 'No signing found', long: words.EMPTY }
  return { short: 'Not read yet', long: 'Have this part read, or type the English yourself.' }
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

/** Loudest sample in every hundredth of a second. */
const drawn = new WeakMap()
function peaks(buffer) {
  if (!drawn.has(buffer)) { const d = buffer.getChannelData(0), step = Math.floor(buffer.sampleRate / 100), out = new Float32Array(Math.ceil(d.length / step)); for (let i = 0; i < d.length; i++) { const k = (i / step) | 0, v = Math.abs(d[i]); if (v > out[k]) out[k] = v } drawn.set(buffer, out) }
  return drawn.get(buffer)
}

/**
 * @param {ReturnType<import('./studio.js').createStudio>} studio
 * @param {object} act what needs the network, a file or the player: own, example, read, voice, live, again, get, play, pause, seek, voiceOn
 */
export function createView(studio, act) {
  const video = $('video'), slow = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)'), forced = matchMedia('(forced-colors: active)')
  let state = studio.state, before = null, open = null, way = null, local = null, now = { t: 0, playing: false }, drag = null, loading = true, captions = { of: null, list: [] }, painted = '', building = false, noFilm = false, chosen = null
  const line = () => state.lines.find((l) => l.id === open) ?? state.lines[0]
  const quiets = () => state.lines.flatMap((l) => (l.placed?.quiet ?? []).map((q) => ({ ...q, id: l.id })))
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
  const wide = () => rule.clientWidth, x = (t) => `${(100 * t) / (state.seconds || 1)}%`

  function paint(force) {
    const s = state; if (!s.seconds || !s.moves.length || $('tracks').hidden) return
    const room = $('slide').clientWidth, need = s.seconds * LEAST * rem(); rule.style.width = need > room ? `${Math.ceil(need)}px` : '100%'
    const key = JSON.stringify([wide(), devicePixelRatio, s.moves.length, s.seconds, forced.matches, s.lines.map((l) => [l.placed?.voice?.parts, l.placed?.quiet, l.take?.recorded])]); if (key === painted && !force) return
    painted = key
    const css = getComputedStyle(lanes), ink = forced.matches ? 'CanvasText' : css.getPropertyValue('--line').trim(), hot = forced.matches ? 'Highlight' : css.getPropertyValue('--c3').trim(), px = wide() / s.seconds, all = quiets()
    const board = (id) => { const c = $(id), w = wide(), hgt = c.clientHeight, r = devicePixelRatio || 1; c.width = Math.round(w * r); c.height = Math.round(hgt * r); const g = c.getContext('2d'); g.scale(r, r); return [g, w, hgt] }

    // Your signing: how much the picture moves, one bar for each short moment.
    { const [g, , hgt] = board('signing'), group = Math.max(1, Math.ceil(4 / (px / s.hz))), top = [...s.moves].sort((a, b) => a - b)[Math.floor(s.moves.length * 0.98)] || 1, w = (px / s.hz) * group
      for (let i = 0; i < s.moves.length; i += group) { const some = s.moves.slice(i, i + group), v = Math.min(1, some.reduce((a, b) => a + b, 0) / some.length / top), t = (i + group / 2) / s.hz, tall = Math.max(1.5, v * (hgt - 3)); g.fillStyle = all.some((q) => t >= q.start && t < q.end) ? hot : ink; g.fillRect((i / s.hz) * px, hgt - tall, Math.max(1, w - 1.4), tall) } }

    // The voice: the sound itself, where the page laid it.
    { const [g, , hgt] = board('voice'), mid = hgt / 2, spoken = s.lines.filter((l) => l.placed?.voice), loudest = Math.max(0.01, ...spoken.map((l) => peaks(l.take.buffer).reduce((a, b) => Math.max(a, b), 0))); g.fillStyle = ink
      for (const l of spoken) { const p = peaks(l.take.buffer); for (const part of l.placed.voice.parts) { const from = part.at * px, to = (part.at + part.to - part.from) * px; for (let c = from; c < to; c++) { const a = Math.floor((part.from + (c - from) / px) * 100), b = Math.max(a + 1, Math.ceil((part.from + (c + 1 - from) / px) * 100)); let v = 0; for (let k = a; k < b; k++) v = Math.max(v, p[k] ?? 0); const tall = Math.max(0.75, (v / loudest) * (mid - 2)); g.fillRect(c, mid - tall, 1, tall * 2) } } } }
  }

  const segs = new Map(), gaps = [], edges = new Map()
  /** Takes the first size in which nothing is cut off, also when the visitor's own letters are wider than ours. */
  function fit(el, all, then = () => {}) { for (const size of all) { for (const k of ['bare', 'tight', 'mute', 'thin', 'tiny']) el.classList.toggle(k, k === size || (k === 'bare' && ['tight', 'mute'].includes(size))); then(size); if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return } }
  const sizes = new ResizeObserver(() => { if (state.moves.length) { drawSegs(); drawGaps() } })
  function drawSegs() {
    const keep = new Set()
    for (const l of state.lines) {
      let b = segs.get(l.id); keep.add(l.id)
      if (!b) { b = button('seg'); b.tabIndex = -1; b.append(make('span', 'icon'), make('span', 'at')); b.addEventListener('click', () => pick(l.id, { seek: true })); segs.set(l.id, b) }
      b.style.left = x(l.start); b.style.width = x(l.end - l.start); b.classList.toggle('on', l.id === open); put(b.lastChild, clock(l.start)); setIcon(b.firstChild, l.take && !l.busy ? l.take.verdict : null)
      if (b.parentNode !== $('segs')) { $('segs').append(b); sizes.observe(b.lastChild) } fit(b, ['', 'bare', 'tight', 'mute'])
    }
    for (const [id, b] of segs) if (!keep.has(id)) { b.remove(); segs.delete(id) }
    const lined = marksOf(state.lines), box = $('cuts'); while (box.children.length > lined.length) box.lastChild.remove(); while (box.children.length < lined.length) box.append(make('i')); lined.forEach((m, i) => { box.children[i].style.left = x(m.at) })
  }
  function drawGaps() {
    const all = quiets(), box = $('gaps')
    while (gaps.length > all.length) gaps.pop().li.remove()
    while (gaps.length < all.length) { const li = make('li'), b = button('gap'); b.append(make('span', 'said-for', 'Quiet for'), make('b')); b.addEventListener('click', () => { const q = quiets()[gaps.findIndex((g) => g.b === b)]; if (q) { pick(q.id); act.play(q.start, q.end) } }); li.append(b); box.append(li); gaps.push({ li, b }); sizes.observe(b.lastChild) }
    all.forEach((q, i) => { const { li, b } = gaps[i], px = (long(q) * (wide() / state.seconds)) / rem(); li.style.left = x(q.start); li.style.width = x(long(q)); put(b.lastChild, brief(long(q))); fit(b, px < 34 ? ['tiny'] : px < 66 ? ['thin', 'tiny'] : ['', 'thin', 'tiny'], (size) => put(b.firstChild, size ? 'Quiet' : 'Quiet for')); b.setAttribute('aria-label', `Quiet for ${seconds(long(q))} from ${clock(q.start)}, while the signing goes on. Play this part.`) })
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
  const spoken = (t) => { for (const l of state.lines) for (const p of l.placed?.voice?.parts ?? []) if (t >= p.at && t < p.at + p.to - p.from) return [(peaks(l.take.buffer)[Math.floor((p.from + t - p.at) * 100)] ?? 0) * 1.6 || 0.05, l]; return [0, null] }
  function time(t, playing) {
    const moved = t !== now.t; now = { t, playing }; const s = state, total = s.seconds || 0; if (!total) return
    head.style.transform = `translateX(${(Math.min(t, total) / total) * wide()}px)`
    put($('time'), `${clock(t)} / ${clock(total)}`); put($('play-word'), playing ? 'Pause' : 'Play'); $('play-shape').setAttribute('d', playing ? 'M4 2h4v16H4zM12 2h4v16h-4z' : 'M4 2 18 10 4 18Z')
    if (captions.of !== s.lines) captions = { of: s.lines, list: cues(s.lines) }
    const cue = captions.list.find((c) => t >= c.start && t < c.end); put($('cap'), cue ? cue.text.replace('\n', ' ') : s.phase === 'marking' || !captions.list.length ? 'Captions show here once there is English.' : '')
    const [loud, from] = spoken(t), odd = from?.take.verdict === 'unchecked' ? 'This voice was not checked.' : DECIDE.includes(from?.take.verdict) ? words.brief(from.take.result, from.text) : '', q = quiets().find((g) => t >= g.start && t < g.end), any = s.lines.some((l) => l.placed)
    const [kind, text] = q ? ['quiet', `Voice quiet for ${seconds(long(q))}. The signing goes on.`] : loud && playing ? (act.voiceOn() ? ['loud', odd || 'The voice is playing now.'] : ['', 'The voice is off.']) : loud ? ['', odd || 'The voice speaks here.'] : ['', any ? 'No voice here.' : '']
    if ($('now').dataset.kind !== kind) $('now').dataset.kind = kind; put($('now-text'), text)
    if (kind === 'loud' && !slow.matches) [...$('meter').children].forEach((b, i) => { b.style.transform = `scaleY(${Math.max(0.15, Math.min(1, loud * [0.7, 1, 0.85, 0.5][i]))})` })
    if (!playing || document.activeElement !== scrub) { scrub.setAttribute('aria-valuenow', t.toFixed(1)); scrub.setAttribute('aria-valuetext', `${clock(t)} of ${clock(total)}${text ? `. ${text}` : ''}`) }
    if (moved && !scrub.held && !drag && rule.clientWidth > $('slide').clientWidth) { const at = (t / total) * wide(), box = $('slide'); if (at < box.scrollLeft || at > box.scrollLeft + box.clientWidth - 40) box.scrollLeft = at - 40 }
  }

  // ---------- the open line ----------
  const setIcon = (el, kind) => { if (el.dataset.kind === (kind ?? '')) return; el.dataset.kind = kind ?? ''; el.replaceChildren(...(kind ? [icon(kind)] : [])) }
  const fill = (el, key, build) => { if (el.dataset.key === key) return; el.dataset.key = key; el.replaceChildren(...build()) }

  function drawLine() {
    const l = line(), s = state, box = $('line'); show(box, l && ['marking', 'editing'].includes(s.phase)); if (!l || box.hidden) return
    const mark = s.phase === 'marking', st = standing(l, s), t = l.take, r = t?.result
    put($('line-when'), `Line ${s.lines.indexOf(l) + 1}, ${clock(l.start)} to ${clock(l.end)}. `); put($('line-short'), st.short); setIcon($('line-icon'), st.bars ?? null); put($('line-long'), st.long)
    put($('line-play'), `Play ${clock(l.start)} to ${clock(l.end)}`); box.classList.toggle('settled', t?.verdict === 'none' || l.kept)

    show($('pair'), !mark); show($('said-box'), t && r.checks)
    const text = $('text'); if (text.value !== l.text) text.value = l.text; text.spellcheck = !t // the marks under a checked line are ours alone
    text.placeholder = 'Type the English for this part.'
    put($('mine-label'), l.approved ? (s.source === 'example' && l.take?.taped ? 'Approved English' : 'You approved') : l.text && l.text === l.draft ? 'Draft by Sign-Speak’s IRIS 5' : 'Your English')
    fill($('ghost'), JSON.stringify([l.text, r?.different, r?.small, r?.split]), () => { const i = document.createElement('i'); marked(i, `${l.text || text.placeholder} `, [...(r ? changes(r, l.text) : []), ...[...(r?.small ?? []), ...(r ? changes({ different: r.split }, l.text) : [])].map((m) => ({ ...m, kind: 'faint' }))]); return i.childNodes })
    put($('said-label'), r?.checks === 1 ? 'The one check wrote' : r?.beside != null ? 'One speech-to-text check wrote' : r?.empty ? 'Speech-to-text' : 'The voice said')
    if (t) fill($('said'), JSON.stringify([r.said, r.saidMarks]), () => { const i = document.createElement('i'); marked(i, heardIn(r), joined(r.saidMarks, r.said)); return i.childNodes })

    show($('approve'), !mark && !(t && l.approved) && !l.busy); $('approve').className = `btn${l.approved ? '' : ' solid'}`; put($('approve'), l.approved ? 'Undo approval' : 'Approve'); $('approve').disabled = !l.text.trim()
    show($('again'), t && t.verdict !== 'none' && !l.noneBetter && !l.kept); $('again').className = `btn${t?.verdict === 'small' ? '' : ' solid'}`; put($('again'), s.recorded && !l.again ? 'Try again, live' : 'Try again'); $('again').disabled = Boolean(s.busy)
    show($('keep'), DECIDE.includes(t?.verdict) && !l.busy); put($('keep'), l.kept ? 'Undo keep' : 'Keep this voice')
    show($('voice-one'), !mark && l.approved && !t && !s.busy && !chosen && // while another voice is chosen, every line is made in it, together
      (l.unsaid || s.lines.some((k) => k.placed)))
    show($('reread'), !mark && s.source === 'own' && !t && !l.approved && !s.busy && ['failed', 'empty', 'no'].includes(l.read)); put($('reread'), l.read === 'no' ? 'Read this part' : 'Read it again')

    const notes = (l.placed?.quiet ?? []).map((q) => ({ text: `Quiet for ${seconds(long(q))} from ${clock(q.start)}, while the signing goes on.` }))
    if (l.placed?.late > 1) notes.push({ text: `The voice starts ${seconds(l.placed.late)} after the signing.` })
    if (!mark && rushed.has(l.id)) notes.push({ text: `This caption goes by fast, ${rushed.get(l.id)} letters a second. Shorter English is easier to read.` })
    fill($('hush-list'), JSON.stringify(notes), () => notes.map((n) => make('li', n.small ? 'fine' : '', n.text)))
    const can = t && studio.canSpread(l.id) && (l.wide || l.placed?.quiet.length > 0); show($('spread'), can); show($('spread-more'), can); put($('spread'), l.wide ? 'Undo the spread' : 'Spread the voice'); show($('hush'), notes.length || can)

    show($('other-box'), r?.beside != null); if (r?.beside != null) fill($('other'), JSON.stringify([r.beside, r.besideMarks]), () => { const i = document.createElement('i'); marked(i, r.beside || 'This check wrote nothing.', joined(r.besideMarks, r.beside)); return i.childNodes })
    const tried = l.busy ? [] : l.tried; show($('tried-box'), tried.length); show($('before-box'), l.before && t && l.before !== t)
    put($('tried-title'), l.noneBetter ? `${count(tried.length, 'try', 'tries')}. None passed` : `${count(tried.length, 'try', 'tries')}`)
    fill($('tried'), JSON.stringify([l.noneBetter, tried.map((k) => [k.result.said, k.verdict])]), () => [...(l.noneBetter ? [make('li', 'fine', words.noneBetter(t?.verdict))] : []), ...tried.map((k) => { const li = make('li'), p = make('p', 'quote'), v = make('p', 'fine', `${words.VERDICT[k.verdict].short}. ${differs(k.result, k.approved ?? l.text)}`.trim()); marked(p, heardIn(k.result), joined(k.result.saidMarks, k.result.said)); li.append(p, v); return li })])
    if (l.before && l.before.result) fill($('before'), JSON.stringify([l.before.result.said, l.before.result.saidMarks, l.before.verdict, l.before.approved]), () => { const i = document.createElement('i'); marked(i, l.before.result.said, joined(l.before.result.saidMarks, l.before.result.said)); put($('before-more'), `${words.VERDICT[l.before.verdict].short}. ${differs(l.before.result, l.before.approved ?? l.text)}`.trim()); return i.childNodes })
    const again = t && s.source === 'example' && KNOWN.includes(l.read), at = `${l.id}${again}${l.readNow}${l.beside}`; // only the example is read again after it has a voice
    show($('draft-box'), !mark && (again || (t && l.readNow) || (l.draft && l.draft !== l.text)))
    put($('draft-title'), again ? { failed: 'The new reading did not work', empty: 'The new reading' }[l.read] ?? 'Reading the signing again' : l.readNow ? (s.source === 'example' ? 'What IRIS 5 read just now' : 'What IRIS 5 read') : 'The first draft')
    put($('draft'), again ? { waiting: 'Other parts are being read first.', reading: `Sign-Speak is reading this part. ${clock((Date.now() - l.since) / 1000)} so far.`, failed: words.NOT_REREAD, empty: 'Sign-Speak found no signing in this part this time.' }[l.read] : l.draft ?? '')
    if ($('draft-box').dataset.at !== at) { $('draft-box').dataset.at = at; $('draft-box').open = Boolean(again || (l.beside && !l.approved) || (t && l.readNow && s.source === 'example')) }

    show($('undo-box'), s.undo && !s.busy); if (s.undo) put($('undo-text'), { split: 'Split into two sentences.', joined: 'Joined into one sentence.', removed: 'One sentence was removed.' }[s.undo.what])
    show($('marks'), s.source === 'own' && !s.busy); if (mark) $('marks').open = true
    $('marks').classList.toggle('plain', mark); put($('from'), exact(l.start)); put($('to'), exact(l.end)); const i = s.lines.indexOf(l); $('join').disabled = i === s.lines.length - 1; $('remove').disabled = s.lines.length < 2; put($('steps-more'), stuck === s.lines && stuck.id === l.id ? words.TOO_LONG : '')
  }

  let stuck = null // the lines as they were when a join was refused
  // ---------- all lines ----------
  const rows = new Map()
  function drawList() {
    const s = state, on = ['marking', 'editing'].includes(s.phase); show($('all'), on && s.lines.length); if (!on) return
    const box = $('list'), approved = s.lines.filter((l) => l.approved).length, own = s.source === 'own'
    for (const [id, r] of rows) if (!s.lines.some((l) => l.id === id)) { r.li.remove(); rows.delete(id) }
    s.lines.forEach((l, i) => {
      let row = rows.get(l.id)
      if (!row) { const li = make('li'), b = button('row-line'); const at = make('span', 'at'), text = make('span', 'text'), st = make('span', 'state'), ic = make('span', 'icon'), sh = make('span', 'short'), more = make('span', 'more'); st.append(ic, sh, more); b.append(at, text, st); li.append(b); b.addEventListener('click', () => pick(l.id, { seek: true, look: true })); row = { li, b, at, text, ic, sh, more }; rows.set(l.id, row) }
      const st = standing(l, s), quiet = (l.placed?.quiet ?? []).reduce((n, q) => n + long(q), 0)
      put(row.at, s.phase === 'marking' ? `${exact(l.start)} to ${exact(l.end)}` : clock(l.start)); put(row.text, s.phase === 'marking' ? '' : l.text || 'No English yet.'); row.text.classList.toggle('none', !l.text); setIcon(row.ic, st.bars ?? null)
      put(row.sh, s.phase === 'marking' ? `${seconds(l.end - l.start)} long` : l.kept ? `${st.short}, kept` : st.short); put(row.more, [l.busy || !l.take ? '' : words.brief(l.take.result, l.text), quiet ? `Quiet for ${seconds(quiet)}.` : '', s.recorded && l.take && !l.take.taped ? 'Voiced live.' : '', l.take && ['waiting', 'reading'].includes(l.read) ? 'Being read again.' : l.take && l.readNow && s.source === 'example' ? 'Read live.' : ''].filter(Boolean).join(' '))
      row.b.classList.toggle('timed', s.phase === 'marking'); if (l.id === line()?.id) row.b.setAttribute('aria-current', 'true'); else row.b.removeAttribute('aria-current')
      if (box.children[i] !== row.li) box.insertBefore(row.li, box.children[i] ?? null)
    })
    const rest = unread(s.lines).length
    put($('all-title'), s.phase === 'marking' ? 'All sentences' : 'All lines'); put($('all-more'), s.recorded ? `Recorded example, ${s.recorded}${s.live ? '. New voices were made live' : ''}` : s.source === 'example' ? (s.live ? `The example, ${s.lines.some((l) => l.readNow) ? 'voiced and read live' : 'voiced live'}, in the ${words.voiceName(s.voice)} voice` : 'The example, changed by you') : s.phase === 'marking' ? s.name : `${approved} of ${s.lines.length} approved`)
    show($('read-rest'), own && s.phase === 'editing' && rest && !s.busy); put($('read-rest'), `Read ${count(rest, 'part')}`)
    show($('limits'), s.phase === 'editing'); show($('approve-all'), s.phase === 'editing' && approved < s.lines.filter((l) => l.text.trim()).length && s.busy !== 'reading')
  }

  // ---------- above and below the lines ----------
  function drawAround() {
    const s = state, own = s.source === 'own', filled = s.lines.filter((l) => l.text.trim()), voiced = s.lines.filter((l) => l.placed).length, missing = filled.filter((l) => !l.placed).length, wordless = s.lines.length - filled.length, unclear = words.unclear(s.lines)
    document.body.dataset.phase = loading ? 'loading' : s.phase
    show($('empty'), !loading && s.phase === 'empty'); show(video, s.phase !== 'empty' || loading); show($('tracks'), s.moves.length); $('play').disabled = s.phase === 'empty' || s.phase === 'opening'
    if (s.phase === 'empty') { put($('cap'), loading ? 'Opening the recorded example…' : 'No video is open.'); put($('now-text'), '') }
    if (s.phase === 'opening') { put($('cap'), s.name); put($('now-text'), '') }
    show($('example'), !loading && !s.busy && (own || !s.recorded || s.touched)); put($('example'), s.source === 'example' ? 'Start the example over' : 'Open the example'); $('own').disabled = $('example').disabled = Boolean(s.busy)
    show($('live'), s.source === 'example' && s.recorded && !s.busy); show($('taped'), s.recorded && !s.busy); put($('taped'), s.recorded ? `This is a recording from ${s.recorded}` : '');
    put($('voice-on'), act.voiceOn() ? 'On' : 'Off'); $('voice-on').setAttribute('aria-label', `Voice: ${act.voiceOn() ? 'on' : 'off'}`); show($('voice-on'), voiced); put($('total'), [s.quiet ? `Quiet for ${seconds(s.quiet)} in all` : voiced ? 'No long quiet part' : '', voiced && voiced < s.lines.length && !s.busy ? `${count(s.lines.length - voiced, 'part')} with no voice` : ''].filter(Boolean).join(', '))
    put($('voice-name'), voiced ? 'The voice' : 'No voice yet')

    // what is happening right now
    const left = undone(s); show($('job'), s.busy || building)
    if (s.busy || building) put($('job-text'), building ? 'Putting the voice into your video. Keep this page open.' : stopping ? 'Stopping. This can take a few seconds.' : `${s.step ? `Step ${s.step} of 2. ` : ''}${{ reading: 'Reading the signing', voicing: 'Making the voice and checking it twice', trying: 'Trying the voice of this line again' }[s.busy] ?? ''}. ${s.busy === 'trying' ? '' : `${count(left, 'line')} left. `}${clock((Date.now() - since) / 1000)} so far.`); show($('stop'), s.busy); put($('job-warn'), s.busy && s.trouble ? noSecond(s.trouble) : '')

    // before there are lines
    const intro = { opening: ['Opening your video', 'Readover looks for where your signing starts and stops. It does this inside the page, and nothing is sent.'], marking: ['Mark your sentences', `${s.signing.length ? `${count(s.lines.length, 'part')} with signing found` : 'The whole video is one part for now'}. Each one should hold one sentence. Move the marks, split or join. You know best where a sentence ends.${s.hasSound ? ' The film’s own sound stays off here.' : ''}`], empty: ['Start with a video', 'Open one of yours, or go back to the recorded example. Your video stays in this page until you agree to have it read.'] }[loading && s.phase === 'empty' ? '' : s.phase]
    show($('intro'), intro); if (intro) { put($('intro-title'), intro[0]); put($('intro-text'), intro[1]) }
    show($('intro-bar'), s.phase === 'opening'); $('intro-bar').value = s.progress; show($('intro-ways'), s.phase === 'marking')

    // the way out
    const done = s.phase === 'editing' && s.lines.length > 0, approved = s.lines.filter((l) => l.approved).length, making = s.busy === 'voicing', all = done && !missing && voiced > 0 && !making
    if (all) way = null
    const partly = done && !all && !making && voiced > 0; if (partly) way = 'voice'
    show($('finish'), done && (voiced || filled.length)); show($('two'), !all && !partly && !making); put($('finish-title'), making ? 'Making the voice' : all ? 'Download' : 'Finish your video')
    put($('finish-more'), making ? 'Your files will be here when both checks are done.' : all ? [s.back && !s.recorded ? BACK : '', unclear || `${s.name ? `${s.name}. ` : ''}The captions hold the approved English.`, wordless ? `${count(wordless, 'part')} without English: no caption and no voice there.` : ''].filter(Boolean).join(' ') : partly ? `${count(missing, 'line')} ${missing === 1 ? 'has' : 'have'} no voice yet. A video you download now stays silent there.${unclear ? ` ${unclear}` : ''}` : !approved ? words.NOT_YET : `${approved} of ${count(s.lines.length, 'line')} approved. Captions and the voice use approved lines only.${wordless ? ` ${count(wordless, 'part')} still without English.` : ''}`)
    for (const [id, w] of [['way-captions', 'captions'], ['way-voice', 'voice']]) $(id).setAttribute('aria-expanded', String(way === w))
    const choose = way === 'voice' || (all && own); show($('voices'), choose && !s.busy); if (!choose || chosen === s.voice) chosen = null; for (const r of document.getElementsByName('voice')) r.checked = r.value === (chosen ?? s.voice)
    put($('voices-name'), all ? 'Change the voice' : 'Which voice?'); put($('voices-more'), voiced ? `Your lines have the ${words.voiceName(s.voice)} voice now. Another voice means every line is voiced and checked again.` : `A synthetic voice. Each line is voiced, then checked twice.${s.hasSound ? ' It takes the place of the sound in your video.' : ''}`); show($('voice-all'), !all || chosen); put($('voice-all'), !voiced ? 'Make the voice' : chosen ? `Voice ${count(filled.length, 'line')} again` : `Voice ${count(missing, 'more line')}`)
    const silent = s.lines.length - voiced, warns = partly || (all && Boolean(unclear || silent)), next = all || partly ? s.lines.find(undecided) : null; $('finish-more').classList.toggle('fine', !warns); show($('go-open'), next); if (next) put($('go-open'), `Go to ${clock(next.start)}`)
    put($('get-film'), `Video with the voice (MP4)${silent ? `, ${count(silent, 'part')} silent` : ''}`); if (warns) $('get-film').setAttribute('aria-describedby', 'finish-more'); else $('get-film').removeAttribute('aria-describedby')
    show($('downloads'), all || partly || (way === 'captions' && !making)); show($('get-film'), all || partly); show($('get-wav'), (all || partly) && noFilm); show($('get-sheet'), all || partly); for (const id of ['get-film', 'get-wav', 'get-vtt', 'get-srt', 'get-sheet']) $(id).setAttribute('aria-disabled', String(building || (!approved && /vtt|srt/.test(id)))) // still reachable, so the focus stays where it is
    drawAlarm()
  }

  const noSecond = (code) => (code === 'no_second_check' ? '' : 'The second check did not run. ') + words.problem(code)
  const BACK = 'The voice you had is back.', NEXT = { not_approved: ['Go to the next line to approve', () => toApprove()], daily_limit: ['Open the example', () => act.example()], closed: ['Open the example', () => act.example()], out_of_credit: ['Open the example', () => act.example()] }
  for (const c of ['not_a_video', 'cannot_open', 'film_too_long', 'film_too_big']) NEXT[c] = ['Choose another video', () => $('file').click()]
  function drawAlarm() {
    const code = local ?? state.problem ?? (state.trouble === quietTrouble ? null : state.trouble); if (code !== named) { named = code; unseen = Boolean(code) } show($('alarm'), code); if (!code) return
    const second = code !== local && code !== state.problem, next = second || (state.recorded && NEXT[code]?.[0] === 'Open the example') ? null : NEXT[code]; put($('alarm-text'), second ? noSecond(code) : code === local ? words.problem(code) : why(code, state)); show($('alarm-act'), next); if (next) put($('alarm-act'), next[0]); $('alarm-act').onclick = next ? () => { hush(); next[1]() } : null
  }
  const sticks = (el) => getComputedStyle(el).position === 'sticky'
  let named = null, unseen = false // the warning that is up, and whether it still has to be brought into sight
  /** In a very low window the warning does not stick, and it may stand far above the line. Then the focus goes there; Close leads back. While work is running, the strip says it. */
  function present() {
    if (!unseen || state.busy) return false; unseen = false; const el = $('alarm'), { top, bottom } = el.getBoundingClientRect(); if (sticks(el) || (top >= 0 && bottom <= innerHeight) || document.activeElement === $('text')) return false
    el.scrollIntoView({ block: 'start' }); $($('alarm-act').hidden ? 'alarm-close' : 'alarm-act').focus({ preventScroll: true }); return true
  }
  let quietTrouble = null
  const hush = () => { local = null; quietTrouble = state.trouble; studio.dismiss(); show($('alarm'), false) }

  // ---------- every change ----------
  let since = Date.now(), ticking = 0, stopping = false, rushed = new Map()
  const undone = (s) => s.lines.filter((l) => l.busy || ['waiting', 'reading'].includes(l.read)).length
  /** The button that was pressed is gone or cannot be used now: the focus goes where the work is, or where its result is. */
  const gone = (e) => e && e !== document.body && (!e.isConnected || e.disabled || (e.checkVisibility ? !e.checkVisibility() : e.offsetParent === null))
  function land(was, from) {
    const to = !$('line').contains(was) && (state.busy || building) ? 'job' : was.id === 'approve-all' || (from.busy === 'voicing' && !state.back && state.lines.some((l) => l.placed)) ? 'finish' : 'line'
    const el = [to, 'line', 'own'].map($).find((e) => !e.hidden && !e.disabled); el?.focus({ preventScroll: true }); if (el) reveal(el)
  }
  /** Is the top of a block out of sight? */
  const away = (el) => { const { top } = el.getBoundingClientRect(), over = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; return top < over - 16 || top > innerHeight - Math.min(160, innerHeight / 2) }
  function reveal(el) { if (away(el)) el.scrollIntoView({ block: 'start', behavior: slow.matches ? 'auto' : 'smooth' }) }
  function draw(s) {
    before = state; state = s; if (s.lines !== before.lines) rushed = hurried(s.lines)
    if (s.trouble !== before.trouble) quietTrouble = null
    if ((s.problem && s.problem !== before.problem) || (s.trouble && s.trouble !== before.trouble)) local = null // what went wrong last is what is said
    if (before.phase === 'marking' && s.phase === 'editing') $('marks').open = false
    if (s.film !== before.film) local = null; if (s.film !== before.film || s.phase === 'empty') { painted = ''; way = chosen = null; noFilm = false }
    if (s.busy && s.busy !== before.busy) { since = Date.now(); local = null } // new work: what went wrong before it is over
    const stopped = stopping; if (!s.busy) stopping = false
    if (Boolean(s.busy) !== Boolean(ticking)) { clearInterval(ticking); ticking = s.busy ? setInterval(() => { drawAround(); drawLine(); drawList(); if (Date.now() - spoke > 15_000) say(`Still working. ${count(undone(state), 'line')} left.`, NOTE, () => Boolean(state.busy)) }, 1000) : 0 }
    if (!s.lines.some((l) => l.id === open)) open = (s.lines.find((l) => l.take?.verdict === 'different') ?? s.lines.find((l) => l.take?.verdict === 'two-ways') ?? s.lines[0])?.id ?? null
    document.documentElement.style.setProperty('--ar', String(s.width && s.height ? s.width / s.height : 4 / 3))
    // The checks are done: someone who was waiting for them is taken to the first line that needs a decision.
    const was = document.activeElement, from = before, waited = from.busy && !s.busy && (from.busy === 'voicing' || from.step) && (!was || was === document.body || $('job').contains(was)), first = waited && !s.back ? s.lines.find(undecided) : null
    if (first && !undecided(line())) open = first.id
    drawAround(); drawLine(); drawList(); covered() // before anything is scrolled into sight, a new warning has to have its height
    if (s.moves.length) { paint(); drawSegs(); drawGaps(); drawEdges(); $('scrub').setAttribute('aria-valuemax', String(s.seconds)) }
    time(now.t, now.playing); tell(before, s, stopped)
    if (present()) return; if (first) { if (!now.playing) act.seek(line().start + 0.01); $('line').focus({ preventScroll: true }); reveal($('line')) } else if (gone(was) && (document.activeElement === was || document.activeElement === document.body)) land(was, from)
  }
  /** Says aloud, for a screen reader, what a sighted visitor sees change. */
  function tell(a, s, stopped) {
    if (a === s) return
    if (s.problem && s.problem !== a.problem) warn(why(s.problem, s)); else if (s.trouble && s.trouble !== a.trouble) warn(noSecond(s.trouble))
    if ((s.phase !== a.phase || s.film !== a.film) && !s.problem) say({ opening: 'Opening your video.', marking: s.signing.length ? `${count(s.lines.length, 'part')} with signing found. Check the marks.` : '', editing: s.source === 'example' ? `The recorded example is open. ${s.lines.map((l) => (l.take ? differs(l.take.result, l.text) : '')).filter(Boolean).join(' ')} ${s.quiet ? `The voice is quiet for ${seconds(s.quiet)} while the signing goes on.` : ''}` : '' }[s.phase], NOTE, () => state.phase === s.phase)
    if (a.film !== s.film) return
    if (a.phase === s.phase && s.recorded && !a.recorded) return say('The recorded example is back.')
    if (s.busy === 'reading' && undone(s) && (!undone(a) || a.busy !== s.busy)) round = s.lines.filter((l) => ['waiting', 'reading'].includes(l.read)).map((l) => l.id)
    if (s.busy && undone(s) && (!undone(a) || a.busy !== s.busy)) { const n = undone(s), { busy } = s; say({ reading: `Reading the signing, ${count(n, 'part')}.`, voicing: `Making the voice, ${count(n, 'line')}. Each one is checked twice.`, trying: 'Trying the voice of this line again.' }[busy], NOTE, () => state.busy === busy) }
    if (a.phase !== s.phase) return
    if (s.busy === 'trying' && a.busy !== s.busy) trial = s.lines.map((l) => l.take)
    const toCheck = s.lines.filter((l) => l.text && !l.approved).length, got = s.lines.some((l) => round.includes(l.id) && l.read === 'done')
    if (a.busy && a.busy !== s.busy) say({ reading: [stopped ? 'Stopped.' : '', 'Reading ended.', got ? '' : 'Nothing was read.', toCheck ? `${count(toCheck, 'line')} to check.` : ''].filter(Boolean).join(' '), voicing: s.back ? `${stopped ? 'Stopped. ' : ''}${s.recorded ? '' : BACK}`.trim() : words.outcome(s.lines, stopped), trying: stopped ? 'Stopped.' : '' }[a.busy], END)
    for (const l of s.lines) {
      const o = a.lines.find((k) => k.id === l.id); if (!o) continue; const where = `${clock(l.start)}:`
      if (l.read !== o.read && ['done', 'failed', 'empty'].includes(l.read)) say(l.take ? (l.read === 'done' ? `${where} read again.` : '') : l.beside && l.read === 'done' ? `${where} read. Your own words stay, and the draft is below them.` : `${where} ${standing(l, s).short}.`)
      if (s.back && !a.back) continue // what was there before is not news
      if (l.take && !l.busy && (l.take !== o.take || (o.busy && !(o.busy === 'trying' && trial.includes(l.take))))) { const st = standing(l, s); say(l.take.verdict === 'none' ? `${where} ${st.short}.` : `${where} ${st.short}. ${st.long}`, l.take.verdict === 'none' ? NOTE : ACT) } else if (l.noneBetter && !o.noneBetter) say(`${where} ${words.noneBetter(l.take?.verdict)}`, ACT)
      else if (l.kept !== o.kept && l.take && l.take === o.take) say(l.kept ? `${where} You kept this voice.` : `${where} Not kept.`)
      if (o.take && !l.take && !l.busy && l.text !== o.text) say(`${where} The words changed, so this line has no voice now.`); else if (l.take && !o.take && !o.busy && l.text !== o.text) say(`${where} The same words again, so the voice is back.`)
      if (l.wide !== o.wide && l.take === o.take) say(l.placed?.quiet.length ? `Now quiet for ${seconds(l.placed.quiet.reduce((n, q) => n + long(q), 0))}.` : 'No long quiet part in this line now.')
    }
  }

  function pick(id, { seek = false, look = false } = {}) {
    if (id !== open) { open = id; if (state.phase !== 'marking') $('marks').open = false; draw(state) }
    const l = line(); if (seek && l) act.seek(l.start + 0.01)
    if (look && away($('line'))) { reveal($('line')); $('line').focus({ preventScroll: true }) }
  }
  const toApprove = () => { const i = state.lines.findIndex((l) => l.id === open), all = [...state.lines.slice(i + 1), ...state.lines.slice(0, i + 1)], next = all.find((l) => !l.approved && l.text.trim()) ?? all.find((l) => !l.approved && l.read !== 'waiting' && l.read !== 'reading'); if (next) pick(next.id, { seek: true, look: true }); return next }

  // ---------- presses ----------
  const on = (id, f, type = 'click') => $(id).addEventListener(type, f)
  /** A second press right after the first is a shaking hand, not a wish to take it back. */
  const pressed = new Map(), twice = (what) => { const t = performance.now(), soon = t - (pressed.get(what) ?? -1e6) < 600; pressed.set(what, t); return soon }
  put($('tag'), words.TAGLINE); put($('limits'), words.LIMITS)
  on('own', () => $('file').click()); on('choose', () => $('file').click()); on('file', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) act.own(f) }, 'change')
  on('example', () => act.example()); on('play', () => (now.playing ? act.pause() : act.play())); video.addEventListener('click', () => (now.playing ? act.pause() : act.play()))
  on('voice-on', () => { act.setVoice(!act.voiceOn()); drawAround(); time(now.t, now.playing) })
  on('alarm-close', () => { const back = $('line').hidden ? $('own') : $('line'), far = !sticks($('alarm')); hush(); back.focus({ preventScroll: true }); if (far) reveal(back) })
  on('stop', () => { stopping = true; studio.stop(); drawAround() }); on('read-all', () => act.read()); on('write', () => studio.write()); on('read-rest', () => act.read()); on('reread', () => act.read(open)); on('live', () => act.live(chosen ?? undefined))
  on('line-play', () => { const l = line(); act.play(l.start, l.end) })
  on('text', (e) => { const one = (t) => t.replace(/\s*\n+\s*/g, ' ').trimStart(), flat = one(e.target.value); if (flat !== e.target.value) { const at = one(e.target.value.slice(0, e.target.selectionStart)).length; e.target.value = flat; e.target.setSelectionRange(at, at) } studio.setText(open, flat) }, 'input')
  $('approve').addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault() }); $('text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) e.preventDefault() }) // one press, one line
  on('approve', (e) => { const l = line(); if (e.detail > 1 || twice(`approve${l.id}`)) return; if (l.approved) { studio.approve(l.id, false); return say('Not approved any more.') } studio.approve(l.id); if (state.source !== 'own') say('Approved.'); else { const next = toApprove(), rest = undone(state); say(next ? `Approved. Next, ${clock(next.start)}.` : rest ? `Approved. ${count(rest, 'line')} still being read.` : 'Approved. Every line is approved.'); if (next || !rest) $(next ? (touch.matches ? 'line' : 'text') : 'finish').focus({ preventScroll: Boolean(next) }) } })
  on('approve-all', () => { studio.approveAll(); say(state.lines.every((l) => l.approved) ? 'Every line is approved.' : 'Every line that has English is approved.') })
  on('again', async () => { const id = open; if (twice(`again${id}`)) return; await act.again(id); if (open === id && ($('line').contains(document.activeElement) || document.activeElement === document.body)) reveal($('line')) })
   on('keep', () => { if (!twice(`keep${open}`)) studio.keep(open, !line().kept) }); on('go-open', () => { const l = state.lines.find(undecided); if (l) { pick(l.id, { seek: true }); $('line').focus({ preventScroll: true }); reveal($('line')) } }); on('spread', () => { if (!twice(`spread${open}`)) studio.spread(open, !line().wide) }); on('voice-one', () => act.voice(open))
  on('marks', () => draw(state), 'toggle')
  const step = (edge, by) => { const m = marksOf(state.lines).find((k) => k.parts.some((p) => p.id === line().id && p.edge === edge)); nudge(m.parts, by); act.seek(placeOf(m.parts)); say(`${edge === 'start' ? 'Starts' : 'Ends'} ${exact(placeOf(m.parts))}.`) }
  on('from-less', () => step('start', -0.1)); on('from-more', () => step('start', 0.1)); on('to-less', () => step('end', -0.1)); on('to-more', () => step('end', 0.1))
  on('join', () => { if (twice('join')) return; const n = state.lines.length; studio.join(line().id); if (state.lines.length === n) { stuck = state.lines; stuck.id = line().id; drawLine(); say(words.TOO_LONG) } else say('Joined. You can undo this.') }); on('remove', () => { if (twice('remove')) return; studio.remove(line().id); pressed.set('undo', performance.now()); $('undo').focus({ preventScroll: true }); reveal($('undo-box')); say('Removed. You can undo this.') }); on('undo', () => { if (twice('undo')) return; studio.undo(); say('Undone.') })
  on('cut', () => { if (twice('cut')) return; const n = state.lines.length, t = now.t; studio.cut(t); const made = state.lines.length > n && state.lines.find((l) => Math.abs(l.start - t) < 0.001); if (made) { pick(made.id); say(`Split at ${exact(t)}. You can undo this.`) } else say('Move at least one second away from a mark first.'); put($('now-text'), made ? '' : 'Move at least 1 second away from a mark.') })
  on('way-captions', () => { way = way === 'captions' ? null : 'captions'; drawAround() }); on('way-voice', () => { way = way === 'voice' ? null : 'voice'; drawAround() })
  for (const r of document.getElementsByName('voice')) r.addEventListener('change', () => { if (!state.lines.some((l) => l.take)) { chosen = null; return studio.choose(r.value) } chosen = r.value === state.voice ? null : r.value; drawAround(); drawLine(); if (chosen && state.lines.some((l) => l.placed)) say(`Nothing has changed yet. The next button is: ${$('voice-all').textContent}.`, NOTE, () => chosen === r.value && !state.busy) }); on('voice-all', () => act.voice(undefined, chosen))
  for (const kind of ['film', 'wav', 'vtt', 'srt', 'sheet']) on(`get-${kind}`, () => { if (building) return; if (/vtt|srt/.test(kind) && !state.lines.some((l) => l.approved)) return say(words.NOT_YET, ACT); act.get(kind) })

  let wanted = null
  const follow = (e) => { wanted ??= requestAnimationFrame(() => { wanted = null; act.seek(scrub.last) }); scrub.last = timeAt(e); head.style.transform = `translateX(${(scrub.last / state.seconds) * wide()}px)` }
  scrub.addEventListener('pointerdown', (e) => { if (e.button) return; scrub.setPointerCapture(e.pointerId); scrub.held = true; follow(e) })
  scrub.addEventListener('pointermove', (e) => { if (scrub.held) follow(e) }); for (const over of ['pointerup', 'pointercancel']) scrub.addEventListener(over, () => { scrub.held = false })
  scrub.addEventListener('keydown', (e) => { const to = { ArrowLeft: now.t - 0.5, ArrowDown: now.t - 0.5, ArrowRight: now.t + 0.5, ArrowUp: now.t + 0.5, PageDown: now.t - 5, PageUp: now.t + 5, Home: 0, End: state.seconds }[e.key]; if (to === undefined) return; e.preventDefault(); act.seek(to) })
  new ResizeObserver(() => { paint(); drawSegs(); drawGaps(); time(now.t, now.playing) }).observe($('slide')); forced.addEventListener('change', () => paint(true))

  /* What sticks to the top covers what is under it. The page keeps that much room free when it scrolls to the focus. */
  const strips = [$('alarm'), $('job')], covered = () => { const [a, b] = strips.map((e) => (e.hidden || !sticks(e) ? 0 : e.offsetHeight)); document.documentElement.style.setProperty('--alarm', `${a}px`); document.documentElement.style.setProperty('--over', `${a + b}px`) }
  { const o = new ResizeObserver(covered); for (const e of strips) o.observe(e) }

  let over = 0
  const holds = (e) => e.dataTransfer?.types.includes('Files')
  addEventListener('dragenter', (e) => { if (holds(e) && !document.querySelector('dialog[open]')) { over++; put($('drop-text'), state.busy ? words.DROP.busy : words.DROP.free); show($('drophint'), true) } }); addEventListener('dragleave', (e) => { if (holds(e) && --over <= 0) { over = 0; show($('drophint'), false) } })
  addEventListener('dragover', (e) => { if (holds(e)) e.preventDefault() }); addEventListener('drop', (e) => { if (!holds(e)) return; e.preventDefault(); over = 0; show($('drophint'), false); if (document.querySelector('dialog[open]')) return; // the answer is about the film that is open
    if (state.busy) return say(`${words.DROP.busy}.`, ACT); const f = e.dataTransfer.files[0]; if (f) act.own(f) })

  // ---------- windows ----------
  /** Opens a window and waits. The focus goes back to where it was. */
  function ask(dialog, yes, no, ok = () => true) {
    if (dialog.open || performance.now() - refused < 600) return Promise.resolve(false) // a second press right after Cancel lands on the button that opened the window
    return new Promise((done) => {
      const back = document.activeElement
      const finish = (answer) => { dialog.removeEventListener('close', left); $(yes).onclick = $(no).onclick = null; if (dialog.open) dialog.close(); if (!answer) refused = performance.now(); if (back?.isConnected && back.offsetParent !== null) back.focus({ preventScroll: true }); done(answer) }
      const left = () => { if (!dialog.open) finish(false) } // Esc. The browser tells this late: by then the window may be open again
      $(yes).onclick = () => { if (ok()) finish(true) }; $(no).onclick = () => finish(false); dialog.addEventListener('close', left); dialog.showModal()
    })
  }
  let refused = -1e6
  return {
    video, draw, time, say,
    /** Picks what to show first: the line to look at, with the film resting in the middle of its quiet part. */
    openOn() { const l = line(), q = l?.placed?.quiet[0]; return q ? (q.start + q.end) / 2 : l ? l.start + 0.01 : 0 },
    startOf: () => (line() ? line().start + 0.01 : 0),
    ready() { loading = false; draw(state) },
    notice(kind) {
      const n = words.NOTICE; put($('notice-title'), n.title); $('notice-list').replaceChildren(...[...n[kind], ...n.both].map((t) => make('li', '', t))); put($('notice-words'), kind === 'film' ? n.tick : n.tickExample); $('notice-eula').href = n.eula; $('notice-privacy').href = n.privacy; $('notice-tick').checked = false; put($('notice-miss'), '')
      return ask($('notice'), 'notice-yes', 'notice-no', () => { const yes = $('notice-tick').checked; if (!yes) { put($('notice-miss'), 'Tick the box first. Nothing has been sent.'); $('notice-tick').focus() } return yes })
    },
    leaving: () => ask($('leave'), 'leave-yes', 'leave-no'),
    fail(code) { local = code; if (code === 'no_sound_encoder') noFilm = true; warn(words.problem(code)); drawAround(); present() },
    building(yes) { building = yes; if (yes) local = null; since = Date.now(); if (yes) say('Putting the voice into your video.'); drawAround() },
  }
}
