/**
 * Records a built-in example by running the real page code against the real API once.
 *   CHROME=<path> node --env-file=<key file> tools/example.mjs <output folder> <script.json> [read,voice]
 * The script holds the film and the approved English: { "film": "web/example/pencil.mp4", "voice": "default-female", "approved": ["…"], "lines": [[0.3, 12.4], …] }; without `lines` the page finds the sentences itself. With `voice-only` the film is not looked at.
 */
import { writeFile, readFile, mkdir } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runPage } from '../test/e2e/browser.mjs'

const [folder, file, steps = 'read,voice'] = process.argv.slice(2); await mkdir(folder, { recursive: true })
const script = { voice: 'default-female', ...JSON.parse(await readFile(file, 'utf8')), steps: steps.split(',') }
const r = await runPage(fileURLToPath(new URL('./example.html', import.meta.url)), { seconds: 420, extra: {
  '/_script': (req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(script)) },
  '/_film': async (req, res) => { res.writeHead(200, { 'content-type': 'video/mp4' }); res.end(script.film ? await readFile(script.film) : '') },
  '/_part': async (req, res) => { const p = []; for await (const c of req) p.push(c); await writeFile(join(folder, basename(decodeURIComponent(req.url.split('?')[1]))), Buffer.concat(p)); res.end('{}') } } })
await writeFile(join(folder, 'run.json'), JSON.stringify({ when: new Date().toISOString(), script, ...r }, null, 1)); console.log(r.ok ? 'recorded' : r)
process.exit(r.ok ? 0 : 1)
