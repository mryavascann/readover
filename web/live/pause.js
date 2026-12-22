/**
 * Notices when the signer's hands start moving and when they come to rest, from tiny grey frames.
 * No model and no upload: about ten 160×90 frames a second are compared inside the page.
 */

/** Share of pixels (0–100) that changed between two frames. `step` is bytes per pixel: 4 for canvas RGBA. */
export function motion(before, after, step = 4, threshold = 12) {
  let all = 0, changed = 0
  for (let i = 0; i < after.length; i += step) { all++; if (Math.abs(after[i] - before[i]) > threshold) changed++ }
  return (100 * changed) / all
}

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1]

/** Feed it `frame(motionPercent, seconds)`; it answers 'moving', 'still' or null. */
export function pauseDetector({ floor = 0.6, factor = 1.6, quietFor = 0.8, moveFor = 0.3, longest = 28 } = {}) {
  let last = [], calm = [], signing = false, quietSince = null, movingSince = null, startedAt = 0
  return {
    get signing() { return signing },
    frame(value, t) {
      last = [...last, value].slice(-3)
      const m = middle(last) // a single jumpy frame does not count
      // The camera's own noise: the calmest twentieth of the last 40 seconds, capped so a non-stop signer is not taken for noise.
      calm = [...calm, m].slice(-400)
      const noise = [...calm].sort((a, b) => a - b)[Math.floor(calm.length / 20)]
      const limit = Math.max(floor, Math.min(noise, 2.5) * factor)
      if (m > limit) { quietSince = null; movingSince ??= t } else { movingSince = null; quietSince ??= t }
      if (!signing && movingSince !== null && t - movingSince >= moveFor) { signing = true; startedAt = movingSince; return 'moving' }
      if (signing && ((quietSince !== null && t - quietSince >= quietFor) || t - startedAt >= longest)) { signing = false; movingSince = null; return 'still' }
      return null
    },
  }
}
