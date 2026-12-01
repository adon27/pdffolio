import test from 'node:test'
import assert from 'node:assert/strict'
import { clearFingerprint, fingerprint, isPdfBytes, matchFile, setFingerprint, addDocs, buildHtml, groupNames, move, nameFrom, normalizeYear, parseLines, renameGroup, setLabel, wrapHtml } from '../generator/src/lib.js'

const U = (n) => `https://example.com/files/Doc%20${n}__2026100510${String(n).padStart(4, '0')}.pdf`

test('the title is read from the file name', () => {
  assert.equal(nameFrom(U(1)), 'Doc 1')
  assert.equal(nameFrom('https://x.in/a/MBA%20Best%20Practice__20261005105740.pdf'), 'MBA Best Practice')
})

test('lines: https only, optional name after a bar, bad lines are reported and not lost', () => {
  const { items, bad } = parseLines(`${U(1)}\n\n  ${U(2)} | Second one \nhttp://x.in/a.pdf\njavascript:alert(1)\nnot a link`)
  assert.equal(items.length, 2)
  assert.equal(items[1].label, 'Second one')
  assert.equal(bad.length, 3)
})

test('many links in two years: nothing lost, nothing doubled, order kept', () => {
  let rows = []
  const a = parseLines([1, 2, 3, 4, 5, 6].map(U).join('\n')).items
  const b = parseLines([7, 8, 9, 10, 11].map(U).join('\n')).items
  let r = addDocs(rows, { group: 'AY 2025 - 2026', items: a, where: 'top' })
  assert.equal(r.added, 6)
  rows = r.rows
  r = addDocs(rows, { group: 'AY 2026 - 2027', items: b, where: 'top' })
  rows = r.rows
  assert.equal(rows.length, 11)
  assert.deepEqual(groupNames(rows), ['AY 2026 - 2027', 'AY 2025 - 2026'])
  assert.deepEqual(rows.filter((x) => x.group === 'AY 2025 - 2026').map((x) => x.label), ['Doc 1', 'Doc 2', 'Doc 3', 'Doc 4', 'Doc 5', 'Doc 6'])
  // pasting the same links again adds nothing
  r = addDocs(rows, { group: 'AY 2025 - 2026', items: a, where: 'top' })
  assert.equal(r.added, 0)
  assert.equal(r.skipped.length, 6)
  assert.equal(r.rows.length, 11)
  // the same file may be in two different years
  r = addDocs(rows, { group: 'AY 2024 - 2025', items: a.slice(0, 1), where: 'bottom' })
  assert.equal(r.added, 1)
})

test('adding at the bottom keeps the year together; moving and renaming work', () => {
  let rows = addDocs([], { group: 'AY 1', items: parseLines(`${U(1)}\n${U(2)}`).items, where: 'top' }).rows
  rows = addDocs(rows, { group: 'AY 2', items: parseLines(U(3)).items, where: 'bottom' }).rows
  rows = addDocs(rows, { group: 'AY 1', items: parseLines(U(4)).items, where: 'bottom' }).rows
  assert.deepEqual(rows.map((x) => x.label), ['Doc 1', 'Doc 2', 'Doc 4', 'Doc 3'])
  rows = move(rows, rows[2].id, -1)
  assert.deepEqual(rows.map((x) => x.label), ['Doc 1', 'Doc 4', 'Doc 2', 'Doc 3'])
  rows = renameGroup(rows, 'AY 1', 'AY 9')
  assert.equal(rows[0].group, 'AY 9')
  assert.match(rows[0].title, /AY 9/)
  rows = setLabel(rows, rows[0].id, 'Renamed')
  assert.equal(rows[0].title, 'Renamed (AY 9)')
})

test('the code for the CMS carries every document once, no script is injected through a name', () => {
  const rows = addDocs([], { group: 'AY "1" <b>', items: [{ pdf: U(1), label: '<script>x</script>' }], where: 'top' }).rows
  const html = wrapHtml(buildHtml(rows))
  assert.equal((html.match(/class="pdffolio-yl-row"/g) || []).length, 1)
  assert.ok(!html.includes('<script>x'))
  assert.ok(!html.includes('<b>'))
  assert.equal((html.match(/viewer\.js/g) || []).length, 1)
})

test('AY is always put before a year', () => {
  for (const v of ['2026 - 2027', '2026-2027', ' ay 2026 - 2027', 'AY2026-27', 'AY 2026 \u2013 2027', 'ay: 2026/2027', '2026 - 27']) assert.equal(normalizeYear(v), 'AY 2026 - 2027', v)
  assert.equal(normalizeYear('2026 - 2027'), 'AY 2026 - 2027')
  assert.equal(normalizeYear('2026'), 'AY 2026')
  assert.equal(normalizeYear('Archive'), 'Archive')
  const rows = addDocs([], { group: '2026-2027', items: parseLines(U(1)).items, where: 'top' }).rows
  assert.equal(rows[0].group, 'AY 2026 - 2027')
  assert.equal(rows[0].title, 'Doc 1 (AY 2026 - 2027)')
  // typing the year again in another form lands in the same year, not a new one
  assert.equal(addDocs(rows, { group: 'AY 2026 - 2027', items: parseLines(U(2)).items, where: 'bottom' }).rows.map((r) => r.group).join('|'), 'AY 2026 - 2027|AY 2026 - 2027')
})

test('fingerprints: known value, PDF check, matching by name inside one section, attribute written', async () => {
  const abc = new TextEncoder().encode('abc').buffer
  assert.equal(await fingerprint(abc), 'sha256-ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=')
  assert.equal(isPdfBytes(new TextEncoder().encode('%PDF-1.4 x').buffer), true)
  assert.equal(isPdfBytes(new TextEncoder().encode('<html>').buffer), false)
  let rows = addDocs([], { group: 'AY 1', items: parseLines(`${U(1)}\n${U(2)} | Second paper`).items, where: 'top' }).rows
  rows = addDocs(rows, { group: 'AY 2', items: parseLines(U(1)).items, where: 'bottom' }).rows
  const hit = matchFile(rows, 'doc 1.pdf', 'AY 1')
  assert.equal(hit.length, 1)
  assert.equal(matchFile(rows, 'Second_paper.PDF', 'AY 1').length, 1)
  assert.equal(matchFile(rows, 'nothing.pdf', 'AY 1').length, 0)
  rows = setFingerprint(rows, hit.map((h) => h.id), 'sha256-ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=')
  const html = buildHtml(rows)
  assert.equal((html.match(/data-pdffolio-sha256="sha256-ungWv48Bz\+pBQUDeXa4iI7ADYaOWF3qctBD\/YfIAFa0="/g) || []).length, 1)
  assert.equal((buildHtml(clearFingerprint(rows, hit[0].id)).match(/data-pdffolio-sha256/g) || []).length, 0)
})

test('years are always newest first, other names after them in the order added', () => {
  let rows = []
  for (const g of ['AY 2019 - 2020', 'AY 2021 - 2022', 'Archive', 'AY 2020 - 2021', 'AY 2026 - 2027', 'Other', 'AY 2021 - 2022']) {
    rows = addDocs(rows, { group: g, items: parseLines(U(rows.length + 1)).items, where: 'bottom' }).rows
  }
  assert.deepEqual(groupNames(rows), ['AY 2026 - 2027', 'AY 2021 - 2022', 'AY 2020 - 2021', 'AY 2019 - 2020', 'Archive', 'Other'])
  // and in the code for the CMS page, the first year (the one that opens first) is the newest
  const html = buildHtml(rows)
  assert.ok(html.indexOf('AY 2026 - 2027') < html.indexOf('AY 2021 - 2022') && html.indexOf('AY 2021 - 2022') < html.indexOf('AY 2019 - 2020') && html.indexOf('AY 2019 - 2020') < html.indexOf('>Archive<'))
})

test('the list look: tabs, rows with tag and date, the button text, and every field escaped', () => {
  const { items } = parseLines(`${U(1)} | Quality <b>Enhancement</b> | QIP | 16-19 June 2026\n${U(2)} | Plain row`)
  assert.equal(items[0].tag, 'QIP')
  assert.equal(items[0].date, '16-19 June 2026')
  assert.equal(items[1].tag, '')
  let rows = addDocs([], { group: '2026-27', items, where: 'bottom' }).rows
  rows = addDocs(rows, { group: '2025-26', items: parseLines(U(3)).items, where: 'bottom' }).rows
  const html = buildHtml(rows, { look: 'list', button: 'View report' })
  assert.match(html, /<div class="pdffolio-ls">/)
  assert.equal((html.match(/role="tab"/g) || []).length, 2)
  assert.match(html, /<span class="pdffolio-type">QIP<\/span>/)
  assert.match(html, /<p class="pdffolio-date">16-19 June 2026<\/p>/)
  assert.match(html, /<span aria-hidden="true" class="pdffolio-ico">/)   // a row without a tag shows a document icon, not an empty column
  assert.ok(!html.includes('<b>Enhancement'), 'markup in a name is escaped')
  assert.match(html, />View report<\/a>/)
  assert.match(buildHtml(rows, { look: 'list', button: 'Open file' }), />Open file<\/a>/)
  // the first tab is the selected one, the panel is tied to it
  assert.match(html, /aria-controls="pdffolio-p0" aria-selected="true"/)
  assert.match(html, /aria-labelledby="pdffolio-t0" class="pdffolio-panel"/)
})

test('the year buttons look is still available', () => {
  const rows = addDocs([], { group: '2026-27', items: parseLines(U(1)).items, where: 'bottom' }).rows
  const html = buildHtml(rows, { look: 'accordion' })
  assert.match(html, /data-pdffolio-group/)
  assert.ok(!/pdffolio-tabs/.test(html))
})

test('one year is a heading, not a lone tab; two or more years are tabs; a default tag fills rows without one', () => {
  const one = addDocs([], { group: '2025-26', items: parseLines(U(1)).items, where: 'bottom', defaultTag: 'Report' }).rows
  const h1 = buildHtml(one, { look: 'list' })
  assert.match(h1, /<h3 class="pdffolio-year">AY 2025 - 2026<\/h3>/)
  assert.ok(!/role="tab"/.test(h1))
  assert.match(h1, /<span class="pdffolio-type">Report<\/span>/)
  const two = addDocs(one, { group: '2026-27', items: parseLines(`${U(2)} | Own tag | FDP`).items, where: 'bottom', defaultTag: 'Report' }).rows
  const h2 = buildHtml(two, { look: 'list' })
  assert.equal((h2.match(/role="tab"/g) || []).length, 2)
  assert.ok(!/pdffolio-year/.test(h2))
  assert.match(h2, /<span class="pdffolio-type">FDP<\/span>/, 'a tag typed in the line wins over the default')
})

test('the cards look (default): white cards, a heading per year, tag and date under the title, no tabs, nothing hidden', () => {
  let rows = addDocs([], { group: '2025-26', items: parseLines(`${U(1)} | Old report | FDP | 2025`).items, where: 'bottom' }).rows
  rows = addDocs(rows, { group: '2026-27', items: parseLines(`${U(2)} | Newer <b>report</b> | QIP | 16-19 June 2026\n${U(3)} | No extras`).items, where: 'bottom' }).rows
  const html = buildHtml(rows)
  assert.equal((html.match(/class="pdffolio-yl-row"/g) || []).length, 3)
  assert.deepEqual([...html.matchAll(/<h3 class="pdffolio-year">([^<]*)<\/h3>/g)].map((m) => m[1]), ['AY 2026 - 2027', 'AY 2025 - 2026'], 'every year has a heading, newest first')
  assert.match(html, /<span class="pdffolio-yl-tag">QIP<\/span><span class="pdffolio-yl-date">16-19 June 2026<\/span>/)
  assert.ok(!/role="tab"|[ ]hidden[ >=]|data-pdffolio-group/.test(html), "nothing to click open")
  assert.ok(!html.includes('<b>report'), 'markup in a name is escaped')
  assert.equal((html.match(/<span class="pdffolio-yl-m">/g) || []).length, 2, 'a card with neither tag nor date has no empty line')
})

test('the pills look: year pills that open white cards, View more settings, scroll option, one year is a heading', () => {
  let rows = []
  for (let i = 1; i <= 8; i++) rows = addDocs(rows, { group: '2026-27', items: parseLines(`${U(i)} | Doc ${i} | QIP | May ${i}`).items, where: 'bottom' }).rows
  rows = addDocs(rows, { group: '2025-26', items: parseLines(`${U(9)} | Old doc`).items, where: 'bottom' }).rows
  const html = buildHtml(rows, { look: 'pills', more: 6, overflow: 'more' })
  assert.match(html, /<div class="pdffolio-ls pdffolio-pl" data-pdffolio-more="6" data-pdffolio-overflow="more">/)
  assert.deepEqual([...html.matchAll(/<button aria-controls="pdffolio-p(\d)" aria-expanded="(\w+)"/g)].map((m) => [m[1], m[2]]), [['0', 'true'], ['1', 'false']], 'first year open, newest first')
  assert.equal((html.match(/class="pdffolio-yl-row"/g) || []).length, 9, 'every card is in the code (the viewer hides the extra ones)')
  assert.match(html, /<div aria-labelledby="pdffolio-t0" class="pdffolio-pl-panel" id="pdffolio-p0" role="region">/)
  assert.ok(!/role="tablist"|role="tab"/.test(html), 'pills are disclosure buttons, not a tablist')
  // scroll: a focusable region with a scroll class
  const sc = buildHtml(rows, { look: 'pills', more: 6, overflow: 'scroll' })
  assert.match(sc, /data-pdffolio-overflow="scroll"/)
  assert.equal((sc.match(/class="pdffolio-pl-panel pdffolio-scroll"/g) || []).length, 2)
  assert.equal((sc.match(/tabindex="0"/g) || []).length, 2)
  // limits are clamped and 0 means show all
  assert.match(buildHtml(rows, { look: 'pills', more: 999 }), /data-pdffolio-more="50"/)
  assert.match(buildHtml(rows, { look: 'pills', more: -3 }), /data-pdffolio-more="0"/)
  assert.match(buildHtml(rows, { look: 'pills', more: 'x' }), /data-pdffolio-more="6"/)
  // one year: a heading and its cards, no pill to click
  const one = buildHtml(rows.filter((r) => r.group === 'AY 2026 - 2027'), { look: 'pills', more: 6 })
  assert.match(one, /<h3 class="pdffolio-year">AY 2026 - 2027<\/h3>/)
  assert.ok(!/class="pdffolio-tab"/.test(one))
  assert.ok(!/<b>/.test(buildHtml(addDocs([], { group: '2026-27', items: parseLines(`${U(1)} | A <b>b</b>`).items, where: 'bottom' }).rows, { look: 'pills' })))
})
