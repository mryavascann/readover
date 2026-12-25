/** One signer's whole visit with their own video, from the first mark to the three downloads, and what the page says when live use is used up. Fake answers, no credit. CHROME=<path> node test/e2e/visit.mjs [folder for pictures] */
import assert from 'node:assert/strict'
import { readFile, readdir, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drive } from './drive.mjs'
import { fakes } from './fakes.mjs'
const pictures = process.argv[2]; if (pictures) await mkdir(pictures, { recursive: true })
const film = fileURLToPath(new URL('../../web/example/pencil.mp4', import.meta.url)), down = await mkdtemp(join(tmpdir(), 'visit-'))
const checks = [], check = async (name, work) => { try { await work(); checks.push(true); console.log('ok  ', name) } catch (e) { checks.push(false); console.log('FAIL', name, '\n     ', String(e.message).split('\n').slice(0, 8).join('\n      ')) } }
const text = (p) => p.eval('document.body.innerText'), said = (p) => p.eval(`document.querySelector('#said').textContent`), agree = async (p) => { await p.wait(200); await p.click('checkbox', /accept/i); await p.click('button', /^Agree and send/) }, idle = `!document.querySelector('#stop').checkVisibility()`
const saved = async (kind) => { for (let i = 0; i < 200; i++) { const f = (await readdir(down)).find((n) => n.endsWith(kind)); if (f) { const b = await readFile(join(down, f)); if (b.length) return b } await new Promise((r) => setTimeout(r, 100)) } throw new Error(`no ${kind} was saved: ${await readdir(down)}`) }

const f = await fakes(), p = await drive({ handlers: f.handlers, inject: f.inject })
try {
  await p.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: down }); await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.body.innerText)`)
  await check('own video, read, edited to what was meant, approved', async () => {
    await p.files('input[type=file]', [film]); await p.until(`/Draft the English/.test(document.body.innerText)`, 60); await p.click('button', /^Draft the English/); await agree(p)
    await p.until(`document.querySelector('#text').checkVisibility() && document.querySelectorAll('#list li').length === 4 && !/No English yet|Being read|Waiting/.test(document.querySelector('#list').innerText) && ${idle}`, 60)
    for (let i = 0; i < 4; i++) { await p.click('button', new RegExp(`^Sentence ${i + 1} .+`)); await p.eval(`(() => { const t = document.querySelector('#text'); t.focus(); t.select() })()`); await p.type(f.example.lines[i].text) }
    assert.deepEqual(await p.eval(`[...document.querySelectorAll('#list .text')].map((t) => t.innerText)`), f.example.lines.map((l) => l.text)); await p.click('button', /^Approve all/); if (pictures) await p.shot(`${pictures}/a-approved.png`, true)
  })
  await check('two checks: the odd word is written out, the quiet part has its length', async () => {
    await p.click('button', /^Add an English voice/); await p.click('button', /^Make the voice/); await p.wait(300); await p.until(idle, 120); await p.click('button', /^Sentence 3 .+/); assert.match(await text(p), /The voice said a different word\./); assert.match(await said(p), /^Gibel now write messages/); assert.match(await text(p), /No voice for 4\.2/); assert.ok(!/Only one check ran|not fully checked/.test(await text(p))); assert.equal(f.seen.filter((s) => s.kind === 'session').length, 1); if (pictures) await p.shot(`${pictures}/b-checked.png`, true)
  })
  await check('a new take is offered when neither check wrote a different word, and what is left is said', async () => { await p.click('button', /^Try again/); await p.wait(300); await p.until(idle, 90); assert.match(await said(p), /^People,? now write/); assert.match(await p.eval(`document.querySelector('#line-short').innerText`), /^Now the voice says “People”\.$/); assert.match(await p.eval(`document.querySelector('#list').innerText`), /Sentence 3[^]*?(No difference found|Small difference)/); if (pictures) await p.shot(`${pictures}/c-again.png`, true) })
  await check('three downloads: captions, check sheet, video with its voice', async () => {
    for (const name of [/^Captions .*VTT/, /^What the checks found/, /^Video with the voice/]) { await p.click('button', name); await p.wait(400) }
    const vtt = String(await saved('.vtt')); assert.match(vtt, /^WEBVTT/); assert.match(vtt, /People now write messages/); const sheet = String(await saved('.txt')); assert.match(sheet, /Check 1:[\s\S]*Check 2:/); assert.ok(!/Gibel now/.test(sheet))
    const mp4 = await saved('.mp4'); assert.ok(mp4.includes('mp4a') || mp4.includes('Opus'), 'the video has a sound track'); assert.ok(mp4.length > 1_000_000)
  })
  await check('every request carried the agreement; no console errors', async () => { assert.ok(f.seen.length > 8 && f.seen.every((s) => s.agreed === 'yes')); assert.ok(f.seen.filter((s) => s.kind === 'read').every((s) => s.bytes < 4_000_000)); assert.deepEqual(p.logs, []) })
} finally { await p.close() }

const g = await fakes({ fail: () => 'daily_limit' }), q = await drive({ handlers: g.handlers, inject: g.inject })
try {
  await q.go(`${q.site}#example`); await q.until(`/Gibel/.test(document.body.innerText)`)
  await check('live use is used up: the page says why, and the recorded example is still all there', async () => {
    await q.click('button', /^Run this example live/); await agree(q); await q.until(`/opens again at \\d/.test(document.body.innerText)`, 30); await q.wait(500); const t = await text(q); assert.match(t, /Gibel/); assert.match(t, /Recorded/i); assert.match(t, /No voice for/); assert.equal((await q.eval(`[...document.querySelectorAll('body *')].filter((e) => !e.children.length && e.checkVisibility() && !e.matches('.vh') && /opens again at \\d/.test(e.textContent)).length`)), 1, 'shown once'); if (pictures) await q.shot(`${pictures}/d-limit.png`, true)
  })
} finally { await q.close(); await rm(down, { recursive: true, force: true }) }
console.log(`${checks.filter(Boolean).length}/${checks.length}`); process.exitCode = checks.every(Boolean) ? 0 : 1
