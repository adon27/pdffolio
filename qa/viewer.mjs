// Opens the standalone viewer on a test page with a generated PDF and checks the main features.
//   npm run build && npm run qa:viewer
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import { makePdf } from './pdf.mjs'
import { addDocs, buildHtml, parseLines } from '../generator/src/lib.js'

const PDF = makePdf(3)
const SHA = `sha256-${createHash('sha256').update(PDF).digest('base64')}`
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x').pathname
  const send = (b, t) => { res.writeHead(200, { 'content-type': t, 'access-control-allow-origin': '*' }); res.end(b) }
  if (u === '/test.pdf') return send(PDF, 'application/pdf')
  if (u === '/list.html') {
    const port = server.address().port
    let rows = addDocs([], { group: '2025-26', items: parseLines('https://pdf.test/test.pdf | Old report | FDP | 2025').items, where: 'bottom' }).rows
    rows = addDocs(rows, { group: '2026-27', items: parseLines('https://pdf.test/a.pdf | Quality Enhancement and Institutional Excellence | QIP | 16-19 June 2026\nhttps://pdf.test/b.pdf | No tag here').items, where: 'bottom' }).rows
    return send(`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Heebo,sans-serif} h1,h2,h3{font-family:"Cormorant Garamond",serif;text-transform:uppercase;letter-spacing:3px;color:#000;font-variant:small-caps} button{text-transform:uppercase;letter-spacing:2px} a{color:red;text-decoration:underline}</style></head><body><link href="http://127.0.0.1:${port}/dist/viewer.css" rel="stylesheet" />${buildHtml(rows, { look: 'list' })}<script src="http://127.0.0.1:${port}/dist/viewer.js" defer></script></body></html>`, 'text/html')
  }
  if (u === '/cards.html') {
    const port = server.address().port
    let rows = addDocs([], { group: '2025-26', items: parseLines('https://pdf.test/test.pdf | Old report | FDP | 2025').items, where: 'bottom' }).rows
    rows = addDocs(rows, { group: '2026-27', items: parseLines('https://pdf.test/a.pdf | Quality Enhancement | QIP | 16-19 June 2026\nhttps://pdf.test/b.pdf | No extras here').items, where: 'bottom' }).rows
    return send(`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Heebo,sans-serif} h1,h2,h3{font-family:"Cormorant Garamond",serif;text-transform:uppercase;letter-spacing:3px;color:#000;font-variant:small-caps} a{color:red;text-decoration:underline}</style></head><body><link href="http://127.0.0.1:${port}/dist/viewer.css" rel="stylesheet" />${buildHtml(rows)}<script src="http://127.0.0.1:${port}/dist/viewer.js" defer></script></body></html>`, 'text/html')
  }
  if (u === '/pills.html') {
    const port = server.address().port
    let rows = []
    for (let i = 1; i <= 8; i++) rows = addDocs(rows, { group: '2026-27', items: parseLines(`https://pdf.test/${i === 3 ? 'test' : 'd' + i}.pdf | Doc ${i} | QIP | May ${i}`).items, where: 'bottom' }).rows
    rows = addDocs(rows, { group: '2025-26', items: parseLines('https://pdf.test/old.pdf | Old doc').items, where: 'bottom' }).rows
    const q = new URL(req.url, 'http://x').searchParams
    return send(`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Heebo,sans-serif} h1,h2,h3{font-family:"Cormorant Garamond",serif;text-transform:uppercase;letter-spacing:3px;color:#000;font-variant:small-caps} button{text-transform:uppercase;letter-spacing:2px} a{color:red;text-decoration:underline}</style></head><body><link href="http://127.0.0.1:${port}/dist/viewer.css" rel="stylesheet" />${buildHtml(rows, { look: 'pills', more: Number(q.get('more') ?? 6), overflow: q.get('overflow') || 'more' })}<script src="http://127.0.0.1:${port}/dist/viewer.js" defer></script></body></html>`, 'text/html')
  }
  if (u === '/checked.html') {
    const port = server.address().port
    const card = (n, sha) => `<a class="pdffolio-yl-row" data-pdffolio-kick="Reports" data-pdffolio-pdf="https://pdf.test/test.pdf" data-pdffolio-title="${n}"${sha === null ? '' : ` data-pdffolio-sha256="${sha}"`} href="https://pdf.test/test.pdf"><span class="pdffolio-yl-t"><span class="pdffolio-yl-y">${n}</span></span></a>`
    return send(`<!doctype html><html><head><meta charset="utf-8"></head><body><link href="http://127.0.0.1:${port}/dist/viewer.css" rel="stylesheet" /><div class="pdffolio-yl">${card('right', SHA)}${card('wrong', 'sha256-' + 'A'.repeat(43) + '=')}${card('malformed', 'nonsense')}${card('empty', '')}${card('none', null)}</div><script src="http://127.0.0.1:${port}/dist/viewer.js" defer></script></body></html>`, 'text/html')
  }
  if (u === '/grouped.html') {
    const port = server.address().port
    const row = (n) => `<a class="pdffolio-yl-row" data-pdffolio-kick="Reports" data-pdffolio-pdf="https://pdf.test/${n}.pdf" data-pdffolio-title="Doc ${n}" href="https://pdf.test/${n}.pdf"><span class="pdffolio-yl-t"><span class="pdffolio-yl-y">Doc ${n}</span></span></a>`
    const grp = (t, k, rows) => `<section class="pdffolio-grp" data-pdffolio-group><h3 class="pdffolio-grp-h"><button aria-expanded="true" class="pdffolio-grp-b" type="button"><span class="pdffolio-grp-t">${t}</span><span class="pdffolio-grp-n">1 document</span></button></h3><div class="pdffolio-grp-p" id="pdffolio-g-${k}"><div class="pdffolio-yl">${rows.map(row).join('')}</div></div></section>`
    return send(`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Heebo,sans-serif} h1,h2,h3{font-family:"Cormorant Garamond",serif;text-transform:uppercase;letter-spacing:3px;color:#000;font-variant:small-caps}</style></head><body><link href="http://127.0.0.1:${port}/dist/viewer.css" rel="stylesheet" /><div class="pdffolio-grps">${grp('AY 2026 - 2027', 1, ['a'])}${grp('AY 2025 - 2026', 2, ['test'])}</div><script src="http://127.0.0.1:${port}/dist/viewer.js" defer></script></body></html>`, 'text/html')
  }
  if (u === '/flip.html') {
    const port = server.address().port
    return send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><h1>Host page</h1>
<link href="http://127.0.0.1:${port}/dist/viewer.css" rel="stylesheet" />
<div class="pdffolio-yl"><a class="pdffolio-yl-row" data-pdffolio-kick="Reports" data-pdffolio-pdf="https://pdf.test/seven.pdf" data-pdffolio-title="Seven pages" href="https://pdf.test/seven.pdf"><span class="pdffolio-yl-t"><span class="pdffolio-yl-y">Open</span></span></a></div>
<script src="http://127.0.0.1:${port}/dist/viewer.js" defer></script></body></html>`, 'text/html')
  }
  if (u === '/page.html') {
    const port = server.address().port
    return send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><h1>Host page</h1>
<link href="http://127.0.0.1:${port}/dist/viewer.css" rel="stylesheet" />
<div class="pdffolio-yl"><a class="pdffolio-yl-row" data-pdffolio-kick="Reports" data-pdffolio-pdf="https://pdf.test/test.pdf" data-pdffolio-title="Test document" href="https://pdf.test/test.pdf"><span class="pdffolio-yl-t"><span class="pdffolio-yl-y">2025 - 2026</span></span></a></div>
<script src="http://127.0.0.1:${port}/dist/viewer.js" defer></script></body></html>`, 'text/html')
  }
  if (u.startsWith('/dist/')) {
    const root = path.resolve('dist')
    const f = path.resolve(root, u.slice(6))
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { res.writeHead(404); return res.end() }
    return send(fs.readFileSync(f), f.endsWith('.css') ? 'text/css' : 'text/javascript')
  }
  res.writeHead(404); res.end()
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const browser = await chromium.launch({ headless: true })
let failed = 0
const check = (ok, name, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + info}`); if (!ok) failed++ }
for (const [label, hash] of [['click', ''], ['shared link', '#read=test&page=2']]) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => process.env.DBG && console.log('console:', m.text().slice(0, 200)))
  page.on('requestfailed', (r) => process.env.DBG && console.log('reqfail', r.url()))
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(`http://127.0.0.1:${port}/page.html${hash}`)
  if (!hash) await page.click('.pdffolio-yl-row')
  await page.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(1500)
  const s = await page.evaluate(() => ({
    open: !document.getElementById('pdffolio-vb').hidden,
    canvases: document.querySelectorAll('.cvb-doc canvas').length,
    total: document.getElementById('cvb-tot')?.textContent,
    num: document.getElementById('cvb-num')?.value,
    title: document.getElementById('cvb-title')?.textContent,
    text: document.querySelector('.cvb-tl')?.textContent.includes('Hello 2026'),
  }))
  check(s.open && s.canvases > 0 && s.total === '3', `${label}: viewer opens and renders the PDF`, JSON.stringify(s))
  check(s.title === 'Test document', `${label}: title shown`, s.title)
  check(!!s.text, `${label}: selectable text layer`)
  if (hash) check(s.num === '2', `${label}: opens on the shared page`, s.num)
  else {
    check(await page.locator('.cvb-ln a[href^="https://example.com"]').count() > 0, 'external link in the PDF')
    await page.click('[data-act="toc"], #cvb-toc, .cvb-toc-btn').catch(() => {})
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check(await page.evaluate(() => document.getElementById('pdffolio-vb').hidden), 'Escape closes the viewer')
    check(await page.evaluate(() => !document.querySelector('.cvb-page')), 'viewer content removed on close')
  }
  check(errors.filter((e) => !/net::ERR|Failed to load resource/.test(e)).length === 0, `${label}: no script errors`, errors.join(' | '))
  await ctx.close()
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const page = await ctx.newPage()
  await page.goto(`http://127.0.0.1:${port}/grouped.html`)
  await page.waitForTimeout(500)
  const st = () => page.evaluate(() => [...document.querySelectorAll('.pdffolio-grp')].map((g) => [g.querySelector('.pdffolio-grp-b').getAttribute('aria-expanded'), g.querySelector('.pdffolio-grp-p').hidden]))
  check(JSON.stringify(await st()) === '[["true",false],["false",true]]', 'groups: first open, others closed', JSON.stringify(await st()))
  const look = await page.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)); return { t: c('.pdffolio-grp-t').fontFamily, n: c('.pdffolio-grp-n').fontFamily, tt: c('.pdffolio-grp-t').textTransform, ls: c('.pdffolio-grp-t').letterSpacing, fv: c('.pdffolio-grp-t').fontVariant, row: c('.pdffolio-yl-y').fontFamily } })
  check(/Heebo/.test(look.t) && /Heebo/.test(look.n) && look.tt === 'none' && look.ls === 'normal' && look.fv === 'normal', 'groups: the host page heading style (serif, capitals, spacing) does not leak into the year bar', JSON.stringify(look))
  await page.click('.pdffolio-grp:nth-child(2) .pdffolio-grp-b')
  check(JSON.stringify(await st()) === '[["true",false],["true",false]]', 'groups: a click opens the year', JSON.stringify(await st()))
  await page.click('.pdffolio-grp:nth-child(1) .pdffolio-grp-b')
  check((await st())[0][1] === true, 'groups: a click closes it again')
  await page.click('.pdffolio-grp:nth-child(2) .pdffolio-yl-row')
  await page.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  check(await page.evaluate(() => !document.getElementById('pdffolio-vb').hidden && document.getElementById('cvb-title').textContent === 'Doc test'), 'groups: a document inside a year opens in the viewer')
  await ctx.close()
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  await ctx2.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const p2 = await ctx2.newPage()
  await p2.goto(`http://127.0.0.1:${port}/grouped.html#read=test&page=2`)
  await p2.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  await p2.waitForTimeout(800)
  check(await p2.evaluate(() => document.getElementById('cvb-num')?.value === '2' && !document.querySelectorAll('.pdffolio-grp-p')[1].hidden), 'groups: a shared link opens the year and the page')
  await ctx2.close()
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const page = await ctx.newPage()
  await page.goto(`http://127.0.0.1:${port}/checked.html`)
  const state = () => page.evaluate(() => ({
    canvases: document.querySelectorAll('.cvb-doc canvas').length,
    refused: !!document.querySelector('.cvb-refused'),
    msg: document.getElementById('cvb-fb-msg')?.textContent || '',
    frameSrc: document.getElementById('cvb-frame')?.getAttribute('src') || '',
    links: [...document.querySelectorAll('#pdffolio-vb a[href]')].map((a) => a.getAttribute('href')).filter(Boolean),
    refusedVisible: !!document.querySelector('.cvb-refused .cvb-fallback') && getComputedStyle(document.querySelector('.cvb-refused .cvb-fallback')).display !== 'none',
    frameVisible: !!document.querySelector('.cvb-refused .cvb-frame') && getComputedStyle(document.querySelector('.cvb-refused .cvb-frame')).display !== 'none',
  }))
  const openCard = async (n) => { await page.click(`.pdffolio-yl-row:has-text("${n}")`); await page.waitForTimeout(2500) }
  const closeIt = async () => { await page.click('#pdffolio-vb-x'); await page.waitForTimeout(300) }
  await openCard('right')
  let st = await state()
  check(st.canvases === 3 && !st.refused, 'fingerprint: a matching file opens', JSON.stringify(st))
  await closeIt()
  for (const bad of ['wrong', 'malformed', 'empty']) {
    await openCard(bad)
    st = await state()
    check(st.canvases === 0 && st.refused && /could not be verified/.test(st.msg), `fingerprint: ${bad} fingerprint refuses the document`, JSON.stringify(st))
    check(st.frameSrc === '' && st.links.length === 0 && st.refusedVisible && !st.frameVisible, `fingerprint: ${bad}: nothing embedded, no link to the file left`, JSON.stringify(st))
    await closeIt()
  }
  await openCard('none')
  st = await state()
  check(st.canvases === 3 && !st.refused, 'fingerprint: a card without one opens as before', JSON.stringify(st))
  await ctx.close()
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const page = await ctx.newPage()
  await page.goto(`http://127.0.0.1:${port}/list.html`)
  await page.waitForTimeout(500)
  const tabs = () => page.evaluate(() => [...document.querySelectorAll('.pdffolio-tab')].map((t) => [t.textContent, t.getAttribute('aria-selected'), document.getElementById(t.getAttribute('aria-controls')).hidden]))
  check(JSON.stringify(await tabs()) === '[["AY 2026 - 2027","true",false],["AY 2025 - 2026","false",true]]', 'list: newest year first, only it shown', JSON.stringify(await tabs()))
  const look = await page.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)); const r = document.querySelector('li.pdffolio-row'); return { tab: c('.pdffolio-tab[aria-selected=true]').backgroundColor, tabFont: c('.pdffolio-tab').fontFamily, tabTT: c('.pdffolio-tab').textTransform, title: c('.pdffolio-title').fontFamily, titleTT: c('.pdffolio-title').textTransform, titleSize: c('.pdffolio-title').fontSize, tag: c('.pdffolio-type').backgroundColor, date: c('.pdffolio-date').color, dateTT: c('.pdffolio-date').textTransform, btn: c('a.pdffolio-btn').backgroundColor, btnColor: c('a.pdffolio-btn').color, btnDeco: c('a.pdffolio-btn').textDecorationLine, cols: getComputedStyle(r).gridTemplateColumns.split(' ').length } })
  check(look.tab === 'rgb(12, 77, 139)' && /Heebo|DM Sans/.test(look.tabFont) && look.tabTT === 'none', 'list: year pills look as designed, host button style does not leak', JSON.stringify(look))
  check(/Cormorant/.test(look.title) && look.titleTT === 'none' && look.titleSize === '20px' && look.dateTT === 'uppercase' && look.date === 'rgb(138, 86, 0)', 'list: title serif, date gold capitals, host heading style does not leak', JSON.stringify(look))
  check(look.btn === 'rgb(12, 77, 139)' && look.btnColor === 'rgb(255, 255, 255)' && look.btnDeco === 'none' && look.cols === 3, 'list: button navy with white text and no underline despite host link style; three columns', JSON.stringify(look))
  check((await page.locator('li.pdffolio-row .pdffolio-ico').count()) === 1 && (await page.locator('li.pdffolio-row .pdffolio-type').count()) === 2, 'list: a row without a tag shows a document icon in the first column')
  await page.click('.pdffolio-tab:nth-child(2)')
  check(JSON.stringify(await tabs()) === '[["AY 2026 - 2027","false",true],["AY 2025 - 2026","true",false]]', 'list: clicking a year shows its documents')
  await page.focus('.pdffolio-tab[aria-selected=true]')
  await page.keyboard.press('ArrowLeft')
  check((await tabs())[0][1] === 'true' && (await page.evaluate(() => document.activeElement.textContent)) === 'AY 2026 - 2027', 'list: arrow keys move between years')
  await page.keyboard.press('End')
  await page.click('.pdffolio-panel:not([hidden]) a.pdffolio-btn')
  await page.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  check(await page.evaluate(() => !document.getElementById('pdffolio-vb').hidden && document.getElementById('cvb-title').textContent.startsWith('Old report')), 'list: the button opens the document in the viewer')
  await ctx.close()
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 800 } })
  await ctx3.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const ph = await ctx3.newPage()
  await ph.goto(`http://127.0.0.1:${port}/list.html#read=test&page=2`)
  await ph.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  await ph.waitForTimeout(800)
  check(await ph.evaluate(() => document.getElementById('cvb-num')?.value === '2' && document.querySelector('.pdffolio-tab[aria-selected=true]').textContent === 'AY 2025 - 2026'), 'list: a shared link selects the year and opens the page (phone)')
  await ph.click('#pdffolio-vb-x')
  const phone = await ph.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, cols: getComputedStyle(document.querySelector('.pdffolio-panel:not([hidden]) li.pdffolio-row')).gridTemplateColumns, sel: document.querySelector('.pdffolio-tab[aria-selected=true]').textContent }))
  check(phone.sw <= phone.iw && phone.cols.split(' ').length === 1, 'list: on a phone the rows stack and nothing overflows', JSON.stringify(phone))
  await ctx3.close()
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const page = await ctx.newPage()
  await page.goto(`http://127.0.0.1:${port}/cards.html`)
  await page.waitForTimeout(500)
  const k = await page.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)); const heads = [...document.querySelectorAll('h3.pdffolio-year')]; return { heads: heads.map((h) => h.textContent), shown: [...document.querySelectorAll('.pdffolio-yl-row')].every((e) => e.getClientRects().length > 0), cards: document.querySelectorAll('.pdffolio-yl-row').length, yearFont: c('h3.pdffolio-year').fontFamily, yearTT: c('h3.pdffolio-year').textTransform, bg: c('.pdffolio-yl-row').backgroundColor, deco: c('.pdffolio-yl-row').textDecorationLine, tag: c('.pdffolio-yl-tag').backgroundColor, date: c('.pdffolio-yl-date').color, noMetaLine: document.querySelectorAll('.pdffolio-yl-row .pdffolio-yl-m').length } })
  check(JSON.stringify(k.heads) === '["AY 2026 - 2027","AY 2025 - 2026"]' && k.shown && k.cards === 3, 'cards: every year is shown, newest first, all cards visible without a click', JSON.stringify(k))
  check(/Cormorant/.test(k.yearFont) && k.yearTT === 'none' && k.bg === 'rgb(255, 255, 255)' && k.deco === 'none' && k.date === 'rgb(138, 86, 0)' && k.noMetaLine === 2, 'cards: white cards, host heading and link styles do not leak, tag and date shown only when given', JSON.stringify(k))
  await page.click('.pdffolio-yl-row:has-text("Old report")')
  await page.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  check(await page.evaluate(() => !document.getElementById('pdffolio-vb').hidden && document.getElementById('cvb-title').textContent.startsWith('Old report')), 'cards: a card opens the document in the viewer')
  await ctx.close()
}
for (const [label, w, h] of [['desktop 1366x768', 1366, 768], ['tablet 768x1024', 768, 1024], ['phone 390x844', 390, 844], ['small phone 360x640', 360, 640]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800 })
  await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const page = await ctx.newPage()
  await page.goto(`http://127.0.0.1:${port}/cards.html`)
  await page.click('.pdffolio-yl-row:has-text("Old report")')
  await page.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(600)
  const r = await page.evaluate(() => {
    const o = document.getElementById('pdffolio-vb'); const x = document.getElementById('pdffolio-vb-x'); const cs = getComputedStyle(x); const c = x.getBoundingClientRect(); const card = document.getElementById('pdffolio-vb-card').getBoundingClientRect(); const st = document.getElementById('cvb-stage').getBoundingClientRect()
    o.scrollTop = o.scrollHeight
    const after = x.getBoundingClientRect()
    return { overflow: o.scrollHeight - o.clientHeight, close: { w: Math.round(c.width), h: Math.round(c.height), top: Math.round(c.top), insideCard: c.right <= card.right && c.left >= card.left && c.top >= card.top, same: Math.round(after.top) === Math.round(c.top), bg: cs.backgroundColor, color: cs.color, text: x.textContent.trim(), name: x.getAttribute('aria-label'), tip: x.getAttribute('title'), radius: cs.borderRadius, visibleText: [...x.querySelectorAll('span')].every((e) => e.getBoundingClientRect().width <= 1) }, stagePct: Math.round(100 * st.height / innerHeight) }
  })
  check(r.overflow === 0 && r.close.same, `dialog (${label}): fits the screen, nothing scrolls, Close does not move`, JSON.stringify(r))
  check(r.close.h === 44 && r.close.w === 44 && r.close.insideCard && r.close.bg === 'rgb(8, 58, 106)' && r.close.color === 'rgb(255, 255, 255)' && /close/i.test(r.close.name) && r.close.tip === 'Close' && r.close.visibleText, `dialog (${label}): Close is a round 44 px X, inside the card's top-right corner, white on navy, no word shown, named Close for screen readers`, JSON.stringify(r.close))
  check(r.stagePct >= (h < 700 ? 55 : 68), `dialog (${label}): the document area is ${r.stagePct}% of the screen height`, JSON.stringify(r))
  await ctx.close()
}
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } })
  await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const page = await ctx.newPage()
  await page.goto(`http://127.0.0.1:${port}/pills.html`)
  await page.waitForTimeout(500)
  const st = () => page.evaluate(() => ({ pills: [...document.querySelectorAll('.pdffolio-tab')].map((t) => [t.textContent, t.getAttribute('aria-expanded'), document.getElementById(t.getAttribute('aria-controls')).hidden]), shown: [...document.querySelectorAll('.pdffolio-pl-panel:not([hidden]) .pdffolio-yl-row')].filter((e) => !e.hidden && e.getClientRects().length).length, more: document.querySelector('.pdffolio-pl-panel:not([hidden]) .pdffolio-more')?.textContent || null }))
  let k = await st()
  check(JSON.stringify(k.pills) === '[["AY 2026 - 2027","true",false],["AY 2025 - 2026","false",true]]' && k.shown === 6 && k.more === 'View more (2)', 'pills: newest year open, 6 of 8 cards shown, View more (2)', JSON.stringify(k))
  const look = await page.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)); return { pill: c('.pdffolio-tab[aria-expanded=true]').backgroundColor, pillTT: c('.pdffolio-tab').textTransform, more: c('.pdffolio-more').borderTopColor, moreTT: c('.pdffolio-more').textTransform, card: c('.pdffolio-yl-row').backgroundColor, deco: c('.pdffolio-yl-row').textDecorationLine } })
  check(look.pill === 'rgb(12, 77, 139)' && look.pillTT === 'none' && look.moreTT === 'none' && look.card === 'rgb(255, 255, 255)' && look.deco === 'none', 'pills: pills, View more and cards keep their look against hostile host styles', JSON.stringify(look))
  await page.click('.pdffolio-more')
  k = await st()
  check(k.shown === 8 && k.more === 'Show fewer', 'pills: View more shows the rest, the button becomes Show fewer', JSON.stringify(k))
  await page.click('.pdffolio-more')
  check((await st()).shown === 6, 'pills: Show fewer hides them again')
  await page.click('.pdffolio-tab:nth-child(2)')
  k = await st()
  check(JSON.stringify(k.pills) === '[["AY 2026 - 2027","false",true],["AY 2025 - 2026","true",false]]' && k.shown === 1 && k.more === null, 'pills: another year opens and the first closes; a short year has no View more', JSON.stringify(k))
  await page.click('.pdffolio-tab:nth-child(2)')
  check((await st()).pills.every((p) => p[1] === 'false' && p[2] === true), 'pills: clicking the open pill closes it')
  await page.click('.pdffolio-tab:nth-child(1)')
  await page.focus('.pdffolio-tab:nth-child(1)')
  check(await page.evaluate(() => document.querySelector('.pdffolio-tab:nth-child(1)').tagName === 'BUTTON' && document.activeElement === document.querySelector('.pdffolio-tab:nth-child(1)')), 'pills: pills are real buttons and can take keyboard focus')
  await page.click('.pdffolio-pl-panel:not([hidden]) .pdffolio-yl-row:has-text("Doc 3")')
  await page.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  check(await page.evaluate(() => !document.getElementById('pdffolio-vb').hidden && document.getElementById('cvb-title').textContent.startsWith('Doc 3')), 'pills: a card opens the document in the viewer only when it is clicked')
  await ctx.close()
  const c2 = await browser.newContext({ viewport: { width: 1200, height: 900 } })
  const p2 = await c2.newPage()
  await p2.goto(`http://127.0.0.1:${port}/pills.html?overflow=scroll`)
  await p2.waitForTimeout(500)
  const sc = await p2.evaluate(() => { const pn = document.querySelector('.pdffolio-pl-panel:not([hidden])'); const cs = getComputedStyle(pn); return { overflowY: cs.overflowY, maxH: cs.maxHeight, tab: pn.tabIndex, cards: pn.querySelectorAll('.pdffolio-yl-row').length, hiddenCards: pn.querySelectorAll('.pdffolio-yl-row[hidden]').length, more: !!pn.querySelector('.pdffolio-more'), scrolls: pn.scrollHeight > pn.clientHeight || pn.querySelectorAll('.pdffolio-yl-row').length >= 8 } })
  check(sc.overflowY === 'auto' && sc.tab === 0 && sc.cards === 8 && sc.hiddenCards === 0 && !sc.more, 'pills: scroll option keeps all cards in a focusable list that scrolls, no View more', JSON.stringify(sc))
  const c3 = await browser.newContext({ viewport: { width: 1200, height: 900 } })
  const p3 = await c3.newPage()
  await p3.goto(`http://127.0.0.1:${port}/pills.html?more=0`)
  await p3.waitForTimeout(500)
  check((await p3.locator('.pdffolio-pl-panel:not([hidden]) .pdffolio-yl-row:visible').count()) === 8 && (await p3.locator('.pdffolio-more').count()) === 0, 'pills: 0 shows every card and no View more')
  await c2.close(); await c3.close()
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await ph.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const pp = await ph.newPage()
  await pp.goto(`http://127.0.0.1:${port}/pills.html#read=test&page=2`)
  await pp.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  await pp.waitForTimeout(900)
  check(await pp.evaluate(() => document.getElementById('cvb-num')?.value === '2' && document.querySelector('.pdffolio-tab[aria-expanded=true]').textContent === 'AY 2026 - 2027'), 'pills: a shared link to a card opens its year and the page (phone)')
  await pp.click('#pdffolio-vb-x')
  check(await pp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pills: nothing overflows on a phone')
  await ph.close()
}

// ---- flipbook view ----
{
  const PDF7 = makePdf(7)
  const fresh = async (opts, hash = '') => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, ...opts })
    await ctx.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF7 }))
    const pg = await ctx.newPage()
    pg.__errs = []
    pg.on('pageerror', (e) => pg.__errs.push(e.message))
    await pg.goto(`http://127.0.0.1:${port}/flip.html${hash}`)
    await pg.click('.pdffolio-yl-row')
    await pg.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
    await pg.waitForTimeout(800)
    return { ctx, pg }
  }
  const pos = (pg) => pg.textContent('.cvb-fl-pos')
  const settled = (pg, text) => pg.waitForFunction((t) => document.querySelector('.cvb-fl-pos')?.textContent === t && document.querySelector('.cvb-fl-leaf').hidden, text, { timeout: 4000 }).then(() => true, () => false)
  const dark = (pg, sel) => pg.evaluate((s) => { const c = document.querySelector(s); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120) n++; return n }, sel)
  const { ctx, pg } = await fresh({})
  await pg.click('.cvb-fl-toggle')
  check(await settled(pg, 'Page 1 of 7'), 'flipbook: opens on the cover, centred, from the toolbar button', await pg.evaluate(() => JSON.stringify({ pos: document.querySelector('.cvb-fl-pos')?.textContent, tot: document.querySelector('.cvb-of b')?.textContent, msg: document.querySelector('.cvb-fl-msg')?.textContent, hid: document.querySelector('.cvb-fl-msg')?.hidden })))
  check((await pg.getAttribute('.cvb-fl-toggle', 'aria-pressed')) === 'true' && (await pg.textContent('.cvb-fl-toggle')).includes('Scroll view'), 'flipbook: the button becomes Scroll view')
  await pg.click('.cvb-fl-bar [aria-label="Next page"]')
  check(await settled(pg, 'Pages 2–3 of 7'), 'flipbook: Next turns to the first spread')
  check((await dark(pg, '.cvb-fl-L')) > 50 && (await dark(pg, '.cvb-fl-R')) > 50, 'flipbook: both pages show their text')
  await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight')
  check(await settled(pg, 'Pages 4–5 of 7') || await settled(pg, 'Pages 6–7 of 7'), 'flipbook: arrow keys turn pages')
  await pg.waitForTimeout(1200)
  await pg.keyboard.press('End')
  check(await settled(pg, 'Pages 6–7 of 7') && (await pg.locator('.cvb-fl-bar [aria-label="Next page"]').isDisabled()), 'flipbook: last spread, Next is disabled')
  await pg.keyboard.press('Home')
  check(await settled(pg, 'Page 1 of 7') && (await pg.locator('.cvb-fl-bar [aria-label="Previous page"]').isDisabled()), 'flipbook: Home goes to the cover, Previous is disabled')
  await pg.click('.cvb-fl-bar [aria-label="Next page"]'); await settled(pg, 'Pages 2–3 of 7')
  const bb = await pg.locator('.cvb-fl-book').boundingBox()
  const sp = bb.x + bb.width / 2
  const y = bb.y + bb.height * 0.5
  const dragTo = async (from, to) => { await pg.mouse.move(from, y); await pg.mouse.down(); for (let i = 1; i <= 8; i++) await pg.mouse.move(from + ((to - from) * i) / 8, y); await pg.waitForTimeout(700); await pg.mouse.up() }
  await dragTo(sp + bb.width * 0.45, sp + bb.width * 0.2)
  check(await settled(pg, 'Pages 2–3 of 7'), 'flipbook: a short drag drops the page back', await pos(pg))
  await dragTo(sp + bb.width * 0.45, sp - bb.width * 0.3)
  check(await settled(pg, 'Pages 4–5 of 7'), 'flipbook: a long drag turns the page', await pos(pg))
  await dragTo(sp - bb.width * 0.45, sp + bb.width * 0.3)
  check(await settled(pg, 'Pages 2–3 of 7'), 'flipbook: dragging the left page back turns it the other way', await pos(pg))
  await pg.click('.cvb-fl-bar [aria-label="Next page"]'); await settled(pg, 'Pages 4–5 of 7')
  await pg.setViewportSize({ width: 520, height: 800 })
  check(await settled(pg, 'Page 5 of 7'), 'flipbook: narrowing the window drops to single pages and keeps the place')
  await pg.setViewportSize({ width: 1200, height: 800 })
  check(await settled(pg, 'Pages 4–5 of 7'), 'flipbook: widening the window goes back to spreads')
  await pg.click('#cvb-fs'); await pg.waitForTimeout(900)
  const fsOk = await pg.evaluate(() => { const b = document.querySelector('.cvb-fl-book').getBoundingClientRect(); return b.width > 200 && b.height > 200 })
  check(fsOk && (await pos(pg)) === 'Pages 4–5 of 7', 'flipbook: still shows after full screen')
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300)
  await pg.evaluate(() => (document.fullscreenElement && document.exitFullscreen ? document.exitFullscreen() : null)); await pg.waitForTimeout(500)
  await pg.click('.cvb-fl-snd')
  check((await pg.getAttribute('.cvb-fl-snd', 'aria-pressed')) === 'false' && (await pg.evaluate(() => localStorage.getItem('cvb-flip-sound'))) === '0', 'flipbook: mute button works and is remembered')
  await pg.click('.cvb-fl-toggle')
  // the scrolling view glides to the page, so give it time to arrive
  const landed = await pg.waitForFunction(() => ['4', '5'].includes(document.querySelector('.cvb-num').value), null, { timeout: 4000 }).then(() => true, () => false)
  check(landed && (await pg.locator('.cvb-fl').isHidden()), 'flipbook: leaving puts the scrolling view on the page you were reading', await pg.inputValue('.cvb-num'))
  await pg.click('.cvb-fl-toggle'); await settled(pg, 'Pages 4–5 of 7')
  check(await pg.evaluate(() => document.querySelector('.cvb-fl-snd').getAttribute('aria-pressed')) === 'false', 'flipbook: the mute choice is still there the next time it opens')
  check(pg.__errs.length === 0, 'flipbook: no script errors', pg.__errs.join(' | '))
  await ctx.close()

  const rm = await fresh({ reducedMotion: 'reduce' })
  await rm.pg.click('.cvb-fl-toggle'); await settled(rm.pg, 'Page 1 of 7')
  await rm.pg.click('.cvb-fl-bar [aria-label="Next page"]')
  check(await rm.pg.waitForFunction(() => document.querySelector('.cvb-fl-pos').textContent.startsWith('Pages 2') && document.querySelector('.cvb-fl-leaf').hidden, null, { timeout: 500 }).then(() => true, () => false), 'flipbook: reduced motion turns the page at once')
  await rm.ctx.close()

  const ph = await fresh({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })
  await ph.pg.click('.cvb-more'); await ph.pg.click('.cvb-fl-mi')
  check(await settled(ph.pg, 'Page 1 of 7'), 'flipbook phone: opens from the More menu, one page at a time')
  const cdp = await ph.ctx.newCDPSession(ph.pg)
  const pb = await ph.pg.locator('.cvb-fl-book').boundingBox()
  const swipe = async (x0, x1) => {
    const yy = pb.y + pb.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: yy }] })
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y: yy }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe(pb.x + pb.width * 0.85, pb.x + pb.width * 0.15)
  check(await settled(ph.pg, 'Page 2 of 7'), 'flipbook phone: a swipe left turns to the next page')
  await swipe(pb.x + pb.width * 0.2, pb.x + pb.width * 0.85)
  check(await settled(ph.pg, 'Page 1 of 7'), 'flipbook phone: a swipe right goes back')
  await ph.pg.mouse.click(pb.x + pb.width * 0.8, pb.y + pb.height / 2)
  check(await settled(ph.pg, 'Page 2 of 7'), 'flipbook phone: a tap on the page turns it')
  check(await ph.pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && ph.pg.__errs.length === 0, 'flipbook phone: nothing overflows, no errors')
  await ph.ctx.close()

  const ck = await browser.newContext({ viewport: { width: 1200, height: 800 } })
  await ck.route('https://pdf.test/**', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: PDF }))
  const cp = await ck.newPage()
  await cp.goto(`http://127.0.0.1:${port}/checked.html`)
  await cp.locator('.pdffolio-yl-row').first().click()
  await cp.waitForSelector('.cvb-doc canvas', { timeout: 20000 }).catch(() => {})
  await cp.waitForTimeout(800)
  await cp.click('.cvb-fl-toggle')
  check(await settled(cp, 'Page 1 of 3'), 'flipbook: opens a fingerprinted card that matches')
  await cp.click('#pdffolio-vb-x')
  await cp.locator('.pdffolio-yl-row').nth(1).click()
  await cp.waitForSelector('.cvb-refused', { timeout: 10000 }).catch(() => {})
  check(await cp.locator('.cvb-fl-toggle').isHidden(), 'flipbook: no flipbook button on a document that was refused', await cp.evaluate(() => JSON.stringify({ cls: document.querySelector('.cvb-page')?.className, btn: !!document.querySelector('.cvb-fl-toggle'), vis: document.querySelector('.cvb-fl-toggle') && getComputedStyle(document.querySelector('.cvb-fl-toggle')).display })))
  await ck.close()
}
await browser.close()
server.close()
console.log(failed ? `${failed} FAILED` : 'viewer checks passed')
process.exit(failed ? 1 : 0)
