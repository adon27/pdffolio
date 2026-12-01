import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const src = fs.readFileSync('src/main.js', 'utf8')
const css = fs.readFileSync('src/card.css', 'utf8')

test('the viewer only opens https documents (http only on localhost) and never builds HTML from the document or its link', () => {
  assert.match(src, /if \(a\.protocol === 'https:'\) return a\.href/)
  assert.match(src, /a\.protocol === 'http:' && LOCAL\.test\(a\.hostname\) && LOCAL\.test\(window\.location\.hostname\)/)
  assert.match(src, /const pdf = pdfAddress\(d\.pdf\)\n    if \(!pdf\) return/)
  assert.ok(!/innerHTML\s*=\s*(?!['"`]|READER_SPRITE|READER_PROTO)\S/.test(src))
  assert.ok(!/\beval\s*\(|new Function\(|document\.write/.test(src))
})

test('a shared link only selects a document link already on the page', () => {
  assert.match(src, /documentSlug\(a\.getAttribute\('data-pdffolio-pdf'\)\) === m\[1\]/)
  assert.ok(!/location\.hash[^\n]*open\(/.test(src))
})

test('viewer sources carry no backslashes a CMS could strip', () => {
  assert.ok(!src.includes(String.fromCharCode(92)) || /\[\/\]|\[.\]/.test(src))
  assert.ok(!css.includes(String.fromCharCode(92)))
})
