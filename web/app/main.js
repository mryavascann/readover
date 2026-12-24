/** Puts the page together: the studio, the player and the view, and everything that needs a file, a notice or the network. */
import { readClip, speak, sending, holdsKey, takeKey, forgetKey, siteHasKey } from '../media/api.js'
import { listen } from '../check/listen.js'
import { mix, toWav } from '../media/mix.js'
import { createStudio } from './studio.js'
import { createPlayer } from './player.js'
import { createView } from './view.js'
import { createCover } from './cover.js'

const EXAMPLE = 'example/pencil.json', FOLDER = 'example/'
const get = async (path) => { const r = await fetch(path).catch(() => null); if (!r?.ok) throw Object.assign(new Error(path), { code: 'network' }); return r }

/** The example plays from its address. Its whole file is only fetched when someone wants it with the voice inside. */
const whole = async (f) => (f?.load ? f.load() : f)
/** The part that reads and writes video files is large and the example does not need it, so it comes with the first video that does. */
const film = () => import('../media/film.js').catch(() => { throw Object.assign(new Error('film.js'), { code: 'network' }) })
const media = Object.fromEntries(['look', 'signingIn', 'pieceOf', 'withVoice'].map((name) => [name, async (f, ...a) => (await film())[name](await whole(f), ...a)]))
const studio = createStudio({ film: media, readClip, speak, mix, listen: (buffers, o) => listen(buffers, { headers: sending(), ...o }) })

/** Goes to a place in the film. The page shows it at once; the picture follows when it is ready. */
function go(t) { player.seek(t); view.time(t, player.playing) }

/** Opens on the most telling picture. The first press on Play then starts where that sentence starts, so nothing is missed. */
let rest = null
function settle() { const t = view.openOn(); go(t); rest = t }

const cover = createCover(), WORK = '#example', OWN = '#video', own = () => studio.state.source === 'own'
/** The first screen stands in front of the example until someone asks for it. It never comes between a visitor and their own film. */
function place(led = false) { const work = own() || location.hash === WORK; view.show(work ? 'work' : 'first', led); cover.show(!work); if (work) siteShares() }
const address = (hash) => { if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search) }
/** A new step in the browser's history, so that Back leads to where the visitor came from. */
const enter = (hash) => { if (location.hash !== hash) history.pushState(null, '', hash || location.pathname + location.search) }

let player, shown = null, blob = null, agreedTo = {}
const view = createView(studio, {
  own: openOwn, example: () => openExample(true),
  read: async (id) => { if (await keyed() && await consent()) await studio.read(id) },
  voice: async (id, name) => { if ((!id && unapproved()) || (await keyed() && await consent('voice'))) await (name ? studio.revoice(name) : studio.voiceAll(id)) },
  live: async (name) => { if (unapproved()) return studio.voiceAll(); if (await keyed() && await consent()) { player.pause(); await studio.runLive(name) } },
  again: async (id) => { if (studio.state.lines.find((l) => l.id === id)?.again || (await keyed() && await consent('voice'))) await studio.again(id) },
  key: () => enterKey(),
  get: download,
  play: (from, to) => { const start = from ?? (rest !== null && Math.abs(view.video.currentTime - rest) < 0.05 ? view.startOf() : undefined); return player.play(start, to) }, pause: () => player.pause(), seek: go,
  voiceOn: () => player?.voiceOn ?? true, setVoice: (on) => player.setVoice(on),
})
player = createPlayer(view.video, studio, view.time)
view.video.addEventListener('play', () => { rest = null }) // only once the film moves: a second press while the sound card opens still starts at the sentence

studio.subscribe((s) => {
  if (s.film !== shown) { // a new film, or none
    shown = s.film; player.pause(); if (blob) URL.revokeObjectURL(blob); blob = s.film && !s.film.load ? URL.createObjectURL(s.film) : null
    const src = s.film?.src ?? blob; if (src) view.video.src = src; else { view.video.removeAttribute('src'); view.video.load() }
    view.video.setAttribute('aria-label', s.source === 'example' ? 'Example film: one person signing in ASL' : `Your film, ${s.name}`)
  }
  cover.tape(s); if (own() && s.phase !== 'opening') enter(OWN)
  view.draw(s); if (own()) place()
})

/** The notice comes up once for every film of your own, and for the example when nothing was agreed to yet. Whoever only wants a voice agrees to that alone: the film is not sent until they agree to have it read. Whose key pays is part of what they agreed to. */
let payer = null
async function consent(kind = 'film') {
  const { source, film: f } = studio.state, own = source === 'own', to = agreedTo.of === f ? agreedTo : {}
  if (payer === holdsKey() && (own ? to.film || to[kind] : studio.agreed)) return true
  const yes = await view.notice(own ? kind : 'example', holdsKey()); if (yes) { if (payer !== holdsKey()) agreedTo = {}; payer = holdsKey(); studio.agree(); if (own) agreedTo = { ...(agreedTo.of === f ? agreedTo : {}), of: f, [kind]: true } }
  return yes
}
/** Live work runs on the site's key, if it has one, or on the visitor's own. It is asked for here, when it is needed, and not before. */
let shared
const siteShares = () => (shared ??= siteHasKey().then((yes) => { if (yes === undefined) shared = null; return yes })) // asked as soon as there is something to press, so that no press has to wait for it
async function keyed() { return holdsKey() || (await siteShares()) !== false || enterKey() }
const enterKey = () => view.key({ holds: holdsKey, take: takeKey, forget: forgetKey })
addEventListener('pagehide', () => { forgetKey(); view.keyless() }) // a browser may keep the page, and bring it back as it was
const unapproved = () => studio.state.lines.some((l) => l.text.trim() && !l.approved) // the studio then says what is missing, and nothing is asked or cleared
const working = () => studio.state.edits > 0
let turn = 0 // the last film someone asked for wins, also when an earlier one finishes loading later
async function openOwn(file) {
  if (studio.state.busy) return view.fail('working')
  if (working() && !(await view.leaving())) return
  const mine = ++turn; player.pause(); await studio.openFile(file); if (mine === turn) { place(); settle() } // a file that cannot be used leaves what was open
}

let decoder
async function sound(name) {
  const bytes = new Uint8Array(await (await get(FOLDER + name)).arrayBuffer()); decoder ??= new OfflineAudioContext(1, 48000, 48000)
  return { bytes, buffer: await decoder.decodeAudioData(bytes.slice().buffer), taped: true }
}
/** Says whether the example is open now. `asked`: by its button, so it is also what is shown. */
async function openExample(asked = false) {
  if (studio.state.busy) { view.fail('working'); return false }
  if (working() && !(await view.leaving())) return false
  const mine = ++turn, { edits } = studio.state; player.pause()
  try {
    const example = await (await get(EXAMPLE)).json(), src = FOLDER + example.film, names = example.lines.flatMap((l) => [l.take, ...(l.again ?? [])]).map((t) => t.audio); let file = null
    const sounds = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await sound(n)]))); if (mine === turn && studio.state.busy) { view.fail('working'); return false } // work was started meanwhile
    if (mine !== turn || (studio.state.edits !== edits && !(await view.leaving())) || mine !== turn) return false // someone may have kept typing meanwhile
    await studio.openExample(example, { sound: async (n) => sounds[n], blob: { src, load: () => (file ??= get(src).then((r) => r.blob()).catch((e) => { file = null; throw e })) } })
    if (location.hash === OWN) address(WORK); else if (asked) enter(WORK); place(); settle(); return true
  } catch (e) { if (mine === turn) view.fail(e.code ?? 'network'); return false }
}

function save(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
async function download(kind) {
  const name = (studio.state.name || 'video').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/ +/g, '-') || 'video'
  if (kind === 'vtt' || kind === 'srt') return save(new Blob([studio.captions(kind)], { type: kind === 'vtt' ? 'text/vtt' : 'application/x-subrip' }), `${name}-captions.${kind}`)
  if (kind === 'sheet') return save(new Blob([studio.sheet()], { type: 'text/plain' }), `${name}-voice-check.txt`)
  view.building(true)
  try {
    if (kind === 'wav') save(toWav(await studio.sound()), `${name}-voice.wav`); else save(await studio.film(), `${name}-with-voice.mp4`)
    view.say('Your file is ready.')
  } catch (e) { view.fail(e.code === 'network' ? 'network' : 'no_sound_encoder') } finally { view.building(false) }
}

addEventListener('beforeunload', (e) => { if (working()) e.preventDefault() })
/** Back, forward, and the links between the two views. An own film is only left through the question that protects it. */
history.scrollRestoration = 'manual' // the views go to the top themselves; whoever stays with their film stays where they were
addEventListener('hashchange', async () => {
  const { hash } = location; if (!['', WORK, OWN].includes(hash)) return
  view.close() // a question belongs to the view it was asked in
  if (!own()) { if (hash === OWN) address(''); return place(true) }
  if (hash === OWN) return; address(OWN); if (await openExample() && !hash) { address(''); place(true) }
})
document.getElementById('home').addEventListener('click', async (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return // a new tab or window
  e.preventDefault(); if (own() && !(await openExample())) return; enter(''); place(true)
})
if (location.hash === OWN) address('') // the film was only in the page that is gone
place()
await openExample()
view.ready()
