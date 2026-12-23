/** Every sentence the page can say. Kept in one place so none of them promises more than the checks can do. */
export const NAME = 'Readover'
export const TAGLINE = 'Read what your ASL video’s English voice really said, and where it went quiet while you were still signing.'

export const VERDICT = {
  none: { short: 'No difference found', long: 'Two separate speech-to-text checks both wrote every important word of the approved English.' },
  small: { short: 'Small difference', long: 'A small word, an ending or a spelling. Leave it, or try again.' },
  'two-ways': { short: 'The checks disagree', long: 'Read both. Then try again, or keep this voice.' },
  different: { short: 'Different word', long: 'Neither check wrote what was approved.' },
  'one-check': { short: 'Only one check ran', long: 'The second check could not run, so this line is not cleared. Try again, or keep this voice.' },
  unchecked: { short: 'Not checked', long: 'Neither check could run on this line.' },
}

/** What to say when something did not work: what happened, then what to do. */
export const PROBLEM = {
  not_agreed: 'Please read and accept the notice first. Nothing has been sent.',
  not_approved: 'Approve every line first. Only English you approved is given a voice.',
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
  too_long: 'This part is too long to read in one go. End the sentence earlier.',
  rate_limited: 'You have reached the daily limit for one visitor. You can use it live again tomorrow. Writing captions yourself and the recorded example still work.',
  daily_limit: 'Today’s live use of this site is used up. It opens again at {hour}. Writing captions yourself and the recorded example still work.',
  out_of_credit: 'The shared credit for this site is used up. Writing captions yourself and the recorded example still work.',
  closed: 'Live use is switched off right now. Writing captions yourself and the recorded example still work.',
  busy: 'Sign-Speak is busy. Try again in a moment.',
  no_second_check: 'The second check could not connect. Lines with one check are not cleared.',
  network: 'The connection dropped. Check your network and try again.',
  unavailable: 'Sign-Speak did not answer. Try again in a moment.',
}
const UNKNOWN = 'That did not work. Try again. Your lines are still here.'
/** The site's daily share starts over at midnight UTC. A visitor reads that on their own clock. */
const hour = (now) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ')
export const problem = (code, now = new Date()) => (PROBLEM[code] ?? UNKNOWN).replace('{hour}', hour(now))
export const EMPTY = 'Sign-Speak found no signing in this part. Type the English, or change where the sentence starts and ends.'
export const NONE_BETTER = 'No new try passed both checks. Change the wording, or keep this voice.'
export const LIMITS = 'This checks words and timing. It cannot judge tone, and two checks can miss the same mistake.'

/** The notice before anything leaves the page. */
export const NOTICE = {
  title: 'Before anything is sent',
  film: ['Your video goes to Sign-Speak in short pieces, without sound, to be read. Each piece is deleted there after reading.', 'The English you approve goes to Sign-Speak to be voiced and checked.'],
  example: ['The four approved English lines go to Sign-Speak to be voiced and checked.', 'The example film goes there in short pieces, to be read again. Your own video is not part of this.'],
  both: ['Sign-Speak keeps the text and may use what it receives to improve its AI.', 'This site does not store your video or your text. Close the page and your work is gone. To limit use, the site keeps your IP address and a counter in memory for up to a day.'],
  tick: 'I accept Sign-Speak’s End User License Agreement and Privacy Policy. Everyone in the video agreed to this, and nobody in it is under 13.',
  tickExample: 'I accept Sign-Speak’s End User License Agreement and Privacy Policy.',
  eula: 'https://develop.sign-speak.com/eula', privacy: 'https://develop.sign-speak.com/privacy',
}
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** How the voicing ended, from what the checks really found. It never sounds better than the lines themselves. */
export function outcome(lines, stopped = false) {
  const all = lines.filter((l) => l.text.trim()), voiced = all.filter((l) => l.placed), of = (...kinds) => voiced.filter((l) => kinds.includes(l.take.verdict)); if (!voiced.length) return `${stopped ? 'Stopped. ' : ''}No voice was made.`
  const differ = of('different', 'two-ways'), open = differ.filter((l) => !l.kept).length, kept = differ.length - open, single = of('one-check').length, none = of('unchecked').length
  const found = [open && `${count(open, 'line')} for you to decide.`, kept && `You kept ${count(kept, 'line')} that a check wrote differently.`, single && `${count(single, 'line')} had only one check.`, none && `${count(none, 'line was', 'lines were')} not checked.`].filter(Boolean)
  return [stopped && 'Stopped.', voiced.length < all.length ? `${voiced.length} of ${count(all.length, 'line')} have a voice.` : 'The voice is ready.', ...(found.length ? found : ['No different word found.'])].filter(Boolean).join(' ')
}
export const seconds = (s) => `${s.toFixed(1)} seconds`
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
