import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { writeFile, rm } from 'node:fs/promises'
import { createDevServer } from '../server/dev.js'
const get = (port, path, headers = {}) => new Promise((ok) => { const r = request({ port, host: '127.0.0.1', path, headers }, (res) => { const p = []; res.on('data', (c) => p.push(c)); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(p).toString() })) }); r.end() })
test('serves the site with its security headers, ranges, and nothing outside it', async () => {
  const s = await createDevServer({ handler: async () => Response.json({ ok: 1 }) }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const { port } = s.address(), f = new URL('../web/_t.txt', import.meta.url)
  await writeFile(f, '0123456789')
  try {
    const a = await get(port, '/_t.txt'); assert.equal(a.status, 200); assert.match(a.headers['content-security-policy'], /frame-ancestors 'none'/); assert.match(a.headers['permissions-policy'], /camera=\(\)/)
    const b = await get(port, '/_t.txt', { range: 'bytes=2-4' }); assert.equal(b.status, 206); assert.equal(b.body, '234')
    for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/none']) assert.equal((await get(port, p)).status, 404, p)
    assert.equal((await get(port, '/api/session')).body, '{"ok":1}')
    for (const host of ['evil.example', `evil.example:${port}`, 'localhost.evil.example']) assert.equal((await get(port, '/api/session', { host })).status, 404, `${host}: another name that points here may not use a key from .env`)
    assert.equal((await get(port, '/api/session', { host: `localhost:${port}` })).status, 200)
  } finally { await rm(f, { force: true }); s.closeAllConnections(); s.close() }
})
