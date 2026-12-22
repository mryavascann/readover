import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sentences, align } from '../web/check/align.js'

/** A stand-in for the real topic measure: share of common long words. */
const topic = (a, b) => { const w = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []), x = w(a), y = w(b); if (!x.size || !y.size) return 0; return [...x].filter((k) => y.has(k)).length / Math.min(x.size, y.size) }
const sign = (start, end, text, second = text) => ({ start, end, readings: [text, second] })
const say = (start, end, text) => ({ start, end, text })

test('joins speech pieces into sentences and keeps their time', () => {
  const s = sentences([say(1, 3, 'Police in Berlin estimated'), say(3.1, 5, 'about 6,500 protesters.'), say(6, 8, 'It was calm.')])
  assert.deepEqual(s.map((x) => [x.start, x.end, x.text]), [[1, 5, 'Police in Berlin estimated about 6,500 protesters.'], [6, 8, 'It was calm.']])
})
test('one piece holding two sentences is split, with time shared by length', () => {
  const s = sentences([say(0, 10, 'The lake is cold. Swimmers were asked to leave the water.')])
  assert.equal(s.length, 2); assert.equal(s[0].start, 0); assert.equal(s[1].end, 10); assert.ok(s[0].end > 2 && s[0].end < 4)
})
test('a long silence ends a sentence even without a full stop', () => {
  assert.equal(sentences([say(0, 2, 'Many people came'), say(9, 11, 'The mayor spoke')]).length, 2)
})
test('decimal points and initials do not end a sentence', () => {
  assert.equal(sentences([say(0, 5, 'The U.S. paid 14.7 billion dollars to St. Kitts.')]).length, 1)
})
test('matches each voice sentence to what was being signed', () => {
  const r = align([sign(0, 8, 'Police estimated protesters in Berlin.'), sign(9, 16, 'Swimmers left the lake because of algae.')], [say(3, 8, 'Berlin police estimated the protesters.'), say(12, 17, 'Because of algae, swimmers left the lake.')], { topic })
  assert.deepEqual(r.voice.map((v) => v.sign), [0, 1]); assert.deepEqual(r.unvoiced, []); assert.deepEqual(r.extra, [])
})
test('time decides when the wording is completely different', () => {
  const r = align([sign(0, 8, 'Police estimated protesters in Berlin.'), sign(9, 16, 'Swimmers left the lake.')], [say(3, 8, 'Berlin police estimated the protesters.'), say(12, 17, 'Everybody had to get out.')], { topic })
  assert.deepEqual(r.voice.map((v) => v.sign), [0, 1])
})
test('order is kept: a later sentence never goes back to an earlier sign', () => {
  const r = align([sign(0, 5, 'The museum opened in spring.'), sign(6, 11, 'The garden opened later.'), sign(12, 17, 'The museum closed in winter.')], [say(2, 6, 'The museum opened in spring.'), say(8, 12, 'The garden opened later.'), say(14, 18, 'The museum closed in winter.')], { topic })
  assert.deepEqual(r.voice.map((v) => v.sign), [0, 1, 2])
})
test('a signed sentence nobody voiced is reported', () => {
  const r = align([sign(0, 5, 'The museum opened in spring.'), sign(6, 11, 'Tickets are free for students.'), sign(12, 17, 'The garden closed in winter.')], [say(2, 6, 'The museum opened in spring.'), say(14, 18, 'The garden closed in winter.')], { topic })
  assert.deepEqual(r.unvoiced, [1])
})
test('a voice sentence with nothing signed near it is reported', () => {
  const r = align([sign(0, 5, 'The museum opened in spring.')], [say(2, 6, 'The museum opened in spring.'), say(30, 34, 'Please subscribe to our channel.')], { topic })
  assert.deepEqual(r.extra, [1]); assert.equal(r.voice[1].sign, null)
})
test('finds the usual delay and the sentence that drifted away from it', () => {
  const words = ['museum opened spring', 'garden flowers yellow', 'tickets students free', 'winter closing early', 'parking behind building']
  const signs = words.map((w, i) => sign(i * 12, i * 12 + 7, w)), voice = words.map((w, i) => say(i * 12 + 2 + (i === 3 ? 5 : 0), i * 12 + 6 + (i === 3 ? 5 : 0), w))
  const r = align(signs, voice, { topic })
  assert.ok(Math.abs(r.lag - 2) < 0.6); assert.deepEqual(r.drifted.map((d) => d.sign), [3]); assert.ok(Math.abs(r.drifted[0].by - 5) < 0.6)
})
test('voice made first and signed later (negative delay) also works', () => {
  const words = ['museum opened spring', 'garden flowers yellow', 'tickets students free']
  const r = align(words.map((w, i) => sign(i * 10 + 2, i * 10 + 8, w)), words.map((w, i) => say(i * 10, i * 10 + 4, w)), { topic })
  assert.deepEqual(r.voice.map((v) => v.sign), [0, 1, 2]); assert.ok(r.lag < -1)
})
test('empty inputs', () => {
  assert.deepEqual(align([], [], { topic }), { voice: [], unvoiced: [], extra: [], drifted: [], lag: null })
  assert.deepEqual(align([sign(0, 5, 'Hello there everyone.')], [], { topic }).unvoiced, [0])
})
test('a false full stop is healed: the rest of the sentence belongs to it', () => {
  const s = sentences([say(0, 2, 'The Governor-General of Libya.'), say(2.2, 5, 'Was killed by friendly fire while landing in Tobruk.'), say(7, 9, 'And the war went on.')])
  assert.deepEqual(s.map((x) => x.text), ['The Governor-General of Libya, was killed by friendly fire while landing in Tobruk.', 'And the war went on.'])
})
test('a question or a new sentence after a short pause stays separate', () => {
  assert.equal(sentences([say(0, 2, 'We closed early.'), say(2.3, 4, 'Is it open today?')]).length, 2)
  assert.equal(sentences([say(0, 2, 'We closed early.'), say(2.3, 4, 'The garden is open.')]).length, 2)
})
test('one signed stretch voiced in two sentences that both came late is one drift', () => {
  const signs = [0, 12, 24, 36].map((t, i) => sign(t, t + 7, ['museum opened spring with music', 'garden flowers yellow beside river', 'tickets students free every morning', 'winter closing early because snow'][i]))
  const v = [say(2, 6, 'museum opened spring with music'), say(14, 18, 'garden flowers yellow beside river'), say(31, 33, 'tickets students free'), say(33, 35, 'free every morning tickets'), say(38, 42, 'winter closing early because snow')]
  assert.deepEqual(align(signs, v, { topic }).drifted.map((d) => d.sign), [2])
})
test('a number cut in two by a false full stop stays in one sentence', () => {
  assert.deepEqual(sentences([say(0, 3, 'It earns 14.'), say(3.2, 6, '7 billion euros every year.')]).map((x) => x.text), ['It earns 14. 7 billion euros every year.'])
  assert.deepEqual(sentences([say(0, 3, 'That makes 1,300.'), say(3.1, 6, '0 carriages in all.')]).length, 1)
  assert.equal(sentences([say(0, 3, 'He was born in 1990.'), say(5, 8, '25 people came.')]).length, 2)
})
