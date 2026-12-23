# Readover

**You approved "People now write messages." Your ASL video's English voice said "Gibel now write messages."**

Readover writes down what the voice said, before you publish, so you can read it. It also shows where the voice went quiet while you were still signing.

![Readover with the example film open. The signer is still signing after the voice has stopped. Next to the film, the approved line starts with "People" and the voice's line starts with "Gibel".](docs/readover.png)

**Try it:** [LIVE LINK]. An example is already open, so there is nothing to upload and you don't need to know ASL. Press **Run it live** and the same film goes through Sign-Speak now: a new voice, two new checks and a fresh IRIS 5 reading.
**Watch:** [VIDEO LINK]

Readover is for people who publish in American Sign Language and want an English voice they can check by reading. It is built on [Sign-Speak](https://www.sign-speak.com/), whose IRIS 5 model turns signing into English; its other models make the voice and write down what it said.

## How it works

1. **Open your ASL video.** Readover finds your sentences from your movement. You move the marks if it got one wrong.
2. **Sign-Speak drafts the English**, sentence by sentence, next to your own signing. It is a draft. You edit it and approve each line.
3. **Choose captions only, or add an English voice.** Both are finished results.
4. **Two separate speech-to-text checks write down what the voice said.** A word that neither check wrote is marked, next to the word you approved. If only one of them wrote something else, you see that too, down to a little word like "may" for "must".
5. **The quiet parts are marked too**: where you are still signing and the voice has already stopped, and for how long. Play just that part, make the pauses between the words longer (**Spread the voice**), or leave it.
6. **Try again** has the same voice say the line again and checks it twice too. The new one takes over only when neither check wrote a different word. **Keep this voice** keeps the one you have.
7. **Download** the video with its voice, the captions (VTT and SRT), and a text file with what both checks wrote.

It says "No difference found", never "correct". It checks words and timing. It does not judge tone, and two checks can miss the same mistake.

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
- This site does not store your video or your text. To limit use, it keeps your IP address and a counter in memory. The finished video is put together in your browser.
- The API key stays on the server. The browser only gets a short-lived session secret.

## Run it yourself

You need Node 20 or newer. There is nothing to install and nothing to build.

```sh
npm run dev        # http://localhost:4173, the recorded example works without a key
npm test
```

For live use, put your own key in a file named `.env`:

```sh
SIGN_SPEAK_API_KEY=your-key
```

Four more test files open a real browser: the page itself, one signer's whole visit, a visit with only a keyboard, with what a screen reader is told, with large text and in a small window, and the bad paths: a refused voice, a check that did not run, a lost connection. They need Chrome's path and Node 22:

```sh
CHROME="/path/to/chrome" node test/e2e/site.mjs
CHROME="/path/to/chrome" node test/e2e/visit.mjs
CHROME="/path/to/chrome" node test/e2e/access.mjs
CHROME="/path/to/chrome" node test/e2e/rough.mjs
```

## What is in here

| Folder | What it does |
|---|---|
| `web/check/` | Comparing words ("illegal" is never taken for "legal"), finding quiet parts, splitting sentences, writing captions |
| `web/media/` | Opening, cutting and voicing video in the browser |
| `web/app/` | The page |
| `server/`, `api/` | The three routes that hold the key, with limits per visitor and for the whole site |
| `test/` | Unit tests and whole-page tests with real keys and mouse |

## Why

In 2025, a team of nine Deaf and hard of hearing people and one interpreter [described what it costs them](https://arxiv.org/abs/2505.01030) to publish signed video talks with an English voice. One of their problems: a Deaf author may have no way to judge the finished voice. They recommended speech recognition that checks the content and the timing of the audio. That is what Readover does.

## Credits

- Example film: four clips from [2M-Flores-ASL](https://huggingface.co/datasets/facebook/2M-Flores-ASL) (Meta), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changed: joined, cropped to 4:3, trimmed at rest. The film in this repository stays under the same licence. The voice on it is synthetic, not the signer's.
- Signing, speech and transcription: [Sign-Speak](https://www.sign-speak.com/). Readover is an independent entry to the IRIS 5 Hackathon, not a Sign-Speak product.
- Video files in the browser: [Mediabunny](https://mediabunny.dev/) (MPL-2.0), unchanged, in `web/vendor/`.
