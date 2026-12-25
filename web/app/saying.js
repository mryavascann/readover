/** The words of a voice with the moment each one is heard: from the recording where it has them, and worked out from the sound itself for a voice that was just made. */
import { whenSaid, regroup, sayingAt } from '../check/when.js'
import { pausesIn } from '../check/timing.js'

const SILENCE = 0.18, known = new WeakMap() // shorter than this it is the closed lips of a p or a t, not a silence between words
function timed(take, text) {
  if (!known.has(take)) known.set(take, { texts: new Map(), pauses: null }); const mine = known.get(take), samples = () => take.buffer.getChannelData(0), rate = take.buffer.sampleRate; mine.pauses ??= pausesIn(samples(), rate, { shortest: SILENCE })
  if (!mine.texts.has(text)) { let times = null; for (const k of ['recorded', 'live']) if (take[k] && take.times?.[k]) times ??= regroup(take[k], take.times[k], text); mine.texts.set(text, times ?? whenSaid(text, samples(), rate)) }
  return { times: mine.texts.get(text), pauses: mine.pauses }
}
/** Every word this voice said, as far as the checks wrote it down, with its place in the sound. */
export function wordsOf(take) { const text = (take.result?.said || take.approved || '').trim(), { times } = timed(take, text); return text.split(/\s+/).slice(0, times.length).map((w, i) => ({ text: w, ...times[i] })) }
/**
 * What is heard of `text`, the row that a check wrote for this line, at one moment of the film.
 * @returns {{on:number,past:number}|null} `on`: the number of the word that is heard now, or -1 in a silence; `past`: how many were said before; null when the line has no voice or its words have no times
 */
export function sayingIn(line, text, t) {
  const parts = line?.placed?.voice?.parts, take = line?.take; if (!parts?.length || !take?.buffer || !text?.trim()) return null
  const { times, pauses } = timed(take, text); return times.length ? sayingAt(t, { parts, times, pauses }) : null
}
/** The moment in the film at which word number `i` of `text` begins, also after the pauses were made longer. */
export function startOf(line, text, i) {
  const parts = line?.placed?.voice?.parts, take = line?.take; if (!parts?.length || !take?.buffer) return null
  const at = timed(take, text).times[i]?.start; if (at === undefined) return null; const p = parts.find((x) => at < x.to) ?? parts.at(-1); return p.at + Math.max(0, at - p.from)
}
