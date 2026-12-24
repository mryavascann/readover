/** node test/e2e/film.mjs [clip.mp4] [voiced.mp4]   Without a clip: the example film. */
import { fileURLToPath } from 'node:url'
import { runPage } from './browser.mjs'
const r = await runPage(fileURLToPath(new URL('./film.html', import.meta.url)), { clip: process.argv[2] ?? fileURLToPath(new URL('../../web/example/pencil.mp4', import.meta.url)), save: process.argv[3] })
console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1)
