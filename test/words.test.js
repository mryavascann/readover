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

test('how the voicing ended is said from what the checks found', () => {
  const l = (verdict, o = {}) => ({ text: 'A.', placed: {}, take: { verdict }, ...o }), none = l('none')
  assert.equal(words.outcome([none, none]), 'The voice is ready. No different word found.'); assert.equal(words.outcome([l('different'), none]), 'The voice is ready. 1 line for you to decide.')
  assert.equal(words.outcome([l('different', { kept: true }), none]), 'The voice is ready. You kept 1 line that a check wrote differently.')
  assert.equal(words.outcome([l('one-check'), l('one-check'), none]), 'The voice is ready. 2 lines had only one check.'); assert.equal(words.outcome([l('unchecked')]), 'The voice is ready. 1 line was not checked.')
  assert.equal(words.outcome([none, { text: 'B.', take: null }]), '1 of 2 lines have a voice. No different word found.'); assert.equal(words.outcome([{ text: 'B.', take: null }]), 'No voice was made.')
  assert.equal(words.outcome([l('one-check')], true), 'Stopped. The voice is ready. 1 line had only one check.')
})
test('the notice says what this site keeps', () => { const all = words.NOTICE.both.join(' '); assert.match(all, /does not store your video or your text/); assert.match(all, /IP address/) })
