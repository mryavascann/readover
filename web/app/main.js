/** Puts the page together: the studio, the player and the view, and everything that needs a file, a notice or the network. */
import { readClip, speak, sending, holdsKey, takeKey, forgetKey, siteHasKey } from '../media/api.js'
import { listen } from '../check/listen.js'
import { mix, toWav } from '../media/mix.js'
import { createStudio } from './studio.js'
import { createPlayer } from './player.js'
import { createView } from './view.js'
import { createCover } from './cover.js'

const FOLDER = 'example/', WORK = '#example', HARD = '#harder', OWN = '#video'
/** The two recorded films, each at its own address. The second one is only fetched when someone asks for it. */
const FILMS = { [WORK]: 'pencil.json', [HARD]: 'wifi.json' }
const get = async (path) => { const r = await fetch(path).catch(() => null); if (!r?.ok) throw Object.assign(new Error(path), { code: 'network' }); return r }

/** The example plays from its address. Its whole file is only fetched when someone wants it with the voice inside. */
const whole = async (f) => (f?.load ? f.load() : f)
/** The part that reads and writes video files is large and the example does not need it, so it comes with the first video that does. */
const film = () => import('../media/film.js').catch(() => { throw Object.assign(new Error('film.js'), { code: 'network' }) })
const media = Object.fromEntries(['look', 'signingIn', 'pieceOf', 'withVoice'].map((name) => [name, async (f, ...a) => (await film())[name](await whole(f), ...a)]))
const studio = createStudio({ film: media, readClip, speak, mix, listen: (buffers, o) => listen(buffers, { headers: sending(), ...o }) })

/** Goes to a place in the film. The page shows it at once; the picture follows when it is ready. */
function go(t) { player.seek(t); view.time(t, player.playing) }

/** Stands on the most telling picture. */
const settle = () => go(view.openOn())

const cover = createCover(), own = () => studio.state.source === 'own'
let taped = null // the address of the recorded film that is open
/** The first screen stands in front of the example until someone asks for it. It never comes between a visitor and their own film. Whoever comes to the example sees its open sentence once, without having to press anything. */
function place(led = false) { const work = own() || location.hash in FILMS, came = view.show(work ? 'work' : 'first', led); cover.show(!work); if (work) siteShares(); if (came && work && !own()) view.arrive() }
const address = (hash) => { if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search) }
/** A new step in the browser's history, so that Back leads to where the visitor came from. */
const enter = (hash) => { if (location.hash !== hash) history.pushState(null, '', hash || location.pathname + location.search) }

let player, shown = null, blob = null, agreedTo = {}
/** What the visitor chose: null until they did, then 'on' or 'off'; 'stuck' when they want the voice and the browser does not let it be heard. It holds for the whole visit. */
let choice = null
const view = createView(studio, {
  own: openOwn, example: () => openExample(true), harder: () => openExample(true, HARD), isHarder: () => taped === HARD,
  read: async (id) => { const key = await keyed(!id && studio.state.phase === 'marking'); if (key === 'write') return studio.write(); if (key && await consent()) await studio.read(id) },
  voice: async (id, name) => { if ((!id && unapproved()) || (await keyed() && await consent('voice'))) await (name ? studio.revoice(name) : studio.voiceAll(id)) },
  live: async (name) => { if (unapproved()) return studio.voiceAll(); if (await keyed() && await consent()) { player.pause(); await studio.runLive(name) } },
  again: async (id) => { if (studio.state.lines.find((l) => l.id === id)?.again || (await keyed() && await consent('voice'))) await studio.again(id) },
  /** Every sentence that came out wrong, in one press. Only a new voice needs a key and an agreement; the recorded tries do not. */
  againAll: async () => { if (!studio.state.lines.some((l) => l.placed && ['different', 'two-ways'].includes(l.take.verdict) && !l.kept && !l.noneBetter && !l.again) || (await keyed() && await consent('voice'))) await studio.againAll() },
  /** The voice over the whole of the signing, in one sentence or in all. New readings need a key and an agreement, like every new voice; what was recorded or found before does not. */
  spread: async (id) => { if (!studio.asks(id) || (await keyed() && await consent('voice'))) await (id === undefined ? studio.spreadAll(true) : studio.spread(id, true)) },
  key: () => enterKey(),
  get: download,
  play: (from, to) => player.play(from, to), pause: () => player.pause(), seek: go,
  sound: () => choice, choose: chooseSound, voiceOn: () => player?.voiceOn ?? false,
})
player = createPlayer(view.video, studio, view.time); player.setVoice(false) // someone who does not hear it should not play it to a room without knowing: sound only ever comes from a press that names it

function chooseSound(on) {
  choice = on ? 'on' : 'off'; player.setVoice(on)
  const heard = () => { if (choice === 'stuck') { choice = 'on'; view.draw(studio.state) } }
  if (on) player.wake(heard).then((yes) => { if (yes) heard(); else if (choice === 'on') { choice = 'stuck'; view.draw(studio.state) } }) // asked for in the press itself: some browsers allow it only there
}
for (const [id, on] of [['see', true], ['see-quiet', false]]) document.getElementById(id)?.addEventListener('click', (e) => { if (!(e.ctrlKey || e.metaKey || e.shiftKey)) chooseSound(on) }) // then the link leads to the example

studio.subscribe((s) => {
  if (s.film !== shown) { // a new film, or none
    shown = s.film; player.pause(); if (blob) URL.revokeObjectURL(blob); blob = s.film && !s.film.load ? URL.createObjectURL(s.film) : null
    const src = s.film?.src ?? blob; if (src) view.video.src = src; else { view.video.removeAttribute('src'); view.video.load() }
    view.video.setAttribute('aria-label', s.source === 'example' ? 'Example film: one person signing in American Sign Language' : `Your film, ${s.name}`)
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
/** `write`: the way that needs no key is offered in the same window. */
async function keyed(write = false) { return holdsKey() || (await siteShares()) !== false || enterKey(write) }
const enterKey = (write) => view.key({ holds: holdsKey, take: takeKey, forget: forgetKey }, write)
addEventListener('pagehide', () => { forgetKey(); view.keyless() }) // a browser may keep the page, and bring it back as it was
const unapproved = () => studio.state.lines.some((l) => l.text.trim() && !l.approved) // the studio then says what is missing, and nothing is asked or cleared
const working = () => studio.state.edits > 0
let turn = 0 // the last place someone asked for wins, also when a film that was asked for earlier finishes loading later
const next = () => { view.opening(false); return ++turn }
async function openOwn(file) {
  if (studio.state.busy) return view.fail('working')
  if (working() && !(await view.leaving())) return
  const mine = next(); view.ready(); player.pause(); await studio.openFile(file); if (mine === turn) { place(); settle() } // a file that cannot be used leaves what was open
}

let decoder
async function sound(name) {
  const bytes = new Uint8Array(await (await get(FOLDER + name)).arrayBuffer()); decoder ??= new OfflineAudioContext(1, 48000, 48000)
  return { bytes, buffer: await decoder.decodeAudioData(bytes.slice().buffer), taped: true }
}
/** The recorded films with all their sounds. Each is fetched once, however often it is asked for, unless that failed. */
const fetched = {}
const bring = (which) => (fetched[which] ??= (async () => {
  const example = await (await get(FOLDER + FILMS[which])).json(), names = new Set(example.lines.flatMap((l) => [l.take, ...(l.again ?? []), ...(l.spread ? [l.spread] : [])]).map((t) => t.audio))
  return { example, sounds: Object.fromEntries(await Promise.all([...names].map(async (n) => [n, await sound(n)]))) }
})().catch((e) => { delete fetched[which]; throw e }))
/** Says whether that recorded film is open now. `asked`: by its button, so it is also what is shown. `quiet`: nobody is waiting for it. */
async function openExample(asked = false, which = WORK, quiet = false) {
  if (studio.state.busy) { view.fail('working'); return false }
  if (working() && !(await view.leaving())) return false
  const mine = next(), { edits } = studio.state; player.pause(); if (!quiet) view.opening(true)
  try {
    const { example, sounds } = await bring(which), src = FOLDER + example.film; let file = null; if (mine !== turn) return false
    if (studio.state.busy) { view.fail('working'); return false } // work was started meanwhile
    if ((studio.state.edits !== edits && !(await view.leaving())) || mine !== turn) return false // someone may have kept typing meanwhile
    taped = which; await studio.openExample(example, { sound: async (n) => sounds[n], blob: { src, load: () => (file ??= get(src).then((r) => r.blob()).catch((e) => { file = null; throw e })) } })
    if (location.hash === OWN) address(which); else if (asked) enter(which); place(); settle(); view.arrive(); return true
  } catch (e) { if (mine === turn && !quiet) view.fail(e.code ?? 'network'); return false } finally { if (mine === turn) { view.opening(false); view.ready() } }
}

function save(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); view.saved(name)
}
async function download(kind) {
  const name = (studio.state.name || 'video').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/ +/g, '-') || 'video'
  if (kind === 'vtt' || kind === 'srt') return save(new Blob([studio.captions(kind)], { type: kind === 'vtt' ? 'text/vtt' : 'application/x-subrip' }), `${name}-captions.${kind}`)
  if (kind === 'sheet') return save(new Blob([studio.sheet()], { type: 'text/plain' }), `${name}-voice-check.txt`)
  view.building(true)
  try {
    if (kind === 'wav') save(toWav(await studio.sound()), `${name}-voice.wav`); else save(await studio.film(), `${name}-with-voice.mp4`)
  } catch (e) { view.fail(e.code === 'network' ? 'network' : 'no_sound_encoder') } finally { view.building(false) }
}

addEventListener('beforeunload', (e) => { if (working()) e.preventDefault() })
/** The first screen comes at once, and no film that is still on its way takes anyone away from it. It shows the first film, which is opened again behind it when another one was. */
function front() { next(); place(true); if (taped !== WORK && !studio.state.busy && !working()) openExample(false, WORK, true) }
/** Back, forward, and the links between the two views. An own film is only left through the question that protects it. */
history.scrollRestoration = 'manual' // the views go to the top themselves; whoever stays with their film stays where they were
addEventListener('hashchange', async () => {
  const { hash } = location, which = hash === HARD ? HARD : WORK; if (!['', OWN, ...Object.keys(FILMS)].includes(hash)) return
  view.close() // a question belongs to the view it was asked in
  if (!own()) {
    if (!(hash in FILMS)) { address(''); return front() }
    if (which === taped) next(); else if (!(await openExample(false, which)) && location.hash === hash) address(taped ?? '')
    return place(true)
  }
  if (hash === OWN) return; address(OWN); if (await openExample(false, which) && !hash) { address(''); place(true) }
})
document.getElementById('home').addEventListener('click', async (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return // a new tab or window
  e.preventDefault(); if (own() && !(await openExample())) return; enter(''); front()
})
if (location.hash === OWN) address('') // the film was only in the page that is gone
place()
await openExample(false, location.hash === HARD ? HARD : WORK, !(location.hash in FILMS))
