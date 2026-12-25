/** A visitor's own Sign-Speak key: asked for when live work needs it, used, refused, forgotten, and never left lying anywhere. No real key, no network. CHROME=<path> node test/e2e/key.mjs [folder for pictures] */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { drive } from './drive.mjs'
import { fakes } from './fakes.mjs'
import { createKeyHandler } from '../../server/key.js'
const pictures = process.argv[2]; if (pictures) await mkdir(pictures, { recursive: true })
const GOOD = 's8k_sk_rehearsal_not_a_real_key', film = fileURLToPath(new URL('../../web/example/pencil.mp4', import.meta.url)), idle = `!document.querySelector('#stop').checkVisibility()`
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } }), pause = (ms) => new Promise((r) => setTimeout(r, ms))
const checks = [], check = async (name, work) => { try { await work(); checks.push(true); console.log('ok  ', name) } catch (e) { checks.push(false); console.log('FAIL', name, '\n     ', String(e.message).split('\n').slice(0, 6).join('\n      ')) } }

/** A site without a key of its own. Its key route is the real one, talking to a stand-in for Sign-Speak that knows one key. */
async function site({ extra = {}, ...options } = {}) {
  const f = await fakes(), sent = [], state = { refuse: null, slow: 0 }
  const guard = (name, work) => async (r) => { sent.push({ name, key: r.headers.get('x-sign-speak-key') }); if (!sent.at(-1).key) return json({ code: 'needs_key' }, 401); return state.refuse?.[name] ? json({ code: state.refuse[name] }, 402) : work(r) }
  const real = createKeyHandler({ apiKey: '', log() {}, fetch: async (url, { headers }) => { await pause(state.slow); return headers.Authorization === `Bearer ${GOOD}` ? json({ data: [] }) : json({ error: { code: 'invalid_api_key' } }, 401) } })
  const p = await drive({ ...options, inject: f.inject, handlers: { ...f.handlers, extra: { ...f.handlers.extra, ...extra }, read: guard('read', f.handlers.read), voice: guard('voice', f.handlers.voice), handler: guard('session', f.handlers.handler), key: async (r) => { sent.push({ name: `key ${r.method}`, key: r.headers.get('x-sign-speak-key'), agreed: r.headers.get('x-agreed') }); return real(r) } } })
  return { p, sent, state }
}
const open = (p, id) => p.eval(`document.querySelector('#${id}').open`), miss = (p) => p.eval(`document.querySelector('#key-miss').innerText`), link = (p) => p.eval(`document.querySelector('#key-link').innerText`)
const enter = async (p, key) => { await p.eval(`document.querySelector('#key-field').select()`); await p.type(key) }, agree = async (p) => { await p.wait(200); await p.click('checkbox', /accept/i); await p.click('button', /^Agree and send/) }
/** Every place in the page a key could be left in. */
const left = (p, key = GOOD) => p.eval(`(async () => { const all = { address: location.href, html: document.documentElement.outerHTML, text: document.body.innerText, fields: [...document.querySelectorAll('input,textarea')].map((e) => e.value).join(' '), local: JSON.stringify({ ...localStorage }), session: JSON.stringify({ ...sessionStorage }), cookie: document.cookie, history: JSON.stringify(history.state), title: document.title, window: Object.keys(window).filter((k) => { try { return typeof window[k] === 'string' && window[k].includes(${JSON.stringify(key)}) } catch { return false } }).join(' '), stores: JSON.stringify(await indexedDB.databases()), caches: JSON.stringify(await caches.keys()), timing: JSON.stringify(performance.getEntries().map((e) => e.name)) }; return Object.entries(all).filter(([, v]) => v.includes(${JSON.stringify(key)})).map(([k]) => k) })()`)

const { p, sent, state } = await site()
try {
  await p.go(); await p.wait(900)
  await check('the first screen tells its own story: nothing about a key', async () => { assert.doesNotMatch(await p.eval('document.body.innerText'), /\bkey\b/i); assert.equal(sent.length, 0) })
  await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.querySelector('#line').innerText)`)
  await check('the recorded example works without a key and asks for none', async () => { const asked = () => assert.deepEqual(sent.map((s) => s.name + (s.key ?? '')), ['key GET'], 'only whether this site has a key'); await p.wait(300); asked(); assert.match(await link(p), /^API key$/i); await p.click('button', /^Try again/); await p.until(idle); await p.wait(700); assert.match(await p.eval(`document.querySelector('#line').innerText`), /Now the voice says “People”\./); asked(); assert.equal(await open(p, 'key-box'), false) })
  await check('live work asks for the key first, in a field that hides it and is not remembered', async () => {
    await p.click('button', /^Run this example live/); await p.until(`document.querySelector('#key-box').open`); assert.deepEqual(sent.map((s) => s.name), ['key GET']); const f = await p.focused(); assert.equal(f.role, 'textbox'); assert.match(f.name, /Sign-Speak API key/)
    assert.deepEqual(await p.eval(`(() => { const e = document.querySelector('#key-field'); return [e.type, e.autocomplete, e.spellcheck, e.value, !!e.closest('form'), e.name] })()`), ['password', 'off', false, '', false, ''])
    const said = await p.eval(`document.querySelector('#key-box').innerText`); assert.match(said, /stays in this page’s memory/); assert.match(said, /only to Sign-Speak, through this site’s server/); assert.match(said, /does not store or log it/); assert.ok(!(await p.eval(`document.querySelector('#key-forget').checkVisibility()`)), 'there is nothing to forget yet'); if (pictures) await p.shot(`${pictures}/key-asked.png`)
  })
  await check('nothing typed, no key at all, and a key Sign-Speak does not know: each says what to do, and the field stays ready', async () => {
    const wrong = () => p.eval(`document.querySelector('#key-field').getAttribute('aria-invalid')`); assert.equal(await wrong(), 'false')
    const before = sent.length; await p.key('Enter'); await p.until(`document.querySelector('#key-miss').innerText`); assert.match(await miss(p), /Paste your key/); assert.equal(await wrong(), 'true')
    await p.eval(`window.told = 0; new MutationObserver((all) => all.forEach((m) => m.addedNodes.length && window.told++)).observe(document.querySelector('#key-miss'), { childList: true, characterData: true, subtree: true })`); await p.key('Enter'); await p.until('window.told > 0')
    await enter(p, 'two words'); await p.key('Enter'); await p.until(`/not a Sign-Speak key|does not know/.test(document.querySelector('#key-miss').innerText)`); assert.equal(sent.length, before, 'something that cannot be a key is not sent')
    await enter(p, 's8k_admin_not_a_real_key'); await p.key('Enter'); await p.until(`/kind of key/.test(document.querySelector('#key-miss').innerText)`)
    await enter(p, 's8k_sk_wrong_not_a_real_key'); await p.click('button', /^Use this key/); await p.until(`/does not know this key/.test(document.querySelector('#key-miss').innerText)`); assert.equal((await p.focused()).role, 'textbox'); assert.equal(await open(p, 'key-box'), true); assert.deepEqual((await left(p, 's8k_sk_wrong')).filter((x) => x !== 'fields'), []); assert.ok(sent.every((s) => /^key/.test(s.name))); if (pictures) await p.shot(`${pictures}/key-refused.png`)
  })
  await check('leaving while the key is being tried does not take it', async () => { state.slow = 700; await enter(p, GOOD); await p.key('Enter'); await p.wait(150); await p.key('Escape'); await p.wait(1000); state.slow = 0; assert.equal(await open(p, 'key-box'), false); assert.match(await link(p), /^API key$/i); assert.equal(await open(p, 'notice'), false); assert.match((await p.focused()).name, /^Run this example live/); assert.deepEqual(await left(p), []) })
  await check('the right key leads on to the notice, and then every live call runs on it', async () => {
    await p.click('button', /^Run this example live/); await p.until(`document.querySelector('#key-box').open`); await enter(p, GOOD); await p.key('Enter'); await p.until(`document.querySelector('#notice').open`); assert.ok(sent.every((s) => /^key/.test(s.name) && !s.agreed), 'no film and no text before the notice')
    assert.match(await p.eval(`document.querySelector('#notice').innerText`), /your Sign-Speak key and uses its credit/); if (pictures) await p.shot(`${pictures}/key-notice.png`); await agree(p); await p.wait(500); await p.until(idle, 90)
    const live = sent.filter((s) => !/^key/.test(s.name)); assert.ok(['read', 'voice', 'session'].every((n) => live.some((s) => s.name === n)), JSON.stringify(live.map((s) => s.name))); assert.ok(live.every((s) => s.key === GOOD)); assert.ok(!(await p.eval(`document.querySelector('#alarm').checkVisibility()`)), await p.eval(`document.querySelector('#alarm').innerText`))
  })
  await check('the key is nowhere in the page, its address, its storage or its log', async () => { assert.deepEqual(await left(p), []); assert.ok(!p.requests.some((r) => r.url.includes('rehearsal'))); assert.ok(!p.logs.some((l) => l.includes('rehearsal'))) })
  await check('credit that ran out on their key says so, and offers another key', async () => {
    state.refuse = { voice: 'key_out_of_credit' }; await p.click('button', /^Voice this sentence|^Try again/); await p.until(`/Your Sign-Speak key cannot pay/.test(document.querySelector('#alarm').innerText)`, 30); assert.doesNotMatch(await p.eval(`document.querySelector('#alarm').innerText`), /this site|tomorrow/); if (pictures) await p.shot(`${pictures}/key-empty.png`)
    state.refuse = null; await p.click('button', /^Enter another key/); await p.until(`document.querySelector('#key-box').open`); assert.equal(await p.eval(`document.querySelector('#key-field').value`), ''); await p.key('Escape'); await p.wait(700)
  })
  await check('the small link at the top says a key is in use, and forgets it', async () => {
    assert.match(await link(p), /^API key in use$/i); await p.click('button', /API key/); await p.until(`document.querySelector('#key-box').open`); if (pictures) await p.shot(`${pictures}/key-held.png`); await p.click('button', /^Forget key/); await p.until(`!document.querySelector('#key-box').open`); assert.match(await link(p), /^API key$/i); await p.until(`/forgotten/.test(document.querySelector('#live-text').textContent)`); assert.match((await p.focused()).name, /^Use my own video/, 'the link left the top row, so the focus goes to its neighbour')
    const before = sent.length; await p.wait(700); await p.click('button', /^Voice this sentence|^Try again/); await p.until(`document.querySelector('#key-box').open`); assert.equal(sent.length, before); await p.key('Escape'); await p.wait(700)
  })
  await check('a key entered at the top is there when it is needed, and gone after a reload', async () => {
    await p.click('button', /API key/); await p.until(`document.querySelector('#key-box').open`); await enter(p, ` ${GOOD}\n`); await p.wait(700) /* nobody enters a key faster, and a second press at the same place counts as a shaking hand */; await p.click('button', /^Use this key/); await p.until(`/in use/.test(document.querySelector('#key').innerText)`); assert.equal(await open(p, 'notice'), false); await p.until(`/key is in use/.test(document.querySelector('#live-text').textContent)`)
    await p.go(`${p.site}#example`); await p.until(`/Gibel/.test(document.querySelector('#line').innerText)`); assert.match(await link(p), /^API key$/i)
  })
  await check('closing the window in the same moment as the answer still means no', async () => {
    await p.eval(`const go = window.fetch; window.fetch = (u, o) => (u === '/api/key' && o?.method === 'POST' && window.hold ? new Promise((ok) => { window.answer = () => ok(new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } })) }) : go(u, o)); window.hold = true`)
    for (const press of [`document.querySelector('#key-no').click()`, `document.querySelector('#key-forget').hidden = false; document.querySelector('#key-forget').click()`, `document.querySelector('#key-box').dispatchEvent(new Event('cancel', { cancelable: true })); document.querySelector('#key-box').close()`, `location.hash = ''`]) {
      await p.wait(700); await p.click('button', /API key/); await p.until(`document.querySelector('#key-box').open`); await enter(p, GOOD); await p.key('Enter'); await p.until('window.answer'); await p.eval(`${press}; window.answer(); window.answer = null`); await p.wait(500); assert.match(await link(p).catch(() => 'API key'), /^API key$/i, press); if (press.includes('hash')) { await p.eval(`document.querySelector('#see').click()`); await p.wait(300); assert.match(await link(p), /^API key$/i, press) }
    } await p.eval('window.hold = false')
  })
  await check('own video: the key is asked for when the signing is to be read, not before', async () => {
    const before = sent.length; await p.files('input[type=file]', [film]); await p.until(`/Draft the English/.test(document.body.innerText)`, 60); assert.equal(sent.length, before); await p.click('button', /^Draft the English/); await p.until(`document.querySelector('#key-box').open`)
    assert.match(await p.eval(`document.querySelector('#key-box').innerText`), /Write the English myself/, 'whoever has no key finds the other way right there'); await p.wait(700); await p.click('button', /^Write the English myself/); await p.until(`!document.querySelector('#key-box').open && document.querySelector('#text').checkVisibility()`); assert.equal(await p.eval('document.activeElement.id'), 'line', 'on the sentence that is to be written'); assert.equal(sent.length, before)
    await p.wait(700) /* a second press right after closing the window does not count */; await p.click('button', /^Draft the English for this part/); await p.until(`document.querySelector('#key-box').open`); assert.equal(await p.eval(`document.querySelector('#key-write').checkVisibility()`), false, 'only where that choice is made'); await enter(p, GOOD); await p.key('Enter'); await agree(p); await p.until(`document.querySelector('#text').value.trim() && ${idle}`, 60); assert.ok(sent.filter((s) => s.name === 'read').at(-1).key === GOOD)
  })
  await check('captions of one\'s own need no key, and each file says right under its button that it was saved, and where', async () => {
    const { p: c, sent: asked } = await site({ width: 390, height: 844 })
    try {
      await c.go(); await c.wait(900); await c.files('input[type=file]', [film]); await c.until(`/Write the English myself/.test(document.body.innerText)`, 60); await c.click('button', /^Write the English myself/); await c.wait(300)
      for (const n of [1, 2, 3, 4]) { await c.eval(`document.querySelector('#text').focus()`); await c.type(`This is sentence ${n}.`); await c.wait(700); await c.click('button', /^Approve/); await c.wait(300)
        if (n === 2) { const lit = () => c.eval(`[...document.querySelectorAll('#acts-box .solid')].filter((e) => e.checkVisibility() && !e.disabled).map((e) => e.innerText)`); await c.click('button', /^Sentence 1 .+/); await c.wait(700); assert.deepEqual(await lit(), ['Next: sentence 3'], 'an approved sentence leads on to the next one that is not'); await c.click('button', /^Next: sentence 3/); await c.wait(300); assert.match(await c.eval(`document.querySelector('#line-at').innerText`), /^Sentence 3 of 4/) } }
      await c.eval('scrollTo(0, 0)'); await c.wait(700); assert.deepEqual(await c.eval(`[...document.querySelectorAll('#acts-box .solid')].filter((e) => e.checkVisibility()).map((e) => e.innerText)`), ['Next: captions or a voice'], 'all approved: one bright button, and it leads to the choice'); await c.click('button', /^Next: captions or a voice/); await c.wait(900); assert.equal(await c.eval('document.activeElement.id'), 'finish')
      await c.wait(700); await c.click('button', /^Captions only/); await c.eval('scrollTo(0, 0)'); await c.wait(300); assert.deepEqual(await c.eval(`[...document.querySelectorAll('#acts-box .solid')].filter((e) => e.checkVisibility()).map((e) => e.innerText)`), ['Get the captions'])
      for (const [name, id, end] of [[/^Captions for YouTube/, 'get-srt', 'srt'], [/^Captions for web pages/, 'get-vtt', 'vtt']]) {
        await c.wait(700); await c.click('button', name); await c.wait(900)
        const at = await c.eval(`(() => { const a = document.querySelector('#${id}').getBoundingClientRect(), b = document.querySelector('#saved'), r = b.getBoundingClientRect(); return { seen: b.checkVisibility() && r.bottom <= innerHeight, gap: Math.round(r.top - a.bottom), text: b.innerText } })()`)
        assert.ok(at.seen, `${end}: in sight ${JSON.stringify(at)}`); assert.ok(at.gap >= 0 && at.gap < 24, `${end}: right under the button ${JSON.stringify(at)}`); assert.match(at.text, new RegExp(`\\.${end}$`))
      }
      assert.ok(asked.every((s) => !s.key && /^key GET$/.test(s.name)), JSON.stringify(asked))
    } finally { await c.close() }
  })
  await check('no errors in the page', async () => assert.deepEqual(p.logs.filter((l) => !/status of (401|402)/.test(l)), []))
} finally { await p.close() }

{
  const { p: w } = await site({ width: 1536, height: 730 })
  try {
    await w.go(`${w.site}#example`); await w.until(`/Gibel/.test(document.querySelector('#line').innerText)`); await w.click('button', /API key/); await w.until(`document.querySelector('#key-box').open`); await enter(w, GOOD); await w.key('Enter'); await w.until(`/in use/.test(document.querySelector('#key-link').innerText)`)
    const apart = async (when) => { for (const width of [1920, 1536, 1366, 1280, 1100, 1000, 820, 700, 600, 500, 430, 412, 390, 360, 320]) {
      await w.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }); await w.wait(150); if (pictures) await w.shot(`${pictures}/top-${when}-${width}.png`)
      const bad = await w.eval(`(() => { const all = [...document.querySelectorAll('.top a, .top button, .top p, #film')].filter((e) => e.checkVisibility()), box = (e) => { const r = document.createRange(); r.selectNodeContents(e.id === 'key' ? document.querySelector('#key-link') : e); return e.id === 'film' ? e.getBoundingClientRect() : r.getBoundingClientRect() }, out = []; all.forEach((a, i) => all.slice(i + 1).forEach((b) => { const p = box(a), q = box(b); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(a.innerText + ' × ' + b.innerText) })); const ways = [...document.querySelectorAll('.ways button:not(#key)')].filter((e) => e.checkVisibility()); if (innerWidth > 1200 && new Set(ways.map((e) => Math.round(e.getBoundingClientRect().top))).size > 1) out.push('two rows'); if (document.documentElement.scrollWidth > innerWidth) out.push('wider than the window'); return out })()`); assert.deepEqual(bad, [], `${when}, ${width} wide`)
    } await w.send('Emulation.setDeviceMetricsOverride', { width: 1536, height: 730, deviceScaleFactor: 1, mobile: false }) }
    await check('the link has its own place in the top row at every width, and pushes nothing aside', async () => { await apart('example'); await w.click('button', /^Try again/); await w.until(idle); await apart('touched'); await w.files('input[type=file]', [film]); await w.until(`document.querySelector('#leave').open || /Draft the English/.test(document.body.innerText)`, 60); if (await open(w, 'leave')) await w.click('button', /^Leave it/); await w.until(`/Draft the English/.test(document.body.innerText)`, 60); await apart('own') })
  } finally { await w.close() }
}
for (const [width, height] of [[390, 844], [320, 568]]) {
  const { p: m } = await site({ width, height, mobile: true, scale: 2 })
  try {
    await m.go(`${m.site}#example`); await m.until(`/Gibel/.test(document.querySelector('#line').innerText)`); await m.click('button', /API key/); await m.until(`document.querySelector('#key-box').open`); await m.wait(300); if (pictures) await m.shot(`${pictures}/key-${width}.png`)
    await check(`${width} wide: the window fits, and everything in it can be pressed with a thumb`, async () => {
      const at = await m.eval(`(() => { const d = document.querySelector('#key-box'), b = d.getBoundingClientRect(); return { wide: document.documentElement.scrollWidth <= innerWidth && d.scrollWidth <= d.clientWidth, inside: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, small: [...d.querySelectorAll('button,input')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).map((e) => e.id), font: parseFloat(getComputedStyle(d.querySelector('input')).fontSize) } })()`); assert.deepEqual(at, { wide: true, inside: true, small: [], font: at.font }); assert.ok(at.font >= 16, 'a smaller field makes a phone zoom in')
    })
  } finally { await m.close() }
}

// the published site lets a browser keep the page while the visitor is elsewhere; the local server does not, so here it is told to
{
  const html = await readFile(new URL('../../web/index.html', import.meta.url)), other = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<title>elsewhere</title>') }); await new Promise((r) => other.listen(0, '127.0.0.1', r))
  const { p: b, sent: calls } = await site({ extra: { '/': (q, r, headers) => { r.writeHead(200, { ...headers, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' }); r.end(html) } } })
  try {
    await check('leaving for another site forgets the key, also when Back brings the very same page', async () => {
      await b.go(b.site); await b.eval(`document.querySelector('#see').click()`); await b.until(`/Gibel/.test(document.querySelector('#line').innerText)`); await b.click('button', /API key/); await b.until(`document.querySelector('#key-box').open`); await enter(b, GOOD); await b.key('Enter'); await b.until(`/in use/.test(document.querySelector('#key-link').innerText)`); await b.eval(`window.mark = 'the same page'`)
      await b.send('Page.navigate', { url: `http://localhost:${other.address().port}/` }); await b.wait(1200); await b.eval('history.back()').catch(() => {}); await b.wait(2000); assert.equal(await b.eval('window.mark'), 'the same page', 'otherwise this proves nothing'); assert.match(await link(b), /^API key$/i); const before = calls.length; await b.click('button', /^Run this example live/); await b.until(`document.querySelector('#key-box').open`); assert.ok(calls.slice(before).every((s) => !s.key))
    })
  } finally { await b.close(); other.close(); other.closeAllConnections() }
}
// a site that has a key of its own never asks; whoever wants to use theirs still can
await check('a site with a key of its own does not ask', async () => {
  const f = await fakes(), q = await drive({ inject: f.inject, handlers: f.handlers })
  try { await q.go(`${q.site}#example`); await q.until(`/Gibel/.test(document.querySelector('#line').innerText)`); await q.click('button', /^Run this example live/); await q.until(`document.querySelector('#notice').open`); assert.equal(await open(q, 'key-box'), false); assert.match(await q.eval(`document.querySelector('#notice').innerText`), /To limit use, the site keeps your IP address/)
    await agree(q); await q.wait(300); await q.until(idle, 90); await q.wait(300); await q.click('button', /API key/); await q.until(`document.querySelector('#key-box').open`); await enter(q, GOOD); await q.key('Enter'); await q.until(`!document.querySelector('#key-box').open`); await q.click('button', /^Voice this sentence|^Try again/); await q.wait(400); assert.equal(await open(q, 'notice'), true, 'another key pays, and another rule about the address holds: that is asked again'); assert.match(await q.eval(`document.querySelector('#notice').innerText`), /your Sign-Speak key and uses its credit/) } finally { await q.close() }
})
console.log(`${checks.filter(Boolean).length}/${checks.length}`); process.exitCode = checks.every(Boolean) ? 0 : 1
