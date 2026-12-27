/**
 * Everything the page knows and can do. No markup here: a view subscribes, draws `state`, and calls these actions.
 * Order of work: open a film → mark the sentences → read → edit and approve → captions, or a voice that is checked twice.
 */
import { signingSpans } from '../check/cuts.js'
import { voiceLines, tryAgain, sayWithRests, canRest, bestOf, report } from '../check/takes.js'
import { compare, verdict } from '../check/heard.js'
import { layOut, totalQuiet, pausesIn, audible, GAP } from '../check/timing.js'
import { slower, stretchFor } from '../check/slow.js'
import { cutAt, joinNext, moveMark, toVtt, toSrt, LONGEST } from '../check/lines.js'

export const MOST_SECONDS = 120, MOST_BYTES = 500_000_000
const line = (l) => ({ draft: null, read: 'no', code: null, unsaid: null, text: '', approved: false, take: null, busy: null, tried: [], noneBetter: false, kept: false, wide: false, plain: null, pace: 1, placed: null, readNow: false, mine: false, beside: false, was: null, ...l }) // `mine`: words that were typed, not Sign-Speak’s draft; `beside`: a draft that came next to words that stayed; `wide`: the voice is spread over the signing; `plain`: what the sentence had before that, while another reading of it lies in the film
/** A line that no voice has said yet. */
const unheard = { unsaid: null, take: null, before: null, tried: [], noneBetter: false, kept: false, wide: false, plain: null, again: undefined, was: null }
/** What comes back when the same words are typed again. */
const memory = ({ text, approved, take, came, before, tried, noneBetter, kept, wide, plain, again }, voice) => ({ words: text.trim(), voice, of: { approved, take, came, before, tried, noneBetter, kept, wide, plain, again } })
/** Reasons that lie in one line itself. Every other one is the service, the connection or a limit, and would stop the next line too. */
/** After one of these, asking again for the next sentence can only fail the same way. A wrong key sent for every sentence would also look like someone guessing keys. */
const FINAL = ['needs_key', 'bad_key', 'wrong_key', 'too_many_keys', 'key_out_of_credit', 'out_of_credit', 'daily_limit', 'rate_limited', 'closed', 'not_agreed']
const ITS_OWN = ['too_long', 'too_large', 'text_too_long', 'bad_request', 'unreadable']
/** When every line failed: why. With different reasons, one that does not lie in a single line goes first. */
const shared = (lines, key = 'code') => (lines.length && lines.every((l) => l[key]) ? (lines.find((l) => !ITS_OWN.includes(l[key])) ?? lines[0])[key] : null)
/** When hands were moving, for timing: one stretch however long it is, and only while the hands really work. */
const MOVING = { longest: Infinity, edge: 0, calm: 0.4 }
const measure = ({ buffer }) => { const samples = buffer.getChannelData(0); return { ...audible(samples, buffer.sampleRate), pauses: pausesIn(samples, buffer.sampleRate) } }
/** The voice a line has when it is not spread. What was found for it (`rested`) stays with it: a calmer reading, null when none passed, undefined when nobody asked yet. */
const plainOf = (l) => l?.plain?.take ?? l?.take
/** When the hands stop in a line: what comes after that is no time for the voice. */
const stopOf = (l, signing) => { const last = signing.filter((s) => s.start < l.end && s.end > l.start).at(-1); return last ? Math.min(l.end, last.end) : l.end }
const lengthOf = ({ sound }) => sound.to - sound.from
/** How much slower a voice can be said before the hands stop. `late`: how long it has to wait for the voice before it. */
const timesOf = (l, take, signing, late = l.placed?.late ?? 0) => (take?.sound ? stretchFor(lengthOf(take), stopOf(l, signing) - l.start - late, take.most) : 1)
/** Makes the slower voice of a line and keeps it with the take it comes from. `at`: where a moment of the first one is in it. */
function calm(take, times) {
  if (take.calm?.times === times) return; const rate = take.buffer.sampleRate
  const { samples, at } = slower(take.buffer.getChannelData(0), rate, times), buffer = { sampleRate: rate, numberOfChannels: 1, length: samples.length, duration: samples.length / rate, getChannelData: () => samples }
  take.calm = { times, buffer, at, sound: measure({ buffer }) }
}
/** The voice of a line counts only while it says exactly the words that are approved now. */
const voiced = (l) => Boolean(l.approved && l.take?.sound && l.take.approved === l.text.trim())
/** Every voice that is spread as long as its sentence lets it be now: a mark may have moved, or the voice before it. One that has no room left comes back as it was. */
function fitted(lines, signing) {
  let free = 0
  return lines.map((l) => {
    if (!voiced(l)) return l; const late = Math.max(0, free - l.start), full = l.plain && lengthOf(l.take) > stopOf(l, signing) - l.start - late, one = full ? { ...l, ...l.plain, plain: null } : l
    const pace = one.wide ? timesOf(one, one.take, signing, late) : 1; if (pace > 1) calm(one.take, pace)
    const now = { ...one, pace, wide: one.wide && (Boolean(one.plain) || pace > 1) }; free = l.start + late + lengthOf(voiceOf(now)) + GAP; return now
  })
}
/** The voice that lies in the film: as it was made, or the slower one. */
const voiceOf = (l) => (l.pace > 1 ? l.take.calm : l.take)
/** A line with its voice spread over the signing, or as it was before that. */
function spreadOut(l, yes) {
  const { take, kept, noneBetter, tried } = l.plain ?? l, plain = { take, kept, noneBetter, tried }, calmer = yes && take?.rested
  return calmer ? { take: calmer, kept: false, noneBetter: false, tried: [], plain, wide: true } : { ...plain, plain: null, wide: yes }
}
const fresh = () => ({ phase: 'empty', source: null, name: '', film: null, seconds: 0, width: 0, height: 0, hasSound: false, hz: 10, moves: [], signing: [], lines: [], voice: 'default-female', busy: null, step: null, progress: 0, recorded: null, problem: null, unread: null, trouble: null, quiet: 0, open: 0, tally: { sentences: 0, wrong: [0, 0], unclear: 0, quiet: [0, 0] }, live: false, back: false, edits: 0, touched: false, undo: null })
/** The parts that "read the rest" sends: no words yet, and not tried or not reached. A part with no signing in it is only sent again on its own. */
export const unread = (lines) => lines.filter((l) => !l.text.trim() && ['no', 'failed'].includes(l.read))

export function createStudio({ film, readClip, speak, listen, mix }) {
  let state = fresh(), settled = state, opens = 0, takes = 0, agreed = false, stopper = null, refused = null; const watchers = new Set()

  /** Every change goes through here: the voice is laid out again and the view is told. */
  function set(change = {}) {
    state = { ...state, ...('lines' in change ? { undo: null, touched: true, back: false } : {}), ...change } // an undo only ever takes back the very last thing
    if (state.problem === 'not_approved' && !('problem' in change) && toVoice()) state.problem = null // the reason is gone
    const { signing } = state, lines = fitted(state.lines, signing), laid = (which) => layOut(lines, lines.map((l) => (voiced(l) ? which(l).sound : null)), signing), placed = laid(voiceOf)
    state.lines = lines.map((l, i) => ({ ...l, came: voiced(l) ? cameOf(l) : null, placed: voiced(l) ? { voice: { ...placed[i].voice, buffer: voiceOf(l).buffer, at: voiceOf(l).at }, quiet: placed[i].quiet, still: placed[i].still, late: placed[i].late, stop: stopOf(l, signing) } : null }))
    state.quiet = totalQuiet(placed); state.tally = count(state.lines, laid(cameOf), placed);
    state.open = state.lines.filter((l) => l.placed && ['different', 'two-ways'].includes(l.take.verdict) && !l.kept).length; if (state.phase !== 'opening') settled = state
    for (const w of watchers) w(state)
  }
  /** The first voice these words got in this voice. What was put right is counted against it. */
  const cameOf = (l) => (l.came?.sound && l.came.approved === l.take.approved && l.came.voice === l.take.voice ? l.came : l.take)
  /** What the whole film comes to: how many sentences came out wrong and the longest silence under the signing, each as it first came and as it stands now, and how many are unclear now: the two checks disagree, or did not both write something down. */
  function count(lines, came, placed) {
    const all = lines.filter((l) => l.placed), wrote = (t) => t.result.empty < t.result.checks, wrong = (key) => all.filter(({ [key]: t }) => t.verdict === 'different' && wrote(t)).length
    return { sentences: all.length, wrong: [wrong('came'), wrong('take')], unclear: all.filter(({ take: t }) => ['two-ways', 'one-check', 'unchecked'].includes(t.verdict) || (t.verdict === 'different' && !wrote(t))).length, still: [came, placed].map((all_) => Math.max(0, ...all_.map((p) => p.still))) }
  }
  const edit = (id, change) => set({ lines: state.lines.map((l) => (l.id === id ? { ...l, ...(typeof change === 'function' ? change(l) : change) } : l)) })
  /** Counts work that someone would miss: words, marks, and everything that cost a reading or a voice. */
  const worked = () => ({ edits: state.edits + 1 })
  const find = (id) => state.lines.find((l) => l.id === id)
  /** Measures a new take and numbers it, so a player can tell two takes of one line apart. */
  const withSound = (take) => (take && take.buffer && !take.sound ? Object.assign(take, { n: ++takes, sound: measure(take) }) : take)
  /** Runs one job at a time and always ends with nothing busy. `step`: which of two jobs in a row this is. */
  async function job(name, work, step = null) {
    if (state.busy) return
    if (!agreed) return set({ problem: 'not_agreed' })
    stopper = new AbortController(); refused = null; set({ busy: name, step, problem: null, unread: null, trouble: null, back: false })
    try { await work(stopper.signal) } catch (e) { if (!ended(stopper.signal, e.code)) set({ problem: e.code ?? 'network' }) } finally { stopper = null; set({ busy: null, step: null }) }
  }
  const ended = (signal, code) => signal.aborted || code === 'stopped' // what a broken-off request reports is not a problem
  const canSpread = (l) => timesOf(l, plainOf(l), state.signing) > 1
  /** Would spreading this line have it said again? Only once: what came of it is kept. */
  const asks = (l) => Boolean(l?.placed && !l.wide && canSpread(l) && plainOf(l).rested === undefined && canRest(plainOf(l).approved))
  /** The sentences that are still as fast as they came and could be slower. None as long as no voice leaves a silence; but once one is slower, the others would sound rushed next to it. */
  const rushed = () => (state.lines.some((l) => l.placed && (l.wide || (l.placed.quiet.length && canSpread(l)))) ? state.lines.filter((l) => l.placed && !l.wide && canSpread(l)) : [])
  const once = (send) => async (...a) => { if (refused) throw refused; try { return await send(...a) } catch (e) { if (FINAL.includes(e.code)) refused ??= e; throw e } }
  const tools = (signal) => ({ speak: once((t, v) => speak(t, v, signal)), listen: once((b) => listen(b, { signal })) }), readOne = once((clip, signal) => readClip(clip, signal))

  async function readParts(which, signal) {
    const todo = (which ? [which].flat().map(find).filter(Boolean) : unread(state.lines)).map((l) => l.id); set({ phase: 'editing', lines: state.lines.map((l) => (todo.includes(l.id) ? { ...l, read: 'waiting', code: null } : l)) })
    let next = 0
    await Promise.all(Array.from({ length: Math.min(3, todo.length) }, async () => {
      while (next < todo.length && !signal.aborted) {
        const l = find(todo[next++]); if (l?.read !== 'waiting') continue
        edit(l.id, { read: 'reading', since: Date.now() }); const then = (change) => { if (find(l.id)?.read === 'reading') edit(l.id, change) }
        try { const text = (await readOne(await film.pieceOf(state.film, l.start, l.end), signal)).map((s) => s.text).join(' ').trim(); then((now) => { const stays = now.approved || now.mine || now.text !== l.text; return !text ? { read: 'empty', ...(now.approved ? {} : { draft: null }) } : { read: 'done', draft: text, readNow: true, beside: stays && text !== now.text.trim(), ...(stays ? {} : { text, approved: false, take: null }) } }) }
        catch (e) { then(ended(signal, e.code) ? { read: 'no' } : { read: 'failed', code: e.code ?? 'network' }) }
      }
    }))
    const none = signal.aborted ? null : shared(todo.map(find).filter(Boolean)); set({ ...worked(), problem: none, unread: none })
    if (signal.aborted) set({ lines: state.lines.map((l) => (l.read === 'waiting' || l.read === 'reading' ? { ...l, read: 'no' } : l)) })
  }
  /** The lines a voice can be made for, or nothing when one of them is not approved. */
  function toVoice(id) { const spoken = state.lines.filter((l) => l.text.trim() && (!id || l.id === id)); return spoken.length && spoken.every((l) => l.approved) ? spoken : null }
  /** Voices lines and checks them. A reason that no voice came stays with its line (`unsaid`), apart from the reason that it could not be read (`code`). `all`: one that fails for a passing reason ends the rest, because then none of them is kept.
   *  Returns how things stand at the end, for the caller to show or to take back. */
  async function voiceParts(spoken, signal, all = false) {
    const todo = spoken.filter((l) => !l.take), ids = todo.map((l) => l.id); set({ lines: state.lines.map((l) => (ids.includes(l.id) ? { ...l, busy: 'voicing', unsaid: null, noneBetter: false, kept: false, tried: [] } : l)) })
    const { speak: say, listen: check } = tools(signal), unless = (f) => async (...a) => { if (all && state.lines.some((l) => l.unsaid && !ITS_OWN.includes(l.unsaid))) throw Object.assign(new Error('stopped'), { code: 'stopped' }); return f(...a) }
    const seen = new Set(), { trouble } = await voiceLines(todo.map((l) => l.text.trim()), state.voice, { speak: unless(say), listen: unless(check), onTake: (i, take) => { const first = !seen.has(i); seen.add(i); const now = find(ids[i]); if (!now?.approved || now.text.trim() !== todo[i].text.trim()) return; edit(ids[i], take.failed ? { busy: null, unsaid: ended(signal, take.failed) ? null : take.failed } : { take: withSound(take), ...(first && { wide: false, plain: null }), unsaid: null, busy: first ? 'checking' : null }); if (!take.failed && first) set({ ...worked(), live: true }) } })
    return { trouble: ended(signal, trouble) ? null : trouble, problem: signal.aborted ? null : shared(ids.map(find).filter(Boolean), 'unsaid'), lines: state.lines.map((l) => (ids.includes(l.id) ? { ...l, busy: null } : l)) }
  }
  /** Voices every line from the start, then goes on with `next`, all as one job. If that is stopped, or the service gives up on a line, what was there comes back (`back`): a film half in one voice helps nobody. What was changed in the meantime stays changed. */
  async function anew(change, next) {
    if (state.busy) return; if (!toVoice()) return set({ problem: 'not_approved' }); if (!agreed) return set({ problem: 'not_agreed' })
    const { recorded, lines, voice, touched, live } = state, mine = opens
    await job('voicing', async (signal) => {
      set({ ...change, recorded: null, lines: lines.map((l) => ({ ...l, ...unheard })) }); const end = await voiceParts(toVoice(), signal, true)
      if (mine !== opens) return // another film
      const old = (l) => lines.find((o) => o.id === l.id), same = (l, o) => Boolean(o) && ['text', 'start', 'end'].every((k) => l[k] === o[k])
      const lost = state.lines.filter((l) => !l.take && l.text.trim() && same(l, old(l))), cut = lost.filter((l) => !ITS_OWN.includes(l.unsaid)), why = cut.find((l) => l.unsaid)?.unsaid, whole = state.lines.length === lines.length && state.lines.every((l, i) => l.id === lines[i].id && same(l, lines[i]))
      if (signal.aborted || cut.length || (lost.length && !state.lines.some((l) => l.take))) {
        const kept = state.lines.map((l) => { const o = old(l); return !o ? l : same(l, o) ? o : l.text === o.text ? { ...o, start: l.start, end: l.end } : { ...l, busy: null, unsaid: null, was: memory(o, voice) } })
        return set({ recorded: whole ? recorded : null, lines: whole ? lines : kept, voice, touched: touched || !whole, live, back: lines.some((l) => l.take), ...(why && !signal.aborted && { problem: why }) })
      }
      set(end); if (next && !state.problem) await next(signal)
    }, next ? 1 : null)
  }

  /** A line whose words came out differently, that nobody settled and that another try may still put right. */
  const wrong = (l) => Boolean(l?.placed && ['different', 'two-ways'].includes(l.take.verdict) && !l.kept && !l.noneBetter && !l.busy)
  async function tryOne(id, signal) {
    const l = find(id); edit(id, { busy: 'trying', tried: [], noneBetter: false }); const tried = [], then = (change) => { if (find(id)?.take === l.take) edit(id, change) } // the words may have been changed meanwhile
    try { const out = await tryAgain(l.take, { ...tools(signal), onTry: (t) => { if (!tried.includes(t)) tried.push(t); then({ tried: [...tried] }) } }); then(out.best ? { take: withSound(out.best), wide: false, plain: null, before: l.take } : { noneBetter: !out.trouble && !out.failed && !signal.aborted }); if (out.failed && !out.best && !ended(signal, out.failed)) set({ problem: out.failed }); set({ ...(tried.length ? { ...worked(), live: true } : {}), trouble: ended(signal, out.trouble) ? null : out.trouble }) } finally { edit(id, { busy: null }) }
  }

  /** Has one sentence said again with short pauses. What comes of it is kept with the voice it has; when nothing passed, that voice is only made slower, and nobody has to hear about a problem. */
  async function restOne(id, signal) {
    const l = find(id), { take } = l; edit(id, { busy: 'spreading', part: 1, since: Date.now() }); let out = null
    try { out = await sayWithRests(take, { ...tools(signal), room: stopOf(l, state.signing) - l.start - l.placed.late, onStep: (part) => find(id)?.take === take && edit(id, { part }) }) } finally { edit(id, { busy: null }) }
    if (out.best) take.rested = withSound(out.best); else if (!out.failed && !out.trouble && !signal.aborted) take.rested = null
    if (out.best || !out.failed) set({ ...worked(), live: true }); return find(id)?.take === take // the words may have been changed meanwhile
  }

  const studio = {
    get state() { return state },
    get agreed() { return agreed },
    subscribe(w) { watchers.add(w); w(state); return () => watchers.delete(w) },
    agree() { agreed = true; if (state.problem === 'not_agreed') set({ problem: null }) },
    dismiss() { set({ problem: null, unread: null }) },
    stop() { stopper?.abort() },

    async openFile(file) {
      if (state.busy) return
      const mine = ++opens, late = () => mine !== opens // someone opened another film since
      const refuse = (problem) => { if (late()) return; state = settled; set({ problem }) } // the work that was open stays open
      if (file.size > MOST_BYTES) return refuse('film_too_big')
      state = { ...fresh(), voice: state.voice }; set({ phase: 'opening', source: 'own', name: file.name, film: file })
      try {
        const seen = await film.look(file); if (late()) return; if (seen.seconds > MOST_SECONDS) return refuse('film_too_long')
        set(seen)
        const { hz, moves } = await film.signingIn(file, { signal: { get aborted() { return late() } }, onProgress: (progress) => late() || set({ progress }) }); if (late()) return
        const spans = signingSpans(moves, hz, { longest: LONGEST }), found = spans.length > 0
        set({ hz, moves, signing: signingSpans(moves, hz, MOVING), phase: 'marking', progress: 1, problem: found ? null : 'no_signing_found', lines: (found ? spans : [{ start: 0, end: Math.min(seen.seconds, LONGEST) }]).map(({ start, end }, i) => line({ id: i + 1, start, end })) })
      } catch (e) { refuse(e.code ?? 'cannot_open') }
    },
    /** `example`: the recorded run; `sound(name)` loads one of its voice files. */
    async openExample(example, { blob, sound }) {
      if (state.busy) return; const mine = ++opens
      const take = async (t, approved) => { const result = compare(approved, [t.recorded, t.live].filter((x) => x != null)); return withSound({ approved, say: t.say, voice: example.voice, recorded: t.recorded, live: t.live, result, verdict: verdict(result), times: t.times, ...(await sound(t.audio)) }) }
      const lines = await Promise.all(example.lines.map(async (l, i) => line({ id: i + 1, start: l.start, end: l.end, draft: l.draft, read: 'done', text: l.text, approved: true, take: await take(l.take, l.text), again: l.again && (await Promise.all(l.again.map((t) => take(t, l.text)))), calmer: l.spread && Object.assign(await take(l.spread, l.text), { most: l.spread.most }) })))
      for (const l of lines) { if (l.calmer) for (const t of [l.take, ...(l.again ?? [])]) t.rested = l.calmer; delete l.calmer } // one recording for whichever voice the sentence has
      if (mine !== opens) return
      const { hz, moves, seconds, width, height, name, when } = example; state = { ...fresh(), voice: example.voice }
      set({ phase: 'editing', source: 'example', name, film: blob, seconds, width, height, hz, moves, signing: signingSpans(moves, hz, MOVING), lines, recorded: when, touched: false })
    },

    cut(t) { const lines = cutAt(state.lines, t); if (lines !== state.lines) { const was = find(lines.find((l) => !('read' in l)).id); set({ ...worked(), undo: { what: 'split', lines: state.lines }, lines: lines.map((l) => ('read' in l ? l : line(l.id === was.id ? { ...l, text: was.text, mine: was.mine } : l))) }) } },
    join(id) {
      const lines = joinNext(state.lines, id); if (lines === state.lines) return
      const i = state.lines.findIndex((l) => l.id === id), pair = state.lines.slice(i, i + 2), both = (k) => pair.map((l) => (l[k] ?? '').trim()).filter(Boolean).join(' ')
      set({ ...worked(), undo: { what: 'joined', lines: state.lines }, lines: lines.map((l) => ('read' in l ? l : line({ ...l, text: both('text'), mine: pair.some((k) => k.mine), draft: both('draft') || null, read: pair.every((k) => k.read === 'done') ? 'done' : 'no' }))) })
    },
    /** Takes back the last split, join or removal, as long as nothing was changed since. */
    undo() { if (state.undo && !state.busy) set({ ...worked(), lines: state.undo.lines }) },
    /** `parts`: the edges of one mark; two when two sentences share it. */
    move(parts, by) { set({ ...worked(), lines: moveMark(state.lines, parts, by, state.seconds) }) },
    remove(id) { set({ ...worked(), undo: { what: 'removed', lines: state.lines }, lines: state.lines.filter((l) => l.id !== id) }) },

    /** Straight to writing the English, without having anything read. Nothing is sent. */
    write() { if (state.phase === 'marking') set({ phase: 'editing', problem: null }) },

    /** Reads every part that has no draft and no typed words yet, or just the ones named. A late draft never replaces what was typed or cut meanwhile. */
    read: (which) => job('reading', (signal) => readParts(which, signal)),
    /** New words drop the approval and the voice. A space at the end does not: those are the same words. */
    setText(id, typed) {
      const text = typed.trimStart(), now = find(id); if (!now || now.text === text) return
      const same = now.text.trim() === text.trim(), was = same ? now.was : now.approved || now.take ? memory(now, state.voice) : now.was, back = !same && was?.voice === state.voice && was.words === text.trim() // the same words again: their voice and their checks still hold
      edit(id, { mine: Boolean(text.trim()) && text.trim() !== now.draft, ...(same ? { text } : back ? { text, busy: null, ...was.of, was: null } : { text, approved: false, busy: null, ...unheard, was }) }); set(worked())
    },
    approve(id, yes = true) { edit(id, (l) => ({ approved: yes && Boolean(l.text.trim()) })) },
    approveAll() { set({ lines: state.lines.map((l) => ({ ...l, approved: Boolean(l.text.trim()) })) }) },

    /** Voices every approved line that has no voice yet, or just one, then checks each twice. */
    async voiceAll(id) { const spoken = toVoice(id); if (!spoken) return set({ problem: 'not_approved' }); await job('voicing', async (signal) => set(await voiceParts(spoken, signal))) },
    /** The voice for a film that has none yet. After that, another voice is a job of its own. */
    choose(voice) { if (!state.busy && !state.lines.some((l) => l.take)) set({ voice }) },
    /** Every line again in another voice. Before there is any voice this is only the choice of the first one: there is nothing to go back to. */
    async revoice(voice) { if (state.busy) return; if (state.lines.some((l) => l.take)) return anew({ voice }); if (toVoice() && agreed) set({ voice }); return studio.voiceAll() },
    /** The example again, for real: the approved lines get a new voice and new checks, then the signing is read again next to them. The voice comes first because it is quick. */
    runLive: (voice = state.voice) => anew({ voice }, async (signal) => { set({ busy: 'reading', step: 2 }); await readParts(state.lines.map((l) => l.id), signal) }),
    async again(id) {
      const l = find(id); if (!l?.take || state.busy) return
      if (l.again) { const best = bestOf(l.again, l.take); return edit(id, { again: undefined, tried: l.again, ...(best ? { take: best, wide: false, plain: null, before: l.take } : { noneBetter: true }) }) } // the recorded tries are used once; the next press is a real one
      await job('trying', (signal) => tryOne(id, signal))
    },
    /** How many sentences still have a different word that another try may put right. */
    retry: () => state.lines.filter(wrong).length,
    /** Every one of those, one after the other, as one job that one press stops. */
    async againAll() {
      const ids = state.lines.filter(wrong).map((l) => l.id); if (!ids.length || state.busy) return
      const taped = ids.filter((id) => find(id).again); for (const id of taped) await studio.again(id) // one press brings either what was recorded or something new, not both
      const left = ids.filter((id) => !taped.includes(id)); if (left.length) await job('trying', async (signal) => { for (const id of left) if (!signal.aborted && !state.problem && wrong(find(id))) await tryOne(id, signal) }) // a voice may be kept, or its words changed, while the others are tried
    },
    keep(id, yes = true) { edit(id, { kept: yes }) },
    /** The voice over the whole of the signing: said again with a short pause where a phrase ends, and a little slower. With `yes` false it is back as it came. */
    async spread(id, yes) {
      const l = find(id); if (!l?.take || l.busy || (yes && (l.wide || !canSpread(l)))) return; if (!yes || !asks(l)) return edit(id, (k) => spreadOut(k, yes))
      await job('spreading', async (signal) => { if (await restOne(id, signal) && !signal.aborted) edit(id, (k) => spreadOut(k, true)) })
    },
    /** The same for the whole film in one press, so that it is spoken at one pace. One press stops it; what was done by then stays. */
    async spreadAll(yes) {
      if (!yes) return set({ lines: state.lines.map((l) => (l.take && !l.busy ? { ...l, ...spreadOut(l, false) } : l)) })
      const more = rushed().map((l) => l.id), ask = more.filter((id) => asks(find(id))), ready = more.filter((id) => !ask.includes(id)), out = (id) => edit(id, (l) => (l.placed && !l.busy && !l.wide && canSpread(l) ? spreadOut(l, true) : {})); if (ask.length && state.busy) return
      if (ready.length) set({ lines: state.lines.map((l) => (ready.includes(l.id) ? { ...l, ...spreadOut(l, true) } : l)) })
      if (ask.length) await job('spreading', async (signal) => { for (const id of ask) if (!signal.aborted && asks(find(id)) && await restOne(id, signal) && !signal.aborted) out(id) })
    },
    /** Does spreading this sentence, or any of them, need new readings? What was recorded or found before needs none. */
    asks: (id) => (id === undefined ? rushed().some(asks) : asks(find(id))),
    /** How many sentences the voice can still be spread in. */
    room: () => rushed().length,
    /** Could this line's voice be spread, and would it shorten the quiet part? */
    canSpread: (id) => canSpread(find(id)),

    captions: (kind) => (kind === 'srt' ? toSrt : toVtt)(state.lines.filter((l) => l.approved).map((l) => ({ ...l, text: l.text.trim() }))),
    sheet: (when = new Date()) => report(state.lines.map((l) => ({ ...l, text: l.text.trim(), quiet: l.placed?.quiet, rested: Boolean(l.placed && l.plain), slowed: l.placed && l.pace > 1 ? l.pace : null })), { title: state.name, when: when.toISOString().slice(0, 10) }),
    /** The voice as the page laid it out, in one sound as long as the film. */
    sound() { const voices = state.lines.flatMap(({ placed }) => (placed?.voice ? [{ at: Math.max(0, placed.voice.start - placed.voice.from), buffer: placed.voice.buffer }] : [])); return mix(voices, Math.max(state.seconds, ...voices.map((v) => v.at + v.buffer.duration))) },
    async film() { return film.withVoice(state.film, await studio.sound()) },
  }
  return studio
}
