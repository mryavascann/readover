/** Real API, real browser, a recorded signer as the camera.  node --env-file=<key file> test/e2e/live-check.mjs <camera.mjpeg> <microphone.wav> <seconds> <log.jsonl> */
import { spawn, spawnSync } from 'node:child_process'
import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createDevServer } from '../../server/dev.js'
const [camera, microphone, seconds, log] = process.argv.slice(2), browserPath = process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
await writeFile(log, '')
const page = `<!doctype html><meta charset="utf-8"><video id="v" muted playsinline autoplay></video><script type="module" src="/check.js"></script>`
const script = `
import { createLive } from '/live/live.js'; import { createOpenCall } from '/live/call.js'; import { openCamera, watchHands } from '/live/media.js'
const log = (o) => fetch('/log', { method: 'POST', body: JSON.stringify({ t: +(performance.now() / 1000).toFixed(2), ...o }), keepalive: true })
try {
  const media = await openCamera(), v = document.getElementById('v'); v.srcObject = media; await v.play(); log({ kind: 'camera', settings: media.getVideoTracks()[0].getSettings() })
  const live = createLive({ openCall: createOpenCall({ media }), onEvent: (m, t, epoch) => log({ kind: 'event', epoch, m }), onStatus: (s, d) => log({ kind: 'status', s, d }), renewAfter: ${process.env.RENEW ?? 510}, hardLimit: ${process.env.LIMIT ?? 570} })
  watchHands(v, (s) => { log({ kind: 'hands', s }); live.hands(s) }); live.start()
  setTimeout(() => { live.stop(); setTimeout(() => log({ kind: 'end' }), 800) }, ${Number(seconds)} * 1000)
} catch (e) { log({ kind: 'crash', e: String(e?.code ?? e) }); log({ kind: 'end' }) }`
let finish; const finished = new Promise((r) => (finish = r))
const server = await createDevServer({ extra: {
  '/check': (q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page) },
  '/check.js': (q, r) => { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(script) },
  '/log': async (q, r) => { const p = []; for await (const c of q) p.push(c); const line = Buffer.concat(p).toString(); await appendFile(log, line + '\n'); r.end('{}'); if (JSON.parse(line).kind === 'end') finish() },
} })
await new Promise((r) => server.listen(0, 'localhost', r))
const profile = await mkdtemp(join(tmpdir(), 'live-check-'))
const browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`, `--use-file-for-fake-audio-capture=${microphone}%noloop`, `--user-data-dir=${profile}`, `http://localhost:${server.address().port}/check`], { stdio: 'ignore' })
const guard = setTimeout(() => { console.log('timed out'); finish() }, (Number(seconds) + 60) * 1000)
await finished; clearTimeout(guard)
if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); else browser.kill() // only the browser started above
server.closeAllConnections(); server.close(); await new Promise((r) => setTimeout(r, 800)); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
console.log('done', log)
