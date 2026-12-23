/**
 * Records the built-in example by running the real page code against the real API once.
 *   CHROME=<path> node --env-file=<key file> tools/example.mjs <output folder> [read,voice]
 */
import { writeFile, mkdir } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runPage } from '../test/e2e/browser.mjs'

const [folder, steps = 'read,voice'] = process.argv.slice(2); await mkdir(folder, { recursive: true })
const script = { voice: 'default-female', steps: steps.split(','), approved: [
  'Thus, the pencil was a good friend to many people when it came out.',
  'Sadly, as newer methods of writing have emerged, the pencil has been relegated to lesser status and uses.',
  'People now write messages on computer screens, never having to come close to a sharpener.',
  'One can only wonder what the keyboard will become when something newer comes along.'] }
const r = await runPage(fileURLToPath(new URL('./example.html', import.meta.url)), { seconds: 420, extra: {
  '/_script': (req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(script)) },
  '/_part': async (req, res) => { const p = []; for await (const c of req) p.push(c); await writeFile(join(folder, basename(decodeURIComponent(req.url.split('?')[1]))), Buffer.concat(p)); res.end('{}') } } })
await writeFile(join(folder, 'run.json'), JSON.stringify({ when: new Date().toISOString(), script, ...r }, null, 1)); console.log(r.ok ? 'recorded' : r)
process.exit(r.ok ? 0 : 1)
