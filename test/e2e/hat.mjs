/** The first screen, and what stands on both sides of the film. Fake answers, no credit. CHROME=<path> node test/e2e/hat.mjs [folder for pictures] */
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { drive } from './drive.mjs'
import { fakes } from './fakes.mjs'
const pictures = process.argv[2]; if (pictures) await mkdir(pictures, { recursive: true })
const film = fileURLToPath(new URL('../../web/example/pencil.mp4', import.meta.url)), { lines } = JSON.parse(await readFile(new URL('../../web/example/pencil.json', import.meta.url)))
const checks = [], check = async (name, work) => { try { await work(); checks.push(true); console.log('ok  ', name) } catch (e) { checks.push(false); console.log('FAIL', name, '\n     ', String(e.message).split('\n').slice(0, 8).join('\n      ')) } }
const idle = `!document.querySelector('#stop').checkVisibility()`, view = (p) => p.eval('document.body.dataset.view'), text = (p) => p.eval('document.body.innerText'), agree = async (p) => { await p.wait(200); await p.click('checkbox', /accept/i); await p.click('button', /^Agree and send/) }
/** Films and sounds that run now, and whether they can be heard. */
const running = (p) => p.eval(`[...document.querySelectorAll('video,audio')].filter((v) => !v.paused).map((v) => ({ id: v.id, muted: v.muted, seen: v.checkVisibility() }))`)
/** Where the first visible place with these words is. */
const place = (p, words) => p.eval(`(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!${words}.test(n.data) || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest('.vh, [aria-hidden=true]')) continue; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width) return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, size: parseFloat(getComputedStyle(e).fontSize), h: innerHeight } } return null })()`)
const box = (p, id) => p.eval(`(() => { const b = document.querySelector('${id}').getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, h: innerHeight, w: innerWidth } })()`)
/** Words that stick to the window and lie half over other words, as the page stands. */
const covered = (p) => p.eval(`(() => {
  const stuck = [...document.querySelectorAll('body *')].filter((e) => ['fixed', 'sticky'].includes(getComputedStyle(e).position) && e.checkVisibility() && e.getBoundingClientRect().height && !e.closest('.vh, dialog, #drophint')), out = []
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!n.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest('.vh, [aria-hidden=true], dialog, script, noscript')) continue
    const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) for (const s of stuck) { if (s.contains(e)) continue; const c = s.getBoundingClientRect(), over = Math.min(b.bottom, c.bottom) - Math.max(b.top, c.top), beside = Math.min(b.right, c.right) - Math.max(b.left, c.left); if (over > 2 && over < b.height - 2 && beside > 2) out.push(n.data.trim().slice(0, 40)) } }
  return out
})()`)
/** Buttons and links that are filled with the accent, on the screen now. There is one thing to press. */
const filled = (p) => p.eval(`(() => { const probe = document.createElement('i'); probe.style.color = 'var(--c3)'; document.body.append(probe); const hot = getComputedStyle(probe).color; probe.remove(); return [...(document.querySelector('dialog[open]') ?? document).querySelectorAll('button, a, label')].filter((e) => { const b = e.getBoundingClientRect(); return e.checkVisibility() && b.top < innerHeight && b.bottom > 0 && getComputedStyle(e).backgroundColor === hot }).map((e) => e.innerText.trim()) })()`)

const f = await fakes({ drafts: lines.map((l) => l.text) }), p = await drive({ width: 1536, height: 730, handlers: f.handlers, inject: f.inject })
try {
  await p.go(); await p.wait(900)
  await check('the first screen says what happened, what this is and for whom, and has one filled button', async () => {
    assert.equal(await view(p), 'first'); const t = await text(p); for (const re of [/The voice stopped\./, /The signing went on\./, /For ASL creators/, /Read what your ASL video’s English voice really said/, /Readover makes the voice from English you approve, then writes down what it said\./, /Example film\. Voice checked 23 December 2026\./]) assert.match(t, re)
    assert.equal(await p.eval(`[...document.querySelectorAll('h1')].filter((e) => e.checkVisibility() || e.children.length && [...e.children].some((c) => c.checkVisibility())).length`), 1); assert.deepEqual(await filled(p), ['Use my own video']); assert.ok((await box(p, '#cover')).bottom <= (await box(p, '#cover')).h + 1, 'it fits the window; only where the film comes from stands below')
    if (pictures) await p.shot(`${pictures}/1-first.png`)
  })
  await check('its film is silent, goes round, can be held; nothing was sent', async () => {
    const on = await running(p); assert.equal(on.length, 1); assert.ok(on[0].muted); await p.click('button', /^Pause the film/); assert.deepEqual(await running(p), []); await p.click('button', /^Play the film/); await p.wait(200); assert.equal((await running(p)).length, 1); assert.equal(f.seen.length, 0); assert.ok(p.requests.every((r) => r.url.startsWith(p.site) || /^(blob|data):/.test(r.url)))
  })
  await check('the quiet part is named from the example’s own numbers', () => p.until(`/Quiet for 4\\.2 seconds/.test(document.body.innerText) && [...document.querySelectorAll('body *')].some((e) => !e.children.length && /Quiet for 4\\.2 seconds/.test(e.textContent) && e.checkVisibility({ opacityProperty: true }))`, 14))
  await check('See this example leads to the example, Back leads to the first screen, and only one film ever runs', async () => {
    await p.click('link', /^See this example/); await p.until(`document.body.dataset.view === 'work' && /Gibel/.test(document.body.innerText)`, 10); assert.equal(await p.eval('location.hash'), '#example'); assert.deepEqual(await running(p), []); assert.equal(await p.eval(`document.activeElement !== document.body`), true, 'the focus came along')
    await p.eval('history.back()'); await p.until(`document.body.dataset.view === 'first'`, 5); await p.wait(400); assert.equal((await running(p)).length, 1); await p.eval('history.forward()'); await p.until(`document.body.dataset.view === 'work'`, 5); await p.wait(200); assert.deepEqual(await running(p), [])
  })
  await check('beside the film: the two readings are told apart, and who wrote each is said', async () => {
    assert.match(await p.eval(`document.querySelector('#odd').innerText`), /^People\s+Approved English\s+Gibel\s+One speech-to-text check\s+or\s+Gi\s+The other check$/)
    const t = await p.eval(`document.querySelector('#line').innerText`); assert.match(t, /People[\s\S]*Gibel[\s\S]*\bor\b[\s\S]*Gi\b/); assert.match(t, /One speech-to-text check/); assert.match(t, /The other check/); assert.match(t, /“People” came out as “Gibel” or “Gi”\./)
    const word = await place(p, '/^\\s*Gibel\\s*$/'), quiet = await place(p, '/4\\.2 seconds/'), at = await box(p, '#film'); assert.ok(word.right <= at.left + 1 && quiet.left >= at.right - 1, 'on both sides of the film'); assert.ok(word.size > 40 && quiet.size > 40); assert.ok(word.bottom < word.h && quiet.bottom < quiet.h); assert.equal((await filled(p)).length, 1, JSON.stringify(await filled(p)))
    if (pictures) await p.shot(`${pictures}/2-example.png`)
  })
  await check('the example is never spoken of as the visitor’s own work', async () => {
    const t = await text(p); for (const re of [/Your signing/, /You approved/, /needs? your decision/, /your video/i]) assert.doesNotMatch(t, re); assert.match(t, /The signing/); assert.match(t, /Redo the whole example live/); assert.match(t, /Try again opens a second voice, recorded that day\./)
  })
  await check('the end of the page still leads to the visitor’s own film', async () => { await p.eval(`scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })`); await p.wait(200); assert.ok((await p.eval(`[...document.querySelectorAll('main button, main a, footer button, footer a, main label')].filter((e) => /^Use my own video/.test(e.innerText.trim()) && e.checkVisibility() && e.getBoundingClientRect().top > 0 && e.getBoundingClientRect().bottom < innerHeight).length`)) >= 1) })
  await check('every sentence of the example has its own words in large, and none is cut', async () => {
    for (const at of [/^0:00 .+/, /^0:07 .+/, /^0:25 .+/, /^0:16 .+/]) { await p.click('button', at); await p.wait(150); assert.deepEqual(await p.eval(`[...document.querySelectorAll('#line *')].filter((e) => e.checkVisibility() && !e.closest('.vh, [aria-hidden=true]') && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' || e.getBoundingClientRect().right > innerWidth + 1)).map((e) => e.id || e.className)`), [], String(at)) }
  })
  await check('own film: the steps that are left are said, film and marks are in sight together, and it is their signing now', async () => {
    await p.files('input[type=file]', [film]); await p.until(`/Read my signing/.test(document.body.innerText)`, 60); await p.wait(400); assert.equal(await view(p), 'work'); assert.equal(await p.eval('location.hash'), '#video'); const t = await text(p); assert.match(t, /1 of 4/); assert.match(t, /Your signing/); assert.doesNotMatch(t, /Example film/); assert.doesNotMatch(t, /2M-Flores/)
    const a = await box(p, '#film'), b = await box(p, '#tracks'); assert.ok(a.top >= 0 && a.bottom <= a.h + 1 && b.top >= 0 && b.bottom <= b.h + 1, JSON.stringify([a, b])); if (pictures) await p.shot(`${pictures}/3-marks.png`)
  })
  await check('the steps follow the work', async () => {
    await p.click('button', /^Read my signing/); await agree(p); await p.wait(300); await p.until(`${idle} && document.querySelectorAll('#list li').length === 4`, 60); assert.match(await text(p), /2 of 4/); assert.deepEqual((await filled(p)).filter((x) => /^Approve$/.test(x)), ['Approve']); if (pictures) await p.shot(`${pictures}/4-draft.png`)
    await p.click('button', /^Approve all/); await p.wait(200); assert.match(await text(p), /3 of 4/); await p.click('button', /^Add an English voice/); await p.click('button', /^Make the voice/); await p.wait(300); await p.until(idle, 120); assert.match(await text(p), /4 of 4/); if (pictures) await p.shot(`${pictures}/5-voiced.png`, true)
  })
  await check('no fault in the console', async () => assert.deepEqual(p.logs, []))
} finally { await p.close() }

const w = await drive({ width: 1280, height: 720, handlers: f.handlers })
try {
  await w.go(); await w.wait(700)
  await check('the first screen on common laptops: both ways on stand side by side, and no words touch the large lines', async () => { const bad = []; for (const [width, height] of [[1280, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1600, 900], [1920, 1080]]) { await w.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await w.wait(150); const own = await box(w, '#cover-own'), see = await box(w, '#see'), say = await box(w, '#voiceless'), c = await box(w, '#cover-line'), low = c.top + (c.bottom - c.top) * 0.6 + 39; if (Math.abs(own.top + own.bottom - see.top - see.bottom) > 8 || see.left < own.right + 8 || say.top < low + 12) bad.push(`${width}x${height} ${JSON.stringify([own, see, say.top - low].map((b) => b.left ? [b.left, b.right, b.top] : b))}`) } assert.deepEqual(bad, []) })
} finally { await w.close() }

const calm = await drive({ width: 1536, height: 730, handlers: f.handlers })
try {
  await calm.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await calm.go(); await calm.wait(1500)
  await check('less motion: the first screen stands still, in the quiet part, and can still be played', async () => { assert.deepEqual(await running(calm), []); assert.ok(await place(calm, '/Quiet for 4\\.2 seconds/')); await calm.click('button', /^Play the film/); await calm.wait(200); assert.equal((await running(calm)).length, 1) })
} finally { await calm.close() }

const m = await drive({ width: 390, height: 844, mobile: true, scale: 2, handlers: f.handlers, inject: f.inject })
try {
  await m.go(); await m.wait(700)
  await check('opened at #example, the keyboard starts at the top of the page, not past its first links', async () => { await m.go('about:blank'); await m.go(`${m.site}#example`); await m.until(`/Gibel/.test(document.querySelector('#line').innerText)`); const order = []; for (let i = 0; i < 5; i++) { await m.key('Tab'); order.push((await m.focused())?.name) } assert.deepEqual(order, ['Skip to the open line', 'Readover', 'Sign-Speak API key', 'Redo the whole example live', 'Use my own video']); await m.go('about:blank'); await m.go() })
  await check('phone: the first screen has its promise and its button without scrolling', async () => { const go = await place(m, '/^\\s*Use my own video\\s*$/'), say = await place(m, '/The signing went on/'); assert.ok(go && go.bottom <= go.h && say.bottom <= say.h); assert.deepEqual(await covered(m), []); if (pictures) await m.shot(`${pictures}/6-phone-first.png`) })
  await m.go(`${m.site}#example`); await m.eval('location.reload()'); await m.wait(1500); await m.until(`/Gibel/.test(document.body.innerText)`)
  await check('phone: what came out and where it went quiet stand below each other, the word in sight at once, nothing half covered', async () => {
    const word = await place(m, '/^\\s*Gibel\\s*$/'), quiet = await place(m, '/4\\.2 seconds/'); assert.ok(word.bottom <= word.h, JSON.stringify(word)); assert.ok(quiet.top >= word.bottom - 1 || quiet.bottom <= word.top + 1, JSON.stringify([word, quiet])); assert.deepEqual(await covered(m), []); if (pictures) await m.shot(`${pictures}/7-phone-example.png`, true)
  })
  await check('phone: the film is in sight while its part is played', async () => { await m.click('button', /^Play 0:16/); await m.until(`[...document.querySelectorAll('video')].some((v) => !v.paused)`, 10); await m.wait(500); const b = await box(m, '#film'); assert.ok(b.top >= -1 && b.bottom <= b.h + 1, JSON.stringify(b)); await m.eval(`document.querySelector('#alarm').hidden = false; document.querySelector('#alarm-text').textContent = 'A warning.'`); await m.wait(400); const [film, alarm] = await m.eval(`[document.querySelector('#film').getBoundingClientRect().top, document.querySelector('#alarm').getBoundingClientRect().bottom]`); assert.ok(film >= alarm - 1, `a warning lies over the film: ${film} ${alarm}`); await m.eval(`document.querySelector('#alarm').hidden = true`); await m.click('button', /^Pause/).catch(() => {}) })
  await m.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true })
  await check('small phone: nothing wider than the screen, nothing half covered', async () => { for (const at of ['', '#example']) { await m.go('about:blank'); await m.go(m.site + at); await m.wait(1200); assert.ok(await m.eval('document.documentElement.scrollWidth <= 360'), at); assert.deepEqual(await covered(m), [], at); if (!at) { const see = await place(m, '/^\\s*See this example\\s*$/'); assert.ok(see.bottom <= see.h, `both ways in are on the first screen: ${JSON.stringify(see)}`) } } })
} finally { await m.close() }

/** Words far longer than the example's, and readings that miss them. */
const odd = async (say, first, second) => {
  const g = await fakes({ drafts: [say] }), voice = g.handlers.voice
  const q = await drive({ width: 1536, height: 730, handlers: { ...g.handlers, voice: async (r) => new Response(JSON.stringify({ ...(await (await voice(r)).json()), heard: first }), { headers: { 'content-type': 'application/json' } }) }, inject: g.inject.replace("texts[p.size] ?? ''", JSON.stringify(second)) })
  await q.go(); await q.wait(500); await q.files('input[type=file]', [film]); await q.until(`/Read my signing/.test(document.body.innerText)`, 60); await q.click('button', /^Read my signing/); await agree(q); await q.wait(300); await q.until(`${idle} && document.querySelectorAll('#list li').length === 4`, 60); await q.click('button', /^Approve all/); await q.click('button', /^Add an English voice/); await q.click('button', /^Make the voice/); await q.wait(300); await q.until(idle, 120); await q.click('button', /^0:16 .+/); await q.wait(200); return q
}
const fits = (q) => q.eval(`(() => { const film = document.querySelector('#film').getBoundingClientRect(); const w = document.createTreeWalker(document.querySelector('#line'), NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) { const e = w.currentNode.parentElement; if (!w.currentNode.data.trim() || !e.checkVisibility() || e.closest('.vh, [aria-hidden=true], textarea')) continue; const r = document.createRange(); r.selectNodeContents(w.currentNode); for (const b of r.getClientRects()) if (b.right > innerWidth || b.left < 0 || b.bottom > film.top && b.top < film.bottom && b.right > film.left + 1 && b.left < film.right - 1) out.push(w.currentNode.data.trim().slice(0, 30)) } return out })()`)
for (const [name, say, one, two, want] of [
  ['a very long word stays in its column', 'Internationalization matters to our community this winter.', 'Interdenominationalisms matters to our community this winter.', 'Intercontinentalization matters to our community this winter.', /Interdenominationalisms/],
  ['a word wider than a phone breaks in the list too', 'We watched Pneumonoultramicroscopicsilicovolcanoconiosis twice.', 'We watched pneumonoultramicroscopicsilicovolcanoconiotic twice.', 'We watched pneumonoultramicroscopicsilicovolcanoconiotics twice.', /microscopic/i],
  ['a word that was left out is said to be missing, in words', 'We signed the lease on Monday.', 'We signed the on Monday.', 'We signed the on Monday.', /not written/i],
  ['what only one check wrote is not said of both', 'We signed the lease on Monday.', 'We signed the lease on Monday.', 'We signed the least on Monday.', /One of the two checks/],
]) {
  const q = await odd(say, one, two)
  try { await check(name, async () => { const t = await q.eval(`document.querySelector('#line').innerText`); assert.match(t, want, t); assert.deepEqual(await fits(q), []); for (const [width, height] of [[1920, 960], [390, 844], [360, 640]]) { await q.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 }); await q.wait(300); assert.deepEqual(await fits(q), [], `${width}`); assert.deepEqual(await q.eval(`document.documentElement.scrollWidth <= ${width} ? [] : [...document.querySelectorAll('body *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > ${width} + 1).map((e) => e.tagName + ' ' + e.id + ' ' + e.className + ' ' + e.innerText?.slice(0, 40))`), [], `${width}`) } if (pictures) await q.shot(`${pictures}/8-${name.split(' ').slice(0, 4).join('-')}.png`, true) }) } finally { await q.close() }
}
console.log(`${checks.filter(Boolean).length}/${checks.length}`); process.exitCode = checks.every(Boolean) ? 0 : 1
