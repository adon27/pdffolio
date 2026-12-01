import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'

// Only runs after `npm run pdfjs-assets` has made a self-hosting folder.
const dirs = fs.existsSync('pdfjs') ? fs.readdirSync('pdfjs') : []
const skip = dirs.length ? false : 'no pdfjs/ folder (run npm run pdfjs-assets to make one)'

test('the self-hosted pdf.js helper files are exactly the ones in the manifest, and nothing else', { skip }, () => {
  const dir = dirs[0]
  const manifest = JSON.parse(fs.readFileSync(`pdfjs/${dir}/MANIFEST.json`, 'utf8'))
  const seen = []
  for (const sub of ['cmaps', 'standard_fonts', 'wasm']) for (const f of fs.readdirSync(`pdfjs/${dir}/${sub}`)) seen.push(`${sub}/${f}`)
  assert.deepEqual(seen.sort(), Object.keys(manifest.files).sort())
  for (const [file, want] of Object.entries(manifest.files)) {
    const got = `sha256-${createHash('sha256').update(fs.readFileSync(`pdfjs/${dir}/${file}`)).digest('base64')}`
    assert.equal(got, want, file)
  }
  const engine = fs.readFileSync('src/engine/engine.js', 'utf8')
  assert.equal(/var V\s*=\s*"([0-9.]+)"/.exec(engine)[1], dir)
})
