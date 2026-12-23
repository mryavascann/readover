/** The first screen: one sentence of the recorded example goes round without sound, and the lines behind it show what its voice did. */
import * as words from './words.js'
import { levels, lift, clean, colours, strands } from './ribbon.js'

const $ = (id) => document.getElementById(id), FILM = 'example/pencil.mp4', FROM = 16.1, TO = 25.1, LONG = TO - FROM
const round = (t) => FROM + ((((t - FROM) % LONG) + LONG) % LONG)

export function createCover() {
  const film = $('cover-film'), canvas = $('cover-line'), hold = $('hold'), hush = $('cover-quiet'), slow = matchMedia('(prefers-reduced-motion: reduce)'), forced = matchMedia('(forced-colors: active)'), small = matchMedia('(max-width: 68rem), (max-height: 33rem)')
  let on = false, held = slow.matches, frame = 0, tape = null, env = null, quiet = null, hue = null, inside = true

  function draw() {
    const got = clean(canvas); if (!got) return; const [g, w, h] = got, t = film.currentTime || FROM, phone = small.matches, box = canvas.getBoundingClientRect(), f = film.getBoundingClientRect(); hue ??= colours(forced.matches)
    const speed = phone ? Math.max(350, w * 0.6) : w * 0.34, now = phone ? w : f.left - box.left + f.width * 0.2, at = (x) => round(t + (x - now) / speed), hot = (x) => { const s = at(x); return Boolean(quiet) && s >= quiet.start && s < quiet.end }
    strands(g, w, { y: phone ? h * 0.56 : h * 0.6, gap: phone ? 7 : 13, high: phone ? 58 : 176, most: phone ? 38 : 116, wave: phone ? 92 : 178, thick: phone ? 2.1 : 3, t, rise: (x) => (env ? lift(env, at(x)) : 0), hot, hue })
    const word = hush.getBoundingClientRect(); hush.classList.toggle('on', hot(word.left - box.left + 24) && hot(word.right - box.left - 4)) // the words stand only where the lines are straight
  }
  const loop = () => { if (film.currentTime >= TO || film.currentTime < FROM - 0.2) film.currentTime = FROM; if (inside) draw(); frame = requestAnimationFrame(loop) }
  function run() {
    cancelAnimationFrame(frame); hold.classList.toggle('held', held); hold.setAttribute('aria-label', held ? 'Play the film' : 'Pause the film')
    if (on && !held) { film.play().catch((e) => { if (e.name === 'NotAllowedError') { held = true; run() } }); loop() } else { film.pause(); if (on) draw() }
  }
  /** Where the film stands when it is opened: just before the voice stops, or, when nothing should move, inside the quiet part. */
  const start = () => { film.currentTime = held ? (quiet ? quiet.start + 0.45 : FROM + 4.5) : FROM + 2.6 }
  film.addEventListener('loadedmetadata', () => { start(); run() }); film.addEventListener('seeked', () => { if (on && held) draw() }); film.addEventListener('ended', () => { film.currentTime = FROM; run() })
  hold.addEventListener('click', () => { held = !held; run() }); slow.addEventListener('change', () => { held = slow.matches; run() }); forced.addEventListener('change', () => { hue = null; if (on) draw() })
  new ResizeObserver(() => on && draw()).observe(canvas); new IntersectionObserver(([e]) => { inside = e.isIntersecting }).observe(canvas); document.fonts?.ready.then(() => on && draw())
  return {
    /** Runs only while it is seen. */
    show(yes) { if (yes === on) return; on = yes; if (on && !film.src) { film.muted = true; film.src = FILM } run() },
    /** The recording, once. A live run later does not change what the first screen shows. */
    tape(s) {
      if (tape || !s.recorded || s.source !== 'example') return
      tape = s.recorded; env = levels(s.lines, s.seconds); quiet = s.lines.flatMap((l) => l.placed?.quiet ?? []).filter((q) => q.start >= FROM && q.end <= TO).sort((a, b) => b.end - b.start - a.end + a.start)[0] ?? null
      hush.textContent = quiet ? `Quiet for ${words.seconds(quiet.end - quiet.start)}` : ''; $('cover-label').textContent = words.exampleLabel(tape); if (held && film.readyState) start(); if (on) draw()
    },
  }
}
