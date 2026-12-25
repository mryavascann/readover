/** The words of a voice with the moment each one is heard: from the recording where it has them, and worked out from the sound itself for a voice that was just made. */
import { whenSaid, regroup, sayingAt } from '../check/when.js'
import { pausesIn } from '../check/timing.js'

const SILENCE = 0.18, known = new WeakMap() // shorter than this it is the closed lips of a p or a t, not a silence between words
function timed(take, text) {
  if (!known.has(take)) known.set(take, { texts: new Map(), pauses: null }); const mine = known.get(take), samples = () => take.buffer.getChannelData(0), rate = take.buffer.sampleRate; mine.pauses ??= pausesIn(samples(), rate, { shortest: SILENCE })
  if (!mine.texts.has(text)) { let times = null; for (const k of ['recorded', 'live']) if (take[k] && take.times?.[k]) times ??= regroup(take[k], take.times[k], text); mine.texts.set(text, times ?? whenSaid(text, samples(), rate)) }
  return { times: mine.texts.get(text), pauses: mine.pauses }
}
/** Every word this voice said, as far as the checks wrote it down, with its place in the sound. The reading with the most words has the finest places, and it need not be the one that is shown: "eight zero two" is one word in "802". */
export function wordsOf(take) { const own = ['recorded', 'live'].filter((k) => take[k] && take.times?.[k]).map((k) => take[k].trim()).sort((a, b) => b.split(/\s+/).length - a.split(/\s+/).length), text = own[0] || (take.result?.said || take.approved || '').trim(), { times } = timed(take, text); return text.split(/\s+/).slice(0, times.length).map((w, i) => ({ text: w, ...times[i] })) }
/** The times of the words, with none of them torn by a pause that was made longer: the sound is cut in the weak moment between two words, and a word whose time reaches a little over that place belongs to the side where most of it is. */
function apart(times, parts) {
  const out = times.map((w) => ({ ...w })); for (const { from: cut } of parts.slice(1)) { const i = out.findIndex((w) => w.start < cut && w.end > cut); if (i < 0) continue; const w = out[i], late = cut - w.start < w.end - cut, by = out[late ? i - 1 : i + 1], edge = late ? w.start : w.end; if (by && Math.abs((late ? by.end : by.start) - edge) < 0.02) by[late ? 'end' : 'start'] = cut; w[late ? 'start' : 'end'] = cut }
  return out
}
/**
 * What is heard of `text`, the row that a check wrote for this line, at one moment of the film.
 * @returns {{on:number,past:number}|null} `on`: the number of the word that is heard now, or -1 in a silence; `past`: how many were said before; null when the line has no voice or its words have no times
 */
export function sayingIn(line, text, t) {
  const parts = line?.placed?.voice?.parts, take = line?.take; if (!parts?.length || !take?.buffer || !text?.trim()) return null
  const { times, pauses } = timed(take, text); return times.length ? sayingAt(t, { parts, times: apart(times, parts), pauses }) : null
}
