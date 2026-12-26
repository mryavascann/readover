/** The words of a voice with the moment each one is heard: from the recording where it has them, and worked out from the sound itself for a voice that was just made. */
import { whenSaid, regroup, sayingAt } from '../check/when.js'
import { pausesIn } from '../check/timing.js'

const SILENCE = 0.18, known = new WeakMap() // shorter than this it is the closed lips of a p or a t, not a silence between words
function timed(take, text) {
  if (!known.has(take)) known.set(take, { texts: new Map(), pauses: null }); const mine = known.get(take), samples = () => take.buffer.getChannelData(0), rate = take.buffer.sampleRate; mine.pauses ??= pausesIn(samples(), rate, { shortest: SILENCE })
  if (!mine.texts.has(text)) { let times = null; for (const k of ['recorded', 'live']) if (take[k] && take.times?.[k]) times ??= regroup(take[k], take.times[k], text); mine.texts.set(text, times ?? whenSaid(text, samples(), rate)) }
  return { times: mine.texts.get(text), pauses: mine.pauses }
}
/**
 * What is heard of `text`, the row that a check wrote for this line, at one moment of the film.
 * @returns {{on:number,past:number}|null} `on`: the number of the word that is heard now, or -1 in a silence; `past`: how many were said before; null when the line has no voice or its words have no times
 */
export function sayingIn(line, text, t) {
  const voice = line?.placed?.voice, take = line?.take; if (!voice || !take?.buffer || !text?.trim()) return null
  const { times, pauses } = timed(take, text), move = (all) => (voice.at ? all.map((s) => ({ start: voice.at(s.start), end: voice.at(s.end) })) : all) // a slower voice says every word at its own new place
  return times.length ? sayingAt(t, { voice, times: move(times), pauses: move(pauses) }) : null
}
