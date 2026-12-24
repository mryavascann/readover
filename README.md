# Readover

**You approved "People now write messages." Your ASL video's English voice came out as "Gibel now write messages."**

Readover writes down what the voice said, so you can read it before you publish. It also shows where the voice went quiet while you were still signing. It is for Deaf and hard of hearing people who publish in American Sign Language (ASL) and want an English voice on the video too. Readover makes the voice from English you approve, then writes down what it said.

![Readover with the example film open. The signer is still signing after the voice has stopped. The approved English starts with "People"; one check wrote "Gibel", the other wrote "Gi".](docs/readover.png)

**Watch:** [VIDEO LINK]
**Try it:** [LIVE LINK]

1. Press **See this example**. A finished film is waiting: no key, no account, nothing to upload.
2. Press **Redo the whole example live** and paste a Sign-Speak API key when the page asks for one. The same film now goes through Sign-Speak on that key: a new voice, two new checks and a fresh IRIS 5 reading.
3. Press **Use my own video** and open an ASL video of up to 2 minutes. The key you entered works there too, until you press **Forget key** or leave the page.

Readover is built on the API of [Sign-Speak](https://www.sign-speak.com/), a company that makes sign language AI. Its IRIS 5 model turns signing into English; its other models make the voice and write down what it said.

## How it works

1. **Open your ASL video.** Readover finds where your signing starts and stops. You move, split or join the marks: you know best where a sentence ends.
2. **Sign-Speak drafts the English**, sentence by sentence, next to your own signing. It is a draft. You edit it and approve each line.
3. **Choose captions only, or add an English voice.** Both are finished results.
4. **Two separate speech-to-text checks write down what the voice said.** One reads the finished sound file, the other listens to the voice live. A single check can mishear a word that was said right, so only a word that neither one wrote is called different, and it is marked next to the word you approved. If just one of them wrote something else, you see that too, down to a little word like "may" for "must".
5. **The quiet parts are marked too**: where you are still signing and the voice has already stopped, and for how long. Play just that part, make the pauses between the words longer (**Spread the voice**), or leave it.
6. **Try again** has the same voice say the line again and checks it twice too. The new one takes over only when neither check wrote a different word. **Keep this voice** keeps the one you have.
7. **Download** the video with its voice, the captions (VTT and SRT), and a text file with what both checks wrote.

It says "No difference found", never "correct". Every step works from the keyboard, and no step needs sound.

## Where Sign-Speak is used

| Step | API | Model |
|---|---|---|
| Signing to an English draft | `/v1/files`, `/v1/sign/translations` | `iris.5.gaze` |
| Approved line to voice | `/v1/audio/speech` | `tts.1` |
| First check of the voice | `/v1/audio/transcriptions` | `asr.1` |
| Second check, live over WebRTC | `/v1/realtime/client_secrets`, `/v1/realtime/calls` | `asr.1` |

IRIS 5 reads each sentence from its own short clip, so its English stays tied to that stretch of signing. The timing check builds on that: your browser finds where you are moving and compares it with where the voice sounds. The two checks are never told what the text should have been.

## Your video

- Nothing is sent until you accept Sign-Speak's End User License Agreement and Privacy Policy.
- Your video goes to Sign-Speak in short pieces, without sound. Each piece is deleted there after reading. Sign-Speak keeps the text and may use what it receives to improve its AI.
- This site does not store your video or your text. The finished video is put together in your browser.

## Your key

- Live work runs on the Sign-Speak key you enter, and uses its credit. The recorded example, and captions you write yourself, need no key.
- The key stays in the page's memory and goes only to Sign-Speak, through this site's server, which does not store or log it. It is never in the address, in browser storage or in an error message. Leaving, closing or reloading the page forgets it, and so does **Forget key**.
- For the second check, the browser talks to Sign-Speak directly. It does that with a short-lived session secret, not with the key.
- After a key that Sign-Speak does not know, the server keeps your IP address and a counter in memory, so that one visitor's wrong keys cannot get the whole site locked out. For the same reason it counts, by IP address, how many requests with an entered key are running at once.

## Run it yourself

You need Node 22 or newer. There is nothing to install and nothing to build.

```sh
npm run dev        # http://localhost:4173, the recorded example works without a key
npm test
```

For live use, enter your key in the page. If you would rather not be asked, put it in a file named `.env`:

```sh
SIGN_SPEAK_API_KEY=your-key
```

A site that is set up with a key of its own shares it with its visitors. It then has limits for each visitor and a fair share of the credit for each day; to keep them, it holds the visitor's IP address and a counter in memory.

Eight more scripts open a real browser: the page itself, a visitor's own key, the first screen and how the example reads, the ways back and forth between them, one signer's whole visit, a visit with only a keyboard, with what a screen reader is told, with large text and in a small window, the bad paths (a refused voice, a check that did not run, a lost connection), and one that cuts a clip and puts a voice into it. They need Chrome's path:

```sh
CHROME="/path/to/chrome" node test/e2e/site.mjs
CHROME="/path/to/chrome" node test/e2e/key.mjs
CHROME="/path/to/chrome" node test/e2e/hat.mjs
CHROME="/path/to/chrome" node test/e2e/back.mjs
CHROME="/path/to/chrome" node test/e2e/visit.mjs
CHROME="/path/to/chrome" node test/e2e/access.mjs
CHROME="/path/to/chrome" node test/e2e/rough.mjs
CHROME="/path/to/chrome" node test/e2e/film.mjs web/example/pencil.mp4
```

## What is in here

| Folder | What it does |
|---|---|
| `web/check/` | Comparing words ("illegal" is never taken for "legal"), finding quiet parts, splitting sentences, writing captions |
| `web/media/` | Opening, cutting and voicing video in the browser |
| `web/app/` | The page |
| `server/`, `api/` | The routes between the page and Sign-Speak: whose key a request runs on, and the limits |
| `test/` | Unit tests and whole-page tests with real keys and mouse |

## Why

In 2025, a team of nine Deaf and hard of hearing people and one hearing colleague [described what it costs them](https://arxiv.org/abs/2505.01030) to publish signed video talks with an English voice. One of their problems: their tools gave them no reliable way to judge the finished voice. They recommended speech recognition that checks the content and the timing of the audio. That is what Readover does.

## Credits

- Example film: four clips from [2M-Flores-ASL](https://huggingface.co/datasets/facebook/2M-Flores-ASL) (Meta), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changed: joined, cropped to 4:3, trimmed at rest. The film in this repository stays under the same licence. The voice on it is synthetic, not the signer's. The voice and both checks in the example were recorded with the Sign-Speak API on 23 December 2026; the live check of the last line was recorded with commit `73e5635`.
- Test sentences: 40 sentences from [FLORES-200](https://github.com/facebookresearch/flores) (Meta), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), in `test/fixtures/`. Changed: one word at a time, to see that the change is marked.
- Signing, speech and transcription: [Sign-Speak](https://www.sign-speak.com/). Readover is an independent entry to the IRIS 5 Hackathon, not a Sign-Speak product.
- Video files in the browser: [Mediabunny](https://mediabunny.dev/) (MPL-2.0), unchanged, in `web/vendor/`.
