import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const bridge = fs.readFileSync('src/bridge.js', 'utf8')
const viewer = fs.readFileSync('src/main.js', 'utf8')

test('the bridge loads the viewer from a set folder or its own script folder, and falls back to opening the file', () => {
  assert.match(bridge, /export function setViewerBase/)
  assert.match(bridge, /document\.currentScript/)
  assert.match(bridge, /\/viewer\.js/)
  assert.match(bridge, /\/viewer\.css/)
  assert.match(bridge, /window\.open\(d\.pdf, '_blank', 'noopener,noreferrer'\)/)
  assert.doesNotMatch(bridge, /innerHTML|eval\(|new Function|https:\/\//)
})

test('the viewer offers one open call with a version number and open and close events', () => {
  assert.match(viewer, /window\.__pdffolio = \{ api: 1, open, close/)
  assert.match(viewer, /pdffolio:open/)
  assert.match(viewer, /pdffolio:close/)
  assert.match(viewer, /data-pdf-alt/)
})

test('pdf.js helper files come from the page setting or the pinned npm package, never a fixed private host', () => {
  const engine = fs.readFileSync('src/engine/engine.js', 'utf8')
  assert.match(engine, /var OWN\s*=\s*window\.__pdffolioAssets \|\| \("https:\/\/cdn\.jsdelivr\.net\/npm\/pdfjs-dist@" \+ V \+ "\/"\);/)
  assert.match(viewer, /data-pdfjs-assets/)
  assert.match(viewer, /data-flip-sound/)
})
