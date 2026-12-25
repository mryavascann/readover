/** Where a voice can take a longer breath without a word being cut: in its own silences, and in the weak moments between two words where one phrase ends and the next begins. */
import { pausesIn } from './timing.js'

const LEANS = new Set('a an the to of in on at by for from with as and or but nor so than that which who whose what how why where if when while my your his her its our their this these those is are was were be been am will would can could may might must shall should has have had do does did not no very more most i you he she it we they mr mrs ms dr st zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion point dot oh'.split(' ')) // a breath after one of these sounds like a stumble
const OPENS = new Set('and or but so because when while if that than which who what how why where never then as with without for from after before until into on in at by to'.split(' '))
const LONGEST = 1.5, APART = 0.8, round = (x) => Math.round(x * 1000) / 1000, bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), ends = (w) => /[.,;:!?]["”’)]*$/.test(w)

/**
 * @param {{text:string,start:number,end:number}[]} words what is said, with its times in this sound
 * @returns {{at:number,worth:number}[]} moments in the sound, in order; `worth`: how natural a breath is there
 */
export function breathsIn(samples, rate, words) {
  if (words.length < 2) return []
  const size = Math.floor(rate * 0.01), level = []; for (let i = 0; i + size <= samples.length; i += size) { let sum = 0; for (let k = i; k < i + size; k++) sum += samples[k] ** 2; level.push(Math.sqrt(sum / size)) }
  const soft = level.map((v, i) => (v + (level[i - 1] ?? v) + (level[i + 1] ?? v)) / 3), loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.95)] || 1, silences = pausesIn(samples, rate), out = []
  for (let i = 1; i < words.length; i++) {
    const a = words[i - 1], b = words[i], mark = ends(a.text), from = Math.max(a.start + 0.05, a.end - 0.09), to = Math.min(b.end - 0.05, b.start + 0.09)
    const own = silences.filter((p) => p.end > from && p.start < Math.max(to, from + 0.01)).sort((p, q) => q.end - q.start - (p.end - p.start))[0], wide = own ? own.end - own.start : 0
    const opens = OPENS.has(bare(b.text)); if (!mark && wide < 0.2 && (LEANS.has(bare(a.text)) || /^\d/.test(a.text) || !opens)) continue // where nothing begins, a breath would only sound like a halt
    let at = own ? (own.start + own.end) / 2 : null
    if (at === null) { let best = -1; for (let k = Math.ceil(from * 100); k <= Math.floor(to * 100) && k < soft.length; k++) if (best < 0 || soft[k] < soft[best]) best = k; if (best < 0 || soft[best] > loud * 0.14) continue; at = (best + 0.5) / 100 }
    out.push({ at: round(at), worth: round((mark ? 3 : 0) + (opens ? 1.5 : 0) + Math.min(3, wide * 10)) })
  }
  return out
}
/** The breaths to make longer, so that a voice of `to - from` seconds fills `room`: no more of them than it takes, the most natural ones, and never so close together that words stand alone. */
export function chosen(breaths, { from, to }, room) {
  const spare = room - (to - from); if (spare <= 0.3) return []
  const most = Math.ceil(spare / (LONGEST * 0.8)), out = []
  for (const b of [...breaths].sort((p, q) => q.worth - p.worth || p.at - q.at)) if (out.length < most && b.at - from >= APART / 2 && to - b.at >= APART / 2 && out.every((o) => Math.abs(o.at - b.at) >= APART)) out.push(b)
  return out.sort((p, q) => p.at - q.at)
}
