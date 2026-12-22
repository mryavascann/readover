/**
 * Finds the signer in the picture from where things move, so a person who is small in the frame
 * can be cropped and enlarged before their signing is read. No person detector, nothing leaves the page.
 */
const WHOLE = { x: 0, y: 0, w: 1, h: 1 }

/** Counts how often each pixel changed. `step` is bytes per pixel in the frames: 1 for grey, 4 for canvas RGBA. */
export function motionMap(pixels, step = 1, threshold = 12) {
  const counts = new Uint32Array(pixels)
  return { counts, add(before, after) { for (let i = 0, p = 0; p < pixels; i += step, p++) if (Math.abs(after[i] - before[i]) > threshold) counts[p]++ } }
}

/** Where the middle `share` of the energy lies along one axis. */
function middle(line, share = 0.95) {
  const all = line.reduce((a, b) => a + b, 0), tail = (all * (1 - share)) / 2
  let from = 0, to = line.length - 1, sum = 0
  while (sum + line[from] < tail) sum += line[from++]
  sum = 0
  while (sum + line[to] < tail) sum += line[to--]
  return [from, to + 1]
}

/** Box around the signer as shares of the picture (0–1). Close to the whole picture means the whole picture. */
export function signerBox(counts, width, height) {
  // Single flickering pixels are noise: only cells that moved clearly more than the average count.
  let sum = 0; for (const c of counts) sum += c
  if (!sum) return WHOLE
  const base = (sum / counts.length) * 0.5, across = Array(width).fill(0), down = Array(height).fill(0)
  for (let y = 0, p = 0; y < height; y++) for (let x = 0; x < width; x++, p++) if (counts[p] > base) { across[x] += counts[p]; down[y] += counts[p] }
  const [x0, x1] = middle(across), [y0, y1] = middle(down)
  let left = x0 / width - 0.07, right = x1 / width + 0.07, top = y0 / height - 0.16, bottom = y1 / height + 0.08
  const grow = (a, b, least) => (b - a >= least ? [a, b] : [(a + b - least) / 2, (a + b + least) / 2]);
  [left, right] = grow(left, right, 0.25); [top, bottom] = grow(top, bottom, 0.6)
  left = Math.max(0, left); top = Math.max(0, top); right = Math.min(1, right); bottom = Math.min(1, bottom)
  if (right - left > 0.85 && bottom - top > 0.85) return WHOLE
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** Size to send: 720 lines when the width allows it, even sides, never wider than 1280. */
export function outputSize(box, width, height, { lines = 720, widest = 1280 } = {}) {
  const w = box.w * width, h = box.h * height, scale = Math.min(lines / h, widest / w), even = (n) => 2 * Math.round((n * scale) / 2)
  return { width: even(w), height: even(h) }
}
