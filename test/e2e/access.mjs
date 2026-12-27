/** What a visitor meets who uses only the keyboard, a screen reader, large text or a small window. Fake answers, no credit. CHROME=<path> node test/e2e/access.mjs [folder for pictures] */
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { drive } from './drive.mjs'
import { fakes } from './fakes.mjs'
const pictures = process.argv[2]; if (pictures) await mkdir(pictures, { recursive: true })
const film = fileURLToPath(new URL('../../web/example/pencil.mp4', import.meta.url)), idle = `!document.querySelector('#stop').checkVisibility()`
const checks = [], check = async (name, work) => { try { await work(); checks.push(true); console.log('ok  ', name) } catch (e) { checks.push(false); console.log('FAIL', name, '\n     ', String(e.message).split('\n').slice(0, 8).join('\n      ')) } }
/** Writes down everything the live regions say, in order, and whether it interrupts. */
const ears = `addEventListener('DOMContentLoaded', () => { window.heard = []; for (const el of document.querySelectorAll('[role=status],[role=alert]')) new MutationObserver(() => el.textContent.trim() && heard.push([el.getAttribute('role'), el.textContent.trim(), Date.now()])).observe(el, { childList: true, characterData: true, subtree: true }) })`
const heard = (p) => p.eval('window.heard'), focus = (p) => p.eval(`(() => { const e = document.activeElement; return e === document.body || !e ? 'nowhere' : e.id || e.className || e.tagName })()`)
const press = async (p, name) => { const { backend } = await p.named('button', name); const { object } = await p.send('DOM.resolveNode', { backendNodeId: backend }); await p.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function () { this.focus() }' }); await p.key('Enter') }
/** Is the ring around what has the focus visible against what is behind it? Returns the contrast, 3 or more is enough. */
const ring = (p) => p.eval(`(() => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data] }, light = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0)
  let e = document.activeElement; const n = e.id || e.className; while (getComputedStyle(e).outlineStyle === 'none' && e.parentElement) e = e.parentElement; const s = getComputedStyle(e); let back = parseFloat(s.outlineOffset) < 0 ? e : e.parentElement; while (back && rgb(getComputedStyle(back).backgroundColor)[3] < 255) back = back.parentElement
  const a = light(rgb(s.outlineColor)), b = light(rgb(back ? getComputedStyle(back).backgroundColor : 'white')); return [n, Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10]
})()`)
/** The approved word and the one the check wrote stand in front of the others, while the film plays. */
const lit = (mine, said) => `!document.querySelector('#video').paused && ((a) => a[0] === '${mine}' && a[1] === '${said}')(['.mine', '.said'].map((row) => document.querySelector('#moment li.here ' + row + ' .hit')?.innerText.trim()))`
const agree = async (p) => { await p.wait(200); await p.eval(`document.querySelector('#notice-tick').click()`); await press(p, /^Agree and send/) }

const { lines } = JSON.parse(await readFile(new URL('../../web/example/pencil.json', import.meta.url))), f = await fakes({ drafts: lines.map((l) => l.text) }), p = await drive({ handlers: f.handlers, inject: `${f.inject ?? ''};${ears}` })
try {
  await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.body.innerText)`)
  await check('while an odd word is spoken, both rows under the film show it, marked and in front', async () => {
    await p.eval(`document.querySelector('#scrub').focus()`); await p.key('Home'); await p.key('ArrowRight', 32); await p.wait(300); await p.click('button', /^Play without sound/); await p.until(lit('People', 'Gibel'), 15); await p.click('button', /^Pause$/).catch(() => {})
  })
  await p.files('input[type=file]', [film]); await p.until(`/Draft the English/.test(document.body.innerText)`, 60)
  await check('reading: the focus goes to the running work, the start is said at once, and the focus ends on the open line', async () => {
    await p.eval('heard.length = 0'); await press(p, /^Draft the English/); await agree(p); await p.wait(1300); assert.equal(await focus(p), 'job'); assert.match(JSON.stringify(await heard(p)), /Reading the signing, 4 parts/)
    await p.until(`${idle} && document.querySelectorAll('#list li').length === 4`, 60); await p.wait(200); assert.equal(await focus(p), 'line')
  })
  await check('Enter held down, or pressed twice, approves one line only, and the focus is on the next one', async () => {
    await press(p, /^Approve$/); await p.key('Enter', 4); await p.wait(200); assert.equal(await p.eval(`[...document.querySelectorAll('#list .short')].filter((e) => e.innerText === 'Approved').length`), 1); assert.equal(await focus(p), 'text'); assert.ok(!/\s$/.test(await p.eval(`document.querySelector('#text').value`)))
  })
  await check('Approve all, then the voice: the focus never falls off the page, and the wait is not silent', async () => {
    await press(p, /^Approve all/); await p.wait(100); assert.equal(await focus(p), 'finish'); await press(p, /^Add an English voice/); await p.eval('heard.length = 0'); await press(p, /^Make the voice/); await p.wait(1300); assert.equal(await focus(p), 'job'); assert.match(JSON.stringify(await heard(p)), /Making the voice, 4 sentences/)
    assert.ok(!(await p.eval(`document.querySelector('#downloads').checkVisibility()`)), 'nothing to download while it is still being checked'); await p.eval('heard.length = 0'); await p.until(idle, 120); await p.wait(200)
    assert.equal(await focus(p), 'line-title', 'taken to the sentence that needs a decision'); assert.match(await p.eval(`document.querySelector('#line').innerText`), /different word[\s\S]*Gibel/); assert.ok(await p.eval(`document.querySelector('#get-film').checkVisibility()`)); assert.match(await p.eval(`document.querySelector('#go-open').innerText`), /^Go to sentence 3$/)
  })
  await check('the end is said from what was found: the odd word comes first and is not cut short', async () => { await p.wait(1200); const all = (await heard(p)).map((h) => h[1]).join(' | '); assert.match(all, /The voice is ready\. 1 sentence for you to decide\. Sentence 3: Different word\. “People” came out as “Gibel”/); assert.ok(!/No different word found/.test(all), all) })
  await check('the ring around the focus can be seen on every stop, in the notice too', async () => {
    await p.eval(`document.querySelector('#line').focus()`); const low = []; let n = 0; for (; n < 40; n++) { await p.key('Tab'); if ((await focus(p)) === 'nowhere') break; const at = await ring(p); if (at[1] < 3) low.push(at) } assert.ok(n > 12, `${n} stops`); assert.deepEqual(low, [])
    await p.eval(`document.querySelector('#play').focus()`); for (let i = 0; i < 6; i++) { const at = await ring(p); if (at[1] < 3) low.push(at); await p.key('Tab') } assert.deepEqual(low, [])
  })
  await check('an arrow key on the other voice changes nothing yet; a button does', async () => {
    const takes = () => p.eval(`document.querySelector('#list').innerText`), was = await takes(); await p.eval(`document.querySelector('[name=voice]:checked').focus()`); await p.key('ArrowDown'); await p.wait(200); assert.equal(await takes(), was); assert.equal(await p.eval(`document.activeElement.value`), 'default-male'); assert.match(await p.eval(`document.querySelector('#voice-all').innerText`), /^Voice 4 sentences again$/)
    await p.key('ArrowUp'); await p.wait(100); assert.equal(await p.eval(`document.querySelector('#voice-all').checkVisibility()`), false); assert.equal(await takes(), was)
  })
  await check('a kept voice is not called "no different word", and Enter pressed twice does not take it back', async () => {
    await p.click('button', /^Sentence 3 .+/); await press(p, /^Keep this voice/); await p.key('Enter'); await p.wait(100); assert.match(await p.eval(`document.querySelector('#line-title').innerText`), /You kept this voice/)
    await p.click('button', /^Sentence 1 .+/); await p.eval(`document.querySelector('#text').focus()`); await p.type('Yes. '); await press(p, /^Approve$/); await p.eval('heard.length = 0'); await p.click('button', /^Sentence 1 .+/); await press(p, /^Voice this sentence/); await p.wait(300); await p.until(idle, 60); await p.wait(1200); assert.match((await heard(p)).map((h) => h[1]).join(' | '), /You kept 1 sentence that a check wrote differently/)
  })
  await check('the work strip stays in sight on a long page', async () => { await p.eval(`document.querySelector('#get-film').scrollIntoView({ block: 'end' })`); await p.eval(`new MutationObserver(() => { const j = document.querySelector('#job'); if (j.hidden || window.strip) return; const b = j.getBoundingClientRect(); window.strip = [b.top, b.bottom, innerHeight] }).observe(document.querySelector('#job'), { attributes: true })`); await press(p, /^Video with the voice/); await p.until('window.strip', 5); const r = await p.eval('window.strip'); assert.ok(r[0] >= 0 && r[1] <= r[2], `${r}`); assert.notEqual(await focus(p), 'nowhere'); await p.until(`!document.querySelector('#job').checkVisibility()`, 60); assert.equal(await focus(p), 'get-film') })
} finally { await p.close() }

const o = await drive({ handlers: f.handlers, inject: `${f.inject ?? ''};${ears}` })
try {
  await o.go(`${o.site}#example`); await o.until(`/Gibel/.test(document.body.innerText)`); await o.files('input[type=file]', [film]); await o.until(`/Draft the English/.test(document.body.innerText)`, 60); await press(o, /^Write the English myself/)
  await check('joining keeps both sentences, removing can be undone, and the page says so in words', async () => {
    assert.equal(await focus(o), 'line'); const type = async (t) => { await o.eval(`document.querySelector('#text').focus()`); await o.type(t) }; await type('First part.'); await o.click('button', /^Sentence 2/); await type('Second part.'); await o.click('button', /^Sentence 1/); await o.eval(`document.querySelector('#marks').open = true`)
    await press(o, /^Join with next/); await o.wait(100); assert.equal(await o.eval(`document.querySelector('#text').value`), 'First part. Second part.'); await press(o, /^Undo/); await o.wait(100); assert.deepEqual(await o.eval(`[...document.querySelectorAll('#list .text')].slice(0, 2).map((e) => e.innerText)`), ['First part.', 'Second part.'])
    await o.eval(`document.querySelector('#marks').open = true`); await press(o, /^Remove/); await o.wait(100); assert.equal(await o.eval(`document.querySelectorAll('#list li').length`), 3); assert.match(await o.eval(`document.querySelector('#undo-text').innerText`), /removed/); await o.wait(700); await press(o, /^Undo/); await o.wait(100); assert.equal(await o.eval(`document.querySelectorAll('#list li').length`), 4); assert.notEqual(await focus(o), 'nowhere')
  })
  await check('one’s own words: each approval leads to the next empty part, the step stays the same until every part is done, and Approve all waits for a second one', async () => {
    const q = await drive({ width: 1536, height: 730, handlers: f.handlers, inject: f.inject }), step = () => q.eval(`document.querySelector('#step').innerText`)
    try {
      await q.go(); await q.wait(500); await q.files('input[type=file]', [film]); await q.until(`/Draft the English/.test(document.body.innerText)`, 60); assert.match(await q.eval(`document.querySelector('#ways-more').innerText`), /needs a Sign-Speak API key/); await press(q, /^Write the English myself/); await q.wait(300); assert.equal(await q.eval(`document.querySelector('#line-title').innerText.replace(/\\s+/g, ' ')`), 'Write the English.')
      for (let i = 1; i <= 4; i++) { assert.match(await step(), /^Step 2 of 4/); assert.match(await q.eval(`document.querySelector('#line-at').innerText`), new RegExp(`^Sentence ${i} `)); await q.eval(`document.querySelector('#text').focus()`); await q.type(`Sentence number ${i}.`); await q.wait(100); assert.equal(await q.eval(`document.querySelector('#approve-all').checkVisibility()`), false); await press(q, /^Approve$/); await q.wait(700); if (i < 4) assert.equal(await focus(q), 'text') }
      assert.match(await step(), /^Step 3 of 4/); assert.equal(await focus(q), 'finish'); await press(q, /^Captions only/); await q.wait(200); assert.equal(await step(), 'Step 4 of 4: take the captions')
    } finally { await q.close() }
  })
  await check('Enter pressed twice on Remove takes away one sentence, and the focus is on Undo', async () => { await o.wait(700); await o.eval(`document.querySelector('#marks').open = true`); await press(o, /^Remove/); await o.wait(80); assert.equal(await focus(o), 'undo'); assert.equal(await o.eval(`document.querySelectorAll('#list li').length`), 3); await o.key('Enter'); await o.wait(100); assert.equal(await o.eval(`document.querySelectorAll('#list li').length`), 3, 'the second press does not take it back'); await o.wait(700); await o.key('Enter'); await o.wait(100); assert.equal(await o.eval(`document.querySelectorAll('#list li').length`), 4) })
  await check('a mark that two sentences share follows every arrow key and keeps the focus; Tab goes from left to right', async () => {
    await o.click('button', /^Sentence 2/); await o.eval(`document.querySelector('#marks').open = true`); await o.wait(100); const marks = () => o.eval(`[...document.querySelectorAll('.edge')].map((e) => [e.getAttribute('aria-label'), Number(e.getAttribute('aria-valuenow'))])`); const all = await marks(), i = all.findIndex(([n]) => / and /.test(n)); assert.ok(i > 0, JSON.stringify(all))
    await o.eval(`document.querySelectorAll('.edge')[${i}].focus()`); await o.key('ArrowRight', 4); await o.wait(100); const after = await marks(); assert.equal(after[i][0], all[i][0]); assert.ok(Math.abs(after[i][1] - all[i][1] - 0.4) < 0.01, `${all[i][1]} ${after[i][1]}`); assert.equal(await o.eval(`document.activeElement.getAttribute('aria-label')`), all[i][0]); assert.deepEqual(after.map((m) => m[1]), after.map((m) => m[1]).sort((a, b) => a - b))
  })
} finally { await o.close() }

const g = await fakes({ fail: () => 'daily_limit' }), q = await drive({ handlers: g.handlers, inject: `${g.inject ?? ''};${ears}` })
try {
  await q.go(`${q.site}#example`); await q.until(`/Gibel/.test(document.body.innerText)`)
  await check('a refusal is said at once, whole, as an alert, with the hour on the visitor’s own clock', async () => {
    await q.eval('heard.length = 0'); await press(q, /^Run this example live/); await agree(q); await q.until(`document.querySelector('#alarm').checkVisibility()`, 30); await q.wait(300); const all = await heard(q); assert.ok(all.some(([role, t]) => role === 'alert' && /used up/.test(t) && /recorded example still work/.test(t)), JSON.stringify(all)); assert.match(await q.eval(`document.querySelector('#alarm-text').innerText`), /opens again at \d+:\d\d/)
  })
  await check('the message never covers what has the focus: laptop, phone, 400% zoom', async () => {
    for (const [width, height] of [[1440, 900], [390, 844], [320, 256]]) {
      await q.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await q.wait(200); await q.eval(`document.querySelector('footer a:last-of-type').focus()`); const hidden = []
      for (let i = 0; i < 30; i++) { await q.key('Tab', 1, 8); const at = await q.eval(`(() => { const e = document.activeElement, a = document.querySelector('#alarm'); if (e === document.body || a.contains(e)) return null; const r = e.getBoundingClientRect(), b = a.getBoundingClientRect(); return { n: e.id || e.innerText.slice(0, 30), top: Math.round(r.top), bottom: Math.round(r.bottom), under: r.bottom <= b.bottom && b.bottom > 0 && getComputedStyle(a).position === 'sticky' } })()`); if (!at) break; if (at.under) hidden.push(at) }
      assert.deepEqual(hidden, [], `${width}x${height}`)
    }
  })
} finally { await q.close() }

const h = await fakes({ two: false, readSeconds: 1 }), t = await drive({ width: 390, height: 664, handlers: h.handlers, inject: `${h.inject ?? ''};${ears}` })
try {
  await t.go(`${t.site}#example`); await t.until(`/Gibel/.test(document.body.innerText)`); const seen = (id) => t.eval(`(() => { const r = document.querySelector('${id}').getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight })()`)
  await check('the notice opens at its heading', async () => { await press(t, /^Run this example live/); await t.wait(200); assert.equal(await focus(t), 'notice-title'); await t.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 256, deviceScaleFactor: 1, mobile: false }); await t.wait(150); assert.ok(await seen('#notice-title')); await t.key('Escape'); await t.wait(150) })
  await check('run it live in a small window: the running work and its Stop button are in sight, and the focus stays there from the voice to the reading', async () => {
    for (const [width, height] of [[320, 256], [390, 664]]) {
      await t.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await t.go(`${t.site}#example`); await t.until(`/Gibel/.test(document.body.innerText)`); await press(t, /^Run this example live/); await agree(t); await t.until(`/^Step 1 of 2\\. Making the voice/.test(document.querySelector('#job-text').innerText)`, 5); await t.wait(1000); assert.ok(await seen('#stop'), `${width}x${height}`)
      await t.eval(`document.querySelector('#stop').focus()`); await t.until(`/^Step 2 of 2/.test(document.querySelector('#job-text').innerText)`, 60); await t.wait(100); assert.equal(await focus(t), 'stop'); assert.ok(await t.eval(`document.querySelector('#alarm').checkVisibility() && /second check did not run/i.test(document.querySelector('${height < 300 ? '#job-warn' : '#alarm-text'}').innerText)`), 'the warning is still there while the signing is read'); await t.until(idle, 60); assert.ok(await t.eval(`document.querySelector('#alarm').checkVisibility()`))
    }
  })
  await check('one check only: the end does not say that nothing was found', async () => { const all = (await heard(t)).map((x) => x[1]).join(' | '); assert.match(all, /4 sentences had only one check/); assert.ok(!/No different word found/.test(all), all) })
} finally { await t.close() }

const j = await fakes({ two: false }), u = await drive({ handlers: j.handlers, inject: j.inject })
try { await check('an odd word that only one check could write is shown under the film as well', async () => { await u.go(`${u.site}#example`); await u.until(`/Gibel/.test(document.body.innerText)`); await press(u, /^Run this example live/); await agree(u); await u.wait(500); await u.until(idle, 60); await u.click('button', /^Sentence 3 .+/); assert.match(await u.eval(`document.querySelector('#line').innerText`), /This voice was not fully checked\.[\s\S]*The check wrote “Gi” for “People”[\s\S]*The one check wrote/); await u.eval(`document.querySelector('#scrub').focus()`); await u.key('Home'); await u.key('ArrowRight', 32); await u.click('button', /^Play without sound/); await u.until(lit('People', 'Gi'), 15) }) } finally { await u.close() }

const w = await drive({ handlers: f.handlers })
try {
  await check('with wider letters and lines, no word on the timeline is cut in half', async () => {
    for (const [width, height] of [[390, 844], [1366, 768]]) {
      await w.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await w.go(`${w.site}#example`); await w.until(`document.querySelectorAll('.gap').length > 0`, 30); await w.eval(`(() => { const s = new CSSStyleSheet(); s.replaceSync('* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important }'); document.adoptedStyleSheets = [s]; return true })()`); await w.wait(400); if (pictures) await w.shot(`${pictures}/spacing-${width}.png`)
      assert.deepEqual(await w.eval(`[...document.querySelectorAll('.gap, .seg:not(.mute)')].filter((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight).map((e) => e.innerText)`), [], `${width}`); assert.notEqual(await w.eval(`getComputedStyle(document.querySelector('.gap')).letterSpacing`), 'normal', 'the wider letters are really there')
    }
  })
} finally { await w.close() }

const m = await drive({ width: 390, height: 844, mobile: true, scale: 2, handlers: f.handlers })
try {
  await m.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); await m.go(`${m.site}#example`); await m.until(`/Gibel/.test(document.body.innerText)`); if (pictures) await m.shot(`${pictures}/large-text.png`, true)
  await check('phone with text at 200%: nothing lies on top of the name, nothing is wider than the screen', async () => {
    assert.ok(await m.eval(`document.documentElement.scrollWidth <= screen.width`)); await m.files('input[type=file]', [film]); await m.until(`/Draft the English/.test(document.body.innerText)`, 60); if (pictures) await m.shot(`${pictures}/large-text-own.png`, true)
    const over = await m.eval(`(() => { const r = (id) => document.querySelector(id).getBoundingClientRect(), a = r('.name'), b = r('#own'); const range = document.createRange(); range.selectNodeContents(document.querySelector('.name')); const n = range.getBoundingClientRect(); return !(b.left >= n.right || b.top >= n.bottom || b.bottom <= n.top) })()`); assert.equal(over, false)
  })
  await check('every quiet part is wide enough to press', async () => { await m.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } }); await m.go(`${m.site}#example`); await m.until(`document.querySelectorAll('.gap').length > 0`, 30); assert.ok((await m.eval(`[...document.querySelectorAll('.gap')].map((e) => e.getBoundingClientRect().width)`)).every((w) => w >= 24)) })
  await m.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 2, mobile: true }); await m.wait(300)
  await check('the longest silence stays on a 320 wide screen', async () => assert.match(await m.eval(`[...document.querySelectorAll('#total')].filter((e) => e.checkVisibility()).map((e) => e.innerText).join()`), /^Longest silence while signing\s4\.2 s$/))
} finally { await m.close() }
console.log(`${checks.filter(Boolean).length}/${checks.length}`); process.exitCode = checks.every(Boolean) ? 0 : 1
