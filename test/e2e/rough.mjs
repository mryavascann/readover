/** What the page says and does when something goes wrong: refused voices, checks that did not run, a lost connection, a shaking hand. Fake answers, no credit. CHROME=<path> node test/e2e/rough.mjs */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { drive } from './drive.mjs'
import { fakes } from './fakes.mjs'
const film = fileURLToPath(new URL('../../web/example/pencil.mp4', import.meta.url)), idle = `!document.querySelector('#stop').checkVisibility()`, seen = (id) => `document.querySelector('${id}').checkVisibility()`
const checks = [], check = async (name, work) => { try { await work(); checks.push(true); console.log('ok  ', name) } catch (e) { checks.push(false); console.log('FAIL', name, '\n     ', String(e.message).split('\n').slice(0, 6).join('\n      ')) } }
const ears = `addEventListener('DOMContentLoaded', () => { window.heard = []; for (const el of document.querySelectorAll('[role=status],[role=alert]')) new MutationObserver(() => el.textContent.trim() && heard.push(el.textContent.trim())).observe(el, { childList: true, characterData: true, subtree: true }) })`
const said = async (p) => { await p.wait(1200); return (await p.eval('window.heard')).join(' | ') }, words = (p, id) => p.eval(`document.querySelector('${id}').innerText`)
const press = async (p, name) => { const { backend } = await p.named('button', name); const { object } = await p.send('DOM.resolveNode', { backendNodeId: backend }); await p.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function () { this.focus() }' }); await p.key('Enter') }
const agree = async (p) => { await p.wait(200); await p.eval(`document.querySelector('#notice-tick').click()`); await press(p, /^Agree and send/) }
const { lines } = JSON.parse(await readFile(new URL('../../web/example/pencil.json', import.meta.url))), drafts = lines.map((l) => l.text)
const page = async (fake = {}, view = {}) => { const f = await fakes({ drafts, ...fake }), p = await drive({ handlers: { ...f.handlers, ...fake.handlers }, inject: `${f.inject};${ears};${fake.inject ?? ''}`, ...view }); p.sent = f.seen; await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.body.innerText)`); return p }
const own = async (p) => { await p.files('input[type=file]', [film]); await p.until(`/Draft the English/.test(document.body.innerText)`, 60) }
const halt = async (p) => { if (await p.eval(`document.querySelector('#line-word').innerText === 'Pause'`)) await p.click('button', /^Pause$/) }
const second = `void (location.hash = '#harder')` // a film that was not fetched yet
const using = async (p, work) => { try { await work(p) } finally { await p.close() } }

const slowCard = `{ const open = AudioContext.prototype.resume; AudioContext.prototype.resume = async function () { await new Promise((ok) => setTimeout(ok, 400)); return open.call(this) } }`
await using(await page({ inject: slowCard }), (p) => check('a sound card that opens slowly: a second press on Play still starts where the sentence starts', async () => {
  await p.click('button', /^Play with sound/); await p.wait(700); await p.eval(`document.querySelector('#video').pause()`); await p.eval(`document.querySelector('#video').currentTime = 26`); await p.wait(300); const at = () => p.eval(`(() => { const v = document.querySelector('#video'); return { t: v.currentTime, paused: v.paused } })()`), rest = await at(); assert.ok(rest.t > 20 && rest.paused, JSON.stringify(rest))
  await p.eval(`document.querySelector('#line-play').click(); setTimeout(() => document.querySelector('#line-play').click(), 150)`); await p.until(`!document.querySelector('#video').paused`, 10); const now = await at(); assert.ok(now.t >= 15.4 && now.t < 17.5, JSON.stringify(now))
  // and from a place that was chosen: from there, also when the end of the film was passed on the way
  await p.eval(`document.querySelector('#video').pause()`); await p.wait(300); await p.eval(`document.querySelector('#scrub').focus()`); await p.key('End'); await p.key('PageDown'); await p.wait(300); const place = await at(); assert.ok(place.t > 24 && place.t < 27 && place.paused, JSON.stringify(place)); await p.eval(`document.querySelector('#line-play').click(); setTimeout(() => document.querySelector('#line-play').click(), 150)`); await p.until(`!document.querySelector('#video').paused`, 10); const on = await at(); assert.ok(on.t >= place.t - 0.1 && on.t < place.t + 1.5, JSON.stringify([place, on]))
}))

await using(await page({ inject: slowCard.replace('400', '1500') }), (p) => check('a sound card that opens very late: the page says that nothing is heard only as long as that is true', async () => {
  await p.click('button', /^Play with sound/); await p.until(seen('#stuck'), 5); await p.until(`!${seen('#stuck')}`, 5); assert.equal(await p.eval(`document.querySelector('#sound-on').checked ?? document.querySelector('#sound-on').getAttribute('aria-pressed')`), await p.eval(`document.querySelector('#sound-on').type === 'radio' ? true : 'true'`))
}))
let refuse = null, unread = null
await using(await page({ fail: (kind) => (kind === 'voice' ? refuse : kind === 'read' ? unread : undefined) }), async (p) => {
  await check('live run refused: the recording is back, and nothing is called ready', async () => {
    refuse = 'daily_limit'; await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60); const all = await said(p); assert.ok(!/voice is ready/.test(all), all); assert.match(all, /The recorded example is back/)
  })
  await own(p); unread = 'unreadable'; await press(p, /^Draft the English/); await agree(p); await p.wait(300); await p.until(idle, 60)
  await check('nothing could be read: the page says that, and does not count lines to check', async () => { const all = await said(p); assert.match(all, /Nothing was read/); assert.ok(!/ 0 (lines|sentences)/.test(all), all) })
  unread = null; await press(p, /^Draft 4 parts/); await p.wait(300); await p.until(`${idle} && document.querySelectorAll('#list li').length === 4`, 60); refuse = null
  await press(p, /^Approve all/); await press(p, /^Add an English voice/)
  await check('a first voice that is refused: no voice is said to be back, the reason stands in the line, and the voice you chose stays chosen', async () => {
    refuse = 'busy'; await p.eval(`document.querySelector('[name=voice]:checked').focus()`); await p.key('ArrowDown'); await p.eval('heard.length = 0'); await press(p, /^Make the voice/); await p.wait(300); await p.until(idle, 60); refuse = null
    const all = await said(p); assert.ok(!/is back/.test(all), all); assert.match(all, /No voice was made/); assert.equal(await p.eval(`document.querySelector('[name=voice]:checked').value`), 'default-male'); assert.match(await words(p, '#line-short'), /No voice for this sentence/); assert.match(await words(p, '#line-long'), /Sign-Speak is busy/)
    p.sent.length = 0; await press(p, /^Make the voice/); await p.wait(300); await p.until(idle, 60); assert.ok(p.sent.filter((x) => x.kind === 'voice').every((x) => x.voice === 'default-male'), JSON.stringify(p.sent)); assert.match(await words(p, '#list'), /No difference found|Different word/); assert.ok(!/No voice for this sentence/.test(await words(p, '#list')))
  })
  await check('a voice change that is refused: the old voice is back, it is said and written, and no result is announced', async () => {
    refuse = 'daily_limit'; await p.eval(`document.querySelector('[name=voice]:checked').focus()`); await p.key('ArrowDown'); await said(p); await p.eval('heard.length = 0'); await press(p, /^Voice 4 sentences again/); await p.wait(300); await p.until(idle, 60)
    const all = await said(p); assert.ok(!/voice is ready|Different word/.test(all), all); assert.match(all, /The voice you had is back/); assert.match(await words(p, '#finish-more'), /The voice you had is back/); refuse = null
  })
  await check('Stop in the middle of a voice change: only the way back is said, not the results that were thrown away', async () => {
    await p.eval(`document.querySelector('#alarm-close').checkVisibility() && document.querySelector('#alarm-close').click()`); await p.eval(`document.querySelector('[name=voice]:checked').focus()`); await p.key('ArrowDown'); await p.eval('heard.length = 0'); await press(p, /^Voice 4 sentences again/); await p.until(`/One check done/.test(document.querySelector('#list').innerText)`, 20); await press(p, /^Stop/); await p.until(idle, 30)
    const all = await said(p); assert.match(all, /Stopped\. The voice you had is back/); assert.ok(!/No difference|Different word|Only one check|next button/.test(all), all)
  })
  await check('the connection drops while the video is put together: the page says that, and the next problem takes its place', async () => {
    await p.eval(`document.querySelector('#alarm-close').checkVisibility() && document.querySelector('#alarm-close').click()`); await p.eval(`window.keep = window.fetch; window.fetch = (u, o) => (String(u).startsWith('/api') || String(u).startsWith('https:') ? keep(u, o) : Promise.reject(new TypeError('gone')))`); await p.eval(`window.mix = null`)
    await p.eval(second); await p.wait(200); await p.eval(`document.querySelector('#leave').open && document.querySelector('#leave-yes').click()`); await p.until(seen('#alarm'), 10); assert.match(await words(p, '#alarm-text'), /connection dropped/)
    await p.click('button', /^Open the example/); // it was fetched before, so it opens without a connection too
    await p.wait(200); await p.eval(`document.querySelector('#leave').open && document.querySelector('#leave-yes').click()`); await p.until(`/Voice checked/.test(document.querySelector('#credit-made').innerText)`, 20); assert.equal(await p.eval(seen('#alarm')), false, 'gone when the example does open'); await p.eval('window.fetch = window.keep')
  })
  await own(p); await press(p, /^Draft the English/); await p.wait(300); await p.eval(`document.querySelector('#notice').open && document.querySelector('#notice-tick').click()`); await p.eval(`document.querySelector('#notice').open && document.querySelector('#notice-yes').click()`); await p.wait(300); await p.until(`${idle} && document.querySelectorAll('#list li').length === 4`, 60); await press(p, /^Approve all/); await press(p, /^Add an English voice/); await press(p, /^Make the voice/); await p.wait(300); await p.until(idle, 60)
  await check('a daily limit is named, whatever stood there before', async () => {
    refuse = 'daily_limit'; await p.eval(`document.querySelector('[name=voice]:checked').focus()`); await p.key('ArrowDown'); await press(p, /^Voice 4 sentences again/); await p.wait(300); await p.until(idle, 60); assert.match(await words(p, '#alarm-text'), /Today’s live use/)
  })
})

await using(await page({ fail: (kind) => (kind === 'read' ? 'unreadable' : undefined) }), async (p) => {
  await check('the example could not be read again: the page names no button that is not there', async () => {
    await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60); const all = `${await words(p, '#line')} ${await p.eval(`document.querySelector('#alarm').checkVisibility() ? document.querySelector('#alarm-text').innerText : ''`)} ${await said(p)}`
    assert.match(all, /The voice and its checks are not affected/); assert.ok(!/read it again|type the English/.test(all), all)
  })
})
await using(await page({ two: false, handlers: {} }), async (p) => {
  await check('a warning that was closed stays closed, while the work runs and after it', async () => {
    await press(p, /^Run this example live/); await agree(p); await p.until(seen('#alarm'), 30); await p.click('button', /^Close/); await p.wait(1500); assert.equal(await p.eval(seen('#alarm')), false, 'while the reading runs'); await p.until(idle, 60); await p.wait(300); assert.equal(await p.eval(seen('#alarm')), false, 'after it'); await p.click('button', /^Play with sound/); await p.wait(200); assert.equal(await p.eval(seen('#alarm')), false, 'after another button')
  })
  await check('one of the two checks could not run: the page does not guess which', async () => { await p.click('button', /^Sentence 3 .+/); assert.match(await words(p, '#line'), /One of the two checks could not run/) })
})

const silent = await fakes({ two: false })
await using(await page({ two: false, handlers: { voice: async (r) => { const d = await (await silent.handlers.voice(r)).json(); return Response.json({ ...d, heard: null }) } } }), async (p) => {
  await check('no check ran at all: the line, the download and the film say so, and no box pretends that something was written', async () => {
    await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60); assert.match(await words(p, '#line'), /This voice was not fully checked\.[\s\S]*Neither check could run/); assert.match(await words(p, '#list'), /Not checked/); assert.equal(await p.eval(seen('#said-box')), false); assert.match(await words(p, '#finish-more'), /4 sentences were not checked/); assert.equal(await p.eval(`document.querySelector('#get-film').getAttribute('aria-describedby')`), 'finish-more')
    await p.click('button', /^Sentence 3 .+/); await halt(p); await p.eval(`document.querySelector('#scrub').focus()`); await p.key('Home'); await p.key('ArrowRight', 32); await p.click('button', /^Play without sound/); await p.until(`/not checked/.test(document.querySelector('#now-text').innerText)`, 15)
  })
})

await using(await page(), async (p) => {
  await check('writing it yourself: another voice asks for the approval first, and the film is never sent for a voice', async () => {
    await own(p); await press(p, /^Write the English myself/); await p.wait(200); for (const [at, text] of [[/^Sentence 1 .+/, 'One.'], [/^Sentence 2 .+/, 'Two.'], [/^Sentence 3 .+/, 'Three.'], [/^Sentence 4 .+/, 'Four.']]) { await p.click('button', at); await p.eval(`document.querySelector('#text').focus()`); await p.type(text) }
    assert.equal(await p.eval(`['#get-vtt', '#get-srt'].some((q) => document.querySelector(q).checkVisibility() && document.querySelector(q).getAttribute('aria-disabled') !== 'true')`), false, 'no empty caption file'); await press(p, /^Approve$/); await press(p, /^Add an English voice/); await p.eval(`document.querySelector('[name=voice]:checked').focus()`); await p.key('ArrowDown'); await press(p, /^Make the voice/); await p.wait(300)
    assert.match(await words(p, '#alarm-text'), /Approve every sentence first/); await press(p, /^Approve all/); await p.wait(200); assert.equal(await p.eval(seen('#alarm')), false, 'the warning goes when every line is approved')
    await press(p, /^Make the voice/); await p.wait(300); const notice = await words(p, '#notice'); assert.match(notice, /Your video is not sent/); assert.ok(!/short pieces/.test(notice)); await agree(p); await p.wait(400); await p.until(idle, 60); assert.deepEqual([...new Set(p.sent.map((s) => s.kind))].sort(), ['session', 'voice']); assert.match(await words(p, '#list'), /No difference|Different|Small/)
  })
  await check('reading the film after that still asks first', async () => {
    await p.click('button', /^Sentence 1 .+/); await p.eval(`document.querySelector('#text').focus()`); await p.key('a', 1, 2); await p.eval(`document.querySelector('#text').value = ''; document.querySelector('#text').dispatchEvent(new Event('input', { bubbles: true }))`); await p.wait(200); await press(p, /^Draft the English for this part/); await p.wait(300); assert.match(await words(p, '#notice'), /short pieces/); await p.click('button', /^Cancel/)
  })
  await check('a shaking hand: Remove pressed twice removes one sentence and leaves it removed', async () => {
    await p.eval(`document.querySelector('#marks').open = true`); const n = () => p.eval(`document.querySelectorAll('#list li').length`), was = await n(); await press(p, /^Remove this sentence$/); await p.key('Enter'); await p.wait(300); assert.equal(await n(), was - 1); await p.wait(600); await press(p, /^Undo$/); await p.wait(300); assert.equal(await n(), was)
  })
})

await using(await page({}, { width: 1280, height: 780 }), async (p) => {
  await check('four lines pasted one right after the other: each lands in its own sentence, though the list has moved up under the pointer', async () => {
    await own(p); await press(p, /^Write the English myself/); await p.wait(700); const start = Date.now() / 1000, made = []
    for (let i = 1; i < 5; i++) {
      const [x, y] = await p.eval(`(() => { const e = document.querySelector('#list li:nth-child(${i}) button'); e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })()`); made.push([x, y])
      for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, timestamp: start + i * 0.15 }) // the presses say when they were made, so a slow machine does not make them late
      await p.eval(`(() => { const t = document.querySelector('#text'); t.focus(); t.select() })()`); await p.send('Input.insertText', { text: `Line ${i} of my film.` })
    }
    assert.ok(made.some(([x, y], i) => i && Math.hypot(x - made[i - 1][0], y - made[i - 1][1]) < 32), `no two presses were near each other: ${JSON.stringify(made)}`)
    assert.deepEqual(await p.eval(`[...document.querySelectorAll('#list .text')].map((e) => e.innerText.trim())`), [1, 2, 3, 4].map((i) => `Line ${i} of my film.`))
  })
})

await using(await page({}, { width: 1366, height: 768 }), async (p) => {
  await check('a sentence picked far down the list is brought into sight', async () => { await p.click('button', /^Sentence 3 .+/); await p.eval(`document.querySelector('#line').scrollIntoView({ behavior: 'instant' }); scrollBy({ top: 200, behavior: 'instant' })`); await p.wait(300); await press(p, /^Sentence 4 .+/); await p.wait(900); const top = await p.eval(`document.querySelector('#line').getBoundingClientRect().top`); assert.ok(top > -20 && top < 500, `${top}`) })
  await check('Try again pressed twice runs once, and the page only names buttons that are there', async () => {
    await p.click('button', /^Sentence 3 .+/); await press(p, /^Try again/); await p.key('Enter'); await p.wait(500); const text = await words(p, '#line'), again = await p.eval(seen('#again')), keep = await p.eval(seen('#keep')); if (!keep) assert.ok(!/keep this voice/i.test(text), text); assert.match(text, /Now the voice says “People”/); assert.equal(again, false, 'the one recorded try is used, and a second press asks for nothing live'); assert.ok(!/try again/i.test(text), text); assert.equal(await p.eval(seen('#notice')), false); assert.equal(p.sent.length, 0)
  })
  await check('Spread the voice pressed twice spreads once', async () => { for (const at of [/^Sentence 1 .+/, /^Sentence 2 .+/, /^Sentence 3 .+/, /^Sentence 4 .+/]) { await p.click('button', at); await p.wait(150); if (await p.eval(seen('#spread'))) break } await press(p, /^Spread the voice/); await p.key('Enter'); await p.wait(300); assert.equal(await p.eval(`document.querySelector('#spread').getAttribute('aria-pressed')`), 'true'); assert.equal(await p.eval(`document.querySelector('#came').getAttribute('aria-pressed')`), 'false') })
  await check('a warning does not lie over the film', async () => { await p.eval(`scrollTo({ top: 0, behavior: 'instant' })`); await p.eval(`document.querySelector('#alarm').hidden = false; document.querySelector('#alarm-text').textContent = 'A warning.'`); await p.wait(400); const [film, alarm] = await p.eval(`[document.querySelector('#film').getBoundingClientRect().top, document.querySelector('#alarm').getBoundingClientRect().bottom]`); assert.ok(film >= alarm - 1, `${film} ${alarm}`) })
})

/* One check stops short on the last line. The built-in example has no such line, so its recorded answer is cut here. */
const cut = `{ const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (!String(u).includes('pencil.json')) return r; const d = await r.json(); d.lines[3].take.live = 'One can only wonder what the keyboard will become.'; return Response.json(d) } }`
await using(await page({ inject: cut }), async (p) => {
  await check('when one check stops short, every word it did not write is marked in the approved English, and said', async () => {
    await p.click('button', /^Sentence 4 .+/); const marks = await p.eval(`[...document.querySelectorAll('#ghost mark')].map((m) => m.textContent).join(' ')`); assert.match(marks, /something newer comes along/); assert.match(await words(p, '#line'), /One check did not write “when something newer comes along”/); assert.match(await words(p, '#finish'), /2 sentences still need a decision/)
  })
})

let phone = null
await using(await page({ fail: (kind) => (kind === 'voice' ? phone : undefined) }, { width: 390, height: 664, mobile: true, scale: 2 }), async (p) => {
  await check('phone: a refusal does not lie over the line the focus goes to', async () => {
    phone = 'daily_limit'; await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60); await p.wait(900); const [alarm, title] = await p.eval(`[document.querySelector('#alarm').getBoundingClientRect().bottom, document.querySelector('#line-short').getBoundingClientRect().top]`); phone = null
    assert.ok(title >= alarm - 1, `title ${title}, warning down to ${alarm}`); await p.click('button', /^Close/)
  })
  await check('phone: after Try again the name of the result is in sight', async () => { await p.click('button', /^Sentence 3 .+/); await p.wait(700); await p.eval(`document.querySelector('#again').scrollIntoView({ block: 'start', behavior: 'instant' })`); await press(p, /^Try again/); await p.wait(900); const top = await p.eval(`document.querySelector('#line-short').getBoundingClientRect().top`); assert.ok(top >= 0 && top < 600, `${top}`) })
  await check('phone with text at 200%: marking the sentences fits the screen', async () => { await p.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.body.innerText)`); await own(p); assert.ok(await p.eval(`document.documentElement.scrollWidth <= screen.width`), String(await p.eval('document.documentElement.scrollWidth'))) })
})
const pick = async (p, down = 1) => { await p.eval(`document.querySelector('[name=voice]:checked').focus()`); await p.key('ArrowDown', down) }
let block = null
await using(await page({ fail: (kind, n) => block?.(kind, n), readSeconds: 0.8 }), async (p) => {
  await check('Cancel pressed twice closes the question, and it still works the next time', async () => {
    await own(p); await press(p, /^Draft the English/); await p.wait(250); await press(p, /^Cancel/); await p.key('Enter'); await p.wait(300); assert.equal(await p.eval(`document.querySelector('#notice').open`), false); await p.wait(500)
    for (let i = 0; i < 3; i++) { await press(p, /^Draft the English/); await p.wait(120); const { backend } = await p.named('button', /^Cancel/); await p.send('DOM.focus', { backendNodeId: backend }); await Promise.all([p.key('Enter'), p.key('Enter')]); await p.wait(120); if (await p.eval(`document.querySelector('#notice').open`)) await press(p, /^Cancel/); await p.wait(700); assert.equal(await p.eval(`document.querySelector('#notice').open`), false, 'not stuck') }
  })
  await check('a warning from before goes when new work begins', async () => {
    await p.eval(`window.keep = window.fetch; window.fetch = (u, o) => (String(u).startsWith('/api') || String(u).startsWith('https:') ? keep(u, o) : Promise.reject(new TypeError('gone')))`); await p.eval(second); await p.wait(200); await p.eval(`document.querySelector('#leave').open && document.querySelector('#leave-yes').click()`); await p.until(seen('#alarm'), 10); await p.eval('window.fetch = window.keep')
    block = (kind, n) => (kind === 'read' && n === 3 ? 'unreadable' : undefined); await press(p, /^Draft the English/); await agree(p); await p.wait(300); assert.equal(await p.eval(seen('#alarm')), false)
  })
  await check('approving while other parts are still being read does not say that every line is approved, and what was read is not called nothing', async () => {
    await p.until(`document.querySelector('#approve').checkVisibility() && !document.querySelector('#approve').disabled`, 20); await p.eval('heard.length = 0'); await press(p, /^Approve$/); const early = await said(p); assert.match(early, /Approved/); assert.ok(!/Every sentence is approved/.test(early), early)
    for (const at of [/^Sentence 2 .+/, /^Sentence 3 .+/]) { await p.until(`document.querySelectorAll('#list .text:not(.none)').length >= 3`, 20); await p.click('button', at); await p.wait(700); if (await p.eval(`document.querySelector('#approve').innerText === 'Approve'`)) await press(p, /^Approve$/) }
    await p.until(idle, 30); const all = await said(p); assert.ok(!/Nothing was read/.test(all), all); assert.match(all, /Reading ended/)
  })
  await check('a line that could not be read, typed and voiced, is not said to have a new reading; and the voice you see chosen is the voice you get', async () => {
    block = (kind) => (kind === 'voice' ? 'busy' : undefined); await p.click('button', /^Sentence 4 .+/); await p.eval(`document.querySelector('#text').focus()`); await p.type(drafts[3]); await press(p, /^Approve$/); await p.wait(100); if (!(await p.eval(seen('#voices')))) await press(p, /^Add an English voice/); await press(p, /^Make the voice/); await p.wait(200); await p.eval(`document.querySelector('#notice').open && (document.querySelector('#notice-tick').click(), document.querySelector('#notice-yes').click())`); await p.wait(300); await p.until(idle, 60); block = null
    await pick(p); const wish = await p.eval(`document.querySelector('[name=voice]:checked').value`); p.sent.length = 0; await p.click('button', /^Sentence 4 .+/); await press(p, /^Voice this sentence/); await p.wait(300); await p.until(idle, 60); assert.deepEqual([...new Set(p.sent.filter((x) => x.kind === 'voice').map((x) => x.voice))], [wish]); assert.equal(await p.eval(`document.querySelector('[name=voice]:checked')?.value ?? '${wish}'`), wish)
    assert.ok(!/new reading|read it again/i.test(await words(p, '#line')), await words(p, '#line'))
  })
  await check('a file held over the page while work runs: the page does not invite it', async () => {
    const hold = `(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'a.mp4')); window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: d, bubbles: true })); const t = document.querySelector('#drophint').innerText; window.dispatchEvent(new DragEvent('dragleave', { dataTransfer: d, bubbles: true })); return t })()`
    assert.match(await p.eval(hold), /Drop your video/i); await press(p, /^Voice \d more sentence/); await p.until(seen('#stop'), 5); assert.match(await p.eval(hold), /Stop the work first/i); await p.until(idle, 60)
  })
  await check('typed English stays when its part is read; the draft comes next to it', async () => {
    await press(p, /^Open the example/); await p.wait(200); await p.eval(`document.querySelector('#leave').open && document.querySelector('#leave-yes').click()`); await p.until(`/Voice checked/.test(document.querySelector('#credit-made').innerText)`, 20); await own(p); await press(p, /^Write the English myself/); await p.wait(200); await p.click('button', /^Sentence 2 .+/); await p.eval(`document.querySelector('#text').focus()`); await p.type('My own words.'); await press(p, /^Draft the English for this part/); await p.wait(250); await p.eval(`document.querySelector('#notice').open && (document.querySelector('#notice-tick').click(), document.querySelector('#notice-yes').click())`); await p.wait(300); await p.until(idle, 30)
    assert.equal(await p.eval(`document.querySelector('#text').value`), 'My own words.'); assert.ok(await p.eval(seen('#draft')), 'the draft is open'); assert.ok((await words(p, '#draft')).length > 5)
  })
})
const retype = async (p, at, words) => { await p.click('button', at); await p.wait(300); await p.eval(`(() => { const t = document.querySelector('#text'); t.focus(); t.select() })()`); if (words) await p.type(words); else await p.key('Backspace'); await p.wait(200) }
const notice = `document.querySelector('#notice').open && (document.querySelector('#notice-tick').click(), document.querySelector('#notice-yes').click())`
await using(await page(), async (p) => {
  await check('a line whose words were deleted is not called unread, and its draft is named', async () => {
    await retype(p, /^Sentence 2 .+/, ''); const now = await words(p, '#line'); assert.ok(!/Not read yet|Have this part read/.test(now), now); assert.match(now, /What Sign-Speak read is below/); assert.ok(await p.eval(seen('#draft-box')))
  })
})
await using(await page(), async (p) => {
  const voices = () => [...new Set(p.sent.filter((x) => x.kind === 'voice').map((x) => x.voice))]
  await check('another voice is waiting to be made: no button makes one line in the old voice, and the page says which voice is there now', async () => {
    await own(p); await press(p, /^Write the English myself/); for (const [i, at] of [/^Sentence 1 .+/, /^Sentence 2 .+/, /^Sentence 3 .+/, /^Sentence 4 .+/].entries()) await retype(p, at, drafts[i]); await press(p, /^Approve all/); await press(p, /^Add an English voice/); await press(p, /^Make the voice/); await p.wait(200); await p.eval(notice); await p.wait(300); await p.until(idle, 60)
    assert.match(await words(p, '#voices'), /female voice now/); await retype(p, /^Sentence 3 .+/, 'Now people write messages on a computer screen.'); await press(p, /^Approve$/); await p.wait(200); assert.ok(await p.eval(seen('#voice-one')), 'before the choice')
    await pick(p); await p.wait(200); assert.equal(await p.eval(seen('#voice-one')), false, 'Voice this line would still use the old voice'); assert.match(await words(p, '#voices'), /female voice now/); assert.match(await p.eval(`document.querySelector('#voice-all').innerText`), /Voice 4 sentences again/)
    await pick(p); await p.wait(200); assert.ok(await p.eval(seen('#voice-one')), 'the old voice chosen again'); await pick(p); p.sent.length = 0; await press(p, /^Voice 4 sentences again/); await p.wait(300); await p.until(idle, 60); assert.deepEqual(voices(), ['default-male']); assert.match(await words(p, '#voices'), /\bmale voice now/)
  })
})
await using(await page({ drafts: ['', '', '', ''] }), async (p) => {
  await check('typed English whose part is read and found empty: the line says so', async () => {
    await own(p); await press(p, /^Write the English myself/); await p.wait(200); await p.click('button', /^Sentence 2 .+/); await p.eval(`document.querySelector('#text').focus()`); await p.type('My own words.'); await press(p, /^Draft the English for this part/); await p.wait(250); await agree(p); await p.wait(300); await p.until(idle, 30)
    assert.match(await words(p, '#line-long'), /found no signing in this part/)
  })
  await check('a video dropped while a question is open does not change what the answer is about', async () => {
    await p.eval(`document.querySelector('#notice').showModal()`); const drop = `(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'other.mp4', { type: 'video/mp4' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) })()`
    await p.eval(drop); await p.wait(500); assert.equal(await p.eval(`document.querySelector('#leave').open`), false); assert.equal(await p.eval(seen('#alarm')), false); await press(p, /^Cancel/)
  })
})
await using(await page({ fail: (kind) => (kind === 'read' ? 'busy' : undefined) }), async (p) => {
  await check('Run it live, and only the reading is refused: the warning says it was the reading, and names a way that is on the page', async () => {
    await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60); await p.wait(300); const a = await words(p, '#alarm-text'); assert.match(a, /signing could not be read/); assert.match(a, /start the example over/); assert.ok(!/Try again/.test(a), a); assert.ok(await p.eval(`document.querySelector('#over').checkVisibility() && document.querySelector('#over').innerText === 'Start the example over'`))
  })
})
await using(await page(), async (p) => {
  await check('the connection drops while reading, and again when the second film is asked for: each warning is about its own', async () => {
    await p.eval(`{ const real = window.fetch; window.gone = /api.read/; window.fetch = (u, o) => (window.gone?.test(String(u?.url ?? u)) ? Promise.reject(new TypeError('gone')) : real(u, o)) }`)
    await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60); await p.wait(300); assert.match(await words(p, '#alarm-text'), /signing could not be read/)
    await p.eval(`window.gone = /wifi/`); await p.eval(second); await p.wait(300); await p.eval(`document.querySelector('#leave').open && document.querySelector('#leave-yes').click()`); await p.wait(700); const a = await words(p, '#alarm-text'); assert.match(a, /connection dropped/); assert.doesNotMatch(a, /signing could not be read/)
  })
})
await using(await page(), async (p) => {
  await check('the example run live uses the voice that was chosen', async () => {
    await retype(p, /^Sentence 2 .+/, 'Pencils are not used as much now.'); await press(p, /^Approve$/); await p.wait(200); if (!(await p.eval(seen('#voices')))) await press(p, /^Add an English voice/); await pick(p); await p.wait(200); p.sent.length = 0; await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60)
    assert.deepEqual([...new Set(p.sent.filter((x) => x.kind === 'voice').map((x) => x.voice))], ['default-male'])
  })
})
for (const [name, view, zoom] of [['a low window', { width: 720, height: 450 }], ['a phone with text at 200%', { width: 390, height: 664, mobile: true, scale: 2 }, true]]) {
  let no = null
  await using(await page({ fail: (kind, n) => (kind === 'voice' ? no?.(n) : undefined) }, view), async (p) => {
    if (zoom) { await p.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.body.innerText)`) }
    await check(`${name}: the reason is on the screen when Try again is refused, and Close leads back to the line`, async () => {
      await press(p, /^Run this example live/); await agree(p); await p.wait(400); await p.until(idle, 60); for (const at of [/^Sentence 3 .+/, /^Sentence 4 .+/, /^Sentence 1 .+/, /^Sentence 2 .+/]) { await press(p, at); await p.wait(700); if (await p.eval(seen('#again'))) break }
      no = () => 'busy'; await press(p, /^Try again/); await p.wait(250); await p.eval(`document.querySelector('#notice').open && (document.querySelector('#notice-tick').click(), document.querySelector('#notice-yes').click())`); await p.wait(300); await p.until(idle, 60); await p.wait(700)
      const [top, bottom, high] = await p.eval(`(() => { const r = document.querySelector('#alarm-text').getBoundingClientRect(); return [r.top, r.bottom, innerHeight] })()`); assert.ok(top >= 0 && bottom <= high, `${top} ${bottom} ${high}`)
      await p.key('Enter'); await p.wait(900); const line = await p.eval(`document.querySelector('#line-short').getBoundingClientRect().top`); assert.ok(line >= 0 && line < high, `line at ${line}`)
    })
  })
}
{ // the example cannot be fetched when the page opens
  const f = await fakes({ drafts }), p = await drive({ handlers: f.handlers, inject: `${f.inject};${ears};{ const real = window.fetch; window.fetch = (u, o) => (String(u).includes('pencil.json') && !window.back ? Promise.reject(new TypeError('gone')) : real(u, o)) }` })
  await using(p, async () => { await check('the example cannot be loaded at the start: the reason stands on the page, and so does the way back to it', async () => { await p.go(`${p.site}#example`); await p.until(seen('#empty'), 20); await p.wait(500); assert.ok(await p.eval(seen('#alarm'))); assert.match(await words(p, '#alarm-text'), /connection dropped/); await p.eval('window.back = true'); await p.click('button', /^Open the example/); await p.until(`/Gibel/.test(document.querySelector('#line').innerText)`, 20); assert.equal(await p.eval(seen('#alarm')), false) }) })
}
{ // the way there takes a while, or breaks off: the last place someone asked for is the one they get
  const f = await fakes({ drafts }), late = `{ const real = window.fetch; window.asked = []; window.late = {}; window.fetch = async (u, o) => { const n = String(u).split('/').pop(); asked.push(n); for (const [k, ms] of Object.entries(window.late)) if (n.startsWith(k)) { if (ms < 0) throw new TypeError('gone'); await new Promise((ok) => setTimeout(ok, ms)) } return real(u, o) } }`
  const p = await drive({ handlers: f.handlers, inject: `${f.inject};${ears};${late};window.late = JSON.parse(sessionStorage.late ?? '{}')` }), where = () => p.eval(`({ hash: location.hash, film: document.querySelector('#video').currentSrc.split('/').pop(), view: document.body.dataset.view, sign: document.querySelector('#job').checkVisibility() && document.querySelector('#job-text').innerText })`), open = (h) => p.eval(`void (location.hash = '${h}')`)
  const start = async (hash, late) => { await p.go(); await p.eval(`sessionStorage.late = ${JSON.stringify(JSON.stringify(late))}`); await p.go(p.site + hash) }, ready = () => p.until(`/Gibel|802/.test(document.querySelector('#line').innerText) && document.querySelector('#line').checkVisibility()`)
  await using(p, async () => {
    await check('pressed before the example has come: a sign says it is on its way, it opens by itself, and nothing is fetched twice', async () => {
      await start('', { pencil: 1500 }); await p.click('link', /^See it catch/); await p.wait(700); assert.equal((await where()).sign, 'Opening the film.'); await ready(); const now = await where(); assert.equal(now.view, 'work'); assert.equal(now.sign, false); assert.equal((await p.eval('asked')).filter((n) => n === 'pencil.json').length, 1)
    })
    await check('Back while the second film is on its way: the first one stays, and the second does not come after all', async () => {
      await start('#example', { wifi: 1500 }); await ready(); await open('#harder'); await p.wait(700); assert.equal((await where()).sign, 'Opening the film.'); await p.eval('history.back()'); await p.wait(2200); assert.deepEqual(await where(), { hash: '#example', film: 'pencil.mp4', view: 'work', sign: false })
      await open('#harder'); await p.until(`/wifi/.test(document.querySelector('#video').currentSrc)`); assert.equal((await where()).hash, '#harder')
    })
    await check('the first screen comes at once, also from the second film and without a connection, and nothing takes the visitor away from it', async () => {
      await start('#harder', {}); await p.until(`/wifi/.test(document.querySelector('#video').currentSrc)`); await p.eval('window.late = { pencil: -1 }'); await p.click('link', /^Readover/); await p.wait(600); assert.equal((await where()).view, 'first'); assert.equal(await p.eval(seen('#alarm')), false, 'nobody asked for a film')
      await p.click('link', /^Watch without sound/); await p.until(seen('#alarm'), 10); assert.match(await words(p, '#alarm-text'), /connection dropped/); await p.eval('window.late = {}'); await p.wait(200); if ((await where()).view === 'first') await p.click('link', /^Watch without sound/); else await open('#example'); await p.until(`/pencil/.test(document.querySelector('#video').currentSrc)`); await ready(); assert.equal(await p.eval(seen('#alarm')), false)
    })
  })
}
// a slow line: neither the film nor the page's own letters have come yet
for (const [name, view] of [['on a laptop', { width: 1536, height: 730 }], ['on a phone', { width: 390, height: 844 }], ['on a small phone', { width: 360, height: 640 }]]) {
  const f = await fakes({ drafts }), p = await drive({ handlers: f.handlers, inject: f.inject, ...view })
  await using(p, () => check(`the film and the letters are late ${name}: the first screen already shows somebody signing, and no word is cut`, async () => {
    await p.send('Network.enable'); await p.send('Network.setBlockedURLs', { urls: ['*pencil.mp4*', '*.woff2*'] }); await p.go(); await p.wait(900)
    const now = await p.eval(`(() => { const reel = document.querySelector('#reel').getBoundingClientRect(), still = document.querySelector('#reel img'), on = document.elementsFromPoint(reel.left + reel.width / 2, reel.top + reel.height / 2), box = still?.getBoundingClientRect(), rows = [...document.querySelectorAll('#cover-title span, #about, .cover .rows p, .go .btn')].filter((e) => e.checkVisibility()).map((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { text: e.innerText.slice(0, 24), right: Math.round(b.right), over: b.right > reel.left && b.left < reel.right && b.bottom > reel.top + 1 && b.top < reel.bottom - 1 } })
      return { film: document.querySelector('#cover-film').readyState, letters: document.fonts.check('700 40px Archivo'), still: still ? { wide: still.naturalWidth, seen: on.includes(still) || getComputedStyle(still).pointerEvents === 'none', full: box.width >= reel.width - 1 && box.height >= reel.height - 1 } : null, cut: rows.filter((r) => r.right > innerWidth || r.over) } })()`)
    assert.equal(now.film, 0); assert.equal(now.letters, false); assert.ok(now.still?.wide > 0 && now.still.seen && now.still.full, JSON.stringify(now.still)); assert.deepEqual(now.cut, [])
  }))
}
console.log(`${checks.filter(Boolean).length}/${checks.length}`); process.exitCode = checks.every(Boolean) ? 0 : 1
