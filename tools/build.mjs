// Builds everything into dist/:
//   viewer.js, viewer.css       the viewer (load both on any page that has PDF cards)
//   card-generator.html         the card generator, one file you open in a browser
// and prints the SRI hashes for pinning the viewer files with integrity="...".
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

const run = (cfg) => execFileSync('npx', ['vite', 'build', '-c', cfg], { stdio: 'inherit' })
fs.rmSync('dist', { recursive: true, force: true })
run('vite.config.js')
run('vite.generator.config.js')

const js = fs.readFileSync('build/generator/cardgen.js', 'utf8').split('</script').join('<\\/script')
const css = fs.readFileSync('build/generator/cardgen.css', 'utf8')
fs.writeFileSync(
  'dist/card-generator.html',
  `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PDF card generator</title>\n<style>${css}</style></head>\n<body><div id="root"></div>\n<script>${js}</script></body></html>\n`,
)

const sri = (f) => `sha384-${createHash('sha384').update(fs.readFileSync(f)).digest('base64')}`
for (const f of ['viewer.js', 'viewer.css', 'card-generator.html']) {
  const p = `dist/${f}`
  console.log(`${p.padEnd(26)} ${(fs.statSync(p).size / 1024).toFixed(0).padStart(5)} KB  ${f === 'card-generator.html' ? '' : sri(p)}`)
}
