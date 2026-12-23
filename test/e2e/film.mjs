/** node test/e2e/film.mjs <clip.mp4> [voiced.mp4] */
import { fileURLToPath } from 'node:url'
import { runPage } from './browser.mjs'
const r = await runPage(fileURLToPath(new URL('./film.html', import.meta.url)), { clip: process.argv[2], save: process.argv[3] })
console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1)
