import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
const site = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
test('the host gives each function the time its longest job needs', async () => {
  // A plain /api file must export `config`; a bare `maxDuration` export is only read by Next.js.
  for (const [file, seconds] of [['read', 300], ['voice', 60], ['session', 30], ['key', 30]]) {
    const route = await import(`../api/${file}.js`)
    assert.equal(route.config?.maxDuration, seconds, file); assert.equal(site.functions[`api/${file}.js`].maxDuration, seconds, file); assert.equal(typeof route.POST, 'function'); assert.equal(route.maxDuration, undefined)
  }
  assert.deepEqual(Object.keys(site.functions).sort(), readdirSync(new URL('../api/', import.meta.url)).map((f) => `api/${f}`).sort())
})
test('nothing is installed or built on the host', () => { assert.equal(site.installCommand, ''); assert.equal(site.buildCommand, ''); assert.equal(site.framework, null); assert.equal(site.outputDirectory, 'web') })
