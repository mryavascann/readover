/** Drives the real page in a throwaway headless Chrome with real mouse and key events (DevTools protocol, no packages). Set CHROME. */
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises'
import { spawn, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDevServer } from '../../server/dev.js'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const KEYS = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35, Backspace: 8 }

/** `handlers`: fake answers for /api/*. Unless it says otherwise, the site has a key of its own. `url`: drive a deployed site instead of a local one. */
export async function drive({ width = 1440, height = 900, scale = 1, mobile = false, handlers = {}, inject, url, args = [] } = {}) {
  const server = url ? null : await createDevServer({ key: async () => Response.json({ shared: true }), ...handlers }); if (server) await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const site = url ?? `http://127.0.0.1:${server.address().port}/`, profile = await mkdtemp(join(tmpdir(), 'drive-'))
  const chrome = spawn(process.env.CHROME, ['--headless=new', '--disable-gpu', '--mute-audio', '--no-first-run', '--force-color-profile=srgb', '--remote-debugging-port=0', `--window-size=${width},${height}`, `--user-data-dir=${profile}`, ...args, 'about:blank'], { stdio: 'ignore' })
  let port; for (let i = 0; !port && i < 100; i++) { await wait(100); port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0] }
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
  let id = 0; const open = new Map(), on = new Map(), logs = [], requests = []
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const p = open.get(d.id); open.delete(d.id); d.error ? p.no(new Error(d.error.message)) : p.ok(d.result) } else on.get(d.method)?.(d.params) }
  const send = (method, params = {}) => new Promise((ok, no) => { open.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })) })
  on.set('Runtime.exceptionThrown', (p) => logs.push(`exception: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`)); on.set('Log.entryAdded', (p) => { if (p.entry.level === 'error') logs.push(`${p.entry.text} ${p.entry.url ?? ''}`) }); on.set('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') logs.push(p.args.map((a) => a.value ?? a.description).join(' ')) }); on.set('Network.requestWillBeSent', (p) => requests.push({ method: p.request.method, url: p.request.url }))
  for (const d of ['Page', 'Runtime', 'Log', 'Network', 'DOM', 'Accessibility']) await send(`${d}.enable`)
  if (inject) await send('Page.addScriptToEvaluateOnNewDocument', { source: inject })
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }); if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const page = {
    send, on, logs, requests, wait, site,
    /** With a part after #, a blank page comes first: the same address with another # would only move the page that is open, not load it. */
    async go(to = site) { on.set('Page.javascriptDialogOpening', () => send('Page.handleJavaScriptDialog', { accept: true })); for (const url of to.includes('#') ? ['about:blank', to] : [to]) { const loaded = new Promise((r) => on.set('Page.loadEventFired', r)); await send('Page.navigate', { url }); await loaded } on.delete('Page.javascriptDialogOpening') }, // says yes when the page asks before leaving unfinished work
    async eval(code) { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value },
    /** Waits until an expression is true in the page. */
    async until(code, seconds = 20) { const end = Date.now() + seconds * 1000; for (;;) { if (await page.eval(code)) return; if (Date.now() > end) throw new Error(`never true: ${code}`); await wait(60) } },
    /** Finds a visible control by its accessible name, the way a screen reader does. */
    async named(role, name, nth = 0) {
      const { nodes } = await send('Accessibility.getFullAXTree'), all = nodes.filter((n) => !n.ignored && n.role?.value === role && (name instanceof RegExp ? name.test(n.name?.value ?? '') : n.name?.value === name)); if (!all[nth]) throw new Error(`no ${role} named ${name}`)
      return { node: all[nth], backend: all[nth].backendDOMNodeId }
    },
    /** Where a control is, once it stands still: a press during a smooth scroll lands beside it. */
    async where(backendNodeId) {
      const look = async () => { const { model } = await send('DOM.getBoxModel', { backendNodeId }), q = model.border; return { x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2, width: q[2] - q[0], height: q[5] - q[1] } }
      let still = 0, was; for (let i = 0; i < 60 && still < 3; i++) { await send('DOM.scrollIntoViewIfNeeded', { backendNodeId }); const now = await look(); still = was && Math.abs(now.y - was.y) + Math.abs(now.x - was.x) < 0.5 ? still + 1 : 0; was = now; if (still < 3) await wait(35) }
      return was
    },
    async click(role, name, nth) { const { backend } = await page.named(role, name, nth), p = await page.where(backend); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return p },
    async key(key, times = 1, modifiers = 0) { for (let i = 0; i < times; i++) { const k = { key, code: key === ' ' ? 'Space' : key.length === 1 ? `Key${key.toUpperCase()}` : key, windowsVirtualKeyCode: KEYS[key] ?? key.toUpperCase().charCodeAt(0), modifiers, ...(key === 'Enter' ? { text: '\r' } : key === ' ' ? { text: ' ' } : key.length === 1 && !modifiers ? { text: key } : {}) }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k }) } },
    type: (text) => send('Input.insertText', { text }),
    /** What has the keyboard focus: role, name, and whether it is visible. */
    async focused() { const { nodes } = await send('Accessibility.getFullAXTree'), n = nodes.findLast((x) => x.properties?.some((p) => p.name === 'focused' && p.value.value === true) && x.role?.value !== 'RootWebArea'); return n ? { role: n.role.value, name: n.name?.value ?? '' } : null },
    /** Chooses files for a file input without a dialog. */
    async files(selector, files) { const { root } = await send('DOM.getDocument'), { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector }); await send('DOM.setFileInputFiles', { nodeId, files }) },
    async shot(path, full = false) { const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, ...(full && { clip: await page.eval(`({x:0,y:0,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,scale:1})`) }) }); await writeFile(path, Buffer.from(data, 'base64')); if (full) await page.wait(500) }, // a picture of the whole page resizes it for a moment, and a press then lands beside its button
    /** Records what the page shows as numbered JPEGs with times; returns stop(). */
    async record(folder, quality = 90) {
      await mkdir(folder, { recursive: true }); const frames = [], writes = []
      on.set('Page.screencastFrame', (p) => { const name = `${String(frames.length).padStart(5, '0')}.jpg`; frames.push({ name, t: p.metadata.timestamp }); writes.push(writeFile(join(folder, name), Buffer.from(p.data, 'base64'))); send('Page.screencastFrameAck', { sessionId: p.sessionId }) })
      await send('Page.startScreencast', { format: 'jpeg', quality, everyNthFrame: 1, maxWidth: width * scale, maxHeight: height * scale })
      return async () => { await send('Page.stopScreencast'); await Promise.all(writes); await writeFile(join(folder, 'frames.json'), JSON.stringify(frames)); return frames }
    },
    async close() {
      ws.close(); process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }) : chrome.kill()
      server?.close(); server?.closeAllConnections(); await wait(700); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
    },
  }
  return page
}
