import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('the page that records an example only asks for names the site still has', async () => {
  const page = await readFile(new URL('../tools/example.html', import.meta.url), 'utf8'), asked = [...page.matchAll(/import \{([^}]+)\} from '(\/[^']+)'/g)]
  assert.ok(asked.length > 2)
  for (const [, names, path] of asked) { const source = await readFile(new URL(`../web${path}`, import.meta.url), 'utf8'); for (const name of names.split(',').map((n) => n.trim())) assert.match(source, new RegExp(`export (?:async )?(?:const|function) ${name}\\b`), `${name} in ${path}`) }
})
