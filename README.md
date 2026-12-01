# pdffolio

A drop-in PDF reader for the web. Mark up your links with a few data attributes, add one script and one stylesheet, and PDFs open in a full reader on the same page.

[![CI](https://github.com/adon27/pdffolio/actions/workflows/ci.yml/badge.svg)](https://github.com/adon27/pdffolio/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/pdffolio)](https://www.npmjs.com/package/pdffolio)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**[Website](https://adon27.github.io/pdffolio/)** · **[Live demo](https://adon27.github.io/pdffolio/demo/)** · **[Brochure (PDF)](https://adon27.github.io/pdffolio/demo/pdffolio-brochure.pdf)**

![The reader showing page 2 of a report, with thumbnails on the left](.github/assets/reader.png)

## Features

- pdf.js reader with zoom, fit to width or page, thumbnails, outline, search, text selection and working links
- Print, download, full screen, and share links that open a document at a given page
- Flipbook view with two-page spreads and drag-to-turn pages, single pages on phones
- Card layouts: plain cards, year headings, year tabs, accordion, and year pills with "View more"
- Optional SHA-256 check that refuses to open a file that has changed
- No framework and no build step for users: about 28 KB of JavaScript gzipped, and pdf.js loads only when a document is opened
- Never builds HTML from link data, no `eval`, https only, pdf.js pinned with SRI

![Flipbook view showing a two-page spread](.github/assets/flipbook.png)

## Install

Load it from a CDN (shown below), or install it from npm:

```bash
npm install pdffolio
```

```js
import 'pdffolio'             // the viewer: wires up every [data-pdffolio-pdf] link
import 'pdffolio/viewer.css'
```

## Quick start

```html
<link href="https://cdn.jsdelivr.net/gh/adon27/pdffolio@1/dist/viewer.css" rel="stylesheet">

<a href="https://example.com/files/report.pdf"
   data-pdffolio-pdf="https://example.com/files/report.pdf"
   data-pdffolio-title="Annual report 2026">Annual report 2026</a>

<script src="https://cdn.jsdelivr.net/gh/adon27/pdffolio@1/dist/viewer.js" defer></script>
```

Any element with `data-pdffolio-pdf` opens in the reader. Keep `href` pointing at the file, so the link still works if the script never loads.

The PDF must be readable by the page: either the same origin, or a server that sends `Access-Control-Allow-Origin`. If it can't be read, the reader embeds the file and shows Download and Open buttons.

To pin an exact version, use `@1.1.0` in the URLs and add `integrity="sha384-…" crossorigin="anonymous"`. `npm run build` prints the hashes.

## Link attributes

| Attribute | What it does |
| --- | --- |
| `data-pdffolio-pdf` | PDF address: https, or relative to the page. Required. |
| `data-pdffolio-title` | Title shown in the reader. Default: `Document`. |
| `data-pdffolio-kick` | Small heading above the title. |
| `data-pdffolio-sha256` | `sha256-<base64>` of the file. If the file doesn't match, it isn't opened. See [Fingerprints](#fingerprints). |
| `data-pdffolio-alt` | Other addresses for the same file, separated by `\|`, tried if the first can't be read. |
| `data-pdffolio-flip` | Open in flipbook view. |
| `data-pdffolio-full` | Open in full screen. |
| `data-pdffolio-autoopen` | Open this link when the page loads. |

## Card layouts

All layouts use the same link attributes. The classes give the styling, and the script adds tab, accordion and "View more" behaviour. Icons are optional: put any inline SVG in `.pdffolio-yl-ic` (left) or `.pdffolio-yl-go` (right).

### Cards

```html
<div class="pdffolio-yl">
  <a class="pdffolio-yl-row" href="https://example.com/files/report-2026.pdf"
     data-pdffolio-pdf="https://example.com/files/report-2026.pdf"
     data-pdffolio-title="Annual report 2026" data-pdffolio-kick="Reports">
    <span class="pdffolio-yl-t">
      <span class="pdffolio-yl-y">Annual report 2026</span>
      <span class="pdffolio-yl-m">
        <span class="pdffolio-yl-tag">Report</span>
        <span class="pdffolio-yl-date">June 2026</span>
      </span>
    </span>
  </a>
  <!-- more .pdffolio-yl-row links -->
</div>
```

### Cards with year headings

Wrap the groups in `.pdffolio-ls` and put an `h3.pdffolio-year` before each group's `.pdffolio-yl`:

```html
<div class="pdffolio-ls">
  <h3 class="pdffolio-year">2026 - 2027</h3>
  <div class="pdffolio-yl"><!-- cards --></div>
  <h3 class="pdffolio-year">2025 - 2026</h3>
  <div class="pdffolio-yl"><!-- cards --></div>
</div>
```

### List with year tabs

```html
<div class="pdffolio-ls">
  <div class="pdffolio-tabs" role="tablist" aria-label="Year">
    <button class="pdffolio-tab" role="tab" id="pf-t0" aria-controls="pf-p0" aria-selected="true" tabindex="0" type="button">2026 - 2027</button>
    <button class="pdffolio-tab" role="tab" id="pf-t1" aria-controls="pf-p1" aria-selected="false" tabindex="-1" type="button">2025 - 2026</button>
  </div>
  <div class="pdffolio-panel" role="tabpanel" id="pf-p0" aria-labelledby="pf-t0">
    <ul class="pdffolio-rows">
      <li class="pdffolio-row">
        <span class="pdffolio-type">Report</span>
        <div class="pdffolio-body">
          <h3 class="pdffolio-title">Annual report 2026</h3>
          <p class="pdffolio-date">June 2026</p>
        </div>
        <a class="pdffolio-btn" href="https://example.com/files/report-2026.pdf"
           data-pdffolio-pdf="https://example.com/files/report-2026.pdf"
           data-pdffolio-title="Annual report 2026">View report</a>
      </li>
    </ul>
  </div>
  <div class="pdffolio-panel" role="tabpanel" id="pf-p1" aria-labelledby="pf-t1" hidden><!-- rows --></div>
</div>
```

Arrow keys, Home and End move between tabs.

### Accordion

The first group starts open. Add `data-pdffolio-open` to a section to open it as well.

```html
<div class="pdffolio-grps">
  <section class="pdffolio-grp" data-pdffolio-group>
    <h3 class="pdffolio-grp-h">
      <button class="pdffolio-grp-b" aria-controls="pf-g1" aria-expanded="true" type="button">
        <span class="pdffolio-grp-t">2026 - 2027</span>
        <span class="pdffolio-grp-n">1 document</span>
      </button>
    </h3>
    <div class="pdffolio-grp-p" id="pf-g1">
      <div class="pdffolio-yl"><!-- cards --></div>
    </div>
  </section>
  <!-- more sections -->
</div>
```

### Year pills with "View more"

Each year shows up to `data-pdffolio-more` cards, then a View more button. Use `0` to show every card, or `data-pdffolio-overflow="scroll"` to show them all in a scrolling list instead.

```html
<div class="pdffolio-ls pdffolio-pl" data-pdffolio-more="6" data-pdffolio-overflow="more">
  <div class="pdffolio-tabs" role="group" aria-label="Year">
    <button class="pdffolio-tab" id="pf-t0" aria-controls="pf-p0" aria-expanded="true" type="button">2026 - 2027</button>
    <button class="pdffolio-tab" id="pf-t1" aria-controls="pf-p1" aria-expanded="false" type="button">2025 - 2026</button>
  </div>
  <div class="pdffolio-pl-panel" role="region" id="pf-p0" aria-labelledby="pf-t0">
    <div class="pdffolio-yl"><!-- cards --></div>
  </div>
  <div class="pdffolio-pl-panel" role="region" id="pf-p1" aria-labelledby="pf-t1">
    <div class="pdffolio-yl"><!-- cards --></div>
  </div>
</div>
```

## Share links

The reader's Share button copies a link such as `https://your.site/page#read=annual-report-2026&page=4`. Opening it finds the link on the page whose file name matches, switches to its tab or group, and opens the document at that page. Only links already on the page can be opened this way.

## Script options

Set these on the `viewer.js` script tag:

| Attribute | What it does |
| --- | --- |
| `data-pdfjs-assets` | Folder with pdf.js's `cmaps/`, `standard_fonts/` and `wasm/`, if you host them yourself. Default: the pinned `pdfjs-dist` package on jsDelivr. |
| `data-flip-sound` | Audio file for flipbook page turns. Without it, a soft sound is made with the Web Audio API. |

## JavaScript API

```js
window.addEventListener('pdffolio:ready', () => {
  window.__pdffolio.open({ pdf: 'https://example.com/a.pdf', title: 'A document', startPage: 3 })
})
window.addEventListener('pdffolio:open', (e) => {})
window.addEventListener('pdffolio:close', () => {})

window.__pdffolio.close()
window.__pdffolio.isOpen()
```

`open()` takes the same options as the link attributes: `pdf`, `title`, `kick`, `sha256`, `alt`, `flip`, `full` and `startPage`.

## Use from an app

`src/bridge.js` loads the viewer only when it's first needed, and falls back to opening the file in a new tab if the viewer can't load:

```js
import { setViewerBase, warmOnIntent, openShared } from 'pdffolio/bridge'

setViewerBase('https://cdn.jsdelivr.net/gh/adon27/pdffolio@1/dist')
warmOnIntent() // start loading when a pointer or keyboard focus reaches a PDF link

button.addEventListener('click', () => openShared({ pdf: 'https://example.com/a.pdf', title: 'A document' }, button))
```

## Fingerprints

`data-pdffolio-sha256` is the SHA-256 of the file in base64, prefixed with `sha256-`:

```bash
echo "sha256-$(openssl dgst -sha256 -binary report.pdf | base64)"
```

Or in Node:

```js
import { createHash } from 'node:crypto'
import fs from 'node:fs'
const sha = `sha256-${createHash('sha256').update(fs.readFileSync('report.pdf')).digest('base64')}`
```

## Theming

The main colours are CSS variables:

```css
:root { --pdffolio-ink: #083A6A; --pdffolio-accent: #C27700; }
```

## Hosting it yourself

Copy `dist/viewer.js` and `dist/viewer.css` to any static host and load them from there.

To stop loading pdf.js helper files from jsDelivr, run `npm run pdfjs-assets`. It downloads the pinned `pdfjs-dist`, checks it against the npm registry hash and the SRI pins in the engine, and writes `pdfjs/<version>/`. Upload that folder and set `data-pdfjs-assets` to its address.

## Development

```bash
npm install
npm run build       # dist/viewer.js and dist/viewer.css, with SRI hashes
npm test            # unit tests
npm run qa:viewer   # browser checks (Playwright with Chromium)
```

To try the demo locally, build, serve the repository folder (for example `python3 -m http.server`) and open `/demo/`.

The project website lives in `site/` and is published to GitHub Pages with the viewer and demo on every push to `main`. `npm run brochure` rebuilds the brochure PDF from `site/brochure/brochure.html`.

## License

Copyright © 2026 Adon Dominic. Licensed under the [Apache License 2.0](LICENSE).

The reader is built on [PDF.js](https://github.com/mozilla/pdf.js) by Mozilla, also Apache-2.0. See [NOTICE](NOTICE).
