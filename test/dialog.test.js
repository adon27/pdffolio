import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

// The reader dialog: where the Close button sits and how it looks.
const APPS = {
  pdffolio: 'src/engine/reader-dialog.css',
}

for (const [app, file] of Object.entries(APPS)) {
  const css = fs.readFileSync(file, 'utf8')
  test(`${app}: Close is a round 44 px navy X inside the card's top-right corner, not tied to the dialog's scrolling`, () => {
    const rule = new RegExp(`\\.${app}-vb-x\\{[^}]*\\}`).exec(css)[0]
    assert.match(rule, /position:fixed/)
    assert.match(rule, /background:var\(--pdffolio-ink,#083A6A\);border:2px solid #fff/, 'white ring on navy, readable on the card and on the dark backdrop')
    assert.match(rule, /color:#fff/)
    assert.ok(css.includes(`.${app}-vb-x{width:44px;height:44px;min-height:44px;padding:0;gap:0;justify-content:center;border-radius:50%}`), 'round 44 px target')
    assert.ok(css.includes(`.${app}-vb-x:hover{background:var(--pdffolio-accent,#C27700)`), 'hover state')
    assert.ok(css.includes(`.${app}-vb-x:focus-visible{outline:3px solid`), 'visible keyboard focus')
    // the position follows the card's right edge, so it does not float away from it on wide screens
    assert.match(css, new RegExp(`\\.${app}-vb-x\\{top:calc\\(clamp\\(\\.3rem,1\\.2vw,\\.9rem\\) \\+ \\.6rem\\);right:calc\\(.*1760px`))
  })
  test(`${app}: the dialog fits the screen, so the document gets the height that is left and Close never scrolls away`, () => {
    assert.ok(css.includes(`.${app}-vb::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px)}`), 'the blur sits on a pseudo-element (a backdrop-filter on the dialog makes fixed children scroll with it)')
    assert.match(css, new RegExp(`\\.${app}-vb\\{align-items:stretch;[^}]*backdrop-filter:none`))
    assert.match(css, /\{height:0;flex:1 1 0;min-height:12rem\}/)
  })
}

test('the markup gives Close a name for screen readers and a tooltip', () => {
  for (const f of ['src/main.js']) {
    const s = fs.readFileSync(f, 'utf8')
    assert.ok(s.includes('aria-label="Close the document viewer" title="Close"'), f)
  }
})

test('a reader opened on a chosen page puts that page back if the layout moved it (the shared engine)', () => {
  for (const f of ['src/engine/engine.js']) {
    const s = fs.readFileSync(f, 'utf8')
    assert.match(s, /var moved = false, wanted = open;/, f)
    assert.match(s, /\[350, 900, 1800\]\.forEach/, f)
  }
})
