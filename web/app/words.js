import { changes } from '../check/heard.js'
import { tell, byBoth } from '../check/tell.js'

/** Every sentence the page can say. Kept in one place so none of them promises more than the checks can do. */
export const NAME = 'Readover'
/** The first screen: whose film it is, what the page does with it, and one place where the voice went wrong. */
export const COVER = {
  title: ['Your signing gets', 'an English voice.', 'Read what the voice said.'],
  about: 'For Deaf creators who film in American Sign Language. Readover drafts the English, you approve it, a synthetic voice says it, and you check it by eye.',
  rest: 'now write messages', was: 'People', came: 'Gibel',
  see: 'See it catch a wrong word', own: 'Use my own video', film: 'Example film', voice: 'The English voice',
}
/** What the example is. The film is older; the voice and its checks were made on that day. */
export const exampleLabel = (when) => `Example film. Voice checked ${when}.`
/** The two rows under the film: whose words are whose. */
export const APPROVED = 'You approved', SAID = 'The voice said'
export const laneName = (source) => (source === 'own' ? 'Your signing' : 'The signing')
/** Two presses that both make a new voice: one for the whole example, one for the sentence that is open. */
export const LIVE = 'Run this example live'
export const LIVE_MORE = 'A live run makes a new voice for every sentence and checks each one again. It runs on a Sign-Speak API key.'
export const AGAIN_MORE = 'Try again voices and checks this sentence again.'
/** The first press in the recorded example: the second recording was made and checked on the same day. */
export const AGAIN_TAPED = 'Recorded example: Try again opens a second recording of the same synthetic voice.'
export const SPREAD_MORE = 'Longer pauses. The words keep their speed.'

/** A sentence whose voice was checked, one finding at a time: what happened, in one line. */
export const SCENE = {
  different: 'The voice said a different word.', lost: 'The voice left out a word.', added: 'The voice added a word.', silent: 'Neither check wrote a word.',
  ways: 'The two checks disagree.', part: 'This voice was not fully checked.', small: 'There is a small difference.', none: 'No difference found.', calm: 'No long quiet part now.', all: 'Both checks wrote every important word you approved.',
  quiet: 'The voice stopped. The signing went on.', kept: 'You kept this voice.', tight: 'This voice has no pause to make longer.', spread: 'The voice now has longer pauses.', gone: 'The extra word is gone.',
}
export const nowSays = (word) => `Now the voice says “${word}”.`
/** How long nothing is said, and how long it was before the pauses grew. */
export const noVoice = (s, before = null) => (s == null ? `No long quiet part now, ${before.toFixed(1)} seconds before` : `No voice for ${s.toFixed(1)} seconds${before == null ? '' : `, ${before.toFixed(1)} before`}`)
/** The whole film in one line: how many sentences came out wrong, and how many still do. `wrong`: [as it first came, now]. */
export const cameOut = ([was, now], of) => `${!was ? `No different word found in ${of === 1 ? 'the sentence' : `${of} sentences`}.` : of === 1 ? 'The sentence came out wrong.' : was === of ? `All ${of} sentences came out wrong.` : `${was} of ${of} sentences came out wrong.`}${now >= was ? '' : ` Now ${!now ? 'none does' : now === 1 ? '1 does' : `${now} do`}.`}`
/** How long nothing is said while the signing goes on, in all: [as it first came, now]. */
export const silence = ([was, now]) => (!was && !now ? '' : !now ? `The voice has no long silence now. It was ${was.toFixed(1)} seconds.` : `No voice for ${now.toFixed(1)} seconds while the signing goes on.${now < was ? ` It was ${was.toFixed(1)}.` : ''}`)
export const sentence = (n, of) => `Sentence ${n}${of ? ` of ${of}` : ''}`
export const thing = (n, of) => (of === 1 ? '1 thing to look at' : `${n} of ${of} things to look at`)
/** From the second thing on: the way back to the one before it. */
export const backTo = (n, of) => `Back to ${thing(n, of)}`
/** The button that leads on says where to. */
export const NEXT = { quiet: 'where the voice stopped', more: 'where it stopped again', different: 'a different word', lost: 'a word that was left out', added: 'an added word', silent: 'a voice no check could read', ways: 'the checks disagree', part: 'a voice not fully checked' }
export const WHOLE = 'See the whole video'
/** The large words over a draft, in a film of one's own. */
export const ASK = 'Is this what you signed?'
/** While all of it plays: the caption, and one line about the voice at that moment. `back`: the way to the sentence that was open. */
export const MOMENT = { title: 'The whole video', speaks: 'The voice speaks here.', quiet: 'No voice here. The signing goes on.', none: 'No voice here.', unchecked: 'This voice was not checked.', wordless: 'Captions show here once there is English.', back: (n) => `Back to sentence ${n}` }
/** Under the film. Nobody has to hear it, so it starts without sound. */
export const PLAY = { word: 'Play this sentence', quiet: 'Play this part', pause: 'Pause', whole: 'Play the whole video', loud: 'Play with sound', on: 'Sound: on' }

/** Your own film: what is left to do, one short line for every step. */
export const STEPS = ['Step 1 of 4: mark the sentences', 'Step 2 of 4: approve the English', 'Step 3 of 4: add a voice, or take the captions', 'Step 4 of 4: check the voice, then download']

export const VERDICT = {
  none: { short: 'No difference found', long: 'Two separate speech-to-text checks both wrote every important word of the approved English.' },
  small: { short: 'Small difference', long: 'Read it, then leave it or try again.' },
  'two-ways': { short: 'The checks disagree', long: 'Read both. Then try again, or keep this voice.', kept: '' }, // `kept`: once the choice is made, nothing asks for it
  different: { short: 'Different word', long: '' }, // both readings stand right above it
  'one-check': { short: 'Only one check ran', long: 'One of the two checks could not run, so this sentence is not cleared. Try again, or keep this voice.', kept: 'One of the two checks could not run.' },
  unchecked: { short: 'Not checked', long: 'Neither check could run on this sentence. Try again for a new voice and new checks.', kept: 'Neither check could run on this sentence.' },
}

/** What to say when something did not work: what happened, then what to do. */
export const PROBLEM = {
  not_agreed: 'Please read and accept the notice first. Nothing has been sent.',
  not_approved: 'Approve every sentence first. Only English you approved is given a voice.',
  not_a_video: 'This file has no picture we can open. Try an MP4, MOV or WebM video.',
  cannot_open: 'This browser cannot open that video format. Try an MP4, or use Chrome or Edge.',
  old_browser: 'This browser cannot edit video. Try a current version of Chrome, Edge or Safari.',
  film_too_long: 'This video is longer than 2 minutes. Try a shorter part.',
  film_too_big: 'This file is larger than 500 MB. Export a smaller copy and try again.',
  no_signing_found: 'We could not tell where your signing starts and stops. Split this part where a sentence ends.',
  no_sound_encoder: 'This browser cannot put a voice inside a video. You can still download the voice and the captions.',
  unreadable: 'Sign-Speak could not read this part. Watch it, then type the English or read it again.',
  unsupported_media: 'Sign-Speak could not open this part. Type the English, or try another recording.',
  too_slow: 'Reading this part took too long. Read it again, or type the English.',
  too_large: 'This part is too large to send. End the sentence earlier.',
  text_too_long: 'This English is too long for one voice. Shorten it, or split the sentence in two.',
  too_long: 'This part is too long to read in one go. End the sentence earlier.',
  rate_limited: 'You have reached the daily limit for one visitor. You can use it live again tomorrow. Writing captions yourself and the recorded example still work.',
  daily_limit: 'Today’s live use of this site is used up. It opens again at {hour}. Writing captions yourself and the recorded example still work.',
  out_of_credit: 'The shared credit for this site is used up. Writing captions yourself and the recorded example still work.',
  closed: 'Live use is switched off right now. Writing captions yourself and the recorded example still work.',
  needs_key: 'Live work needs a Sign-Speak key. Writing captions yourself and the recorded example work without one.',
  bad_key: 'Sign-Speak does not know this key. Copy it again from your Sign-Speak dashboard.',
  wrong_key: 'This kind of key cannot do live work. Use a secret key, which starts with s8k_sk_.',
  too_many_keys: 'Too many keys that Sign-Speak does not know came from here. Wait ten minutes, then try again.',
  key_out_of_credit: 'Your Sign-Speak key cannot pay for this: its credit or its quota is used up, or its account is on hold.',
  key_no_live: 'Your Sign-Speak key is set to open no live sessions. Use another key for this check.',
  sessions_full: 'No live session came free in time. The account’s limit or Sign-Speak’s own room for live sessions was used up. Try again later.',
  busy: 'Sign-Speak is busy. Try again in a moment.',
  no_second_check: 'The second check could not connect. Sentences with one check are not cleared.',
  network: 'The connection dropped. Check your network and try again.',
  unavailable: 'Sign-Speak did not answer. Try again in a moment.',
  working: 'Stop the work that is running first. Then open another film.',
}
const UNKNOWN = 'That did not work. Try again. Your sentences are still here.'
/** The site's daily share starts over at midnight UTC. A visitor reads that on their own clock. */
const hour = (now) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ')
export const problem = (code, now = new Date()) => (PROBLEM[code] ?? UNKNOWN).replace('{hour}', hour(now))
export const EMPTY = 'Sign-Speak found no signing in this part. Type the English, or change where the sentence starts and ends.'
/** After a round of tries that found nothing. It names only what can still be done: a small difference has no Keep button. */
export const noneBetter = (verdict) => (['small', 'unchecked'].includes(verdict) ? 'No new try was better, so this voice stays. You can change the wording.' : 'No new try passed both checks. Change the wording, or keep this voice.')
/** The example has its English and its voice already, so a new reading that fails takes nothing away. */
export const NOT_REREAD = 'The signing could not be read this time. The voice and its checks are not affected.'
const LIMITED = ['rate_limited', 'daily_limit', 'out_of_credit', 'closed', 'needs_key', 'bad_key', 'wrong_key', 'too_many_keys', 'key_out_of_credit', 'key_no_live']
/** The same as a warning after a live run. A limit is named; for anything else, the way that is on the page. */
export const notReread = (code) => `${NOT_REREAD} ${LIMITED.includes(code) ? problem(code) : 'To run it again, start the example over.'}`
/** Which voice the lines have now. Someone who does not hear it reads it here. */
export const voiceName = (voice) => String(voice).replace('default-', '')
export const TOO_LONG = 'These two are too long to read in one go.', TOO_NEAR = 'Move at least 1 second away from a mark.', NO_PART = 'No sentence is marked here. Choose a place inside one.'
export const NOT_YET = 'Approve a sentence first. Captions and the voice use approved sentences only.'
/** While a file is held over the page. */
export const DROP = { free: 'Drop your video to open it', busy: 'Stop the work first, then drop your video' }
export const LIMITS = 'This checks words and timing. It cannot judge tone, and two checks can miss the same mistake.'

/** The notice before anything leaves the page. */
export const NOTICE = {
  title: 'Before anything is sent',
  film: ['Your video goes to Sign-Speak in short pieces, without sound, to be read. Each piece is deleted there after reading.', 'The English you approve goes to Sign-Speak to be voiced and checked.'],
  voice: ['The English you approved goes to Sign-Speak to be voiced and checked.', 'Your video is not sent for this. It stays in this page.'],
  example: ['The four approved English lines go to Sign-Speak to be voiced and checked.', 'The example film goes there in short pieces, to be read again. Your own video is not part of this.'],
  both: ['Sign-Speak keeps the text and may use what it receives to improve its AI.', 'This site does not store your video or your text. Close the page and your work is gone.'],
  shared: 'To limit use, the site keeps your IP address and a counter in memory.', // belongs to the last sentence of `both`
  ownKey: 'This runs on your Sign-Speak key and uses its credit. Only after a wrong key does the site keep your IP address and a counter in memory.',
  tick: 'I accept Sign-Speak’s End User License Agreement and Privacy Policy. Everyone in the video agreed to this, and nobody in it is under 13.',
  tickExample: 'I accept Sign-Speak’s End User License Agreement and Privacy Policy.',
  eula: 'https://develop.sign-speak.com/eula', privacy: 'https://develop.sign-speak.com/privacy',
}
/** The window for a visitor's own key. */
export const KEY = { link: 'API key', held: 'API key in use', empty: 'Paste your key first.', trying: 'Trying the key…', taken: 'Your key is in use.', gone: 'The key is forgotten.' }
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const quote = (w) => `“${w}”`, more = (n) => (n ? `${count(n, 'more word')} ${n === 1 ? 'differs' : 'differ'}.` : '')
/** What differs in one line, in words: first what neither check wrote (`then` belongs right after it), then what one of them did not. A long list helps nobody: both readings stand right above it. `first`: the check whose reading stands above alone. */
export function differs(r, text, then = '', shown = false, first = null) {
  const lone = changes({ different: r.split }, text), who = new Set(lone.map((d) => d.check))
  if (!r.different.length && !r.empty && r.checks > 1 && lone.length > 2) return [`${who.size > 1 ? 'The checks differ' : shown && lone[0].check ? 'The other check differs' : 'One check differs'} in ${count(new Set([...lone, ...r.small].map((d) => `${d.start} ${d.end}`)).size, 'place')}.`, then].filter(Boolean).join(' ')
  const { both, alone, left } = tell(r, text, { quote, shown, first, most: 3 })
  return [...both, both.length ? then : '', ...alone, more(left), both.length ? '' : then].filter(Boolean).join(' ')
}
/** The same for the list and under the film: only what neither check wrote. The rest is told where the line is opened. */
export function brief(r, text) {
  const main = r.empty || r.checks < 2 ? [] : changes(r, text)
  return main.length ? [byBoth(main[0], quote), more(main.length - 1)].filter(Boolean).join(' ') : differs(r, text)
}
/** Cut between two words, for a place where only a few fit. */
const few = (text, most = 28) => { if (text.length <= most) return text; const cut = text.slice(0, most), end = cut.lastIndexOf(' '); return `${(end > 0 ? cut.slice(0, end) : cut).replace(/[\s,;:.]+$/, '')}…` }
/** Two words that are only different near their end are cut at the start instead, so that the difference is still there. */
const ends = (text, most = 26) => (text.length <= most ? text : `…${text.slice(-most)}`)
/**
 * The one change that is written large: the first word neither check wrote, or else the first that one check wrote another way.
 * @returns {{ was: string, came: { text: string, by: string }[] } | null} `was`: empty when a word was added; `text`: empty when nothing stands in its place; `by`: who wrote that
 */
export function headline(r, text) {
  if (!r?.checks || r.empty === r.checks) return null
  const both = r.checks > 1 && !r.empty, main = changes(r, text)[0], d = main ?? changes({ different: r.split }, text)[0]; if (!d) return null
  const came = !main || r.empty ? [[d.instead, 'One of the two checks']] : !both ? [[d.instead, 'The one check that ran']] : d.second == null ? [[d.instead, 'Both speech-to-text checks']] : [[d.instead, 'One speech-to-text check'], [d.second, 'The other check']]
  const cut = came.some(([t]) => t !== d.text && few(t) === few(d.text)) ? ends : few
  return { was: cut(d.text), came: came.map(([t, by]) => ({ text: cut(t), by })) }
}
const tally = (lines) => { const of = (...kinds) => lines.filter((l) => l.placed && kinds.includes(l.take.verdict)), differ = of('different', 'two-ways'), open = differ.filter((l) => !l.kept).length; return { open, stuck: differ.some((l) => !l.kept && l.noneBetter), kept: differ.length - open, single: of('one-check').length, none: of('unchecked').length, tiny: of('small').length } }
const rest = ({ single, none, tiny }) => [single && `${count(single, 'sentence')} had only one check.`, none && `${count(none, 'sentence was', 'sentences were')} not checked.`, tiny && `${count(tiny, 'sentence has', 'sentences have')} a small difference.`]
/** What to know before downloading: every line that is not clear, or nothing. */
export function unclear(lines) { const n = tally(lines); return [n.open && `${count(n.open, 'sentence still needs', 'sentences still need')} a decision. ${n.stuck ? 'Change the wording' : 'Try again'}, or keep the voice.`, ...rest(n)].filter(Boolean).join(' ') }
/** How the voicing ended, from what the checks really found. It never sounds better than the lines themselves. */
export function outcome(lines, stopped = false) {
  const all = lines.filter((l) => l.text.trim()), voiced = all.filter((l) => l.placed); if (!voiced.length) return `${stopped ? 'Stopped. ' : ''}No voice was made.`
  const n = tally(all)
  const found = [n.open && `${count(n.open, 'sentence')} for you to decide.`, n.kept && `You kept ${count(n.kept, 'sentence')} that a check wrote differently.`, ...rest(n)].filter(Boolean)
  return [stopped && 'Stopped.', voiced.length < all.length ? `${voiced.length} of ${count(all.length, 'sentence')} have a voice.` : 'The voice is ready.', ...(found.length ? found : ['No different word found.'])].filter(Boolean).join(' ')
}
export const seconds = (s) => `${s.toFixed(1)} seconds`
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
