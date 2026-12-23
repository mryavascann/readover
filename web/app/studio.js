/**
 * Everything the page knows and can do. No markup here: a view subscribes, draws `state`, and calls these actions.
 * Order of work: open a film → mark the sentences → read → edit and approve → captions, or a voice that is checked twice.
 */
import { signingSpans } from '../check/cuts.js'
import { voiceLines, tryAgain, report } from '../check/takes.js'
import { compare, verdict } from '../check/heard.js'
import { layOut, totalQuiet, pausesIn, audible, piecesOf, wholeTake, wordCount } from '../check/timing.js'
import { cutAt, joinNext, moveEdge, toVtt, toSrt, LONGEST } from '../check/lines.js'

export const MOST_SECONDS = 120, MOST_BYTES = 500_000_000
const line = (l) => ({ draft: null, read: 'no', code: null, text: '', approved: false, take: null, busy: null, tried: [], noneBetter: false, kept: false, wide: false, placed: null, ...l })
/** A line that no voice has said yet. */
const unheard = { take: null, before: null, tried: [], noneBetter: false, kept: false, again: undefined }
/** The one reason every line failed for, if there is one. */
const shared = (lines) => (lines.length && lines.every((l) => l.code && l.code === lines[0].code) ? lines[0].code : null)
const measure = (buffer) => { const samples = buffer.getChannelData(0); return { ...audible(samples, buffer.sampleRate), pauses: pausesIn(samples, buffer.sampleRate) } }
const fresh = () => ({ phase: 'empty', source: null, name: '', film: null, seconds: 0, width: 0, height: 0, hz: 10, moves: [], signing: [], lines: [], voice: 'default-female', busy: null, progress: 0, recorded: null, problem: null, trouble: null, quiet: 0, open: 0, live: false, edits: 0, undo: null })
/** The parts that "read the rest" sends: no words yet, and not tried or not reached. A part with no signing in it is only sent again on its own. */
export const unread = (lines) => lines.filter((l) => !l.text.trim() && ['no', 'failed'].includes(l.read))

export function createStudio({ film, readClip, speak, listen, mix }) {
  let state = fresh(), settled = state, opens = 0, takes = 0, agreed = false, stopper = null; const watchers = new Set()
  /** The voice of a line counts only while it says exactly the words that are approved now. */
  const voiced = (l) => Boolean(l.approved && l.take?.sound && l.take.approved === l.text.trim())

  /** Every change goes through here: the voice is laid out again and the view is told. */
  function set(change = {}) {
    state = { ...state, ...('lines' in change ? { undo: null } : {}), ...change } // an undo only ever takes back the very last thing
    const { lines, signing } = state, placed = layOut(lines, lines.map((l) => (voiced(l) ? piecesOf(l.take.sound, l.end - l.start, l.wide) : null)), signing)
    state.lines = lines.map((l, i) => ({ ...l, placed: voiced(l) ? { voice: placed[i].voice, quiet: placed[i].quiet, late: placed[i].late, pace: placed[i].pace } : null }))
    const spoken = state.lines.filter((l) => l.placed?.pace), minutes = spoken.reduce((n, l) => n + wordCount(l.text) / l.placed.pace, 0); state.pace = minutes ? Math.round(spoken.reduce((n, l) => n + wordCount(l.text), 0) / minutes) : 0
    state.quiet = totalQuiet(placed); state.open = state.lines.filter((l) => l.placed && l.take.verdict === 'different' && !l.kept).length; if (state.phase !== 'opening') settled = state
    for (const w of watchers) w(state)
  }
  const edit = (id, change) => set({ lines: state.lines.map((l) => (l.id === id ? { ...l, ...(typeof change === 'function' ? change(l) : change) } : l)) })
  /** Counts work that someone would miss: words, marks, and everything that cost a reading or a voice. */
  const worked = () => ({ edits: state.edits + 1 })
  const find = (id) => state.lines.find((l) => l.id === id)
  /** Measures a new take and numbers it, so a player can tell two takes of one line apart. */
  const withSound = (take) => (take && take.buffer && !take.sound ? Object.assign(take, { n: ++takes, sound: measure(take.buffer) }) : take)
  /** Runs one job at a time and always ends with nothing busy. */
  async function job(name, work) {
    if (state.busy) return
    if (!agreed) return set({ problem: 'not_agreed' })
    stopper = new AbortController(); set({ busy: name, problem: null, trouble: null })
    try { await work(stopper.signal) } catch (e) { if (e.code !== 'stopped') set({ problem: e.code ?? 'network' }) } finally { stopper = null; set({ busy: null }) }
  }
  const tools = (signal) => ({ speak: (t, v) => speak(t, v, signal), listen: (b) => listen(b, { signal }) })

  const studio = {
    get state() { return state },
    get agreed() { return agreed },
    subscribe(w) { watchers.add(w); w(state); return () => watchers.delete(w) },
    agree() { agreed = true; if (state.problem === 'not_agreed') set({ problem: null }) },
    dismiss() { set({ problem: null }) },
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
        set({ hz, moves, signing: signingSpans(moves, hz, { longest: Infinity, edge: 0 }), phase: 'marking', progress: 1, problem: found ? null : 'no_signing_found', lines: (found ? spans : [{ start: 0, end: Math.min(seen.seconds, LONGEST) }]).map(({ start, end }, i) => line({ id: i + 1, start, end })) })
      } catch (e) { refuse(e.code ?? 'cannot_open') }
    },
    /** `example`: the recorded run; `sound(name)` loads one of its voice files. */
    async openExample(example, { blob, sound }) {
      if (state.busy) return; const mine = ++opens
      const take = async (t, approved) => { const result = compare(approved, [t.recorded, t.live].filter((x) => x != null)); return withSound({ approved, say: t.say, voice: example.voice, recorded: t.recorded, live: t.live, result, verdict: verdict(result), ...(await sound(t.audio)) }) }
      const lines = await Promise.all(example.lines.map(async (l, i) => line({ id: i + 1, start: l.start, end: l.end, draft: l.draft, read: 'done', text: l.text, approved: true, take: await take(l.take, l.text), again: l.again && (await Promise.all(l.again.map((t) => take(t, l.text)))) })))
      if (mine !== opens) return
      const { hz, moves, seconds, width, height, name, when } = example; state = { ...fresh(), voice: example.voice }
      set({ phase: 'editing', source: 'example', name, film: blob, seconds, width, height, hz, moves, signing: signingSpans(moves, hz, { longest: Infinity, edge: 0 }), lines, recorded: when })
    },

    cut(t) { const lines = cutAt(state.lines, t); if (lines !== state.lines) { const was = find(lines.find((l) => !('read' in l)).id); set({ ...worked(), undo: { what: 'split', lines: state.lines }, lines: lines.map((l) => ('read' in l ? l : line(l.id === was.id ? { ...l, text: was.text } : l))) }) } },
    join(id) {
      const lines = joinNext(state.lines, id); if (lines === state.lines) return
      const i = state.lines.findIndex((l) => l.id === id), pair = state.lines.slice(i, i + 2), both = (k) => pair.map((l) => (l[k] ?? '').trim()).filter(Boolean).join(' ')
      set({ ...worked(), undo: { what: 'joined', lines: state.lines }, lines: lines.map((l) => ('read' in l ? l : line({ ...l, text: both('text'), draft: both('draft') || null, read: pair.every((k) => k.read === 'done') ? 'done' : 'no' }))) })
    },
    /** Takes back the last split, join or removal, as long as nothing was changed since. */
    undo() { if (state.undo && !state.busy) set({ ...worked(), lines: state.undo.lines }) },
    move(id, edge, by) { set({ ...worked(), lines: moveEdge(state.lines, id, edge, by, state.seconds) }) },
    remove(id) { set({ ...worked(), undo: { what: 'removed', lines: state.lines }, lines: state.lines.filter((l) => l.id !== id) }) },

    /** Straight to writing the English, without having anything read. Nothing is sent. */
    write() { if (state.phase === 'marking') set({ phase: 'editing', problem: null }) },

    /** Reads every part that has no draft and no typed words yet, or just one part again. A late draft never replaces what was typed or cut meanwhile. */
    read: (id) => job('reading', async (signal) => {
      const todo = (id ? [find(id)].filter(Boolean) : unread(state.lines)).map((l) => l.id); set({ phase: 'editing', lines: state.lines.map((l) => (todo.includes(l.id) ? { ...l, read: 'waiting', code: null } : l)) })
      let next = 0
      await Promise.all(Array.from({ length: Math.min(3, todo.length) }, async () => {
        while (next < todo.length && !signal.aborted) {
          const l = find(todo[next++]); if (l?.read !== 'waiting') continue
          edit(l.id, { read: 'reading', since: Date.now() }); const then = (change) => { if (find(l.id)?.read === 'reading') edit(l.id, change) }
          try { const text = (await readClip(await film.pieceOf(state.film, l.start, l.end), signal)).map((s) => s.text).join(' ').trim(); then((now) => (!text ? { read: 'empty', draft: null } : now.approved || now.text !== l.text ? { read: 'done', draft: text } : { read: 'done', draft: text, text, approved: false, take: null })) }
          catch (e) { then(e.code === 'stopped' ? { read: 'no' } : { read: 'failed', code: e.code ?? 'network' }) }
        }
      }))
      set({ ...worked(), problem: shared(todo.map(find).filter(Boolean)) })
      if (signal.aborted) set({ lines: state.lines.map((l) => (l.read === 'waiting' || l.read === 'reading' ? { ...l, read: 'no' } : l)) })
    }),
    /** New words drop the approval and the voice. A space at the end does not: those are the same words. */
    setText(id, typed) {
      const text = typed.trimStart(), now = find(id); if (!now || now.text === text) return
      edit(id, now.text.trim() === text.trim() ? { text } : { text, approved: false, busy: null, ...unheard }); set(worked())
    },
    approve(id, yes = true) { edit(id, (l) => ({ approved: yes && Boolean(l.text.trim()) })) },
    approveAll() { set({ lines: state.lines.map((l) => ({ ...l, approved: Boolean(l.text.trim()) })) }) },
    setVoice(voice) { if (voice !== state.voice && !state.busy) set({ voice, recorded: null, lines: state.lines.map((l) => ({ ...l, ...unheard })) }) },

    /** Voices every approved line that has no voice yet, then checks each twice. */
    async voiceAll() {
      const spoken = state.lines.filter((l) => l.text.trim()); if (!spoken.length || spoken.some((l) => !l.approved)) return set({ problem: 'not_approved' })
      await job('voicing', async (signal) => {
        const todo = spoken.filter((l) => !l.take), ids = todo.map((l) => l.id); set({ lines: state.lines.map((l) => (ids.includes(l.id) ? { ...l, busy: 'voicing', noneBetter: false, kept: false, tried: [] } : l)) })
        const seen = new Set(), { trouble } = await voiceLines(todo.map((l) => l.text.trim()), state.voice, { ...tools(signal), onTake: (i, take) => { const first = !seen.has(i); seen.add(i); const now = find(ids[i]); if (!now?.approved || now.text.trim() !== todo[i].text.trim()) return; edit(ids[i], take.failed ? { busy: null, code: take.failed === 'stopped' ? null : take.failed } : { take: withSound(take), code: null, busy: first ? 'checking' : null }); if (!take.failed && first) set({ ...worked(), live: true }) } })
        set({ trouble: trouble === 'stopped' ? null : trouble, problem: shared(ids.map(find).filter(Boolean)), lines: state.lines.map((l) => (ids.includes(l.id) ? { ...l, busy: null } : l)) })
      })
    },
    /** The example again, for real: same approved lines, new voice, new checks. If not one line could be voiced, the recording comes back. */
    async runLive() {
      if (state.busy) return; if (!agreed) return set({ problem: 'not_agreed' }); if (state.lines.some((l) => l.text.trim() && !l.approved)) return set({ problem: 'not_approved' })
      const { recorded, lines } = state, mine = opens; set({ recorded: null, lines: lines.map((l) => ({ ...l, ...unheard })) })
      await studio.voiceAll(); const same = state.lines.length === lines.length && state.lines.every((l, i) => ['text', 'start', 'end'].every((k) => l[k] === lines[i][k]))
      if (mine === opens && same && !state.lines.some((l) => l.take)) set({ recorded, lines })
    },
    async again(id) {
      const l = find(id); if (!l?.take || state.busy) return
      if (l.again) { const best = l.again.find((t) => t.verdict === 'none'); return edit(id, best ? { take: best, tried: l.again, before: l.take } : { tried: l.again, noneBetter: true }) }
      await job('trying', async (signal) => {
        edit(id, { busy: 'trying', tried: [], noneBetter: false }); const tried = [], then = (change) => { if (find(id)?.take === l.take) edit(id, change) } // the words may have been changed meanwhile
        try { const out = await tryAgain(l.take, { ...tools(signal), onTry: (t) => { if (!tried.includes(t)) tried.push(t); then({ tried: [...tried] }) } }); then(out.best ? { take: withSound(out.best), before: l.take } : { noneBetter: true }); set({ ...(tried.length ? { ...worked(), live: true } : {}), trouble: out.trouble === 'stopped' ? null : out.trouble }) } finally { edit(id, { busy: null }) }
      })
    },
    keep(id, yes = true) { edit(id, { kept: yes }) },
    spread(id, yes) { edit(id, { wide: yes }) },
    /** Could this line's voice be spread, and would it shorten the quiet part? */
    canSpread(id) { const l = find(id); return Boolean(l?.take?.sound && piecesOf(l.take.sound, l.end - l.start, true).length > 1) },

    captions: (kind) => (kind === 'srt' ? toSrt : toVtt)(state.lines.filter((l) => l.approved).map((l) => ({ ...l, text: l.text.trim() }))),
    sheet: (when = new Date()) => report(state.lines.filter((l) => l.approved).map((l) => ({ ...l, text: l.text.trim(), quiet: l.placed?.quiet })), { title: state.name, when: when.toISOString().slice(0, 10) }),
    /** The voice as the page laid it out, in one sound as long as the film. */
    sound() { const parts = state.lines.flatMap((l) => (l.placed?.voice ? wholeTake(l.placed.voice.parts, l.take.buffer.duration).map((p) => ({ ...p, buffer: l.take.buffer })) : [])); return mix(parts, Math.max(state.seconds, ...parts.map((p) => p.at + p.to - p.from))) },
    async film() { return film.withVoice(state.film, await studio.sound()) },
  }
  return studio
}
