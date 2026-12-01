// Opens dist/card-generator.html in a browser with a large input and checks that nothing is lost.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { makePdf } from './pdf.mjs'

const file = `file://${path.resolve('dist/card-generator.html')}`
const U = (n) => `https://example.com/files/Doc%20${n}__2026100510${String(n).padStart(4, '0')}.pdf`
const browser = await chromium.launch({ headless: true })
const ctx = await browser.newContext({ viewport: { width: 1100, height: 1400 } })
const page = await ctx.newPage()
const errors = []
page.on('dialog', (d) => d.accept().catch(() => {}))
page.on('pageerror', (e) => errors.push(e.message))
let failed = 0
const check = (ok, name, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + info}`); if (!ok) failed++ }
const rowsOf = () => page.locator('.grp li input[aria-label="Text on the card"]').count()
const out = () => page.inputValue('#out')

// the preview loads the viewer from its published address; use this build so the new look is what is checked
await ctx.route(/\/viewer\.(js|css)$/, (route) => {
  const f = route.request().url().endsWith('.css') ? 'viewer.css' : 'viewer.js'
  route.fulfill({ status: 200, contentType: f.endsWith('css') ? 'text/css' : 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(`dist/${f}`) })
})
await page.goto(file)
check((await page.inputValue('#style')) === 'cards', 'the default look is white cards with every year shown')
await page.selectOption('#style', 'list')
await page.fill('#group', 'AY 2025 - 2026')
await page.fill('#links', [1, 2, 3, 4, 5, 6].map(U).join('\n') + '\nnot a link')
await page.click('text=Add to the list')
check((await rowsOf()) === 6, 'six links added to the first year', String(await rowsOf()))
check((await page.inputValue('#links')) === 'not a link', 'the line that could not be used stays in the box')
check(/Ignored 1 line/.test(await page.locator('.note[role=status]').textContent()), 'the ignored line is reported')
await page.fill('#group', '2026-2027')
await page.fill('#links', [7, 8, 9, 10, 11].map(U).join('\n'))
await page.click('text=Add to the list')
check((await rowsOf()) === 11, 'five links added to the second year', String(await rowsOf()))
await page.fill('#group', 'AY 2025 - 2026')
await page.fill('#links', [1, 2, 12].map(U).join('\n'))
await page.click('text=Add to the list')
check((await rowsOf()) === 12 && /Skipped 2/.test(await page.locator('.note[role=status]').textContent()), 'duplicates are skipped, the new one is added')
let code = await out()
check((code.match(/class="pdffolio-btn"/g) || []).length === 12 && (code.match(/role="tab"/g) || []).length === 2 && (code.match(/viewer\.js/g) || []).length === 1, 'code has 12 documents, 2 year tabs, one script')
check(code.indexOf('AY 2026 - 2027') < code.indexOf('AY 2025 - 2026'), 'newest year is first')

// the preview is the real thing: first year open, other closed, a click opens it
const frame = page.frameLocator('iframe.frame')
await frame.locator('.pdffolio-tab').first().waitFor({ timeout: 20000 })
await page.waitForTimeout(1500)
const states = await frame.locator('.pdffolio-tab').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-selected')))
check(JSON.stringify(states) === '["true","false"]', 'preview: newest year selected, the other not', JSON.stringify(states))
await frame.locator('.pdffolio-tab').nth(1).click()
check((await frame.locator('.pdffolio-panel').nth(1).isVisible()) && !(await frame.locator('.pdffolio-panel').nth(0).isVisible()), 'preview: clicking a year shows its documents')

// reload: the list comes back
await page.reload()
check((await rowsOf()) === 12 && /restored/.test(await page.locator('main').textContent()), 'after a reload the whole list is restored')

// paste the code back as "existing": same documents, same order
const before = await out()
await page.click('text=Start empty').catch(() => {})
await page.click('text=Start empty').catch(() => {})
await page.fill('#existing', before)
await page.click('text=Load these cards')
await page.selectOption('#style', 'list')   // loaded code takes the default look (cards); the list look is what was copied
check((await rowsOf()) === 12 && (await out()) === before, 'pasting the generated code back gives the same list and the same code')

// edit a name, remove, move: code follows
await page.locator('.grp li input[aria-label="Text on the card"]').first().fill('First renamed')
check((await out()).includes('>First renamed<'), 'renaming a card changes the code')
await page.locator('.grp li').first().locator('text=Remove').click()
check((await rowsOf()) === 11, 'remove takes one document out')
// fingerprints: drop the files into a year; matched by name, wrong names and non-PDFs are reported
const pdfBytes = makePdf(2)
const want = `sha256-${createHash('sha256').update(pdfBytes).digest('base64')}`
const first = page.locator('.grp').nth(0)
await first.locator('input[type=file]').setInputFiles([
  { name: 'Doc 8.pdf', mimeType: 'application/pdf', buffer: pdfBytes },
  { name: 'Unknown file.pdf', mimeType: 'application/pdf', buffer: pdfBytes },
  { name: 'Doc 9.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html>not a pdf</html>') },
])
await page.waitForTimeout(500)
const msg = await page.locator('.note[role=status]').textContent()
check(/Fingerprint set for 1 of 3 files/.test(msg) && /Unknown file\.pdf/.test(msg) && /Not a PDF, ignored: Doc 9\.pdf/.test(msg), 'files: matched by name, unknown name and non-PDF are reported', msg)
const withCheck = (await out()).match(/data-pdffolio-sha256="[^"]+"/g) || []
check(withCheck.length === 1 && withCheck[0] === `data-pdffolio-sha256="${want}"`, 'files: exactly one card got the right fingerprint', JSON.stringify(withCheck))
check((await page.locator('.badge.ok').count()) === 1, 'files: the list shows which card is checked')
// the fingerprint survives paste-back and reload
const withHash = await out()
await page.fill('#existing', withHash)
await page.click('text=Load these cards')
await page.selectOption('#style', 'list')   // loaded code takes the default look; the checks below compare the list look
check((await out()) === withHash, 'files: the fingerprint survives pasting the code back')
await page.reload()
check((await out()) === withHash, 'files: the fingerprint survives a reload')
await page.locator('button:has-text("Clear check")').first().click({ timeout: 3000 })
check(!(await out()).includes('data-pdffolio-sha256'), 'files: Clear check removes it')
// tag, date and the button text; and reading back list code made earlier
const old = `<div class="pdffolio-wrap"><div aria-label="Academic year" class="pdffolio-tabs" role="tablist"><button aria-controls="pdffolio-p0" aria-selected="true" class="pdffolio-tab" id="pdffolio-t0" role="tab" type="button">AY 2026-27</button><button aria-controls="pdffolio-p1" aria-selected="false" class="pdffolio-tab" id="pdffolio-t1" role="tab" type="button">AY 2025-26</button></div>
<div class="pdffolio-panel" id="pdffolio-p0" role="tabpanel" aria-labelledby="pdffolio-t0"><ul><li class="pdffolio-row"><span class="pdffolio-type" title="Training programme">QIP</span> <div class="pdffolio-body"><h3 class="pdffolio-title">Quality Enhancement and Institutional Excellence</h3><p class="pdffolio-date">16–19 June 2026</p></div> <a class="pdffolio-btn" data-pdffolio-kick="Quality Initiatives" data-pdffolio-pdf="https://example.com/files/qip-naac_2026.pdf" data-pdffolio-title="Quality Enhancement and Institutional Excellence" href="https://example.com/files/qip-naac_2026.pdf" target="_blank">View report</a></li></ul></div>
<div class="pdffolio-panel" id="pdffolio-p1" role="tabpanel" aria-labelledby="pdffolio-t1" hidden><ul><li class="pdffolio-row"><span class="pdffolio-type">FDP</span> <div class="pdffolio-body"><h3 class="pdffolio-title">Faculty Development Programme</h3><p class="pdffolio-date">6–10 January 2026</p></div> <a class="pdffolio-btn" data-pdffolio-kick="Quality Initiatives" data-pdffolio-pdf="https://example.com/files/fdp_2026.pdf" data-pdffolio-title="Faculty Development Programme" href="https://example.com/files/fdp_2026.pdf" target="_blank">View report</a></li></ul></div></div>`
await page.click('text=Start empty').catch(() => {})
await page.fill('#existing', old)
await page.click('text=Load these cards')
await page.selectOption('#style', 'list')
const taken = await out()
check((await rowsOf()) === 2 && /AY 2026 - 2027/.test(taken) && /AY 2025 - 2026/.test(taken) && />QIP</.test(taken) && />FDP</.test(taken) && /16–19 June 2026/.test(taken) && />View report</.test(taken), 'the old Quality page code is taken over: years, tags, dates and button text kept', taken.slice(0, 200))
check((taken.match(/class="pdffolio-btn"/g) || []).length === 2, 'and it gives back the same list code')
await page.fill('#group', '2027-28')
await page.fill('textarea[placeholder^="https://example.com"]', 'https://example.com/files/new_2027.pdf | New programme | QIP | 1-3 May 2027')
await page.click('text=Add to the list')
const withNew = await out()
check(withNew.indexOf('AY 2027 - 2028') < withNew.indexOf('AY 2026 - 2027') && /New programme/.test(withNew) && /1-3 May 2027/.test(withNew), 'a new line with title, tag and date goes in, newest year first')
await page.fill('#button', 'View document')
check((await out()).includes('>View document</a>'), 'the button text can be changed')
await page.selectOption('#style', 'accordion')
check(/data-pdffolio-group/.test(await out()) && !/pdffolio-tabs/.test(await out()), 'the year buttons look can still be chosen')
await page.selectOption('#style', 'list')
// code that uses the year buttons look is taken over in the new default look
await page.selectOption('#style', 'accordion')
const accCode = await out()
await page.selectOption('#style', 'list')
await page.fill('#existing', accCode)
await page.click('text=Load these cards')
check((await page.inputValue('#style')) === 'cards' && /class="pdffolio-year"/.test(await out()) && !/data-pdffolio-group|role="tab"/.test(await out()), 'old year-buttons code loads in the new default look')
// the pills look: year pills that open white cards, View more or scroll
await page.selectOption('#style', 'pills')
check((await page.locator('#more').count()) === 1 && (await page.locator('#overflow').count()) === 1, 'pills: the View more settings appear')
let pc = await out()
check(/class="pdffolio-ls pdffolio-pl" data-pdffolio-more="6" data-pdffolio-overflow="more"/.test(pc) && /aria-expanded="true" class="pdffolio-tab"/.test(pc) && !/role="tab"/.test(pc), 'pills: the code has year pills (buttons) and the default settings')
await page.fill('#more', '3')
await page.selectOption('#overflow', 'scroll')
pc = await out()
check(/data-pdffolio-more="3" data-pdffolio-overflow="scroll"/.test(pc) && /class="pdffolio-pl-panel pdffolio-scroll"/.test(pc), 'pills: changing the number and choosing scroll changes the code')
await page.fill('#existing', pc)
await page.click('text=Load these cards')
check((await page.inputValue('#style')) === 'pills' && (await page.inputValue('#more')) === '3' && (await page.inputValue('#overflow')) === 'scroll', 'pills: loading pills code keeps the look and its settings')
check((await out()) === pc, 'pills: and gives back the same code')
await page.selectOption('#style', 'list')
check(errors.length === 0, 'no script errors', errors.join(' | '))
await browser.close()
console.log(failed ? `${failed} FAILED` : 'card generator checks passed')
process.exit(failed ? 1 : 0)
