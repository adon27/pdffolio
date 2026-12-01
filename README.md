# pdffolio

A drop-in PDF viewer for any web page or CMS. Paste one stylesheet, one script and some card links. Visitors click a card and the document opens in a full reader on the same page, with no plugin and no new tab.

- **Cards grouped by year:** white cards, a list with year tabs, or an accordion.
- **Full reader (pdf.js):** zoom, fit width or page, thumbnails, contents panel, search, selectable text, working links, print, share a link to a page, full screen and download.
- **Flipbook:** two-page spreads with a page you can drag, single pages on phones, and an optional page sound.
- **Fingerprint check:** give a card the file's SHA-256 and the viewer refuses to open the document if the file has changed.
- **Card generator:** one HTML file you open in a browser. Paste PDF links, group them by year and copy the finished code.
- **Safe for CMS pages:** builds no HTML from links, uses no `eval`, opens https documents only, and pins pdf.js with SRI.

## Quick start

```html
<link href="https://cdn.jsdelivr.net/gh/adon27/pdffolio@1/dist/viewer.css" rel="stylesheet">

<div class="pdffolio-yl">
  <a class="pdffolio-yl-row"
     data-pdffolio-pdf="https://example.com/files/annual-report-2026.pdf"
     data-pdffolio-title="Annual report 2026"
     data-pdffolio-kick="Reports"
     href="https://example.com/files/annual-report-2026.pdf">
    <span class="pdffolio-yl-t"><span class="pdffolio-yl-y">Annual report 2026</span></span>
  </a>
</div>

<script src="https://cdn.jsdelivr.net/gh/adon27/pdffolio@1/dist/viewer.js" defer></script>
```

The `href` stays a normal link, so the card still works if the script never loads.

The PDF must allow the page to read it: either the same site as the page, or one that sends `Access-Control-Allow-Origin`. If it can't be read, the viewer embeds the file and shows Download and Open buttons.

## Card attributes

| Attribute | What it does |
| --- | --- |
| `data-pdffolio-pdf` | The PDF address (https, or relative to the page). Required. |
| `data-pdffolio-title` | Title shown in the reader. |
| `data-pdffolio-kick` | Small heading above the title. |
| `data-pdffolio-sha256` | `sha256-<base64>` of the file. If it doesn't match, the document isn't opened. |
| `data-pdffolio-alt` | Other addresses for the same file, separated by `\|`. |
| `data-pdffolio-flip` | Open in flipbook view. |
| `data-pdffolio-full` | Open in full screen. |
| `data-pdffolio-autoopen` | Open this card when the page loads. |

Group options such as year tabs, accordion and "View more" are easiest to set up with the card generator.

## Script options

Set these on the `viewer.js` script tag:

| Attribute | What it does |
| --- | --- |
| `data-pdfjs-assets` | A folder with pdf.js's `cmaps/`, `standard_fonts/` and `wasm/`, if you host them yourself (see below). Default: the pinned `pdfjs-dist` package on jsDelivr. |
| `data-flip-sound` | An audio file for flipbook page turns. Without it, a soft sound is made with the Web Audio API. |

## Events and API

```js
window.addEventListener('pdffolio:ready', () => {})
window.addEventListener('pdffolio:open', (e) => {})
window.addEventListener('pdffolio:close', () => {})

window.__pdffolio.open({ pdf: 'https://example.com/a.pdf', title: 'A document' })
window.__pdffolio.close()
```

From a bundled app (React and similar), `pdffolio/bridge` loads the viewer only when it's first needed:

```js
import { setViewerBase, openShared, warmOnIntent } from 'pdffolio/bridge'
setViewerBase('https://cdn.jsdelivr.net/gh/adon27/pdffolio@1/dist')
warmOnIntent()
openShared({ pdf: 'https://example.com/a.pdf', title: 'A document' })
```

## Theming

The colours are CSS variables:

```css
:root { --pdffolio-ink: #083A6A; --pdffolio-accent: #C27700; }
```

## Card generator

Open `dist/card-generator.html` in a browser. Paste PDF links (one per line, optionally `link | card text`), choose the year and look, optionally add fingerprints by dropping the PDF files in, and copy the code. You can also paste existing card code back in to edit it.

To make snippets that load the viewer from your own copy, build with `PDFFOLIO_BASE=https://your-host/pdffolio/ npm run build`.

## Hosting it yourself

Copy `dist/viewer.js` and `dist/viewer.css` to any static host. `npm run build` prints SRI hashes for `integrity="..."`.

To stop loading pdf.js helper files from jsDelivr, run `npm run pdfjs-assets`. It downloads the pinned `pdfjs-dist`, checks it against the npm registry hash and the SRI pins in the engine, and writes `pdfjs/<version>/`. Upload that folder and set `data-pdfjs-assets` to it.

## Development

```bash
npm install
npm run build        # dist/viewer.js, dist/viewer.css, dist/card-generator.html
npm test             # unit tests
npm run qa:viewer    # browser checks (Playwright, Chromium)
npm run qa:cardgen
```

The demo is at `demo/`: build first, serve the repository folder (for example `python3 -m http.server`) and open `/demo/`.

## License

Apache-2.0. See `LICENSE` and `NOTICE`. The viewer loads [PDF.js](https://github.com/mozilla/pdf.js) (Mozilla, Apache-2.0).
