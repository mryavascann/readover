/** The whole page, used the way a visitor uses it: real keys, real mouse, fake API answers. CHROME=<path> node test/e2e/site.mjs [folder for pictures] */
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { drive } from './drive.mjs'
const pictures = process.argv[2]; if (pictures) await mkdir(pictures, { recursive: true })
const film = fileURLToPath(new URL('../../web/example/pencil.mp4', import.meta.url)), mp3 = await readFile(new URL('../../web/example/line-1.mp3', import.meta.url))
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } })
const seen = []; let reads = 0
const handlers = {
  read: async (r) => { seen.push(['read', r.headers.get('x-agreed')]); const n = reads++; await new Promise((ok) => setTimeout(ok, 150 * (n + 1))); return n === 2 ? json({ code: 'unreadable' }, 422) : json({ lines: [{ start: 0, end: 1, text: `Draft number ${n + 1}.` }] }) },
  voice: async (r) => { const b = await r.json(); seen.push(['voice', r.headers.get('x-agreed'), b.text]); return json({ audio: mp3.toString('base64'), heard: b.text.includes('wrong') ? 'Something else entirely.' : b.text }) },
  handler: async () => { seen.push(['session']); return json({ code: 'busy' }, 503) },
}
const checks = [], check = async (name, work) => { try { await work(); checks.push(true); console.log('ok  ', name) } catch (e) { checks.push(false); console.log('FAIL', name, '\n     ', String(e.message).split('\n').slice(0, 6).join('\n      ')) } }
const text = (p) => p.eval('document.body.innerText'), quietly = (p) => seen.length === 0 && p.requests.every((r) => r.url.startsWith(p.site) || r.url.startsWith('blob:') || r.url.startsWith('data:'))

/** Counts everything that is made to sound. */
const count = `window.sounds = 0; { const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (!(this.context instanceof OfflineAudioContext)) window.sounds++; return start.apply(this, a) } }`
const p = await drive({ handlers, inject: count })
try {
  await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.body.innerText)`)
  await check('the odd word stands in the window at once, and after Next the quiet part does', async () => {
    const at = await p.eval(`(() => { const find = (re) => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let best = 1e9; while (w.nextNode()) if (re.test(w.currentNode.data)) { const r = document.createRange(); r.selectNodeContents(w.currentNode); const b = r.getBoundingClientRect(); if (b.height) best = Math.min(best, b.bottom) } return best }; return { word: find(/Gibel/), h: innerHeight } })()`)
    assert.ok(at.word <= at.h, JSON.stringify(at)); await p.click('button', /^Next: where the voice stopped/); await p.wait(400); const quiet = await p.eval(`(() => { const b = document.querySelector('#gap-name').getBoundingClientRect(); return { text: document.querySelector('#gap-name').innerText, bottom: b.bottom, h: innerHeight } })()`); assert.match(quiet.text, /^No voice for 4\.2 seconds while signing$/); assert.ok(quiet.bottom <= quiet.h, JSON.stringify(quiet)); await p.click('button', /^Sentence 3 .+/); await p.wait(300)
  })
  await check('the page says nothing about the speed of the service; the list says the main word, the opened sentence all of them', async () => { assert.doesNotMatch(await text(p), /words a minute|fast voice/i); const row = await p.eval(`[...document.querySelectorAll('.row-line')].find((b) => /^Sentence 3/.test(b.innerText)).innerText`), long = await p.eval(`document.querySelector('#differs').textContent`); assert.match(row, /“People” came out as “Gibel”/); assert.doesNotMatch(row, /happened|sharpen”/); assert.match(long, /happened.*sharpen”/) })
  await check('the example: one sentence to decide, the other three with no difference', async () => {
    const rows = await p.eval(`[...document.querySelectorAll('.row-line')].map((b) => b.innerText)`); assert.deepEqual(rows.map((r) => r.match(/No difference found|Different word|Small difference|The checks disagree/)?.[0]), ['No difference found', 'No difference found', 'Different word', 'No difference found'])
    assert.match(await p.eval(`document.querySelector('#finish').innerText`), /1 sentence still needs a decision/)
  })
  await check('opening the page sends nothing anywhere, makes no sound, logs no error', async () => { assert.ok(quietly(p), JSON.stringify([seen, p.requests.map((r) => r.url)])); assert.equal(await p.eval(`[...document.querySelectorAll('video,audio')].some((v) => !v.muted || v.autoplay)`), false); assert.equal(await p.eval('window.sounds'), 0); assert.deepEqual(p.logs, []) })
  await check('every control has a name, every picture an alternative, one main heading', async () => {
    const { nodes } = await p.send('Accessibility.getFullAXTree'), bad = nodes.filter((n) => !n.ignored && ['button', 'link', 'textbox', 'checkbox', 'radio', 'slider', 'combobox', 'image'].includes(n.role?.value) && !n.name?.value?.trim()); assert.deepEqual(bad.map((n) => n.role.value), [])
    assert.equal(await p.eval(`document.querySelectorAll('h1').length`), 1); assert.ok(await p.eval(`document.documentElement.lang === 'en' && !!document.querySelector('main') && document.title.includes('Readover')`))
  })
  await check('Try again on the example gives a sentence with no difference', async () => { await p.click('button', /^Try again/); await p.until(`!/Gibel now write/.test([...document.querySelectorAll('main *')].filter((e) => e.children.length === 0 && e.checkVisibility()).map((e) => e.textContent).join(' ')) || /No difference found/.test(document.body.innerText)`); assert.ok(quietly(p)) })
  if (pictures) await p.shot(`${pictures}/1-example.png`, true)
  await check('nothing is sent before the box is ticked', async () => { await p.click('button', /^Run this example live/); await p.wait(300); assert.equal(seen.length, 0); assert.match(await text(p), /Before anything is sent/); await p.key('Escape'); await p.wait(200); assert.equal(seen.length, 0); assert.match((await p.focused())?.name ?? '', /Run this example live/, 'focus goes back to the button') })
  await check('own video: marks, notice, drafts one by one, one that could not be read', async () => {
    await p.files('input[type=file]', [film]); await p.until(`/Draft the English/.test(document.body.innerText)`, 60); if (pictures) await p.shot(`${pictures}/2-marking.png`, true)
    await p.click('button', /^Draft the English/); await p.wait(200); assert.equal(seen.length, 0); if (pictures) await p.shot(`${pictures}/3-notice.png`)
    await p.click('button', /^Agree and send/); await p.wait(150); assert.equal(seen.length, 0, 'the box is not ticked yet'); assert.match(await text(p), /No video and no text has been sent/)
    await p.click('checkbox', /accept/i); await p.click('button', /^Agree and send/); await p.until(`(document.querySelector('#list').innerText.match(/Draft number/g) ?? []).length === 3`, 60); assert.ok(seen.every((s) => s[1] === 'yes')); assert.match(await text(p), /could not read this part|Not read/); if (pictures) await p.shot(`${pictures}/4-drafts.png`, true)
  })
  await check('typing keeps the cursor and the words, also in the part that could not be read', async () => {
    await p.click('button', /Not read/); await p.eval(`document.querySelector('#text').focus()`); for (const c of 'Typed wrong') await p.type(c); assert.equal(await p.eval(`document.activeElement.value`), 'Typed wrong'); assert.equal(await p.eval(`document.activeElement.selectionStart`), 11); assert.match(await p.eval(`document.querySelector('#list').innerText`), /Typed wrong/)
  })
  await check('a voice needs every line approved; one check is never shown as cleared', async () => {
    await p.click('button', /^Approve all/); await p.wait(100); await p.click('button', /^Add an English voice/); await p.click('button', /^Make the voice/); await p.until(`/Only one check/.test(document.querySelector('#list').innerText) && !document.querySelector('#stop')?.checkVisibility()`, 60)
    assert.equal(seen.filter((s) => s[0] === 'voice').length, 4); assert.ok(!/No difference found/.test(await p.eval(`document.querySelector('main').innerText`))); if (pictures) await p.shot(`${pictures}/5-one-check.png`, true)
  })
  await check('no console errors in the whole visit', async () => assert.deepEqual(p.logs.filter((l) => !/status of (422|503)/.test(l)), []))
} finally { await p.close() }

const k = await drive({ handlers })
try {
  await k.go(`${k.site}#example`); await k.until(`/Gibel/.test(document.body.innerText)`)
  await check('keyboard only: every stop is visible, and the odd word can be handled', async () => {
    const stops = []; for (let i = 0; i < 60; i++) { await k.key('Tab'); const f = await k.focused(); if (!f) break; const ring = await k.eval(`(() => { const e = document.activeElement, r = e.getBoundingClientRect(), ringed = (x) => { const s = getComputedStyle(x); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 || s.boxShadow !== 'none' }; return { seen: r.width > 0 && r.bottom > 0 && r.top < innerHeight, ring: ringed(e) || (e.matches('textarea') && (ringed(e.parentElement) || ringed(e.parentElement.parentElement))) } })()`); stops.push({ ...f, ...ring }); if (/^Try again/.test(f.name)) break }
    assert.ok(/^Try again/.test(stops.at(-1)?.name), `reached: ${stops.map((s) => s.name).join(' | ')}`); assert.deepEqual(stops.filter((s) => !s.seen || !s.ring).map((s) => s.name), []); await k.key('Enter'); await k.until(`/No difference found/.test(document.body.innerText)`)
  })
} finally { await k.close() }

const m = await drive({ width: 390, height: 844, mobile: true, scale: 2, handlers })
try {
  await m.go(`${m.site}#example`); await m.until(`/Gibel/.test(document.body.innerText)`); if (pictures) await m.shot(`${pictures}/6-phone.png`, true)
  await check('phone: nothing wider than the screen, targets big enough', async () => {
    assert.ok(await m.eval(`document.documentElement.scrollWidth <= innerWidth`)); const small = await m.eval(`[...document.querySelectorAll('button, input, select, textarea, a[href]')].filter((e) => e.checkVisibility() && !e.closest('p,li,label,[aria-hidden=true]')).map((e) => ({ n: (e.innerText || e.getAttribute('aria-label') || e.id).slice(0, 30), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })).filter((b) => b.w && (b.w < 44 || b.h < 44) && getComputedStyle(document.activeElement))`); assert.deepEqual(small, [])
  })
  await check('phone at 320 wide (the same as 400% zoom): still no sideways scrolling', async () => { await m.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 2, mobile: true }); await m.wait(300); assert.ok(await m.eval(`document.documentElement.scrollWidth <= innerWidth`), `${await m.eval('document.documentElement.scrollWidth')}`) })
} finally { await m.close() }

const f = await drive({ handlers })
try {
  await f.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'reduce' }] }); await f.go(`${f.site}#example`); await f.until(`/Gibel/.test(document.body.innerText)`); if (pictures) await f.shot(`${pictures}/7-high-contrast.png`)
  await check('odd words are marked by more than colour', async () => assert.ok(await f.eval(`[...document.querySelectorAll('mark')].some((e) => { const s = getComputedStyle(e); return s.textDecorationLine !== 'none' || s.borderBottomStyle !== 'none' || s.outlineStyle !== 'none' })`)))
} finally { await f.close() }
console.log(`${checks.filter(Boolean).length}/${checks.length}`); process.exitCode = checks.every(Boolean) ? 0 : 1
