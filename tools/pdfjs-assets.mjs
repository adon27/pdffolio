// Copies pdf.js's helper files (character maps, standard fonts, wasm decoders) into pdfjs/<version>/ so you can host
// them yourself instead of loading them from jsDelivr. Upload that folder and point the viewer at it with
// data-pdfjs-assets="https://your-host/pdfjs/<version>/" on the viewer's script tag.
//   node tools/pdfjs-assets.mjs
// The package is checked two ways before anything is written: its hash must equal the one the npm registry reports, and
// the main pdf.js files inside it must equal the SRI hashes pinned in the viewer engine (so it is exactly the build the viewer expects).
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const engine = fs.readFileSync('src/engine/engine.js', 'utf8')
const V = /var V\s*=\s*"([0-9.]+)"/.exec(engine)[1]
const pin = (name) => new RegExp(`var ${name}\\s*=\\s*"sha512-([^"]+)"`).exec(engine)[1]
const sha = (algo, buf) => createHash(algo).update(buf).digest('base64')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfjs-'))
const registry = execFileSync('npm', ['view', `pdfjs-dist@${V}`, 'dist.integrity'], { encoding: 'utf8' }).trim()
const tgz = execFileSync('npm', ['pack', `pdfjs-dist@${V}`, '--silent'], { cwd: tmp, encoding: 'utf8' }).trim().split('\n').pop()
const tarball = fs.readFileSync(path.join(tmp, tgz))
if (`sha512-${sha('sha512', tarball)}` !== registry) throw new Error('the downloaded package does not match the hash the npm registry reports')
execFileSync('tar', ['xzf', tgz], { cwd: tmp })
const pkg = path.join(tmp, 'package')
for (const [file, name] of [['legacy/build/pdf.mjs', 'PDFJS_SRI'], ['legacy/build/pdf.worker.mjs', 'PDFJS_WORKER_SRI']]) {
  if (sha('sha512', fs.readFileSync(path.join(pkg, file))) !== pin(name)) throw new Error(`${file} in the package is not the build pinned in the engine (${name})`)
}

const out = path.join('pdfjs', V)
fs.rmSync(out, { recursive: true, force: true })
const manifest = {}
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
  fs.mkdirSync(path.join(out, dir), { recursive: true })
  for (const f of fs.readdirSync(path.join(pkg, dir))) {
    const buf = fs.readFileSync(path.join(pkg, dir, f))
    fs.writeFileSync(path.join(out, dir, f), buf)
    manifest[`${dir}/${f}`] = `sha256-${sha('sha256', buf)}`
  }
}
fs.writeFileSync(path.join(out, 'MANIFEST.json'), JSON.stringify({ version: V, package: registry, files: manifest }, null, 2) + '\n')
fs.rmSync(tmp, { recursive: true, force: true })
console.log(`pdfjs/${V}: ${Object.keys(manifest).length} files`)
