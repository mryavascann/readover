/** Local server: the same static files, headers and API route as the deployed site.  npm run dev */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSessionHandler } from './session.js'
import { createReadHandler } from './read.js'
import { createVoiceHandler } from './voice.js'
import { createKeyHandler } from './key.js'

const root = fileURLToPath(new URL('../web/', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.vtt': 'text/vtt', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' }

export async function createDevServer({ handler = createSessionHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY }), read = createReadHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY }), voice = createVoiceHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY }), key = createKeyHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY }), extra = {} } = {}) {
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
  const headers = Object.fromEntries(config.headers[0].headers.map((h) => [h.key, h.value]))
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`); if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw 0 // another name that points here may not use a key from .env
      const route = { '/api/session': handler, '/api/read': read, '/api/voice': voice, '/api/key': key }[url.pathname]
      if (route) {
        const parts = []; for await (const c of req) parts.push(c)
        const answer = await route(new Request(url, { method: req.method, headers: req.headers, ...(req.method === 'POST' && { body: Buffer.concat(parts) }) }))
        res.writeHead(answer.status, { ...headers, ...Object.fromEntries(answer.headers) }); return res.end(await answer.text())
      }
      if (extra[url.pathname]) return await extra[url.pathname](req, res, headers)
      const path = normalize(join(root, decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname)))
      if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) throw 0
      const file = await readFile(path), range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
      const type = { ...headers, 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store' }
      if (range) { const from = Number(range[1]), to = range[2] ? Math.min(Number(range[2]), file.length - 1) : file.length - 1; res.writeHead(206, { ...type, 'content-range': `bytes ${from}-${to}/${file.length}`, 'content-length': to - from + 1 }); return res.end(file.subarray(from, to + 1)) }
      res.writeHead(200, { ...type, 'content-length': file.length }); res.end(file)
    } catch { res.writeHead(404, headers); res.end('Not found') }
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173)
  ;(await createDevServer()).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
}
