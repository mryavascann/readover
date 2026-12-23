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
const raw = (env, t) => { const k = t * LEVELS, i = Math.floor(k); return i < 0 || i >= env.length - 1 ? 0 : env[i] + (env[i + 1] - env[i]) * (k - i) }
/** The level at one moment, with a little of what is around it. */
export const level = (env, t, w = 0.07) => (raw(env, t - w) + 2 * raw(env, t - w / 2) + 3 * raw(env, t) + 2 * raw(env, t + w / 2) + raw(env, t + w)) / 9
/** The same as a height for the large lines, from 0 to about 1. */
export const lift = (env, t) => Math.min(1.1, level(env, t, 0.13) ** 0.8)

/** A canvas as sharp as the screen, empty, or nothing while it is not shown. */
export function clean(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h) return null
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]
}
/** The colours of the page, or the visitor's own in high contrast. */
export const colours = (forced) => { const css = getComputedStyle(document.documentElement), of = (name) => css.getPropertyValue(name).trim(); return forced ? { ink: 'CanvasText', hot: 'Highlight', lift: 'transparent' } : { ink: of('--c2'), hot: of('--c3'), lift: of('--lift') } }

const STRANDS = 7, TURN = (2 * Math.PI) / 9
/**
 * The large lines. `rise(x)`: how high at that place, 0 is straight; `hot(x)`: in the second colour there, once it lies flat?
 * @param {{ ink: string, hot: string }} hue
 */
export function strands(g, w, { y, gap, high, most, wave, thick, t = 0, rise, hot, hue }) {
  const paint = g.createLinearGradient(0, 0, w, 0); let was = null
  for (let x = 0; x <= w; x += 4) { const q = Boolean(hot(x)) && rise(x) < 0.1; if (q === was) continue; if (was !== null) paint.addColorStop(x / w, was ? hue.hot : hue.ink); paint.addColorStop(Math.min(1, (x + (was === null ? 0 : 36)) / w), q ? hue.hot : hue.ink); was = q }
  g.strokeStyle = paint; g.lineJoin = 'round'
  const heights = []; for (let x = -3; x <= w + 3; x += 3) heights.push(rise(x))
  for (let i = 0; i < STRANDS; i++) {
    const k = i - (STRANDS - 1) / 2; g.beginPath()
    heights.forEach((a, n) => { const x = n * 3 - 3, s = 0.62 * Math.sin((x / wave) * 6.283 + t * TURN * 4 + i * 0.42) + 0.38 * Math.sin((x / (wave * 0.43)) * 6.283 - t * TURN * 3 + i * 0.75 + 1); g.lineTo(x, y + k * gap * (1 - 0.35 * a) + most * Math.tanh((a * high * s) / most)) })
    g.lineWidth = thick - Math.abs(k) * thick * 0.14; g.stroke()
  }
}
