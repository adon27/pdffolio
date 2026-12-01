// Builds the viewer into dist/ (viewer.js and viewer.css) and prints the SRI hashes for integrity="...".
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

fs.rmSync('dist', { recursive: true, force: true })
execFileSync('npx', ['vite', 'build'], { stdio: 'inherit' })

const sri = (f) => `sha384-${createHash('sha384').update(fs.readFileSync(f)).digest('base64')}`
for (const f of ['dist/viewer.js', 'dist/viewer.css']) {
  console.log(`${f.padEnd(18)} ${(fs.statSync(f).size / 1024).toFixed(0).padStart(4)} KB  ${sri(f)}`)
}
