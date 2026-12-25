import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const root = new URL('../', import.meta.url), readme = readFileSync(new URL('README.md', root), 'utf8')

test('each Sign-Speak call named in the README is linked to the very line that makes it', () => {
  const table = readme.split('## Where Sign-Speak is used')[1].split('\n## ')[0]
  const rows = table.split('\n').filter((l) => /^\| .*`\/v1\//.test(l)).map((l) => l.split('|').map((c) => c.trim()))
  assert.equal(rows.length, 4)
  for (const [, step, calls, model, code] of rows) {
    const links = [...(code ?? '').matchAll(/\]\(([^)#]+)#L(\d+)\)/g)].map(([, file, line]) => ({ all: readFileSync(new URL(file, root), 'utf8'), at: readFileSync(new URL(file, root), 'utf8').split('\n')[line - 1] ?? '' }))
    for (const [, call] of calls.matchAll(/`\/v1(\/[^`]+)`/g)) assert.ok(links.some((l) => l.at.includes(call)), `${step}: no link to the line with ${call}`)
    assert.ok(links.some((l) => l.all.includes(model.replaceAll('`', ''))), `${step}: ${model} is in none of the linked files`)
  }
})

test('every file the README links to is in the repository', () => {
  for (const [, to] of readme.matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) assert.ok(existsSync(new URL(to.split('#')[0], root)), to)
})
