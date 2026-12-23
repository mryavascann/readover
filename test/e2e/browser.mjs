/** Runs one page of the real site in a throwaway headless Chrome and waits for its report. Set CHROME to the browser's path. */
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { spawn, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDevServer } from '../../server/dev.js'
const body = async (req) => { const p = []; for await (const c of req) p.push(c); return Buffer.concat(p) }

export async function runPage(page, { clip, save, seconds = 120, args = [], extra = {}, ...handlers } = {}) {
  let done; const report = new Promise((r) => (done = r))
  const server = await createDevServer({ ...handlers, extra: {
    '/_page': async (req, res, headers) => { res.writeHead(200, { ...headers, 'Content-Security-Policy': headers['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"), 'content-type': 'text/html' }); res.end(await readFile(page)) },
    '/_clip': async (req, res) => { res.writeHead(200, { 'content-type': 'video/mp4' }); res.end(await readFile(clip)) },
    '/_save': async (req, res) => { const b = await body(req); if (save) await writeFile(save, b); res.end('{}') },
    '/_report': async (req, res) => { done(JSON.parse(await body(req))); res.end('{}') }, ...extra } })
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const profile = await mkdtemp(join(tmpdir(), 'page-'))
  const chrome = spawn(process.env.CHROME, ['--headless=new', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', `--user-data-dir=${profile}`, ...args, `http://127.0.0.1:${server.address().port}/_page`], { stdio: 'ignore' })
  const timer = setTimeout(() => done({ ok: false, message: 'timed out' }), seconds * 1000)
  try { return await report } finally {
    clearTimeout(timer); process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }) : chrome.kill()
    server.close(); server.closeAllConnections(); await new Promise((r) => setTimeout(r, 700)); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
  }
}
