/** The voice as a few lines: how loud it is at every moment of the film, and how that is drawn. Where nothing is said the lines are straight. */

/** Loudest sample in every hundredth of a second. */
const known = new WeakMap()
export function peaks(buffer) {
  if (!known.has(buffer)) { const d = buffer.getChannelData(0), step = Math.floor(buffer.sampleRate / 100), out = new Float32Array(Math.ceil(d.length / step)); for (let i = 0; i < d.length; i++) { const k = (i / step) | 0, v = Math.abs(d[i]); if (v > out[k]) out[k] = v } known.set(buffer, out) }
  return known.get(buffer)
}

export const LEVELS = 50 // values for one second of film
/** How loud the voice is through the whole film, where the page laid it. 0 is silence, 1 is a loud word of that sentence. */
export function levels(lines, seconds) {
  const out = new Float32Array(Math.ceil((seconds || 0) * LEVELS) + 1)
  for (const l of lines) {
    if (!l.placed?.voice) continue
    const p = peaks(l.take.buffer), loud = Float32Array.from(p).sort()[Math.floor(p.length * 0.95)] || 1
    for (const part of l.placed.voice.parts) for (let k = Math.ceil(part.at * LEVELS); k < Math.min(out.length, (part.at + part.to - part.from) * LEVELS); k++) { const a = Math.floor((part.from + k / LEVELS - part.at) * 100); out[k] = Math.min(1.3, ((p[a] ?? 0) + (p[a + 1] ?? p[a] ?? 0)) / 2 / loud) }
  }
  return out
}
/** The voice on its way from where it was laid to where it lies now, for the same sound cut in other places. `k`: 0 at the start, 1 when it is there. A voice that is another one does not travel. */
export function between(before, now, k) {
  const at = (parts, t) => { const p = parts.find((x) => t < x.to) ?? parts.at(-1); return p.at + t - p.from }, whole = (parts) => parts.flatMap((p) => [p.from, p.to])
  return now.map((l) => {
    const old = before.find((b) => b.id === l.id), was = l.take && old?.take === l.take && old.placed?.voice?.parts, is = l.placed?.voice?.parts; if (!was || !is || k >= 1) return l
    const cuts = [...new Set([...whole(was), ...whole(is)])].sort((a, b) => a - b), parts = cuts.slice(1).map((to, i) => { const from = cuts[i], mid = (from + to) / 2, a = at(was, mid), b = at(is, mid); return { at: a + (b - a) * k - (to - from) / 2, from, to } })
    return { ...l, placed: { ...l.placed, voice: { ...l.placed.voice, parts } } }
  })
}
/** The same without its edges: a word starts and stops at once, but a line that is pulled up at once has a corner in it. Reaches 0.16 seconds into the silence on both sides. */
export function eased(env, by = 4, times = 2) {
  let out = env
  for (let n = 0; n < times; n++) { const from = out; out = new Float32Array(from.length); let sum = 0; for (let i = -by; i < from.length; i++) { sum += (from[i + by] ?? 0) - (from[i - by - 1] ?? 0); if (i >= 0) out[i] = Math.max(0, sum / (2 * by + 1)) } }
  return out
}
const raw = (env, t) => { const k = t * LEVELS, i = Math.floor(k); return i < 0 || i >= env.length - 1 ? 0 : env[i] + (env[i + 1] - env[i]) * (k - i) }
/** The level at one moment, with a little of what is around it. */
export const level = (env, t, w = 0.07) => (raw(env, t - w) + 2 * raw(env, t - w / 2) + 3 * raw(env, t) + 2 * raw(env, t + w / 2) + raw(env, t + w)) / 9
/** The same as a height for the large lines, from 0 to about 1. */
export const lift = (env, t) => Math.min(1.1, level(env, t, 0.13) ** 0.8)

/** A canvas as sharp as the screen, empty, or nothing while it is not shown. For pictures that stand still: it reads the layout. */
export function clean(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h) return null
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]
}
/** The colours of the page, or the visitor's own in high contrast. `voice` is only ever the voice. */
export const colours = (forced) => { const css = getComputedStyle(document.documentElement), of = (name) => css.getPropertyValue(name).trim(); return forced ? { ink: 'CanvasText', voice: 'Highlight', lift: 'transparent' } : { ink: of('--c2'), voice: of('--c3'), lift: of('--lift') } }

/** The measures of the large lines in a band of this height. */
export function look(h, small) { const gap = small ? 5.5 : Math.min(12, h / 11); return { y: h / 2, gap, high: (h / 2 - 4) * 1.5, most: h / 2 - 2 - gap * 2.1, wave: small ? 92 : 178, thick: small ? 2 : 3 } } // `most`: what is left beside the seven lines themselves, so that no crest is cut off

const STRANDS = 7, STEP = 4, FULL = 2 * Math.PI
/**
 * The large lines from `from` to `to`, one colour. `rise(x)`: how high at that place, 0 is straight. `phase`: how far they have swung, in whole turns, so that 1 looks like 0.
 */
export function strands(g, from, to, { y, gap, high, most, wave, thick, phase = 0, rise, colour }) {
  const n = Math.ceil((to - from) / STEP) + 3, a = new Float32Array(n), sin1 = new Float32Array(n), cos1 = new Float32Array(n), sin2 = new Float32Array(n), cos2 = new Float32Array(n)
  for (let k = 0; k < n; k++) { const x = from + (k - 1) * STEP; a[k] = rise(x); if (!a[k]) continue; const u = (x / wave) * FULL + phase * FULL * 4, v = (x / (wave * 0.43)) * FULL - phase * FULL * 3; sin1[k] = Math.sin(u); cos1[k] = Math.cos(u); sin2[k] = Math.sin(v); cos2[k] = Math.cos(v) }
  g.strokeStyle = colour; g.lineJoin = 'round'
  for (let i = 0; i < STRANDS; i++) {
    const k = i - (STRANDS - 1) / 2, s1 = Math.sin(i * 0.42), c1 = Math.cos(i * 0.42), s2 = Math.sin(i * 0.75 + 1), c2 = Math.cos(i * 0.75 + 1); g.beginPath()
    for (let j = 0; j < n; j++) {
      if (!a[j] && j && j < n - 1 && !a[j - 1] && !a[j + 1]) continue // a straight stretch needs only its two ends
      const s = 0.62 * (sin1[j] * c1 + cos1[j] * s1) + 0.38 * (sin2[j] * c2 + cos2[j] * s2); g.lineTo(from + (j - 1) * STEP, y + k * gap * (1 - 0.35 * a[j]) + most * Math.tanh((a[j] * high * s) / most))
    }
    g.lineWidth = thick - Math.abs(k) * thick * 0.14; g.stroke()
  }
}
/**
 * The canvases on both sides of a film, as one band. What the film covers is not drawn. The layout is read by `measure` alone, never while the film runs.
 */
export function band(canvases) {
  let parts = []
  return {
    get wide() { return parts.at(-1) ? parts.at(-1).x + parts.at(-1).w : 0 }, get high() { return parts[0]?.h ?? 0 }, get first() { return parts[0]?.w ?? 0 },
    measure() {
      const d = Math.min(2, devicePixelRatio || 1)
      parts = canvases.map((c) => { const b = c.getBoundingClientRect(); return { c, x: b.left, w: b.width, h: b.height } }).filter((p) => p.w && p.h)
      for (const p of parts) { const w = Math.round(p.w * d), h = Math.round(p.h * d); if (p.c.width !== w || p.c.height !== h) { p.c.width = w; p.c.height = h } p.d = d; p.g = p.c.getContext('2d') }
      return parts.length > 0
    },
    draw(o) { for (const { g, x, w, h, d } of parts) { g.setTransform(d, 0, 0, d, -x * d, 0); g.clearRect(x, 0, w, h); if (o) strands(g, x, x + w, o) } },
  }
}
/** Calls `f` once for every picture of a film that is really shown, with its time. Returns a way to stop. */
export function everyFrame(video, f) {
  let id = 0, off = false; const shown = 'requestVideoFrameCallback' in video, next = () => { id = shown ? video.requestVideoFrameCallback((_, m) => step(m.mediaTime)) : requestAnimationFrame(() => step(video.currentTime)) }, step = (t) => { if (off) return; next(); f(t) }
  next(); return () => { off = true; if (shown) video.cancelVideoFrameCallback(id); else cancelAnimationFrame(id) }
}
