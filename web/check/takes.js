/**
 * A take is one voicing of one approved line, together with what two separate speech-to-text checks wrote down from it.
 * `speak` and `listen` are passed in, so this file knows nothing about the network or the page.
 */
import { compare, verdict, changes, ofOne, onlyOne } from './heard.js'
import { waysToSay } from './ways.js'

const judge = (take) => { const result = compare(take.approved, [take.recorded, take.live].filter((t) => t != null)); return Object.assign(take, { result, verdict: verdict(result) }) }
async function take(approved, say, voice, speak) {
  const { bytes, buffer, heard } = await speak(say, voice)
  return judge({ approved, say, voice, bytes, buffer, recorded: heard, live: null })
}
/** A few at a time: quick enough to watch, gentle enough for the service. */
async function pool(items, size, work) { const out = []; let next = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i], i) } })); return out }

/** Second check for a list of takes, in one live session. @returns {Promise<string|null>} why it could not run, or null */
async function second(takes, listen, onTake) {
  if (!takes.length) return null
  try { const heard = await listen(takes.map((t) => t.buffer)); takes.forEach((t, i) => { t.live = heard[i]; judge(t); onTake(t) }); return null } catch (e) { return e.code ?? 'network' }
}

/** @returns {Promise<{takes:object[], trouble:string|null}>} `trouble`: why the second check did not run */
export async function voiceLines(lines, voice, { speak, listen, onTake = () => {} }) {
  const takes = await pool(lines, 3, async (text, i) => { const t = await take(text, text, voice, speak).catch((e) => ({ approved: text, voice, failed: e.code ?? 'network' })); onTake(i, t); return t })
  return { takes, trouble: await second(takes.filter((t) => !t.failed), listen, (t) => onTake(takes.indexOf(t), t)) }
}

/** The take to offer: one that both checks heard as approved, or else one where neither check wrote a different word, only another ending or spelling. */
export const bestOf = (tried, old) => tried.find((t) => t.verdict === 'none') ?? (old.verdict === 'small' ? null : tried.find((t) => t.verdict === 'small' && t.result.small.every((d) => d.form))) ?? null
/** New takes of the same line in the same voice. `failed`: why a voice could not be made; `trouble`: why the second check did not run. */
export async function tryAgain(old, { speak, listen, onTry = () => {} }) {
  const tried = []; let failed = null
  for (const say of [old.approved, ...waysToSay(old.approved, old.result.different)]) { const t = await take(old.approved, say, old.voice, speak).catch((e) => { failed ??= e.code ?? 'network'; return null }); if (t) { tried.push(t); onTry(t) } }
  // One check often loses the end of a word that was said, so such a take is still worth a second check.
  const trouble = await second(tried.filter((t) => t.result.checks && t.result.different.every((d) => d.cut)), listen, onTry)
  return { best: bestOf(tried, old), tried, trouble, failed }
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const SAYS = { none: 'No difference found.', small: 'Small differences only.', 'two-ways': 'The two checks disagree.', different: 'Different words.', 'one-check': 'Only one check ran.', unchecked: 'Not checked.' }
const wrote = (t) => (t == null ? 'did not run' : t.trim() || 'wrote nothing')
/** One difference in words. `by`: how many checks wrote it so. */
const told = ({ text, instead }, by, quiet) => { const who = by < 2 ? 'One check' : 'Both checks'; return !text ? `${who} added "${instead}".` : !instead ? `${by < 2 ? 'One check did not write' : 'Neither check wrote'} "${text}".` : quiet ? `${who} wrote "${instead}" for "${text}".` : `"${text}" was heard as "${instead}".` }
/** A plain text record of the whole check, to keep or send along with the video. */
export function report(lines, { title, when }) {
  const out = [`Voice check for ${title}, ${when}`, 'Each line shows the English that was approved and what two separate speech-to-text checks wrote down from the voice.', 'The checks cover words and timing. They cannot judge tone, and both can miss the same mistake.', '']
  const voice = lines.find((l) => l.take?.voice)?.take.voice; if (voice) out.splice(1, 0, `Voice: synthetic, ${voice.replace('default-', '')}.`)
  for (const [i, l] of lines.entries()) {
    out.push(`${i + 1}. ${clock(l.start)} to ${clock(l.end)}`)
    if (l.approved === false) { out.push(l.text ? '   Not approved, so no caption and no voice.' : '   No English here, so no caption and no voice.', ''); continue }
    out.push(`   Approved: ${l.text}`)
    if (!l.take || l.take.failed) out.push('   No voice.')
    else {
      const t = l.take; out.push(`   Check 1: ${wrote(t.recorded)}`, `   Check 2: ${wrote(t.live)}`, `   ${SAYS[t.verdict]}${[...changes(t.result, l.text).map((d) => told(d, t.result.checks)), ...onlyOne(ofOne({ split: [], ...t.result }, l.text), (w) => `"${w}"`), ...t.result.small.filter((d) => d.check == null).map((d) => told(d, d.by, true))].map((x) => ` ${x}`).join('')}`)
      if (l.kept) out.push('   This voice was kept by choice.')
      if (t.say !== t.approved) out.push(`   Handed to the voice as: ${t.say}`)
      for (const q of l.quiet ?? []) out.push(`   Quiet for ${(q.end - q.start).toFixed(1)} seconds while signing went on, from ${clock(q.start)}.`)
    }
    out.push('')
  }
  return out.join('\n')
}
