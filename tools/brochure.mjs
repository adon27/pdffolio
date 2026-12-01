// Prints site/brochure/brochure.html to demo/pdffolio-brochure.pdf (A4, with an outline), using Playwright's Chromium.
import path from 'node:path'
import { chromium } from 'playwright-core'

const b = await chromium.launch()
const p = await b.newPage()
await p.goto('file://' + path.resolve('site/brochure/brochure.html'), { waitUntil: 'networkidle' })
await p.evaluate(() => document.fonts.ready)
await p.pdf({ path: 'demo/pdffolio-brochure.pdf', format: 'A4', printBackground: true, outline: true, tagged: true, preferCSSPageSize: true })
await b.close()
console.log('demo/pdffolio-brochure.pdf')
