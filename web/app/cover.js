/** The first screen: one sentence of the recorded example goes round without sound. The lines behind the film are its voice, and the second row is written as that voice speaks. */
import { sayingIn } from './saying.js'
import { levels, eased, lift, LEVELS, band, colours, everyFrame, look } from './ribbon.js'

/** The sentence, from folded hands to folded hands. The film changes to its next clip at 24.8, so the end lies before that. While the last `OVER` seconds run, the other copy starts again underneath, and one fades into the other. */
const $ = (id) => document.getElementById(id), FILM = 'example/pencil.mp4', FROM = 16.1, TO = 24.7, OVER = 0.36, LONG = TO - FROM - OVER
const round = (t) => FROM + ((((t - FROM) % LONG) + LONG) % LONG)

export function createCover() {
  const films = [$('cover-film'), $('cover-film-2')], hold = $('hold'), lines = band([$('cover-left'), $('cover-right')]), said = $('cover-said'), mine = $('cover-mine'), slow = matchMedia('(prefers-reduced-motion: reduce)'), forced = matchMedia('(forced-colors: active)'), small = matchMedia('(max-width: 68rem), (max-height: 33rem)')
  let on = false, held = slow.matches, stop = null, tape = null, env = null, heard = null, hue = null, inside = true, front = 0, written = '', odd = -9 // `odd`: when the wrong word was last heard

  /** The words of the second row, one element each, so that they can come one after the other. */
  const spans = []; for (const n of [...said.childNodes]) { if (n.nodeType !== 3) { spans.push(n); continue } n.replaceWith(...n.data.split(/(\s+)/).filter(Boolean).map((t) => { if (!t.trim()) return t; const w = document.createElement('i'); w.textContent = t; spans.push(w); return w })) }
  /** The row never empties: what is still to be said stands there quietly. */
  function write(t) {
    const rest = held || !heard, now = rest ? { on: -1, past: spans.length } : heard(t); if (!rest && spans[now.on]?.matches('mark')) odd = t
    const hit = !rest && t >= odd && t - odd < 1, silent = !rest && now.past > 0 && now.on < 0 && t >= heard.end && t < heard.signed, key = `${now.on} ${now.past} ${hit} ${silent}`; if (key === written) return; written = key
    spans.forEach((w, i) => { w.classList.toggle('later', i >= now.past && i !== now.on); w.classList.toggle('saying', i === now.on) })
    for (const e of [mine, spans.find((w) => w.matches('mark'))]) e.classList.toggle('hit', hit) // the approved word and the one that came instead, together
    $('cover').classList.toggle('silent', silent) // the voice has stopped, and the signing goes on: not a moment longer than it does
  }

  function draw(t = films[front].currentTime || FROM) {
    hue ??= colours(forced.matches); const phone = small.matches, w = lines.wide, h = lines.high; if (!h) return
    const speed = phone ? Math.max(350, w * 0.6) : w * 0.34, now = phone ? w : lines.first + w * 0.05
    lines.draw({ ...look(h, phone), phase: (t - FROM) / LONG, colour: hue.voice, rise: (x) => (env ? lift(env, round(t + (x - now) / speed) - FROM + LONG) : 0) }); write(round(t))
  }
  const place = () => { lines.measure(); if (on) draw() }
  const begin = (film, t = FROM) => { film.currentTime = t }
  /** Gives the turn to the other copy. It stands ready at the first picture, so nothing has to be searched for while the visitor looks. The second copy lies over the first one for good: only how much of it is seen changes, a little with every picture. */
  let last = null // ends a turn that is still going on
  const seen = (k) => { films[1].style.opacity = String(k) }
  function turn() { last?.(); const old = films[front]; front = 1 - front; films[front].play().catch(() => {}); last = () => { last = null; seen(front); old.pause(); begin(old) }; follow() }
  function follow() { stop?.(); stop = on && !held ? everyFrame(films[front], (t) => { if (t >= TO - OVER) return turn(); if (last) { const k = Math.max(0, (t - FROM) / OVER); if (k >= 1) last(); else seen((front ? k : 1 - k).toFixed(2)) } if (inside) draw(t) }) : null }
  function run() {
    hold.classList.toggle('held', held); hold.setAttribute('aria-label', held ? 'Play the film' : 'Pause the film'); written = ''; last?.(); const film = films[front]; follow()
    if (on && !held) film.play().catch((e) => { if (e.name === 'NotAllowedError') { held = true; run() } }); else { for (const f of films) f.pause(); if (on) draw() }
  }
  films.forEach((film, i) => { film.addEventListener('loadedmetadata', () => { begin(film, i === front && held ? FROM + 1.4 : FROM); if (i === front) run() }); film.addEventListener('seeked', () => { if (on && held && i === front) draw() }); film.addEventListener('ended', () => { if (i === front) turn() }) })
  hold.addEventListener('click', () => { held = !held; run() }); slow.addEventListener('change', () => { held = slow.matches; run() }); forced.addEventListener('change', () => { hue = null; if (on) draw() })
  const sizes = new ResizeObserver(place); for (const id of ['cover-left', 'cover-right', 'cover']) sizes.observe($(id)); new IntersectionObserver(([e]) => { inside = e.isIntersecting }).observe($('cover-left'))
  return {
    /** Runs only while it is seen. The second copy is fetched once the first one can play. */
    show(yes) { if (yes === on) return; on = yes; if (on && !films[0].src) { films[0].src = FILM; films[0].addEventListener('canplaythrough', () => { films[1].src = FILM }, { once: true }) } if (on) lines.measure(); run() },
    /** The recording, once. A live run later does not change what the first screen shows. */
    tape(s) {
      if (tape || !s.recorded || s.film?.src !== FILM) return
      tape = s.recorded; const one = levels(s.lines, s.seconds).slice(Math.round(FROM * LEVELS), Math.round((FROM + LONG) * LEVELS)); env = eased(Float32Array.from([...one, ...one, ...one])) // three times the same, so that the middle one has its neighbours
      const l = s.lines.find((k) => k.start <= FROM && k.end >= TO), text = l?.take.result.said
      if (l) { const last = l.placed.voice.end, signed = (l.placed.quiet.at(-1)?.end ?? last) - 0.25; // in the last quarter second the hands are only coming to rest
        heard = Object.assign((t) => sayingIn(l, text, t) ?? { on: -1, past: spans.length }, { end: last, signed }) }
      written = ''; if (on) draw()
    },
  }
}
