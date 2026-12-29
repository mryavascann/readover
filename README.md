# Readover

**Your signing gets an English voice. Read what the voice said.**

Readover is for Deaf and hard of hearing people who film in American Sign Language (ASL) and want an English voice on the video too. Sign-Speak's IRIS 5 drafts the English from your signing, you approve it, and a synthetic voice says it. Then the voice is turned back into text, and Readover shows you what it said and where it stopped while you were still signing, so you can read that before you publish.

![Readover with the example film open. The large words say: The voice said a different word. Under the film there are two rows. You approved: People now write messages on computer screens. The voice said: Gibel now write messages on computer screens. The word the voice is saying at this moment is lit.](docs/readover.png)

**Watch:** https://youtu.be/i4myawimK8Y
**Try it:** https://readover-asl.vercel.app

## Check it in two minutes

The first four rows need no key, no account and no video of your own: two finished films are waiting. The last two need your own Sign-Speak API key, except for captions you write yourself. Every step can be taken with or without sound: each word lights up as the voice says it.

| What we say | What you press | What you see |
|---|---|---|
| The voice can say a word you did not approve, and you can read that. | **See it catch a wrong word**, or **Watch without sound** | You approved "People". One check wrote "Gibel", the other "Gi". **Try again**, and the voice says "People". |
| The voice can stop while the signing goes on. | **Next: where the voice stopped**, then **Spread the voice** | In this one sentence, "No voice for 3.9 seconds while signing" becomes "Longest silence while signing: 1.9 s": the same voice says it again, with short pauses and a little slower, and stays with the signing longer. |
| It holds for a whole film. | **See the whole video**, then **Spread the voice in 3 more sentences** | 1 of 4 sentences came out wrong, now none. The longest silence while signing was 4.2 seconds in the whole film at first, now it is 1.9. |
| Some films go wrong everywhere. | **Next: a film with more wrong words**, then **Try all 3 again** | A text full of names like "802.11n": all 3 sentences came out wrong, then none, after up to 3 tries each. With **Spread the voice in all 3 sentences** as well, the longest silence while signing goes from 11.6 seconds to 3.2: the signing takes longer than these words. |
| The same checks run live, *on your key*. | **Run this example live** at the bottom of the page | The same film with a new voice, two new checks and a new IRIS 5 reading. |
| It works on your video. *The draft and the voice need your key.* | **Use my own video**, up to 2 minutes of ASL | Readover marks where you sign. Sign-Speak drafts the English once you accept its terms, or you write it yourself and take the captions, without a key. |

Readover is built on the API of [Sign-Speak](https://www.sign-speak.com/), a company that makes sign language AI. Its IRIS 5 model turns signing into English; its other models make the voice and write down what it said.

## How it works

1. **Open your ASL video.** Readover finds where your signing starts and stops. You move, split or join the marks: you know best where a sentence ends.
2. **Sign-Speak drafts the English**, sentence by sentence, next to your own signing. It is a draft. You edit it and approve each sentence.
3. **Choose captions only, or add an English voice.** Both are finished results.
4. **Two separate speech-to-text checks write down what the voice said.** One reads the finished sound file, the other listens to the voice live. A single check can mishear a word that was said right, so only a word that neither one wrote is called different, and it is marked next to the word you approved. If just one of them wrote something else, you see that too, down to a little word like "may" for "must". **How it was checked** opens what each check wrote, and what IRIS 5 had drafted.
5. **The quiet parts are marked too**: where you are still signing and the voice has already stopped, and for how long. Hands at rest are not counted. Leave it, or **spread the voice** over the signing:
   - The same voice says the sentence three more times, with short pauses. They are asked for where a phrase ends, never between a subject and its verb, and a reading with a pause longer than 0.6 seconds is not used. A sentence with no such place is only slowed down.
   - Readover takes the longest reading that ends before your signing does and passes both checks. Your browser then slows it down a little, at most 1.3 times. The pitch stays and no word is cut.
   - If none of the three passes, the voice you had is slowed down instead. **As it came** brings it back at any time.
   - One press uses your credit for three voices, a first check of each, and one live check, at most three. Readover does this once for a voice and keeps what it found. In the examples this was recorded, so there it costs nothing.
   - The checks heard the voice at its first speed; the text file you download says so too.
6. **Try again** has the same voice say the sentence again and checks it twice too. The new one takes over only when both checks wrote your words, small differences aside. **Keep this voice** keeps the one you have.
7. **Every word lights up as it is said**, and none does while the voice is silent. So the page shows with the eye what the sound does. The times come from the sound itself: the API gives none for single words.
8. **Download** the video with its voice, the captions (VTT and SRT), and a text file with what both checks wrote.

It says "No difference found", never "correct". Every step works from the keyboard, and no step needs sound.

**How we tested the word check.** We voiced 40 sentences and changed the approved text in 84 places, one at a time: a name, a number, a "not" or another word. Readover marked all 84. With the text unchanged it marked 2 of the 40 sentences, and in both a third, separate speech-to-text model also wrote something else. `npm test` counts this again from the recorded checks.

## Where Sign-Speak is used

| Step | API | Model | In the code |
|---|---|---|---|
| Signing to an English draft | `/v1/files`, `/v1/sign/translations` | `iris.5.gaze` | [upload](server/signspeak.js#L44), [translation](server/read.js#L25) |
| Approved sentence to voice | `/v1/audio/speech` | `tts.1` | [voice](server/voice.js#L19) |
| First check of the voice | `/v1/audio/transcriptions` | `asr.1` | [transcription](server/voice.js#L32) |
| Second check, live over WebRTC | `/v1/realtime/client_secrets`, `/v1/realtime/calls` | `asr.1` | [session](server/session.js#L15), [call from the browser](web/check/listen.js#L62) |

IRIS 5 reads each sentence from its own short clip, so its English stays tied to that stretch of signing. The timing check builds on that: your browser finds where you are moving and compares it with where the voice sounds. The two checks are never told what the text should have been. They share a model but not the way to it, a finished file and a live stream, so they do not always write the same: in the example one wrote "Gibel", the other "Gi".

## Your video

- Nothing is sent until you accept Sign-Speak's End User License Agreement and Privacy Policy.
- Your video goes to Sign-Speak in short pieces, without sound. After reading, the site asks Sign-Speak to delete each piece, and asks again if that fails. Sign-Speak keeps the text and may use what it receives to improve its AI.
- This site does not store your video or your text. The finished video is put together in your browser.

## Your key

- Live work runs on the Sign-Speak key you enter, and uses its credit. The recorded example, and captions you write yourself, need no key.
- The key stays in the page's memory and goes only to Sign-Speak, through this site's server, which does not store or log it. It is never in the address, in browser storage or in an error message. Leaving, closing or reloading the page forgets it, and so does **Forget key**.
- The second check runs straight between your browser and Sign-Speak. The browser gets a short-lived session secret for it, never the key.
- After a wrong key, the server keeps your IP address and a counter in memory, so that one visitor cannot lock out the others. It also counts how many requests from one address run at once.

## Run it yourself

You need Node 22 or newer. There is nothing to install and nothing to build.

```sh
npm run dev        # http://localhost:4173, the recorded example works without a key
npm test
```

If something else already uses port 4173, choose another one: `PORT=4180 npm run dev`, or in PowerShell `$env:PORT=4180; npm run dev`.

For live use, enter your key in the page. If you would rather not be asked, put it in a file named `.env`:

```sh
SIGN_SPEAK_API_KEY=your-key
```

If you publish a site with a key of its own, all its visitors use that key. Readover then limits what each visitor and each day can spend. To do that it keeps the visitor's IP address and a counter in memory.

Nine more scripts open a real browser. They need Chrome's path:

```sh
CHROME="/path/to/chrome" node test/e2e/site.mjs     # the page itself
CHROME="/path/to/chrome" node test/e2e/key.mjs      # a visitor's own key
CHROME="/path/to/chrome" node test/e2e/flow.mjs     # the whole example, its words lighting up in time
CHROME="/path/to/chrome" node test/e2e/scene.mjs    # every screen of it, large and small
CHROME="/path/to/chrome" node test/e2e/back.mjs     # the ways back
CHROME="/path/to/chrome" node test/e2e/visit.mjs    # one signer's whole visit
CHROME="/path/to/chrome" node test/e2e/access.mjs   # keyboard only, screen reader names, large text, small windows
CHROME="/path/to/chrome" node test/e2e/rough.mjs    # a refused voice, a lost connection, a slow one
CHROME="/path/to/chrome" node test/e2e/film.mjs web/example/pencil.mp4  # cuts a clip and puts a voice into it
```

## What is in here

| Folder | What it does |
|---|---|
| `web/check/` | Comparing words ("illegal" is never taken for "legal"), finding quiet parts, where a voice may pause, slowing it down, when each word is heard, splitting sentences, writing captions |
| `web/media/` | Opening, cutting and voicing video in the browser |
| `web/app/` | The page |
| `server/`, `api/` | The routes between the page and Sign-Speak: whose key a request runs on, and the limits |
| `test/` | Unit tests and whole-page tests with real keys and mouse |

## Why

In 2025, a team of nine Deaf and hard of hearing people and one hearing colleague [described what it costs them](https://arxiv.org/abs/2505.01030) to publish signed video talks with an English voice. One of their problems: their tools gave them no reliable way to judge the finished voice. They recommended speech recognition that checks the content and the timing of the audio. That is what Readover does.

## Credits

- Example film: four clips from [2M-Flores-ASL](https://huggingface.co/datasets/facebook/2M-Flores-ASL) (Meta), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changed: joined, cropped to 4:3, trimmed at rest. The film in this repository stays under the same licence. The voice on it is synthetic, not the signer's. The voice and both checks in the example were recorded with the Sign-Speak API on 23 December 2026, the voices behind **Spread** on 27 December.
- Second example film: three more clips from the same dataset, under the same licence. Changed: joined, cropped, trimmed at rest, turned from HDR into ordinary colours. Its sentences are from Wikinews. Voice and checks were recorded on 25 December 2026, the voices behind **Spread** on 27 December. We chose this text because names like "802.11n" are hard for a voice; `web/example/CREDITS.txt` says how often we voiced it, and how the voices behind **Spread** were chosen.
- Test sentences: 40 sentences from [FLORES-200](https://github.com/facebookresearch/flores) (Meta), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), in `test/fixtures/`, with what the checks wrote.
- Signing, speech and transcription: [Sign-Speak](https://www.sign-speak.com/). Readover is an independent entry to the IRIS 5 Hackathon, not a Sign-Speak product.
- Video files in the browser: [Mediabunny](https://mediabunny.dev/) (MPL-2.0), unchanged, in `web/vendor/`.
