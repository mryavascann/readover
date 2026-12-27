import test from 'node:test'
import assert from 'node:assert/strict'
import { createStudio, unread } from '../web/app/studio.js'

const RATE = 1000
/** Two seconds of tone, so the words fill the whole file. */
const sound = (text, seconds = 2) => { const data = new Float32Array(seconds * RATE); for (let i = 0; i < data.length; i++) data[i] = Math.sin(i / 3) * 0.3; return { duration: seconds, sampleRate: RATE, text, getChannelData: () => data } }
const code = (c) => Object.assign(new Error(c), { code: c })
function rig({ drafts = ['He invented a pencil.', 'Writing has changed.'], seconds = 12, says = {}, read, moves, no, lasts = {} } = {}) { // `lasts`: how long the voice takes for a text, when not 2 seconds; several for one text are said in turn
  const calls = { read: 0, spoken: [], live: 0, mixed: null }
  const still = (n) => Array(n).fill(0.1), busy = (n) => Array(n).fill(8)
  const motion = moves ?? [...still(5), ...busy(50), ...still(10), ...busy(50), ...still(5)]
  const studio = createStudio({
    film: { look: async () => ({ seconds, width: 640, height: 480, hasSound: false }), signingIn: async (b, { onProgress }) => { onProgress(0.5); return { hz: 10, moves: motion } }, pieceOf: async (b, s, e) => ({ s, e }), withVoice: async (b, v) => ({ video: b, v }) },
    readClip: read ?? (async () => [{ start: 0, end: 1, text: drafts[calls.read++] }]),
    speak: async (text, voice) => { calls.spoken.push(text); if (no && (no.code ?? typeof no === 'string')) throw code(no.code ?? no); const all = [lasts[text] ?? 2].flat(), n = calls.spoken.filter((t) => t === text).length - 1; return { bytes: new Uint8Array(1), buffer: sound(text, all[Math.min(n, all.length - 1)]), heard: (says[text] ?? [text])[0] } },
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
test('another voice says every line again; if not one line could be voiced, the old voices come back', async () => {
  const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); const old = r.s.lines.map((l) => l.take.n); r.calls.spoken.length = 0; await r.studio.revoice('default-male')
  assert.equal(r.s.voice, 'default-male'); assert.equal(r.calls.spoken.length, 2); assert.ok(r.s.lines.every((l, i) => l.take && l.take.n !== old[i]))
  const no = {}, n = await drafted({ no }); n.studio.approveAll(); await n.studio.voiceAll(); const takes = n.s.lines.map((l) => l.take); no.code = 'daily_limit'; await n.studio.revoice('default-male')
  assert.equal(n.s.problem, 'daily_limit'); assert.equal(n.s.voice, 'default-female'); assert.deepEqual(n.s.lines.map((l) => l.take), takes)
  n.studio.approve(n.line(0).id, false); await n.studio.revoice('default-male'); assert.equal(n.s.problem, 'not_approved'); assert.ok(n.line(1).take)
})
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
  r.studio.join(a.id); assert.equal(r.s.lines.length, 2); r.studio.move([{ id: b.id, edge: 'start' }], 0.1); assert.equal(r.line(1).text, 'Writing has changed.', 'a small nudge keeps the words')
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
const later = () => { let ok, no; const p = new Promise((a, b) => { ok = a; no = b }); return { p, ok, no } }
const tick = () => new Promise((r) => setTimeout(r, 5))
test('a check that finishes after the words were changed does not vouch for the new words', async () => {
  const r = await drafted(), hold = later(); r.studio.approveAll(); const listen = r.calls; let job
  const slow = createStudio({ film: { look: async () => ({ seconds: 12 }), signingIn: async () => ({ hz: 10, moves: [...Array(60).fill(8), ...Array(60).fill(8)] }), pieceOf: async () => ({}) }, readClip: async () => [{ text: 'Stop.' }], speak: async (t) => ({ bytes: [], buffer: sound(t), heard: t }), listen: async (b) => { await hold.p; return b.map((x) => x.text) }, mix: async () => {} })
  await slow.openFile({ name: 'a', size: 1 }); slow.agree(); await slow.read(); slow.approveAll(); job = slow.voiceAll(); await tick(); const id = slow.state.lines[0].id; slow.setText(id, 'Go.'); slow.approve(id); hold.ok(); await job
  assert.equal(slow.state.lines[0].take, null); assert.ok(!/Go\.[\s\S]*No difference found/.test(slow.sheet().split('2. ')[0])); assert.ok(listen)
})
test('a line that is no longer approved is not in the voice, the captions or the sheet', async () => {
  const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); r.studio.approve(r.line(0).id, false); await r.studio.sound(); assert.equal(r.calls.mixed.parts.length, 1); assert.equal(r.line(0).placed, null); assert.ok(!r.studio.captions('srt').includes('invented')); r.studio.approve(r.line(0).id); assert.ok(r.line(0).placed, 'the checked take is still there when it is approved again')
})
test('the film gets the whole checked take', async () => { const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); await r.studio.sound(); assert.deepEqual(r.calls.mixed.parts.map((v) => v.buffer), r.s.lines.map((l) => l.take.buffer)) })
test('a late draft never lands on a part that was cut, and never replaces typed words', async () => {
  const holds = [later(), later()]; let n = 0; const r = await open({ read: () => holds[n++].p }); r.studio.agree(); const job = r.studio.read(); await tick()
  r.studio.cut(3); r.studio.setText(r.line(0).id, 'My own words.'); const second = r.s.lines.at(-1).id; r.studio.setText(second, 'Typed while waiting.'); holds[0].ok([{ text: 'Too late.' }]); holds[1].ok([{ text: 'Second draft.' }]); await job
  assert.equal(r.line(0).text, 'My own words.'); assert.equal(r.line(0).draft, null); assert.equal(r.s.lines.at(-1).text, 'Typed while waiting.'); assert.equal(r.s.lines.at(-1).draft, 'Second draft.')
})
test('parts the signer typed are not sent to be read', async () => { const r = await open(); r.studio.agree(); r.studio.setText(r.line(0).id, 'Mine.'); await r.studio.read(); assert.equal(r.calls.read, 1); assert.equal(r.line(0).text, 'Mine.') })
test('of two films opened quickly, only the last one counts; a film that cannot be used leaves the work alone', async () => {
  const first = later(); let n = 0; const s = createStudio({ film: { look: async (f) => ({ seconds: f.seconds }), signingIn: async (f) => { if (!n++) await first.p; return { hz: 10, moves: Array(f.seconds * 10).fill(8) } } } })
  const a = s.openFile({ name: 'a', size: 1, seconds: 10 }); await tick(); await s.openFile({ name: 'b', size: 1, seconds: 4 }); first.ok(); await a; assert.equal(s.state.name, 'b'); assert.equal(s.state.lines.at(-1).end, 4); assert.equal(s.state.phase, 'marking')
  await s.openFile({ name: 'huge', size: 600_000_000 }); assert.equal(s.state.problem, 'film_too_big'); assert.equal(s.state.name, 'b'); assert.equal(s.state.lines.length, 1)
})
test('every take has its own number, so a player never keeps an old sound', async () => { const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); const old = r.line(0).take.n; await r.studio.revoice('default-male'); assert.ok(old && r.line(0).take.n && r.line(0).take.n !== old) })
test('the example arriving late does not push out a film that was opened meanwhile', async () => {
  const r = rig(), slow = later(), t = { say: 'A.', recorded: 'A.', live: 'A.', audio: 'x' }
  const job = r.studio.openExample({ name: 'Pencil', voice: 'default-female', seconds: 4, hz: 10, moves: Array(40).fill(8), lines: [{ start: 0, end: 4, draft: 'A.', text: 'A.', take: t }] }, { blob: {}, sound: async () => { await slow.p; return { buffer: sound('') } } })
  await r.studio.openFile({ name: 'mine.mp4', size: 1 }); slow.ok(); await job; assert.equal(r.s.name, 'mine.mp4'); assert.equal(r.s.source, 'own')
})
test('running live needs every line approved, and says so without throwing the recording away', async () => { const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); r.studio.approve(r.line(0).id, false); await r.studio.runLive(); assert.equal(r.s.problem, 'not_approved'); assert.ok(r.line(1).take) })
const recording = () => { const t = { say: 'A.', recorded: 'A.', live: 'A.', audio: 'x' }; return { name: 'Pencil', when: '23 December 2026', voice: 'default-female', seconds: 8, hz: 10, moves: Array(80).fill(8), lines: [0, 4].map((s) => ({ start: s, end: s + 4, draft: 'A.', text: 'A.', take: t })) } }
test('when the live run is refused, the reason is said once and the recording comes back', async () => {
  const r = rig({ no: 'daily_limit' }); await r.studio.openExample(recording(), { blob: {}, sound: async () => ({ buffer: sound('') }) }); r.studio.agree(); await r.studio.runLive()
  assert.equal(r.s.problem, 'daily_limit'); assert.equal(r.s.recorded, '23 December 2026'); assert.deepEqual(r.s.lines.map((l) => [l.take?.verdict, l.code, l.busy]), [['none', null, null], ['none', null, null]])
})
test('when nothing could be read for one and the same reason, that reason is also said for the whole film', async () => { const r = await drafted({ read: async () => { throw code('daily_limit') } }); assert.equal(r.s.problem, 'daily_limit'); assert.deepEqual(r.s.lines.map((l) => l.read), ['failed', 'failed']) })
test('stopping a live run is not reported as a failure', async () => { const r = rig({ no: 'stopped' }); await r.studio.openExample(recording(), { blob: {}, sound: async () => ({ buffer: sound('') }) }); r.studio.agree(); await r.studio.runLive(); assert.equal(r.s.problem, null); assert.equal(r.line(0).code, null); assert.equal(r.s.recorded, '23 December 2026') })
test('someone who would rather write the English can skip the reading, and nothing is sent', async () => {
  const r = await open(); r.studio.write(); assert.equal(r.s.phase, 'editing'); assert.equal(r.calls.read, 0); assert.deepEqual(r.s.lines.map((l) => l.read), ['no', 'no'])
  r.studio.setText(r.line(0).id, 'Typed by me.'); r.studio.approveAll(); assert.deepEqual(r.s.lines.map((l) => l.approved), [true, false])
  r.studio.agree(); await r.studio.read(); assert.equal(r.calls.read, 1); assert.equal(r.line(0).text, 'Typed by me.')
})
test('the same words with a space more or less stay approved; the marks stay on the right letters', async () => {
  const says = { 'red car': ['bed car', 'bed car'] }, r = await drafted({ drafts: ['red car', 'Fine.'], says }); r.studio.approveAll(); await r.studio.voiceAll(); const id = r.line(0).id
  r.studio.setText(id, 'red car '); assert.equal(r.line(0).approved, true); assert.ok(r.line(0).take); r.studio.setText(id, '  red car'); assert.equal(r.line(0).text, 'red car'); const [d] = r.line(0).take.result.different; assert.equal(r.line(0).text.slice(d.start, d.end), 'red')
  r.studio.setText(id, 'red car '); assert.match(r.studio.captions('srt'), /red car\n/)
})
test('a voice that arrives for a line whose approval was taken back is not kept', async () => {
  const hold = later(), s = createStudio({ film: { look: async () => ({ seconds: 6 }), signingIn: async () => ({ hz: 10, moves: Array(60).fill(8) }), pieceOf: async () => ({}) }, readClip: async () => [{ text: 'Stop.' }], speak: async (t) => { await hold.p; return { bytes: [], buffer: sound(t), heard: t } }, listen: async (b) => b.map(() => 'Stop.') })
  await s.openFile({ name: 'a', size: 1 }); s.agree(); await s.read(); s.approveAll(); const job = s.voiceAll(); await tick(); s.approve(1, false); hold.ok(); await job; assert.equal(s.state.lines[0].take, null); assert.equal(s.state.live, false)
})
test('words approved while the part was being read are not replaced by the draft', async () => {
  const hold = later(), r = await open({ read: () => hold.p }); r.studio.write(); r.studio.agree(); const id = r.line(0).id; r.studio.setText(id, 'We met.'); const job = r.studio.read(id); await tick(); r.studio.approve(id); hold.ok([{ text: 'We meet.' }]); await job
  assert.equal(r.line(0).text, 'We met.'); assert.equal(r.line(0).approved, true); assert.equal(r.line(0).draft, 'We meet.')
})
test('the parts still to be read are exactly the parts that will be sent', async () => {
  let n = 0; const r = await open({ read: async () => { if (++n === 1) throw code('unreadable'); return n === 2 ? [] : [{ text: 'Read.' }] } }); r.studio.cut(3); r.studio.write(); r.studio.agree(); const [a, b, c] = r.s.lines
  r.studio.setText(a.id, 'Mine.'); await r.studio.read(b.id); await r.studio.read(c.id); assert.deepEqual(r.s.lines.map((l) => l.read), ['no', 'failed', 'empty']); assert.deepEqual(unread(r.s.lines).map((l) => l.id), [b.id]); await r.studio.read(); assert.equal(n, 3); assert.deepEqual(r.s.lines.map((l) => l.text), ['Mine.', 'Read.', ''])
})
test('work that would be lost is counted: marks, words, and paid results, in the example too', async () => {
  const r = await open(); assert.equal(r.s.edits, 0); r.studio.move([{ id: r.line(0).id, edge: 'end' }], -0.1); assert.equal(r.s.edits, 1); r.studio.cut(3); r.studio.join(r.line(0).id); assert.equal(r.s.edits, 3); const n = r.s.edits; r.studio.agree(); await r.studio.read(); assert.ok(r.s.edits > n)
  const e = rig(); await e.studio.openExample(recording(), { blob: {}, sound: async () => ({ buffer: sound('') }) }); assert.equal(e.s.edits, 0); e.studio.setText(1, 'B.'); assert.equal(e.s.edits, 1)
})
test('a voice that was made for the example makes it "run live"', async () => {
  const r = rig(); await r.studio.openExample(recording(), { blob: {}, sound: async () => ({ buffer: sound('') }) }); assert.equal(r.s.live, false); r.studio.agree(); await r.studio.revoice('default-male'); assert.equal(r.s.recorded, null); assert.equal(r.s.live, true)
  const text = 'People now write.', a = await drafted({ drafts: [text, 'Fine.'], says: { [text]: ['Gibel now write.', 'Gi now write.'] } }); a.studio.approveAll(); await a.studio.voiceAll(); const n = a.s.edits; await a.studio.again(a.line(0).id); assert.ok(a.s.edits > n, 'a new try is work too')
})
test('the reading before this one belongs to the same words and the same voice', async () => {
  const text = 'People now write.', says = { [text]: ['Gibel now write.', 'Gi now write.'] }, r = await drafted({ drafts: [text, 'Fine.'], says }); r.studio.approveAll(); await r.studio.voiceAll(); const id = r.line(0).id; await r.studio.again(id); assert.ok(r.line(0).before)
  r.studio.setText(id, 'Something else.'); assert.equal(r.line(0).before, null); await (async () => { r.studio.setText(id, text); r.studio.approveAll(); await r.studio.voiceAll(); await r.studio.again(id) })(); assert.ok(r.line(0).before); await r.studio.revoice('default-male'); assert.equal(r.line(0).before, null)
})
test('joining keeps both sentences, splitting keeps the words, and joining, splitting and removing can be undone', async () => {
  const r = await drafted({ drafts: ['First part.', 'Second part.'] }); r.studio.approveAll(); const [a, b] = r.s.lines; assert.equal(r.s.undo, null)
  r.studio.join(a.id); assert.equal(r.line(0).text, 'First part. Second part.'); assert.equal(r.line(0).approved, false); assert.equal(r.s.undo.what, 'joined'); assert.equal(unread(r.s.lines).length, 0)
  r.studio.undo(); assert.deepEqual(r.s.lines.map((l) => [l.text, l.approved]), [['First part.', true], ['Second part.', true]]); assert.equal(r.s.undo, null)
  r.studio.remove(b.id); assert.equal(r.s.undo.what, 'removed'); r.studio.undo(); assert.equal(r.s.lines.length, 2); r.studio.cut(3); assert.equal(r.line(0).text, 'First part.'); assert.equal(r.line(0).approved, false); assert.equal(r.s.undo.what, 'split')
  r.studio.setText(r.line(0).id, 'Typed since.'); assert.equal(r.s.undo, null, 'an undo never takes back something newer')
})
test('typing a letter and taking it back brings the checked voice back too', async () => {
  const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); const { id, take, text } = r.line(0); r.studio.keep(id)
  r.studio.setText(id, `${text}x`); assert.equal(r.line(0).take, null); r.studio.setText(id, text); assert.equal(r.line(0).take, take); assert.equal(r.line(0).approved, true); assert.equal(r.line(0).kept, true)
  r.studio.setText(id, 'New.'); r.studio.approveAll(); await r.studio.revoice('default-male'); r.studio.setText(id, 'Newer.'); r.studio.setText(id, text); assert.equal(r.line(0).take, null, 'not a voice that is no longer chosen')
})
test('a stop is a stop, whatever the broken-off request reports', async () => {
  const s = createStudio({ film: {}, speak: async (t) => ({ bytes: [], buffer: sound(t), heard: t }), listen: () => new Promise((ok, no) => setTimeout(() => no(code('network')), 20)) })
  await s.openExample(recording(), { blob: {}, sound: async () => ({ buffer: sound('') }) }); s.agree(); const again = s.revoice('default-male'); await tick(); s.stop(); await again; assert.equal(s.state.trouble, null); assert.equal(s.state.problem, null)
})
const taped = () => ({ blob: {}, sound: async () => ({ buffer: sound('') }) })
test('run it live makes the voice first, then has the signing read again, and keeps the approved English', async () => {
  const order = [], r = rig({ read: async () => { order.push('read'); return [{ text: `Read just now, ${order.filter((o) => o === 'read').length}.` }] } }); await r.studio.openExample(recording(), taped()); r.studio.agree()
  r.studio.subscribe((s) => { if (s.busy && order.at(-1) !== s.busy && s.busy !== 'reading') order.push(s.busy) }); await r.studio.runLive()
  assert.deepEqual(order, ['voicing', 'read', 'read']); assert.deepEqual(r.s.lines.map((l) => [l.text, l.approved, l.draft, l.readNow, l.take.verdict]), [['A.', true, 'Read just now, 1.', true, 'none'], ['A.', true, 'Read just now, 2.', true, 'none']]); assert.equal(r.s.live, true); assert.equal(r.s.recorded, null)
})
test('run it live: a refused reading or a stop keeps the voices that were made, and old drafts are never called new', async () => {
  const no = rig({ read: async () => { throw code('daily_limit') } }); await no.studio.openExample(recording(), taped()); no.studio.agree(); const old = no.s.lines.map((l) => l.draft); await no.studio.runLive()
  assert.equal(no.s.problem, 'daily_limit'); assert.deepEqual(no.s.lines.map((l) => [l.take.verdict, l.draft, Boolean(l.readNow)]), old.map((d) => ['none', d, false]))
  const st = rig({ read: (c, signal) => new Promise((ok, x) => signal.addEventListener('abort', () => x(code('stopped')))) }); await st.studio.openExample(recording(), taped()); st.studio.agree(); const job = st.studio.runLive(); while (st.s.busy !== 'reading') await tick(); st.studio.stop(); await job
  assert.equal(st.s.problem, null); assert.equal(st.s.busy, null); assert.ok(st.line(0).take); assert.ok(!st.line(0).readNow)
})
test('run it live: a stop while the voice is made does not go on to the reading, and a refused voice brings the recording back', async () => {
  const calls = { read: 0 }, s = createStudio({ film: { pieceOf: async () => ({}) }, readClip: async () => { calls.read++; return [] }, speak: (t, v, signal) => new Promise((ok, no) => signal.addEventListener('abort', () => no(code('network')))), listen: async () => [] })
  await s.openExample(recording(), taped()); s.agree(); const job = s.runLive(); await tick(); s.stop(); await job; assert.equal(calls.read, 0); assert.equal(s.state.recorded, '23 December 2026'); assert.equal(s.state.problem, null); assert.ok(s.state.lines[0].take)
  const no = rig({ no: 'out_of_credit' }); await no.studio.openExample(recording(), taped()); no.studio.agree(); await no.studio.runLive(); assert.equal(no.calls.read, 0); assert.equal(no.s.problem, 'out_of_credit'); assert.equal(no.s.recorded, '23 December 2026')
})
test('one line can be given a voice on its own', async () => {
  const r = await drafted(); r.studio.approve(r.line(1).id); await r.studio.voiceAll(r.line(1).id); assert.equal(r.s.problem, null); assert.deepEqual(r.calls.spoken, ['Writing has changed.']); assert.equal(r.line(0).take, null); assert.equal(r.line(1).take.verdict, 'none')
})
test('checks that disagree wait for a decision too, like a different word', async () => {
  const r = await open({ says: { 'He invented a pencil.': ['He invented a pencil.', 'He invented a stencil.'] } }); r.studio.agree(); await r.studio.read(); r.studio.approveAll(); await r.studio.voiceAll(); assert.equal(r.line(0).take.verdict, 'two-ways'); assert.equal(r.s.open, 1); r.studio.keep(r.line(0).id); assert.equal(r.s.open, 0)
})
test('spread is the same voice said more slowly, in one piece: the film gets it, the sheet says so, and it can be taken back', async () => {
  const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); const first = r.line(0).placed, { id } = r.line(0); assert.ok(r.studio.canSpread(id)); assert.ok(!r.studio.sheet().includes('slowed')); await r.studio.spread(id, true)
  const now = r.line(0).placed, long = (v) => v.end - v.start; assert.equal(r.line(0).wide, true); assert.equal(now.voice.start, first.voice.start); assert.ok(Math.abs(long(now.voice) / long(first.voice) - 1.3) < 0.03, `${long(now.voice)}`); assert.ok(now.still < first.still); assert.ok(now.voice.end <= r.line(0).end)
  await r.studio.sound(); assert.equal(r.calls.mixed.parts.length, 2); assert.equal(r.calls.mixed.parts[0].buffer, r.line(0).take.calm.buffer); assert.ok(Math.abs(r.calls.mixed.parts[0].buffer.duration - 2.6) < 0.05); assert.match(r.studio.sheet(), /1\. [\s\S]*the same voice, slowed down to 1\.3 times its length\.[\s\S]*2\. /)
  await r.studio.spread(id, false); assert.deepEqual(r.line(0).placed.voice, first.voice); await r.studio.sound(); assert.equal(r.calls.mixed.parts[0].buffer, r.line(0).take.buffer)
})
test('when a mark is moved, a slower voice follows the new length of its sentence, and gives up when there is no room left', async () => {
  const r = await drafted(); r.studio.approveAll(); await r.studio.voiceAll(); await r.studio.spreadAll(true); const { id, start } = r.line(0), to = (end) => r.studio.move([{ id, edge: 'end' }], start + end - r.line(0).end), long = () => r.line(0).placed.voice.end - r.line(0).placed.voice.start
  to(2.4); assert.equal(r.line(0).wide, true); assert.ok(long() <= 2.41 && long() > 2.2, `${long()}`); assert.equal(r.line(0).placed.voice.buffer, r.line(0).take.calm.buffer); assert.match(r.studio.sheet().split('2. ')[0], /slowed down to 1\.(1\d|2) times/)
  to(2.05); assert.equal(r.line(0).wide, false); assert.equal(r.line(0).placed.voice.buffer, r.line(0).take.buffer); assert.equal(r.studio.canSpread(id), false); assert.ok(!r.studio.sheet().split('2. ')[0].includes('slowed')); assert.equal(r.line(1).wide, true, 'the other one stays as it is')
})
test('a voice that has to wait for the one before it is only slowed down as far as its own signing still goes', async () => {
  const still = (n) => Array(n).fill(0.1), r = await drafted({ moves: [...still(5), ...Array(16).fill(8), ...still(8), ...Array(24).fill(8), ...still(67)] }); r.studio.approveAll(); await r.studio.voiceAll(); await r.studio.spreadAll(true)
  for (const l of r.s.lines) assert.ok(l.placed.voice.end <= Math.max(l.end, l.placed.voice.start + 2) + 0.02, JSON.stringify([l.start, l.end, l.placed.voice.start, l.placed.voice.end]))
})
test('a voice that already takes as long as the signing is not called spread', async () => {
  const still = (n) => Array(n).fill(0.1), r = await drafted({ moves: [...still(5), ...Array(14).fill(8), ...still(44), ...Array(50).fill(8), ...still(7)] }); r.studio.approveAll(); await r.studio.voiceAll(); const { id } = r.line(0); assert.ok(r.line(0).end - r.line(0).start < 2.2, `${r.line(0).end - r.line(0).start}`); await r.studio.spread(id, true); assert.equal(r.line(0).wide, false); assert.equal(r.studio.canSpread(id), false); assert.equal(r.calls.spoken.length, 2, 'nothing is said again for it')
})

test('run it live is one job from the first voice to the last reading: nothing in between looks finished, and a warning about the checks stays', async () => {
  const seen = [], s = createStudio({ film: { pieceOf: async () => ({}) }, readClip: async () => [{ text: 'Read.' }], speak: async (t) => ({ bytes: [], buffer: sound(t), heard: t }), listen: async () => { throw code('no_second_check') } })
  await s.openExample(recording(), taped()); s.agree(); s.subscribe((x) => seen.push([x.busy, x.step, x.trouble])); await s.runLive(); const from = seen.findIndex(([b]) => b), to = seen.findLastIndex(([b]) => b)
  assert.ok(seen.slice(from, to).every(([b]) => b), 'busy all the way'); assert.deepEqual([...new Set(seen.filter(([b]) => b).map(([b, n]) => `${b} ${n}`))], ['voicing 1', 'reading 2']); assert.equal(seen.at(-1)[1], null)
  assert.ok(seen.filter(([b, , t]) => b === 'reading').every(([, , t]) => t === 'no_second_check')); assert.equal(s.state.trouble, 'no_second_check')
})
test('try again that could not even start says why, and can be pressed again', async () => {
  const text = 'People now write.', no = {}, r = await drafted({ drafts: [text, 'Fine.'], says: { [text]: ['Gibel now write.', 'Gi now write.'] }, no }); r.studio.approveAll(); await r.studio.voiceAll(); no.code = 'out_of_credit'; await r.studio.again(r.line(0).id)
  assert.equal(r.s.problem, 'out_of_credit'); assert.equal(r.line(0).noneBetter, false); assert.equal(r.line(0).take.verdict, 'different')
})
test('tries that only one check could hear are not called failed tries', async () => {
  const text = 'People now write.'; let up = true; const s = createStudio({ film: { look: async () => ({ seconds: 6 }), signingIn: async () => ({ hz: 10, moves: Array(60).fill(8) }), pieceOf: async () => ({}) }, readClip: async () => [{ text }], speak: async (t) => ({ bytes: [], buffer: sound(t), heard: t === text && up ? 'Gibel now write.' : t }), listen: async (b) => { if (!up) throw code('no_second_check'); return b.map(() => 'Gi now write.') } })
  await s.openFile({ name: 'a', size: 1 }); s.agree(); await s.read(); s.approveAll(); await s.voiceAll(); up = false; await s.again(1); assert.equal(s.state.trouble, 'no_second_check'); assert.equal(s.state.lines[0].noneBetter, false); assert.ok(s.state.lines[0].tried.length)
})
test('a mark that two sentences share moves for both in one step, and only as far as both can go', async () => {
  const r = await open({ moves: Array(120).fill(8), seconds: 12 }); r.studio.cut(6); const [a, b] = r.s.lines, both = [{ id: a.id, edge: 'end' }, { id: b.id, edge: 'start' }]; let split = false; const off = r.studio.subscribe((s) => { split ||= s.lines[0].end !== s.lines[1].start })
  r.studio.move(both, 0.1); assert.ok(Math.abs(r.line(0).end - 6.1) < 1e-9); r.studio.move(both, 9); assert.equal(r.line(0).end, r.line(1).start); assert.ok(Math.abs(r.line(0).end - 11) < 1e-9); r.studio.move(both, -20); assert.equal(r.line(0).end, r.line(1).start); assert.ok(Math.abs(r.line(0).end - (r.line(0).start + 1)) < 1e-9); off(); assert.equal(split, false, 'never apart, not even for a moment')
})
test('the page knows when the example was touched, so there is always a way back to it', async () => {
  const r = rig(); await r.studio.openExample(recording(), taped()); assert.equal(r.s.touched, false); r.studio.keep(1); assert.equal(r.s.touched, true); await r.studio.openExample(recording(), taped()); assert.equal(r.s.touched, false)
})
test('the sheet names the parts without English and counts them, so its numbers are the numbers on the page', async () => {
  const r = await drafted({ drafts: ['', 'Second.'] }); r.studio.approveAll(); await r.studio.voiceAll(); const sheet = r.studio.sheet(new Date(0)); assert.match(sheet, /1\. 0:0\d to [\s\S]*No English here, so no caption and no voice\.[\s\S]*2\. 0:0\d to [\s\S]*Approved: Second\./)
})
test('a voice change that is cut short brings back every voice that was there', async () => {
  const slow = createStudio({ film: {}, readClip: async () => [], listen: async (b) => b.map(() => 'A.'), speak: (() => { let n = 0; return async (t) => { if (n++) throw code('out_of_credit'); return { bytes: [], buffer: sound(t), heard: t } } })() })
  await slow.openExample(recording(), taped()); slow.agree(); const old = slow.state.lines.map((l) => l.take); await slow.revoice('default-male')
  assert.equal(slow.state.problem, 'out_of_credit'); assert.deepEqual(slow.state.lines.map((l) => l.take), old); assert.equal(slow.state.voice, 'default-female'); assert.equal(slow.state.back, true)
  const s = createStudio({ film: {}, readClip: async () => [], speak: async (t) => ({ bytes: [], buffer: sound(t), heard: t }), listen: () => new Promise((ok, x) => setTimeout(() => x(code('network')), 20)) })
  await s.openExample(recording(), taped()); s.agree(); const was = s.state.lines.map((l) => l.take), job = s.revoice('default-male'); await tick(); s.stop(); await job; assert.deepEqual(s.state.lines.map((l) => l.take), was); assert.equal(s.state.back, true); assert.equal(s.state.problem, null)
})
test('one line that cannot get the new voice does not take the others back', async () => {
  let n = 0; const s = createStudio({ film: {}, readClip: async () => [], listen: async (b) => b.map(() => 'A.'), speak: async (t) => { if (n++) throw code('too_long'); return { bytes: [], buffer: sound(t), heard: t } } })
  await s.openExample(recording(), taped()); s.agree(); await s.revoice('default-male'); assert.equal(s.state.voice, 'default-male'); assert.equal(s.state.lines.filter((l) => l.take).length, 1); assert.equal(s.state.back, false)
})
test('an approval that is missing is named before the notice, and the message goes when it is given', async () => {
  const r = await open(); for (const l of r.s.lines) r.studio.setText(l.id, 'Typed.'); r.studio.approve(r.line(0).id); await r.studio.revoice('default-male'); assert.equal(r.s.problem, 'not_approved'); r.studio.approveAll(); assert.equal(r.s.problem, null)
})
test('the recorded tries of the example are used once; the next press is a real one', async () => {
  const e = recording(), good = { say: 'A.', recorded: 'A.', live: 'A.', audio: 'x' }, bad = { ...good, recorded: 'B.', live: 'B.' }; e.lines[0].take = bad; e.lines[0].again = [good]; const r = rig(); await r.studio.openExample(e, taped()); const id = r.line(0).id
  await r.studio.again(id); assert.equal(r.line(0).take.verdict, 'none'); assert.equal(r.line(0).again, undefined); assert.equal(r.calls.spoken.length, 0)
})
test('a voice change that the service cannot finish brings the old voices back, whatever the passing reason', async () => {
  for (const why of ['busy', 'network', 'unavailable', 'too_slow']) {
    let n = 0; const s = createStudio({ film: {}, readClip: async () => [], listen: async (b) => b.map(() => 'A.'), speak: async (t) => { if (n++) throw code(why); return { bytes: [], buffer: sound(t), heard: t } } })
    await s.openExample(recording(), taped()); s.agree(); const old = s.state.lines.map((l) => l.take); await s.revoice('default-male')
    assert.deepEqual(s.state.lines.map((l) => l.take), old, why); assert.equal(s.state.voice, 'default-female', why); assert.equal(s.state.back, true, why); assert.equal(s.state.problem, why); assert.deepEqual(s.state.lines.map((l) => l.code), [null, null], why)
  }
})
test('typing in one line while the voices change does not cost the other lines their voice', async () => {
  const slow = () => createStudio({ film: {}, readClip: async () => [], speak: async (t) => ({ bytes: [], buffer: sound(t), heard: t }), listen: () => new Promise((ok, x) => setTimeout(() => x(code('network')), 20)) })
  const s = slow(); await s.openExample(recording(), taped()); s.agree(); const [a, b] = s.state.lines.map((l) => l.take), words = s.state.lines[0].text, job = s.revoice('default-male'); await tick(); s.setText(s.state.lines[0].id, 'New words.'); s.stop(); await job
  assert.equal(s.state.lines[1].take, b); assert.equal(s.state.voice, 'default-female'); assert.equal(s.state.back, true); assert.equal(s.state.lines[0].text, 'New words.'); assert.equal(s.state.lines[0].approved, false); assert.equal(s.state.lines[0].take, null); assert.equal(s.state.touched, true)
  s.setText(s.state.lines[0].id, words); assert.equal(s.state.lines[0].take, a, 'the old words bring their old voice back')
  const c = slow(); await c.openExample(recording(), taped()); c.agree(); const last = c.state.lines[1].take, change = c.revoice('default-male'); await tick(); c.remove(c.state.lines[0].id); c.stop(); await change
  assert.equal(c.state.lines.length, 1); assert.equal(c.state.lines[0].take, last); assert.equal(c.state.voice, 'default-female')
})
test('a voice change that worked keeps the new voices, also when one line was typed in meanwhile', async () => {
  const s = createStudio({ film: {}, readClip: async () => [], speak: async (t) => ({ bytes: [], buffer: sound(t), heard: t }), listen: (b) => new Promise((ok) => setTimeout(() => ok(b.map(() => 'A.')), 20)) })
  await s.openExample(recording(), taped()); s.agree(); const old = s.state.lines[1].take, job = s.revoice('default-male'); await tick(); s.setText(s.state.lines[0].id, 'New words.'); await job
  assert.equal(s.state.voice, 'default-male'); assert.equal(s.state.back, false); assert.equal(s.state.lines[0].take, null); assert.ok(s.state.lines[1].take && s.state.lines[1].take !== old)
})
test('a first voice that is refused leaves the voice you chose, and nothing is said to be back', async () => {
  for (const stop of [false, true]) {
    const no = stop ? {} : { code: 'busy' }, r = await drafted({ no }); r.studio.approveAll(); const job = r.studio.revoice('default-male'); if (stop) r.studio.stop(); await job
    if (!stop) { assert.equal(r.s.problem, 'busy'); assert.equal(r.line(0).unsaid, 'busy'); assert.equal(r.line(0).take, null) }
    assert.equal(r.s.voice, 'default-male'); assert.equal(r.s.back, false); no.code = undefined; await r.studio.voiceAll(); assert.ok(r.s.lines.every((l) => l.take.voice === 'default-male')); assert.equal(r.line(0).unsaid, null)
  }
})
test('a voice change that fails pays for nothing more, and never shows a result that is then thrown away', async () => {
  let n = 0, live = 0; const s = createStudio({ film: {}, readClip: async () => [], listen: async (b) => { live++; return b.map(() => 'A.') }, speak: async (t) => { if (++n === 2) throw code('daily_limit'); await tick(); return { bytes: [], buffer: sound(t), heard: t } } })
  const e = recording(); e.lines = Array.from({ length: 6 }, (_, i) => ({ ...e.lines[0], start: i * 2, end: i * 2 + 1.5 })); e.seconds = 12
  await s.openExample(e, taped()); s.agree(); const old = s.state.lines.map((l) => l.take), shown = []; s.subscribe((x) => { for (const l of x.lines) if (l.take && !l.busy && !old.includes(l.take)) shown.push(l.id) }); await s.revoice('default-male')
  assert.deepEqual(shown, []); assert.equal(live, 0, 'no second check for voices that are thrown away'); assert.ok(n <= 3, `${n} voices asked for`); assert.deepEqual(s.state.lines.map((l) => l.take), old); assert.equal(s.state.problem, 'daily_limit')
})
test('why a line has no voice is kept apart from why it was not read', async () => {
  let up = false; const r = rig({ read: async () => { throw code('unreadable') } }); await r.studio.openFile({ name: 'my.mp4', size: 1000 }); r.studio.agree(); await r.studio.read(); assert.equal(r.line(0).code, 'unreadable')
  const s = createStudio({ film: { look: async () => ({ seconds: 6 }), signingIn: async () => ({ hz: 10, moves: Array(60).fill(8) }), pieceOf: async () => ({}) }, readClip: async () => { throw code('unreadable') }, listen: async (b) => b.map((x) => x.text), speak: async (t) => { if (!up) throw code('busy'); return { bytes: [], buffer: sound(t), heard: t } } })
  await s.openFile({ name: 'a.mp4', size: 9 }); s.agree(); await s.read(); s.setText(s.state.lines[0].id, 'Typed.'); s.approveAll(); await s.voiceAll(); assert.equal(s.state.lines[0].unsaid, 'busy'); assert.equal(s.state.lines[0].code, 'unreadable'); up = true; await s.voiceAll(); assert.equal(s.state.lines[0].unsaid, null); assert.ok(s.state.lines[0].take)
})
test('a voice chosen before there is any voice is the one every way of making it uses, and a file that cannot be opened does not change it', async () => {
  const no = { code: 'busy' }, r = await drafted({ no }); r.studio.approveAll(); await r.studio.voiceAll(); no.code = undefined; r.studio.choose('default-male'); await r.studio.voiceAll(r.line(0).id); assert.equal(r.line(0).take.voice, 'default-male')
  r.studio.choose('default-female'); assert.equal(r.s.voice, 'default-male', 'once there is a voice, another one is a job of its own')
  const own = await drafted(); own.studio.choose('default-male'); await own.studio.openFile({ name: 'huge.mp4', size: 9e9 }); assert.equal(own.s.problem, 'film_too_big'); assert.equal(own.s.voice, 'default-male')
})
test('having one part read again never throws away English that was typed: the draft comes next to it', async () => {
  let n = 0; const r = await open({ read: async () => [{ text: ['One.', 'Two.', 'New draft.', 'Newer draft.'][n++] }] }); r.studio.agree(); await r.studio.read()
  const id = r.line(0).id; r.studio.move([{ id, edge: 'end' }], -0.3); r.studio.setText(id, 'My own words.'); await r.studio.read(id); assert.equal(r.line(0).text, 'My own words.'); assert.equal(r.line(0).draft, 'New draft.'); assert.equal(r.line(0).beside, true)
  const two = r.line(1).id; await r.studio.read(two); assert.equal(r.line(1).text, 'Newer draft.', 'a draft nobody changed makes room for the new one'); assert.equal(r.line(1).beside, false)
})
test('tries that the service cut short say why', async () => {
  const text = 'People now write.'; let left = Infinity; const s = createStudio({ film: { look: async () => ({ seconds: 6 }), signingIn: async () => ({ hz: 10, moves: Array(60).fill(8) }), pieceOf: async () => ({}) }, readClip: async () => [{ text }], listen: async (b) => b.map(() => 'Gi now write.'), speak: async (t) => { if (left-- <= 0) throw code('daily_limit'); return { bytes: [], buffer: sound(t), heard: 'Gibel now write.' } } })
  await s.openFile({ name: 'a', size: 1 }); s.agree(); await s.read(); s.approveAll(); await s.voiceAll(); left = 1; await s.again(1); assert.equal(s.state.lines[0].tried.length, 1); assert.equal(s.state.lines[0].noneBetter, false); assert.equal(s.state.problem, 'daily_limit')
})
test('when no part could be read, there is a reason for the whole film, also when the parts have different ones', async () => {
  let n = 0; const r = await drafted({ read: async () => { throw code(['unreadable', 'busy'][n++]) } }); assert.equal(r.s.problem, 'busy', 'the one that is not about a single part')
})
test('a key that is refused is not sent again for every sentence: the work ends there and says so once', async () => {
  const still = Array(12).fill(0.1), moves = [...still, ...Array.from({ length: 10 }, () => [...Array(40).fill(8), ...still]).flat()]
  for (const c of ['bad_key', 'key_out_of_credit', 'needs_key', 'out_of_credit']) {
    let sent = 0; const r = await drafted({ moves, seconds: moves.length / 10, read: async () => { sent++; await new Promise((ok) => setTimeout(ok, 2)); throw code(c) } }); assert.ok(r.s.lines.length >= 8, `${r.s.lines.length} sentences`); assert.ok(sent <= 3, `${c}: sent ${sent} times`); assert.equal(r.s.problem, c); assert.ok(r.s.lines.every((l) => l.read === 'failed' && l.code === c))
  }
  let busy = 0; const b = await drafted({ moves, seconds: moves.length / 10, read: async () => { if (busy++ < 2) throw code('busy'); return [{ text: 'One.' }] } }); assert.equal(b.s.lines.filter((l) => l.read === 'failed').length, 2, 'a passing trouble still lets the others through')
  const v = await drafted({ moves, seconds: moves.length / 10, read: async () => [{ text: 'One.' }], no: { code: 'bad_key' } }); v.studio.approveAll(); await v.studio.voiceAll(); assert.ok(v.calls.spoken.length <= 3, `voiced ${v.calls.spoken.length} times`); assert.equal(v.s.problem, 'bad_key')
})
test('all the wrong sentences are tried again as one job, which one press stops', async () => {
  let n = 0; const r = rig({ says: { 'He invented a pencil.': ['He invented a stencil.', 'He invented a stencil.'], 'Writing has changed.': ['Riding has changed.', 'Riding has changed.'] } }); await r.studio.openFile({ name: 'my.mp4', size: 1000 }); r.studio.agree(); await r.studio.read(); r.studio.approveAll(); await r.studio.voiceAll(); assert.equal(r.studio.retry(), 2)
  const busy = []; const off = r.studio.subscribe((s) => { const l = s.lines.find((k) => k.busy === 'trying'); if (l && busy.at(-1) !== l.id) busy.push(l.id); if (busy.length === 1 && !n++) r.studio.stop() }); await r.studio.againAll(); off(); assert.equal(busy.length, 1, 'the second one was not begun'); assert.equal(r.s.busy, null)
})

const WRONG = { 'He invented a pencil.': ['He invented a stencil.', 'He invented a stencil.'], 'Writing has changed.': ['Riding has changed.', 'Riding has changed.'] }
const voicedRig = async (o) => { const r = await drafted({ says: { ...WRONG }, ...o }); r.studio.approveAll(); await r.studio.voiceAll(); return r }
/** Does something the first time a sentence is being tried again. */
const meanwhile = (r, act) => { let done = false; return r.studio.subscribe((s) => { if (!done && s.lines.some((l) => l.busy === 'trying')) { done = true; act(s) } }) }
test('a try that was stopped can be made again: the button that is left does something', async () => {
  let bad = true; const says = new Proxy({}, { get: (_, t) => (bad ? ['Something else.', 'Something else.'] : [t, t]) }), r = await voicedRig({ says }), off = meanwhile(r, () => r.studio.stop()); await r.studio.againAll(); off(); bad = false; const id = r.line(0).id; assert.equal(r.studio.retry(), 2); const tried = []; r.studio.subscribe((s) => { for (const l of s.lines) if (l.busy === 'trying' && !tried.includes(l.id)) tried.push(l.id) }); await r.studio.againAll(); assert.deepEqual(tried, [id, r.line(1).id]); assert.equal(r.studio.retry(), 0)
})
test('a voice that is kept while the others are tried stays, and words that are changed meanwhile stop nothing', async () => {
  const kept = await voicedRig(), voice = kept.line(1).take; let off = meanwhile(kept, () => kept.studio.keep(kept.line(1).id)); await kept.studio.againAll(); off(); assert.equal(kept.line(1).take, voice); assert.equal(kept.line(1).kept, true); assert.deepEqual(kept.line(1).tried, [])
  const typed = await voicedRig(); off = meanwhile(typed, () => typed.studio.setText(typed.line(1).id, 'Writing is new.')); await typed.studio.againAll(); off(); assert.equal(typed.s.problem, null); assert.equal(typed.line(1).take, null)
})
test('the same words typed again bring back what the voice was before, too', async () => {
  let n = 0; const text = 'He invented a pencil.', r = await drafted({ drafts: [text, 'Writing has changed.'] }); r.studio.approveAll(); await r.studio.voiceAll(); assert.deepEqual(r.s.tally.wrong, [0, 0]); assert.equal(r.s.tally.unclear, 0)
  const s = createStudio({ film: {}, readClip: async () => [], listen: async (b) => b.map((x) => x.said), speak: async (t) => { const said = n++ ? t : 'Something else entirely.'; return { bytes: [], buffer: Object.assign(sound(t), { said }), heard: said } } }); await s.openExample(recording(), taped()); s.agree(); await s.revoice('default-male')
  await s.againAll(); const was = s.state.tally.wrong; assert.ok(was[0] > 0 && was[1] < was[0], JSON.stringify(was)); const l = s.state.lines.find((k) => k.before); s.setText(l.id, `${l.text}x`); s.setText(l.id, l.text); assert.deepEqual(s.state.tally.wrong, was)
})
test('what only one check could read, or what the two disagree on, is counted as unclear and not as wrong', async () => {
  const r = await voicedRig({ says: { 'He invented a pencil.': ['He invented a stencil.', 'He invented a pencil.'] } }); assert.deepEqual(r.s.tally.wrong, [0, 0]); assert.equal(r.s.tally.unclear, 1)
  const none = await voicedRig({ says: { 'He invented a pencil.': ['', ''] } }); assert.deepEqual(none.s.tally.wrong, [0, 0]); assert.equal(none.s.tally.unclear, 1)
})

/** Two sentences of five seconds. The first one has a phrase end inside; said with a rest there, it takes longer. */
const HOME = 'We wanted to go home but the last train had already left.', RESTED = 'We wanted to go home... but the last train had already left.', PENCIL = 'He invented a pencil.'
const homeRig = (o) => voicedRig({ drafts: [HOME, PENCIL], says: { [RESTED]: [HOME, HOME] }, lasts: { [RESTED]: [2.5, 3.5, 3] }, ...o })
const lasting = (l) => l.placed.voice.end - l.placed.voice.start

test('spread has the same voice say the sentence again with short pauses; “As it came” brings the first voice back, and going to and fro costs nothing', async () => {
  const r = await homeRig(), { id, take, placed } = r.line(0), n = r.calls.spoken.length; assert.equal(r.studio.asks(id), true); await r.studio.spread(id, true)
  assert.deepEqual(r.calls.spoken.slice(n), [RESTED, RESTED, RESTED]); assert.equal(r.calls.live, 2, 'one more session, for the one that fits best'); let l = r.line(0)
  assert.equal(l.wide, true); assert.equal(l.busy, null); assert.notEqual(l.take, take); assert.equal(l.take.say, RESTED); assert.equal(l.take.verdict, 'none'); assert.equal(l.take.buffer.duration, 3.5); assert.equal(l.plain.take, take); assert.equal(l.text, HOME)
  assert.ok(Math.abs(lasting(l) - 3.5 * 1.3) < 0.08, `${lasting(l)}`); assert.ok(l.placed.voice.end <= l.placed.stop + 0.02); assert.ok(l.placed.still < placed.still); await r.studio.sound(); assert.equal(r.calls.mixed.parts[0].buffer, l.placed.voice.buffer); assert.match(r.studio.sheet(), /Handed to the voice as: We wanted to go home\.\.\. but[\s\S]*Said again with short pauses/)
  await r.studio.spread(id, false); l = r.line(0); assert.equal(l.take, take); assert.equal(l.plain, null); assert.equal(l.wide, false); assert.deepEqual(l.placed.voice, placed.voice); assert.doesNotMatch(r.studio.sheet(), /Said again/)
  assert.equal(r.studio.asks(id), false); await r.studio.spread(id, true); assert.equal(r.line(0).take.say, RESTED); assert.equal(r.calls.spoken.length, n + 3); assert.equal(r.calls.live, 2)
})
test('when no reading passes, the voice there is gets slower, no problem is shown, and it is not said again on the next press', async () => {
  const r = await homeRig({ says: { [RESTED]: ['We wanted to go home but the last plane had already left.', HOME] } }), { id, take } = r.line(0), n = r.calls.spoken.length; await r.studio.spread(id, true); let l = r.line(0)
  assert.equal(l.take, take); assert.equal(l.wide, true); assert.equal(l.plain, null); assert.ok(Math.abs(lasting(l) - 2.6) < 0.05); assert.equal(r.s.problem, null); assert.equal(r.s.trouble, null); assert.equal(r.calls.spoken.length, n + 3)
  await r.studio.spread(id, false); assert.equal(r.studio.asks(id), false); await r.studio.spread(id, true); assert.equal(r.calls.spoken.length, n + 3); assert.equal(r.line(0).wide, true)
})
test('when the service does not answer, spread still makes the voice slower and says nothing is wrong; a later press may ask again', async () => {
  const no = {}, r = await homeRig({ no }); no.code = 'out_of_credit'; const { id, take } = r.line(0); await r.studio.spread(id, true); assert.equal(r.line(0).take, take); assert.equal(r.line(0).wide, true); assert.equal(r.s.problem, null); assert.equal(r.s.trouble, null); assert.equal(r.s.busy, null)
  await r.studio.spread(id, false); no.code = undefined; assert.equal(r.studio.asks(id), true); await r.studio.spread(id, true); assert.equal(r.line(0).take.say, RESTED)
})
test('while a sentence is said again the page can tell what is going on, and stopping leaves everything as it was', async () => {
  const seen = [], r = await homeRig(), { id, take } = r.line(0), off = r.studio.subscribe((s) => { const l = s.lines[0], at = `${s.busy} ${l.busy} ${l.part}`; if (l.busy && seen.at(-1) !== at) seen.push(at) }); await r.studio.spread(id, true); off(); assert.deepEqual(seen, ['spreading spreading 1', 'spreading spreading 2'])
  const q = await homeRig(), first = q.line(0).take; let n = 0; const end = q.studio.subscribe((s) => { if (s.busy === 'spreading' && !n++) queueMicrotask(() => q.studio.stop()) }); await q.studio.spread(q.line(0).id, true); end(); assert.equal(q.line(0).take, first); assert.equal(q.line(0).wide, false); assert.equal(q.line(0).busy, null); assert.equal(q.s.busy, null); assert.equal(q.s.problem, null); await q.studio.spread(q.line(0).id, true); assert.equal(q.line(0).wide, true, 'the button still does what it says'); assert.ok(take)
})
test('all sentences are spread in one press, one after the other, and those that were asked for already are not said again', async () => {
  const r = await homeRig(); assert.equal(r.studio.asks(), true); await r.studio.spreadAll(true); assert.deepEqual(r.s.lines.map((l) => l.wide), [true, true]); assert.equal(r.line(0).take.say, RESTED); assert.equal(r.line(1).plain, null, 'the short one has no phrase end, so nothing new is asked for: the voice it had is slowed down'); const n = r.calls.spoken.length; assert.equal(n, 2 + 3); assert.equal(r.studio.asks(), false); assert.equal(r.studio.room(), 0)
  await r.studio.spreadAll(false); assert.deepEqual(r.s.lines.map((l) => [l.wide, l.plain]), [[false, null], [false, null]]); await r.studio.spreadAll(true); assert.equal(r.calls.spoken.length, n); assert.deepEqual(r.s.lines.map((l) => l.wide), [true, true])
})
test('a calmer reading of a sentence that said a wrong word puts the word right; as it came, the wrong word is back and can still be tried again', async () => {
  const r = await homeRig({ says: { [HOME]: ['We wanted to go home but the last plane had already left.', 'We wanted to go home but the last plane had already left.'], [RESTED]: [HOME, HOME] } }), { id } = r.line(0); assert.equal(r.studio.retry(), 1); assert.deepEqual(r.s.tally.wrong, [1, 1]); await r.studio.spread(id, true); assert.deepEqual(r.s.tally.wrong, [1, 0]); assert.equal(r.s.open, 0); assert.equal(r.studio.retry(), 0)
  await r.studio.spread(id, false); assert.deepEqual(r.s.tally.wrong, [1, 1]); assert.equal(r.studio.retry(), 1); r.studio.keep(id); await r.studio.spread(id, true); assert.equal(r.line(0).kept, false, 'it was the other voice that was kept'); await r.studio.spread(id, false); assert.equal(r.line(0).kept, true)
})
test('when a mark is moved and the calmer reading has no room any more, the voice that came first is there again, slower if it can be', async () => {
  const r = await homeRig(), { id, start, take } = r.line(0), to = (end) => r.studio.move([{ id, edge: 'end' }], start + end - r.line(0).end); await r.studio.spread(id, true)
  to(3.8); assert.equal(r.line(0).take.say, RESTED); assert.ok(lasting(r.line(0)) <= 3.81); assert.equal(r.line(0).wide, true); to(3.55); assert.equal(r.line(0).take.say, RESTED, 'it still fits as it is'); assert.equal(r.line(0).wide, true); assert.ok(Math.abs(lasting(r.line(0)) - 3.5) < 0.03)
  to(3); assert.equal(r.line(0).take, take); assert.equal(r.line(0).plain, null); assert.equal(r.line(0).wide, true); assert.ok(lasting(r.line(0)) <= 2.61); to(2); assert.equal(r.line(0).wide, false)
})
test('new words, another voice and a new try leave no calmer reading behind', async () => {
  const r = await homeRig(), { id } = r.line(0); await r.studio.spread(id, true); const calm = r.line(0).take; r.studio.setText(id, 'Something else.'); assert.equal(r.line(0).take, null); assert.equal(r.line(0).plain, null); r.studio.setText(id, HOME); assert.equal(r.line(0).take, calm); assert.ok(r.line(0).plain); await r.studio.spread(id, false); assert.equal(r.line(0).take.say, HOME); await r.studio.spread(id, true)
  await r.studio.revoice('default-male'); assert.equal(r.line(0).plain, null); assert.equal(r.line(0).wide, false); assert.equal(r.line(0).take.voice, 'default-male'); assert.equal(r.studio.asks(id), true)
})
test('the recorded example has its calmer readings with it: they open at once, without a key, a notice or a call, also after another recording was opened', async () => {
  const t = (say, heard, audio) => ({ say, recorded: heard, live: heard, audio }), e = { ...recording(), seconds: 12, moves: Array(120).fill(8), lines: [{ start: 0, end: 6, draft: 'D', text: HOME, take: t(HOME, 'We wanted to go home but the last plane had already left.', 'a'), again: [t(HOME, HOME, 'b')], spread: { ...t(RESTED, HOME, 'c'), most: 1.12 } }, { start: 6, end: 12, draft: 'D', text: PENCIL, take: t(PENCIL, PENCIL, 'd') }] }, long = { a: 2, b: 2.2, c: 4, d: 2 }
  const r = rig(); await r.studio.openExample(e, { blob: {}, sound: async (n) => ({ buffer: sound('', long[n]) }) }); const { id } = r.line(0); assert.equal(r.studio.agreed, false); assert.equal(r.studio.asks(id), false); await r.studio.spread(id, true); let l = r.line(0)
  assert.equal(l.take.say, RESTED); assert.equal(l.take.verdict, 'none'); assert.ok(Math.abs(lasting(l) - 4 * 1.12) < 0.05, `${lasting(l)}: as slow as it was when it was chosen`); assert.equal(r.s.problem, null); await r.studio.spread(id, false); await r.studio.again(id); assert.equal(r.line(0).take.buffer.duration, 2.2); assert.equal(r.studio.asks(id), false); await r.studio.spread(id, true); assert.equal(r.line(0).take.say, RESTED)
  await r.studio.spread(id, false); assert.equal(r.line(0).take.buffer.duration, 2.2); assert.deepEqual([r.calls.spoken.length, r.calls.live], [0, 0]); assert.equal(r.studio.asks(r.line(1).id), false, 'a sentence without a phrase end is only slowed down')
})
test('a voice is spread until the hands stop, not until the mark after them', async () => {
  const still = (n) => Array(n).fill(0.1), t = { say: PENCIL, recorded: PENCIL, live: PENCIL, audio: 'x' }, e = { ...recording(), seconds: 8, moves: [...Array(24).fill(8), ...still(56)], lines: [{ start: 0, end: 6, draft: 'D', text: PENCIL, take: t, spread: t }] }
  const r = rig(); await r.studio.openExample(e, taped()); await r.studio.spread(r.line(0).id, true); const { placed } = r.line(0); assert.ok(Math.abs(placed.stop - 2.4) < 0.11, `${placed.stop}`); assert.ok(placed.voice.end <= placed.stop + 0.02, `${placed.voice.end}`)
})
