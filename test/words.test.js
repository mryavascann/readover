import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import * as words from '../web/app/words.js'
test('every code the server or the page can raise has a sentence of its own', () => {
  const files = ['server', 'web/app', 'web/check', 'web/media'].flatMap((d) => readdirSync(new URL(`../${d}/`, import.meta.url)).map((f) => readFileSync(new URL(`../${d}/${f}`, import.meta.url), 'utf8'))).join('\n')
  const codes = new Set([...files.matchAll(/(?:fail|refuse|new Trouble)\((?:\d+, )?'([a-z_]+)'/g), ...files.matchAll(/problem: '([a-z_]+)'/g)].map((m) => m[1])); for (const c of ['stopped', 'bad_request', 'wrong_site', 'method_not_allowed', 'wrong_type', 'empty']) codes.delete(c)
  assert.ok(codes.size > 12); assert.deepEqual([...codes].filter((c) => !words.PROBLEM[c]), [])
})
test('the page never claims the voice is right', () => assert.ok(!/\b(correct|accurate|perfect|verified|guarantee)/i.test(JSON.stringify({ ...words }))))
test('a fault nobody named is not blamed on Sign-Speak', () => { assert.ok(!/Sign-Speak/.test(words.problem('something_new'))); assert.match(words.problem('unavailable'), /Sign-Speak/) })
test('the hour live use opens again is on the visitor’s own clock', () => {
  assert.match(words.problem('daily_limit', new Date('2026-12-23T10:00:00Z')), /opens again at \d+:\d\d (AM|PM)/); for (const c of Object.keys(words.PROBLEM)) assert.ok(!/UTC|\{/.test(words.problem(c)), c)
  assert.ok(!/opens again at/.test(words.problem('rate_limited')), 'one visitor’s limit runs for a day from the first use, not until midnight')
})
