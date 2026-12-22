/**
 * Works out which spoken sentence belongs to which signed one in a recording,
 * so that a sentence nobody voiced, or one that drifted, can be shown.
 */
const ENDS = /(?<!\b(?:[A-Z]|St|Mr|Mrs|Ms|Dr|vs|No|U\.S|U\.K|a\.m|p\.m))[.!?]["'”’]?(?=\s+["'“‘]?[A-Z0-9]|$)/g

/** Speech pieces → sentences with times. A piece without a full stop runs on into the next one unless there is a long silence. */
export function sentences(pieces, { silence = 2.5 } = {}) {
  const out = []; let open = null
  for (const p of pieces) {
    if (!p.text?.trim()) continue
    if (open && p.start - open.end > silence) { out.push(open); open = null }
    const text = p.text.trim(), cuts = [...text.matchAll(ENDS)].map((m) => m.index + m[0].length), last = cuts.at(-1) ?? 0
    const at = (i) => p.start + ((p.end - p.start) * i) / text.length
    let from = 0
    for (const c of last < text.length ? [...cuts, text.length] : cuts) {
      const part = { start: at(from), end: at(c), text: text.slice(from, c).trim() }
      if (part.text) {
        open = open ? { start: open.start, end: part.end, text: `${open.text} ${part.text}` } : part
        if (cuts.includes(c)) { out.push(open); open = null }
      }
      from = c
    }
  }
  return heal(open ? [...out, open] : out)
}

/** Live speech reading sometimes puts a full stop in the middle: "The governor. Was killed." → one sentence. */
const RESUMES = /^(?:Was|Were|Is|Are|Has|Had|Have|Will|Would|Can|Could|Which|Who|Whose|That|And|Or|But|Because|Including|Especially|Such as|When)\b/
function heal(list) {
  const out = []
  for (const s of list) {
    const last = out.at(-1)
    if (last && s.start - last.end < 1.2 && /\d\.$/.test(last.text) && /^\d/.test(s.text)) { // "14." + "7 billion"; put together again when numbers are read
      last.text += ` ${s.text}`; last.end = s.end
    } else if (last && s.start - last.end < 1 && RESUMES.test(s.text) && /\.$/.test(last.text) && !/\?$/.test(s.text)) {
      last.text = `${last.text.slice(0, -1)}, ${s.text[0].toLowerCase()}${s.text.slice(1)}`; last.end = s.end
    } else out.push({ ...s })
  }
  return out
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null }

/**
 * `signs`: [{ start, end, readings: [text] }], `voice`: [{ start, end, text }] in time order.
 * `topic(a, b)` says how much two texts are about the same thing (0–1).
 */
export function align(signs, voice, { topic, strong = 0.5, weak = 0.2, reach = 12, drift = 3 }) {
  const about = voice.map((v) => signs.map((s) => Math.max(0, ...s.readings.filter(Boolean).map((r) => topic(r, v.text)))))
  // The usual delay between hands and voice, from pairs that clearly match and are near each other.
  const sure = voice.flatMap((v, j) => signs.flatMap((s, i) => (about[j][i] >= strong && about[j][i] === Math.max(...about[j]) && Math.abs(v.start - s.start) < 40 ? [{ i, j, gap: v.start - s.start }] : [])))
  const first = sure.filter((p, n) => sure.findIndex((q) => q.i === p.i) === n)
  const lag = median(first.map((p) => p.gap)), shift = lag ?? 2
  const score = (j, i) => {
    const v = voice[j], s = signs[i], a = v.start - shift, b = v.end - shift
    const away = Math.max(0, s.start - b, a - s.end), overlap = Math.max(0, Math.min(b, s.end) - Math.max(a, s.start)) / Math.max(0.5, b - a)
    const t = about[j][i]
    if (t < weak && away > 1.5) return -Infinity
    if (away > reach && t < strong) return -Infinity
    return t * 1.5 + overlap - away * 0.06
  }
  // Best assignment that never goes back in time; leaving a sentence unmatched costs a little.
  const n = signs.length, SKIP = 0.15, best = [Array(n + 1).fill(0)], from = []
  for (let j = 0; j < voice.length; j++) {
    const row = Array(n + 1).fill(-Infinity), back = Array(n + 1).fill(null)
    let top = -Infinity, topAt = 0
    for (let i = 0; i <= n; i++) {
      if (best[j][i] > top) { top = best[j][i]; topAt = i }
      row[i] = best[j][i] - SKIP; back[i] = [i, null] // i = how far along the signs we are
      if (i > 0) { const s = top + score(j, i - 1); if (s > row[i]) { row[i] = s; back[i] = [topAt, i - 1] } }
    }
    best.push(row); from.push(back)
  }
  const match = Array(voice.length).fill(null)
  let i = best.at(-1).indexOf(Math.max(...best.at(-1)))
  for (let j = voice.length - 1; j >= 0; j--) { const [p, m] = from[j][i]; match[j] = m; i = p }
  const drifted = []
  if (lag !== null) signs.forEach((s, k) => {
    const j = match.indexOf(k); if (j < 0 || about[j][k] < strong) return
    const by = voice[j].start - s.start - lag; if (Math.abs(by) >= drift) drifted.push({ sign: k, voice: j, by })
  })
  return {
    voice: voice.map((v, j) => ({ ...v, sign: match[j], topic: match[j] === null ? 0 : about[j][match[j]] })),
    unvoiced: signs.map((_, k) => k).filter((k) => !match.includes(k)),
    extra: voice.map((_, j) => j).filter((j) => match[j] === null), drifted, lag,
  }
}
