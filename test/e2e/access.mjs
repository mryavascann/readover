/** What a visitor meets who uses only the keyboard, a screen reader, large text or a small window. Fake answers, no credit. CHROME=<path> node test/e2e/access.mjs [folder for pictures] */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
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
const agree = async (p) => { await p.wait(200); await p.eval(`document.querySelector('#notice-tick').click()`); await press(p, /^Agree and send/) }

const f = await fakes(), p = await drive({ handlers: f.handlers, inject: `${f.inject ?? ''};${ears}` })
try {
  await p.go(); await p.until(`/Gibel/.test(document.body.innerText)`)
  await check('while an odd word is spoken, the words under the film say so', async () => {
    await p.click('button', /^0:16 .+/); await p.click('button', /^Play 0:16/); await p.until(`/came out as “Gibel”/.test(document.querySelector('#now-text').innerText)`, 15); await p.click('button', /^Pause/).catch(() => {})
  })
  await p.files('input[type=file]', [film]); await p.until(`/Read my signing/.test(document.body.innerText)`, 60)
  await check('reading: the focus goes to the running work, the start is said at once, and the focus ends on the open line', async () => {
    await p.eval('heard.length = 0'); await press(p, /^Read my signing/); await agree(p); await p.wait(1300); assert.equal(await focus(p), 'job'); assert.match(JSON.stringify(await heard(p)), /Reading the signing, 4 parts/)
    await p.until(`${idle} && document.querySelectorAll('#list li').length === 4`, 60); await p.wait(200); assert.equal(await focus(p), 'line')
  })
  await check('Enter held down, or pressed twice, approves one line only, and the focus is on the next one', async () => {
    await press(p, /^Approve$/); await p.key('Enter', 4); await p.wait(200); assert.equal(await p.eval(`[...document.querySelectorAll('#list .short')].filter((e) => e.innerText === 'Approved').length`), 1); assert.equal(await focus(p), 'text'); assert.ok(!/\s$/.test(await p.eval(`document.querySelector('#text').value`)))
  })
  await check('Approve all, then the voice: the focus never falls off the page, and the wait is not silent', async () => {
    await press(p, /^Approve all/); await p.wait(100); assert.equal(await focus(p), 'finish'); await press(p, /^Add an English voice/); await p.eval('heard.length = 0'); await press(p, /^Make the voice/); await p.wait(1300); assert.equal(await focus(p), 'job'); assert.match(JSON.stringify(await heard(p)), /Making the voice, 4 lines/)
    assert.ok(!(await p.eval(`document.querySelector('#downloads').checkVisibility()`)), 'nothing to download while it is still being checked'); await p.until(idle, 120); await p.wait(200); assert.equal(await focus(p), 'finish'); assert.ok(await p.eval(`document.querySelector('#get-film').checkVisibility()`))
  })
  await check('the work strip stays in sight on a long page', async () => { await p.eval(`document.querySelector('#get-film').scrollIntoView({ block: 'end' })`); await p.eval(`new MutationObserver(() => { const j = document.querySelector('#job'); if (j.hidden || window.strip) return; const b = j.getBoundingClientRect(); window.strip = [b.top, b.bottom, innerHeight] }).observe(document.querySelector('#job'), { attributes: true })`); await press(p, /^Video with the voice/); await p.until('window.strip', 5); const r = await p.eval('window.strip'); assert.ok(r[0] >= 0 && r[1] <= r[2], `${r}`); assert.notEqual(await focus(p), 'nowhere'); await p.until(`!document.querySelector('#job').checkVisibility()`, 60); assert.equal(await focus(p), 'get-film') })
} finally { await p.close() }

const o = await drive({ handlers: f.handlers, inject: `${f.inject ?? ''};${ears}` })
try {
  await o.go(); await o.until(`/Gibel/.test(document.body.innerText)`); await o.files('input[type=file]', [film]); await o.until(`/Read my signing/.test(document.body.innerText)`, 60); await press(o, /^Write the English myself/)
  await check('joining keeps both sentences, removing can be undone, and the page says so in words', async () => {
    assert.equal(await focus(o), 'line'); const type = async (t) => { await o.eval(`document.querySelector('#text').focus()`); await o.type(t) }; await type('First part.'); await o.click('button', /^0:07/); await type('Second part.'); await o.click('button', /^0:00/); await o.eval(`document.querySelector('#marks').open = true`)
    await press(o, /^Join with next/); await o.wait(100); assert.equal(await o.eval(`document.querySelector('#text').value`), 'First part. Second part.'); await press(o, /^Undo/); await o.wait(100); assert.deepEqual(await o.eval(`[...document.querySelectorAll('#list .text')].slice(0, 2).map((e) => e.innerText)`), ['First part.', 'Second part.'])
    await o.eval(`document.querySelector('#marks').open = true`); await press(o, /^Remove/); await o.wait(100); assert.equal(await o.eval(`document.querySelectorAll('#list li').length`), 3); assert.match(await o.eval(`document.querySelector('#undo-text').innerText`), /removed/); await press(o, /^Undo/); await o.wait(100); assert.equal(await o.eval(`document.querySelectorAll('#list li').length`), 4); assert.notEqual(await focus(o), 'nowhere')
  })
} finally { await o.close() }

const g = await fakes({ fail: () => 'daily_limit' }), q = await drive({ handlers: g.handlers, inject: `${g.inject ?? ''};${ears}` })
try {
  await q.go(); await q.until(`/Gibel/.test(document.body.innerText)`)
  await check('a refusal is said at once, whole, as an alert, with the hour on the visitor’s own clock', async () => {
    await q.eval('heard.length = 0'); await press(q, /^Run it live/); await agree(q); await q.until(`document.querySelector('#alarm').checkVisibility()`, 30); await q.wait(300); const all = await heard(q); assert.ok(all.some(([role, t]) => role === 'alert' && /used up/.test(t) && /recorded example still work/.test(t)), JSON.stringify(all)); assert.match(await q.eval(`document.querySelector('#alarm-text').innerText`), /opens again at \d+:\d\d/)
  })
  await check('the message never covers what has the focus: laptop, phone, 400% zoom', async () => {
    for (const [width, height] of [[1440, 900], [390, 844], [320, 256]]) {
      await q.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await q.wait(200); await q.eval(`document.querySelector('footer a:last-of-type').focus()`); const hidden = []
      for (let i = 0; i < 30; i++) { await q.key('Tab', 1, 8); const at = await q.eval(`(() => { const e = document.activeElement, a = document.querySelector('#alarm'); if (e === document.body || a.contains(e)) return null; const r = e.getBoundingClientRect(), b = a.getBoundingClientRect(); return { n: e.id || e.innerText.slice(0, 30), top: Math.round(r.top), bottom: Math.round(r.bottom), under: r.bottom <= b.bottom && b.bottom > 0 && getComputedStyle(a).position === 'sticky' } })()`); if (!at) break; if (at.under) hidden.push(at) }
      assert.deepEqual(hidden, [], `${width}x${height}`)
    }
  })
} finally { await q.close() }

const m = await drive({ width: 390, height: 844, mobile: true, scale: 2, handlers: f.handlers })
try {
  await m.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); await m.go(); await m.until(`/Gibel/.test(document.body.innerText)`); if (pictures) await m.shot(`${pictures}/large-text.png`, true)
  await check('phone with text at 200%: nothing lies on top of the name, nothing is wider than the screen', async () => {
    assert.ok(await m.eval(`document.documentElement.scrollWidth <= innerWidth`)); await m.files('input[type=file]', [film]); await m.until(`/Read my signing/.test(document.body.innerText)`, 60); if (pictures) await m.shot(`${pictures}/large-text-own.png`, true)
    const over = await m.eval(`(() => { const r = (id) => document.querySelector(id).getBoundingClientRect(), a = r('.name'), b = r('#own'); const range = document.createRange(); range.selectNodeContents(document.querySelector('.name')); const n = range.getBoundingClientRect(); return !(b.left >= n.right || b.top >= n.bottom || b.bottom <= n.top) })()`); assert.equal(over, false)
  })
  await check('every quiet part is wide enough to press', async () => { await m.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } }); await m.go(); await m.until(`document.querySelectorAll('.gap').length > 0`, 30); assert.ok((await m.eval(`[...document.querySelectorAll('.gap')].map((e) => e.getBoundingClientRect().width)`)).every((w) => w >= 24)) })
  await m.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 2, mobile: true }); await m.wait(300)
  await check('the total stays on a 320 wide screen', async () => assert.match(await m.eval(`[...document.querySelectorAll('#total')].filter((e) => e.checkVisibility()).map((e) => e.innerText).join()`), /9\.8/))
} finally { await m.close() }
console.log(`${checks.filter(Boolean).length}/${checks.length}`); process.exitCode = checks.every(Boolean) ? 0 : 1
