/** Stand-ins for Sign-Speak, so the whole page can be rehearsed without spending credit. They answer in the shapes the real API gave on 23 December 2026. */
import { readFile } from 'node:fs/promises'
const here = (f) => new URL(`../../web/example/${f}`, import.meta.url)
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** @param {{ readSeconds?: number, drafts?: string[], fail?: (kind:string, n:number, text?:string) => string|undefined, two?: boolean }} o `fail` returns a code to refuse with; `two: false` = the second check cannot connect */
export async function fakes({ readSeconds = 0.2, drafts, fail = () => {}, two = true, mishear = {}, mumble = [] } = {}) { // `mishear`: what both checks write for the first voice of a sentence, by its words; `mumble`: texts that never come out right
  const example = JSON.parse(await readFile(here('pencil.json'))), takes = example.lines.flatMap((l) => [l.take, ...(l.again ?? []), ...(l.spread ? [l.spread] : [])]), used = new Map(), seen = [], live = {}; let sent = 0
  const sounds = new Map(await Promise.all(takes.map(async (t) => [t.audio, await readFile(here(t.audio))])))
  let reads = 0
  return {
    example, seen,
    handlers: {
      read: async (r) => { const n = reads++; seen.push({ kind: 'read', agreed: r.headers.get('x-agreed') }); const bytes = (await r.arrayBuffer()).byteLength; seen.at(-1).bytes = bytes; await wait(readSeconds * 1000 * (1 + (n % 3) * 0.35)); const code = fail('read', n); return code ? json({ code }, 422) : json({ lines: [{ start: 0, end: 1, text: (drafts ?? example.lines.map((l) => l.draft))[n % (drafts ?? example.lines).length] }] }) },
      voice: async (r) => {
        const { text, voice } = await r.json(), n = used.get(text) ?? 0; used.set(text, n + 1); seen.push({ kind: 'voice', agreed: r.headers.get('x-agreed'), text, voice }); await wait(250); const code = fail('voice', n, text); if (code) return json({ code }, 503)
        const own = takes.filter((t) => t.say === text), t = own[Math.min(n, own.length - 1)] ?? { audio: text.includes('...') ? 'line-1-spread.mp3' : 'line-1.mp3', recorded: text, live: text }; const bytes = Buffer.concat([sounds.get(t.audio), Buffer.alloc(++sent)]); const odd = mumble.includes(text) ? 'Something else was heard.' : n ? undefined : mishear[text]; live[bytes.length] = odd ?? t.live; return json({ audio: bytes.toString('base64'), heard: odd ?? t.recorded }) // a few empty bytes at the end tell the page's stand-in which voice it is playing
      },
      handler: async (r) => { seen.push({ kind: 'session', agreed: r.headers.get('x-agreed') }); return two ? json({ secret: 'fake', iceServers: [] }) : json({ code: 'busy' }, 503) },
      extra: { '/_live': async (req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(live)) } },
    },
    /** Runs in the page before its own code: a call that never leaves the machine and writes down what the fake voice route said. */
    inject: `(() => {
      let plays = []; const sizes = new WeakMap(), decode = OfflineAudioContext.prototype.decodeAudioData; OfflineAudioContext.prototype.decodeAudioData = async function (b, ...a) { const n = b.byteLength, buffer = await decode.call(this, b, ...a); sizes.set(buffer, n); return buffer }
      const start = AudioBufferSourceNode.prototype.start, connect = AudioBufferSourceNode.prototype.connect
      AudioBufferSourceNode.prototype.connect = function (to, ...a) { this._to = to; return connect.call(this, to, ...a) }
      AudioBufferSourceNode.prototype.start = function (when = 0, ...a) { if (this._to instanceof MediaStreamAudioDestinationNode) plays.push({ at: when - this.context.currentTime, seconds: this.buffer.duration, size: sizes.get(this.buffer) }); return start.call(this, when, ...a) }
      const ask = window.fetch; window.fetch = (url, o) => String(url).startsWith('https://api.sign-speak.com') ? Promise.resolve(o?.method === 'DELETE' ? new Response(null, { status: 204 }) : new Response('v=0', { status: 201, headers: { Location: '/v1/realtime/calls/fake' } })) : ask(url, o)
      window.RTCPeerConnection = class { constructor() { this.connectionState = 'connected'; this.iceGatheringState = 'complete'; plays = [] } addTrack() {} async createOffer() { return { type: 'offer', sdp: 'v=0' } } async setLocalDescription(d) { this.localDescription = d } close() { this.closed = true }
        createDataChannel() { return (this.channel = { send() {} }) }
        async setRemoteDescription() { const say = (m) => !this.closed && this.channel.onmessage?.({ data: JSON.stringify(m) }), texts = await (await ask('/_live')).json(); setTimeout(() => { say({ type: 'session.admitted' }); setTimeout(() => plays.forEach((p, i) => setTimeout(() => say({ type: 'asr.transcript.done', segments: [{ start: p.at, end: p.at + p.seconds, text: texts[p.size] ?? '' }] }), (p.at + p.seconds + 0.4) * 1000)), 200) }, 120) } }
    })()`,
  }
}
