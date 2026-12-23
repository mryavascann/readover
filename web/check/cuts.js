/**
 * Finds the stretches of a recording where someone is signing, from how much each small grey frame changed.
 * Works on the whole recording at once, so it knows the camera's noise before it decides anything.
 */
const middle3 = (list, i) => [list[Math.max(0, i - 1)], list[i], list[Math.min(list.length - 1, i + 1)]].sort((a, b) => a - b)[1]

/**
 * `values`: motion percent per frame (see `motion`). Returns [{ start, end }] in seconds.
 * `calm`: a stretch only starts and ends where at least this share of its usual motion is seen, so folded hands that still sway a little are not signing.
 */
export function signingSpans(values, hz, { floor = 0.6, factor = 1.6, rest = 0.6, shortest = 0.8, longest = 24, edge = 0.3, calm = 0 } = {}) {
  if (!values.length) return []
  const m = values.map((_, i) => middle3(values, i)), total = values.length / hz
  const noise = [...m].sort((a, b) => a - b)[Math.floor(m.length / 20)], limit = Math.max(floor, Math.min(noise, 2.5) * factor)
  const runs = []
  for (let i = 0; i < m.length; i++) {
    if (m[i] <= limit) continue
    const last = runs.at(-1)
    if (last && (i - last.to) / hz < rest) last.to = i + 1; else runs.push({ from: i, to: i + 1 })
  }
  if (calm) for (const r of runs) { const usual = m.slice(r.from, r.to).sort((a, b) => a - b)[Math.floor((r.to - r.from) / 2)] * calm; while (r.from < r.to && m[r.from] < usual) r.from++; while (r.to > r.from && m[r.to - 1] < usual) r.to-- }
  const pieces = runs.filter((r) => (r.to - r.from) / hz >= shortest).flatMap((r) => split(r))
  return pieces.map((r, i) => {
    const before = i ? pieces[i - 1].to : 0, after = i < pieces.length - 1 ? pieces[i + 1].from : m.length
    return { start: Math.max(0, (before + r.from) / 2 / hz, r.from / hz - edge), end: Math.min(total, (r.to + after) / 2 / hz, r.to / hz + edge), ...(r.joined ? { joined: true } : {}) }
  }).map((s, i) => (i || pieces[0].from / hz > edge ? s : { ...s, start: 0 })).map((s, i, all) => (i === all.length - 1 && total - pieces[i].to / hz <= edge ? { ...s, end: total } : s))

  /** Too long to read in one go: cut where the hands are calmest, away from both ends. */
  function split(r) {
    if ((r.to - r.from) / hz <= longest) return [r] // `joined` marks a piece that continues the one before it
    const w = Math.round(0.4 * hz), near = r.from + Math.round(longest * 0.35 * hz), far = Math.min(r.from + Math.round(longest * hz), r.to - Math.round(shortest * hz))
    let best = far, low = Infinity
    for (let i = near; i <= far; i++) { let sum = 0; for (let k = -w; k <= w; k++) sum += m[Math.min(m.length - 1, i + k)]; if (sum < low) { low = sum; best = i } }
    return [{ ...r, to: best }, ...split({ from: best, to: r.to, joined: true })]
  }
}

/** Share of pixels (0–100) that changed between two frames. `step` is bytes per pixel: 4 for canvas RGBA. */
export function motion(before, after, step = 4, threshold = 12) {
  let all = 0, changed = 0
  for (let i = 0; i < after.length; i += step) { all++; if (Math.abs(after[i] - before[i]) > threshold) changed++ }
  return (100 * changed) / all
}
