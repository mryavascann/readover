import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer } from '../web/app/player.js'

const tick = () => new Promise((r) => setTimeout(r, 5))
/** A film element and a sound card that only write down what they were asked. */
function rig() {
  const video = Object.assign(new EventTarget(), { paused: true, currentTime: 0, duration: 20, play: async () => { video.paused = false; video.dispatchEvent(new Event('play')); video.dispatchEvent(new Event('playing')) }, pause: () => { if (video.paused) return; video.paused = true; video.dispatchEvent(new Event('pause')) } })
  const sounds = [], gate = { resume: null, sound: null }
  globalThis.requestAnimationFrame = () => 0; globalThis.cancelAnimationFrame = () => {}
  globalThis.AudioContext = class { destination = {}; async resume() { await gate.resume } createBufferSource() { const n = { playing: false, buffer: null, connect() {}, start(_, at) { n.playing = true; n.at = at }, stop() { n.playing = false } }; sounds.push(n); return n } }
  const watchers = [], line = (n) => ({ take: { n }, placed: { voice: { parts: [{ at: 0, from: 0, to: 2 }] } } })
  const studio = { state: { lines: [line(1), line(2)] }, subscribe: (w) => { watchers.push(w); w(studio.state) }, sound: async () => { await gate.sound; return { duration: 10, of: studio.state.lines.map((l) => l.take?.n ?? null).join() } } }
  const change = (lines) => { studio.state = { ...studio.state, lines }; for (const w of watchers) w(studio.state) }
  return { video, studio, sounds, gate, change, line, player: createPlayer(video, studio), heard: () => sounds.filter((n) => n.playing).map((n) => n.buffer.of) }
}

test('a line that loses its voice, or gets a new one, is heard that way at once', async () => {
  const r = rig(); await r.player.play(0); await tick(); assert.deepEqual(r.heard(), ['1,2'])
  r.change([r.line(1), { take: null, placed: null }]); assert.deepEqual(r.heard(), [], 'the old sound stops right away'); await tick(); assert.deepEqual(r.heard(), ['1,'])
  r.change([r.line(1), r.line(3)]); await tick(); assert.deepEqual(r.heard(), ['1,3'])
  r.change([...r.studio.state.lines]); assert.deepEqual(r.heard(), ['1,3'], 'a change that touches no voice does not interrupt')
})
for (const [name, act] of [['pause', (r) => r.player.pause()], ['voice off', (r) => r.player.setVoice(false)]]) test(`${name} pressed while the sound is still opening wins`, async () => {
  const r = rig(); let go; r.gate.resume = new Promise((ok) => (go = ok)); await r.player.play(0); act(r); go(); await tick(); assert.deepEqual(r.heard(), [])
})
test('a play that was still getting ready does not start after pause or another film', async () => {
  const r = rig(); let go; r.gate.sound = new Promise((ok) => (go = ok)); const p = r.player.play(4, 6); r.player.pause(); go(); await p; await tick(); assert.equal(r.video.paused, true); assert.equal(r.video.currentTime, 0)
})
test('two presses: only the last stretch plays', async () => {
  const r = rig(); let go; r.gate.sound = new Promise((ok) => (go = ok)); const a = r.player.play(4, 6), b = r.player.play(8, 9); go(); await Promise.all([a, b]); await tick(); assert.equal(r.video.currentTime, 8); assert.equal(r.heard().length, 1)
})
test('the sound card opens before the film moves, so the first word is not lost', async () => {
  const r = rig(); let go; r.gate.resume = new Promise((ok) => (go = ok)); const p = r.player.play(4, 6); await tick(); assert.equal(r.video.paused, true, 'the film waits for the sound card')
  go(); await p; await tick(); assert.equal(r.video.paused, false); assert.deepEqual(r.sounds.filter((n) => n.playing).map((n) => n.at), [4])
})
test('a sound card that never answers, or cannot open, does not hold the film back', async () => {
  const r = rig(); r.gate.resume = new Promise(() => {}); await r.player.play(4, 6); assert.equal(r.video.paused, false)
  const s = rig(); globalThis.AudioContext = class { constructor() { throw new Error('no sound card') } }; await s.player.play(4, 6); assert.equal(s.video.paused, false)
})
test('a film with no voice, or with the voice off, plays without opening the sound card', async () => {
  let opened = 0; const r = rig(); const Card = globalThis.AudioContext; globalThis.AudioContext = class extends Card { constructor() { super(); opened++ } }
  r.player.setVoice(false); await r.player.play(0); await tick(); r.player.pause(); r.player.setVoice(true); r.change([{ take: null, placed: null }]); await r.player.play(0); await tick(); assert.equal(opened, 0)
})
test('pause pressed while the sound card opens: the film neither starts nor moves', async () => {
  const r = rig(); let go; r.gate.resume = new Promise((ok) => (go = ok)); const p = r.player.play(4, 6); await tick(); r.player.pause(); go(); await p; await tick(); assert.equal(r.video.paused, true); assert.equal(r.video.currentTime, 0)
})
test('a sound card that did not answer once is not waited for again', async () => {
  const r = rig(); r.gate.resume = new Promise(() => {}); await r.player.play(4, 6); r.player.pause(); const t = Date.now(); await r.player.play(4, 6); assert.ok(Date.now() - t < 200, `${Date.now() - t} ms`); assert.equal(r.video.paused, false)
})
test('the sound card is asked for in the press itself, at every press: some browsers allow sound only then', async () => {
  const r = rig(); let asked = 0; const Card = globalThis.AudioContext; globalThis.AudioContext = class extends Card { resume() { asked++; return new Promise(() => {}) } }
  const a = r.player.play(4, 6); assert.equal(asked, 1, 'before anything is waited for'); await a; r.player.pause(); const before = asked; const b = r.player.play(4, 6); assert.equal(asked, before + 1, 'also when it was silent before'); await b; assert.equal(r.video.paused, false)
})
test('one stretch ends at its end, also while the page is out of sight and no picture is shown', async () => {
  const r = rig(); await r.player.play(4, 6); r.video.currentTime = 5.9; r.video.dispatchEvent(new Event('timeupdate')); assert.equal(r.video.paused, false); r.video.currentTime = 6.1; r.video.dispatchEvent(new Event('timeupdate')); assert.equal(r.video.paused, true)
  await r.player.play(); r.video.currentTime = 9; r.video.dispatchEvent(new Event('timeupdate')); assert.equal(r.video.paused, false, 'the end of an old stretch does not stop the next play')
})
test('with the voice off nothing is heard and nothing is waited for; turned on while the film runs, it is heard from there', async () => {
  const r = rig(); r.player.setVoice(false); r.gate.sound = new Promise(() => {}); await r.player.play(4, 6); await tick(); assert.equal(r.video.paused, false); assert.deepEqual(r.heard(), []); assert.equal(r.player.voiceOn, false)
  const s = rig(); s.player.setVoice(false); await s.player.play(4, 6); s.video.currentTime = 5; s.player.setVoice(true); await tick(); assert.deepEqual(s.sounds.filter((n) => n.playing).map((n) => n.at), [5])
})
test('an earlier stretch chosen while a later one plays: the picture that was still on its way does not stop it', async () => {
  const r = rig(); let frame = null; Object.assign(r.video, { requestVideoFrameCallback: (f) => { frame = f; return 1 }, cancelVideoFrameCallback: () => {} }); const show = (mediaTime) => frame(0, { mediaTime })
  await r.player.play(20.6, 24.8); r.video.currentTime = 22; show(22); await r.player.play(4, 6.9); assert.equal(r.video.currentTime, 4); show(22.03); assert.equal(r.video.paused, false, 'a picture of the old place')
  r.video.currentTime = 6.88; show(6.9); assert.equal(r.video.paused, true, 'and it still ends at its own end')
})
test('a sound card that opens late says so, once it can be heard', async () => {
  const r = rig(); let go, late = 0; const Card = globalThis.AudioContext; globalThis.AudioContext = class extends Card { state = 'suspended'; async resume() { await new Promise((ok) => (go = ok)); this.state = 'running' } }
  assert.equal(await r.player.wake(() => late++), false); assert.equal(late, 0); go(); await tick(); assert.equal(late, 1)
  const s = rig(); globalThis.AudioContext = class extends Card { state = 'running' }; assert.equal(await s.player.wake(() => late++), true); await tick(); assert.equal(late, 1, 'nothing more to say when it opened at once')
})
