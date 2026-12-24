/** The page's calls to its own server. The visitor's agreement travels with everything that carries their work; nothing of it is sent without. */
const AGREED = { 'x-agreed': 'yes' }
/** A visitor's own Sign-Speak key. It lives in this one variable: never in the address, in storage or in the document. Leaving, closing or reloading the page forgets it. */
let key = ''
const withKey = (k) => (k ? { 'x-sign-speak-key': k } : {})
/** What every live call carries. */
export const sending = () => ({ ...AGREED, ...withKey(key) })
export const holdsKey = () => Boolean(key)
export const forgetKey = () => { key = '' }
const fail = (code, wait) => Object.assign(new Error(code), { code, wait })

async function call(path, init) {
  const res = await fetch(path, { method: 'POST', ...init, headers: init.headers }).catch((e) => { throw fail(e?.name === 'AbortError' ? 'stopped' : 'network') })
  const body = await res.json().catch(() => { throw fail(init.signal?.aborted ? 'stopped' : res.ok ? 'network' : 'unavailable') })
  if (!res.ok) throw fail(body.code ?? 'network', Number(res.headers.get('retry-after')) || undefined)
  return body
}
/** One short clip in, timed English lines out (times are inside the clip). */
export const readClip = async (clip, signal) => (await call('/api/read', { body: clip, signal, headers: { ...sending(), 'content-type': clip.type } })).lines

let audio
const decode = (bytes) => (audio ??= new OfflineAudioContext(1, 48000, 48000)).decodeAudioData(bytes.slice().buffer)
/** One approved line in, its voice and the first check's reading out. */
export async function speak(text, voice, signal) {
  const { audio: base64, heard } = await call('/api/voice', { body: JSON.stringify({ text, voice }), signal, headers: { ...sending(), 'content-type': 'application/json' } })
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return { bytes, buffer: await decode(bytes), heard }
}

/** Has Sign-Speak look at a key, on a call that costs nothing, and keeps it if it is known there. Something that cannot be a key is not sent at all. */
export async function takeKey(typed, signal) {
  const k = typed.trim(); if (!/^[\x21-\x7e]{8,300}$/.test(k)) throw fail('bad_key')
  await call('/api/key', { headers: withKey(k), signal }); if (signal?.aborted) throw fail('stopped'); key = k
}
/** Does this site have a key of its own? Unknown when it cannot be asked: then the live call itself will tell. */
export const siteHasKey = () => fetch('/api/key').then((r) => r.json()).then((d) => d.shared, () => undefined)
