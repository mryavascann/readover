/**
 * Voices one approved line and has a separate speech-to-text job write down what the voice said.
 * Both happen here, so this route can only ever transcribe sound it made itself. The check is never told what the line should say.
 */
import { createGate } from './gate.js'
import { createClient, Trouble } from './signspeak.js'

const VOICES = ['default-female', 'default-male']

export function createVoiceHandler({
  apiKey, open = true, fetch = globalThis.fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.error,
  allowedOrigins, perVisitor = 120, windowSeconds, reserveSeconds, budget, longest = 600, maxWait = 40_000, // for the voice and its check together: the platform ends a request after 60 seconds
}) {
  const gate = createGate({ apiKey, open, fetch, now, log, allowedOrigins, perVisitor, windowSeconds, reserveSeconds, budget }), { reply, refuse } = gate

  async function speak(ask, input, voice, end, left) {
    for (let i = 0; ; i++) {
      if (left?.aborted) throw new Trouble(499, 'stopped')
      try { return await ask('POST', '/audio/speech', { json: { model: 'tts.1', input, voice }, raw: true, most: Math.max(1000, end - now()) }) } catch (e) { if (e.code !== 'busy' || i === 3 || now() + 600 * 2 ** i > end) throw e; await sleep(600 * 2 ** i) }
    }
  }
  return gate.hold(async function handle(request) {
    const no = gate.door(request) ?? gate.agreed(request); if (no) return no
    const raw = await request.text().catch(() => ''); if (raw.length > 8192) return refuse(413, 'too_large')
    let body; try { body = JSON.parse(raw) } catch { return refuse(400, 'bad_request') }
    const text = typeof body?.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
    if (!text || !VOICES.includes(body.voice)) return refuse(400, 'bad_request'); if (text.length > longest) return refuse(413, 'text_too_long')
    const wait = await gate.spend(request, 0.05); if (wait) return wait
    const { ask, run } = createClient({ ...gate.holder(request), fetch, now, sleep, log })
    try {
      const end = now() + maxWait, sound = await speak(ask, text, body.voice, end, request.signal)
      const heard = await run('/audio/transcriptions', sound, { type: 'audio/mpeg', name: 'voice.mp3', body: { model: 'asr.1' }, end, left: request.signal }).then((d) => (typeof d.text === 'string' ? d.text.trim() : null)).catch((e) => { log('check failed', e.code ?? e.name); return null })
      return reply(200, { audio: Buffer.from(sound).toString('base64'), heard })
    } catch (e) { if (e.code === 'bad_key') gate.missed(request); if (e instanceof Trouble) return refuse(e.status, e.code); log('voice broke', e?.name); return refuse(502, 'unavailable') }
  })
}
