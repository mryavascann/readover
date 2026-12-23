import test from 'node:test'
import assert from 'node:assert/strict'
import { createStudio } from '../web/app/studio.js'

const RATE = 1000
/** Two seconds of tone, so the words fill the whole file. */
const sound = (text, seconds = 2) => { const data = new Float32Array(seconds * RATE); for (let i = 0; i < data.length; i++) data[i] = Math.sin(i / 3) * 0.3; return { duration: seconds, sampleRate: RATE, text, getChannelData: () => data } }
const code = (c) => Object.assign(new Error(c), { code: c })
function rig({ drafts = ['He invented a pencil.', 'Writing has changed.'], seconds = 12, says = {}, read, moves } = {}) {
  const calls = { read: 0, spoken: [], live: 0, mixed: null }
  const still = (n) => Array(n).fill(0.1), busy = (n) => Array(n).fill(8)
  const motion = moves ?? [...still(5), ...busy(50), ...still(10), ...busy(50), ...still(5)]
  const studio = createStudio({
    film: { look: async () => ({ seconds, width: 640, height: 480, hasSound: false }), signingIn: async (b, { onProgress }) => { onProgress(0.5); return { hz: 10, moves: motion } }, pieceOf: async (b, s, e) => ({ s, e }), withVoice: async (b, v) => ({ video: b, v }) },
    readClip: read ?? (async () => [{ start: 0, end: 1, text: drafts[calls.read++] }]),
    speak: async (text, voice) => { calls.spoken.push(text); return { bytes: new Uint8Array(1), buffer: sound(text), heard: (says[text] ?? [text])[0] } },
    listen: async (buffers) => { calls.live++; return buffers.map((b) => (says[b.text] ?? [b.text, b.text])[1]) },
    mix: async (parts, s) => (calls.mixed = { parts, s }),
  })
  return { studio, calls, get s() { return studio.state }, line: (i) => studio.state.lines[i] }
}
const open = async (o) => { const r = rig(o); await r.studio.openFile({ name: 'my.mp4', size: 1000 }); return r }
const drafted = async (o) => { const r = await open(o); r.studio.agree(); await r.studio.read(); return r }

test('opens a film, finds the sentences, and sends nothing until asked', async () => {
  const r = await open(); assert.equal(r.s.phase, 'marking'); assert.equal(r.s.lines.length, 2); assert.equal(r.calls.read, 0); assert.equal(r.s.source, 'own')
})
test('nothing is sent before the visitor has agreed', async () => {
  const r = await open(); await r.studio.read(); assert.equal(r.calls.read, 0); assert.equal(r.s.problem, 'not_agreed')
})
test('a film that is too long is refused with the reason', async () => { const r = await open({ seconds: 121 }); assert.equal(r.s.problem, 'film_too_long'); assert.equal(r.s.phase, 'empty') })
test('a film with no movement asks the signer to mark the sentences, not a blank page', async () => { const r = await open({ moves: Array(120).fill(0.1) }); assert.equal(r.s.phase, 'marking'); assert.equal(r.s.lines.length, 1); assert.equal(r.s.problem, 'no_signing_found') })
test('drafts arrive line by line and wait for approval', async () => {
  const r = await drafted(); assert.equal(r.s.phase, 'editing'); assert.deepEqual(r.s.lines.map((l) => [l.draft, l.text, l.approved, l.read]), [['He invented a pencil.', 'He invented a pencil.', false, 'done'], ['Writing has changed.', 'Writing has changed.', false, 'done']])
})
test('one part that cannot be read does not lose the other, and can be typed', async () => {
  let n = 0; const r = await drafted({ read: async () => { if (n++) throw code('unreadable'); return [{ text: 'One.' }] } }); assert.deepEqual(r.s.lines.map((l) => l.read), ['done', 'failed']); assert.equal(r.line(1).code, 'unreadable')
  r.studio.setText(r.line(1).id, 'Typed by me.'); r.studio.approve(r.line(1).id); assert.equal(r.line(1).approved, true)
})
test('an empty reading is not passed off as a sentence', async () => { const r = await drafted({ read: async () => [] }); assert.equal(r.line(0).read, 'empty'); assert.equal(r.line(0).text, ''); r.studio.approve(r.line(0).id); assert.equal(r.line(0).approved, false) })
test('only approved lines are voiced', async () => {
  const r = await drafted(); r.studio.approve(r.line(0).id); await r.studio.voiceAll(); assert.equal(r.s.problem, 'not_approved'); assert.equal(r.calls.spoken.length, 0)
  r.studio.approveAll(); await r.studio.voiceAll(); assert.equal(r.s.problem, null); assert.deepEqual(r.s.lines.map((l) => l.take.verdict), ['none', 'none']); assert.equal(r.calls.live, 1)
})
test('shows where the voice goes quiet while the signing goes on', async () => {
  const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); const l = r.line(0); assert.ok(l.placed.quiet.length === 1 && l.placed.quiet[0].end - l.placed.quiet[0].start > 2.5, JSON.stringify(l.placed)); assert.ok(r.s.quiet > 5)
})
test('changing an approved line drops its voice and its approval, and only that line is voiced again', async () => {
  const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); r.studio.setText(r.line(0).id, 'A new line.'); assert.equal(r.line(0).take, null); assert.equal(r.line(0).approved, false); assert.ok(r.line(1).take)
  r.studio.approveAll(); r.calls.spoken.length = 0; await r.studio.voiceAll(); assert.deepEqual(r.calls.spoken, ['A new line.'])
})
test('choosing the other voice clears every take', async () => { const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); r.studio.setVoice('default-male'); assert.ok(r.s.lines.every((l) => !l.take)) })
test('try again swaps in a take both checks heard right; keep leaves the old one and stops asking', async () => {
  const text = 'People now write.', says = { [text]: ['Gibel now write.', 'Gi now write.'] }, r = await drafted({ drafts: [text, 'Fine.'], says }); r.studio.approveAll(); await r.studio.voiceAll()
  assert.equal(r.line(0).take.verdict, 'different'); assert.equal(r.s.open, 1); await r.studio.again(r.line(0).id); assert.equal(r.line(0).take.verdict, 'none'); assert.equal(r.line(0).text, text); assert.equal(r.s.open, 0)
})
test('try again that finds nothing says so and keeps what was there', async () => {
  const text = 'People now write.', r = await drafted({ drafts: [text, 'Fine.'], says: Object.fromEntries([text, 'People, now write.', '... People now write.'].map((t) => [t, ['Gibel now write.', 'Gi now write.']])) }); r.studio.approveAll(); await r.studio.voiceAll(); const old = r.line(0).take
  await r.studio.again(r.line(0).id); assert.equal(r.line(0).take, old); assert.equal(r.line(0).noneBetter, true); r.studio.keep(r.line(0).id); assert.equal(r.s.open, 0)
})
test('marks can be moved, cut and joined before and after reading; a changed part must be read again', async () => {
  const r = await drafted(), [a, b] = r.s.lines; r.studio.cut(3); assert.equal(r.s.lines.length, 3); assert.equal(r.line(0).read, 'no'); assert.equal(r.line(2).id, b.id); assert.equal(r.line(2).text, 'Writing has changed.')
  r.studio.join(a.id); assert.equal(r.s.lines.length, 2); r.studio.move(b.id, 'start', 0.1); assert.equal(r.line(1).text, 'Writing has changed.', 'a small nudge keeps the words')
})
test('downloads: captions need only words; the film carries the voice where the page showed it', async () => {
  const r = await drafted(); r.studio.approveAll(); assert.match(r.studio.captions('vtt'), /^WEBVTT[\s\S]*He invented a pencil\./); await r.studio.voiceAll(); const f = await r.studio.film(); assert.equal(f.video.name, 'my.mp4'); assert.equal(r.calls.mixed.parts.length, 2); assert.ok(Math.abs(r.calls.mixed.parts[0].at - r.line(0).placed.voice.start) < 0.001); assert.match(r.studio.sheet(new Date(0)), /Voice check for my\.mp4/)
})
test('stop ends the work and leaves the finished lines', async () => {
  let n = 0; const r = await open({ read: (c, signal) => new Promise((ok, no) => { if (n++) signal.addEventListener('abort', () => no(code('stopped'))); else ok([{ text: 'One.' }]) }) }); r.studio.agree(); const job = r.studio.read(); await new Promise((s) => setTimeout(s, 5)); r.studio.stop(); await job
  assert.deepEqual(r.s.lines.map((l) => l.read), ['done', 'no']); assert.equal(r.s.busy, null)
})
test('the example opens finished, from a recording, and says so; running it live voices the same lines for real', async () => {
  const r = rig({ says: {} }), take = (say, recorded, live) => ({ say, recorded, live, audio: 'x.mp3' })
  const example = { film: 'pencil.mp4', name: 'Pencil', when: '23 December 2026', voice: 'default-female', seconds: 12, width: 4, height: 3, hz: 10, moves: [...Array(60).fill(8), ...Array(60).fill(8)], lines: [{ start: 0, end: 6, draft: 'D1', text: 'People now write.', take: take('People now write.', 'Gibel now write.', 'Gi now write.'), again: [take('People now write.', 'People now write.', 'People now write.')] }, { start: 6, end: 12, draft: 'D2', text: 'Fine.', take: take('Fine.', 'Fine.', 'Fine.') }] }
  await r.studio.openExample(example, { blob: { name: 'pencil.mp4' }, sound: async () => ({ bytes: new Uint8Array(1), buffer: sound('') }) })
  assert.equal(r.s.phase, 'editing'); assert.equal(r.s.recorded, '23 December 2026'); assert.equal(r.line(0).take.verdict, 'different'); assert.equal(r.s.source, 'example')
  await r.studio.again(r.line(0).id); assert.equal(r.line(0).take.verdict, 'none'); assert.equal(r.calls.spoken.length, 0, 'the recorded second take is used')
  r.studio.agree(); await r.studio.runLive(); assert.equal(r.s.recorded, null); assert.deepEqual(r.calls.spoken, ['People now write.', 'Fine.'])
})
