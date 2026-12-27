/**
 * Where someone who reads a sentence aloud would rest for a moment: at the end of a phrase, and nowhere else. A verb is never parted from who does it, nor from what it needs.
 * The voice makes the rest itself, at three dots in the text it is handed. No silence is ever put into a sound, and the approved English never changes.
 */
export const REST = 0.6 // seconds: a rest inside a sentence that is longer than this sounds as if the voice had stopped

const set = (words) => new Set(words.split(' '))
/** Words that open a new phrase, with how much has to stand before and behind them. A shorter piece is said in one breath. */
const OPENS = [
  [4, 3, ['when', 'while', 'because', 'although', 'though', 'unless', 'until', 'before', 'after', 'since', 'whereas', 'if', 'even though', 'even if', 'even when', 'so that', 'provided that', 'provided', 'as soon as', 'as long as', 'in order to', 'rather than', 'instead of', 'such as', 'as well as', 'without', 'during', 'despite', 'including']],
  [4, 4, ['and', 'or', 'but']], [5, 4, ['with']],
].flatMap(([before, behind, all]) => all.map((words) => ({ before, behind, words: words.split(' ') }))).sort((a, b) => b.words.length - a.words.length)
/** After one of these the next word still belongs to it: "not when", "soon after", "the moment when", "look after", "at a while". */
const HOLDS = set('a an the not only just even right soon long shortly ever never and or but is are was were be been day days week weeks month months year years night morning hour hours minute minutes moment time times point look looks looked looking take takes took named')
/** "knew when", "asked if": what comes then is what was known or asked. Once another question word took that place, a new phrase can begin. */
const ASKS = /^(?:know|knows|knew|known|ask|asks|asked|wonder|wonders|wondered|remember|remembers|remembered|forget|forgets|forgot|tell|tells|told|see|sees|saw|decide|decides|decided|learn|learns|learned|understand|understands|understood|explain|explains|explained|show|shows|showed|say|says|said|guess|find|finds|found|check|checks|checked|sure|clear|matter|matters)$/, TOOK = set('what who whom whose which how why whether that when where if')
/** "filled with", "work with", "along with". */
const WITH = /(?:ed|ing)$|^(?:work|works|deal|deals|dealt|agree|agrees|meet|meets|met|come|comes|came|go|goes|went|live|lives|start|starts|begin|begins|began|end|ends|help|helps|speak|speaks|spoke|talk|talks|play|plays|compare|together|along|up|away|down|do|does|did|happy|angry|familiar|wrong|is|are|was|were|be|been)$/
const PAIRS = set('go come try stop wait stay run sit') // "go and see"
/** After "and" a new phrase begins with one of these, or with a number. "Black and white" and "Crete and Santorini" are said in one breath. */
const NEW = /ed$|^\d|^(?:i|you|he|she|it|we|they|this|that|these|those|there|then|the|a|an|my|your|his|her|its|our|their|is|are|was|were|has|have|had|can|could|will|would|should|may|might|must|do|does|did)$/

const plain = (w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
/** How long a word takes to say, in words: "802.11n" is said as six. */
const size = (w) => (/\d/.test(w) ? w.match(/[\p{L}\p{N}]/gu).length : /[\p{L}\p{N}]/u.test(w) ? 1 : 0)

/** @param {string} say what is handed to the voice · @returns {string} the same words, with three dots where a phrase ends */
export function withRests(say) {
  const words = say.trim().split(/\s+/), keys = words.map(plain), out = [words[0]]; let since = size(words[0]), from = 0, listed = false // what was said since the last mark, and the word it began with; `listed`: that mark was a comma that became a rest
  /** How much comes until the next mark. `list`: or until "and", because the parts of a short list belong together. */
  const behind = (i, list = false) => { let n = 0; for (let k = i; k < words.length; k++) { if (list && k > i && ['and', 'or'].includes(keys[k])) break; n += size(words[k]); if (/[,;:.!?…]$/.test(words[k])) break } return n }
  const opens = (i) => {
    const o = OPENS.find((k) => k.words.every((w, n) => keys[i + n] === w && (n === k.words.length - 1 || words[i + n] === keys[i + n]))), last = keys[i - 1], before = keys.slice(from, i); if (!o || since < o.before || behind(i) < o.behind || HOLDS.has(last)) return false
    const [w] = o.words; if (w === 'with') return !WITH.test(last)
    if (w === 'and' || w === 'or') return !before.includes('between') && !PAIRS.has(last) && last !== keys[i + 1] && (listed || NEW.test(keys[i + 1]))
    if (w === 'when' || w === 'if') { const asked = before.findLastIndex((k) => ASKS.test(k)); return asked < 0 || before.slice(asked + 1).some((k) => TOOK.has(k)) }
    return true
  }
  for (let i = 1; i < words.length; i++) {
    const last = words[i - 1], mark = /[,;:.!?…]$/.test(last)
    const rest = /[^.,;:!?…][,;:]$/.test(last) && since >= 3 && behind(i, true) >= 3 && !(/\d,$/.test(last) && /^\d/.test(words[i]))
    if (rest) out[i - 1] = `${last.slice(0, -1)}...`; else if (!mark && opens(i)) { out[i - 1] = `${last}...`; since = 0; from = i; listed = false }
    if (mark) { since = 0; from = i; listed = rest || last.endsWith('...') }
    out.push(words[i]); since += size(words[i])
  }
  return out.join(' ')
}
