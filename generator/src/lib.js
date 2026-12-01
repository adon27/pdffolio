// Pure helpers for the PDF card generator: reading links, keeping the list, and writing the code for the CMS.
// Where the generated snippet loads the viewer from. Set PDFFOLIO_BASE when building to point at your own copy.
export const BASE = typeof __PDFFOLIO_BASE__ !== 'undefined' ? __PDFFOLIO_BASE__ : 'https://cdn.jsdelivr.net/gh/adon27/pdffolio@1/dist/'
export const DEFAULT_KICK = 'Document'

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
export const isHttps = (u) => /^https:[/][/][^\s"<>]+$/.test(u)

// "MBA%20Best%20Practice__20261005105740.pdf" -> "MBA Best Practice"
export function nameFrom(u) {
  let s = String(u).split('?')[0].split('#')[0]
  s = s.substring(s.lastIndexOf('/') + 1)
  try {
    s = decodeURIComponent(s)
  } catch {
    /* keep as is */
  }
  return s.replace(/[.]pdf$/i, '').replace(/[_-]*[0-9]{10,}/g, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
}

// a year such as "2026 - 2027" or "ay 2026-2027" always becomes "AY 2026 - 2027"; other names are left alone
export function normalizeYear(name) {
  const t = String(name || '').replace(/\s+/g, ' ').trim()
  const m = /^(?:ay[ .:-]*)?([0-9]{4}(?:\s*[-\u2013\u2014/]\s*[0-9]{2,4})?)$/i.exec(t)
  if (!m) return t
  const [from, to] = m[1].split(/\s*[-\u2013\u2014/]\s*/)
  if (!to) return `AY ${from}`
  return `AY ${from} - ${to.length === 2 ? from.slice(0, 2) + to : to}`
}

export const titleFor = (label, group) => (group ? `${label} (${group})` : label)

let counter = 0
export const newId = () => `r${Date.now().toString(36)}${(counter++).toString(36)}`

// one link per line: "link", or "link | title | tag | date" (everything after the link is optional). Returns what can be used and what was ignored.
export function parseLines(text) {
  const items = []
  const bad = []
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const parts = line.split('|').map((x) => x.trim())
    const pdf = parts[0]
    if (isHttps(pdf)) items.push({ pdf, label: parts[1] || '', tag: (parts[2] || '').slice(0, 40), date: (parts[3] || '').slice(0, 80) })
    else bad.push(line.length > 70 ? `${line.slice(0, 70)}...` : line)
  }
  return { items, bad }
}

// Adds the items to the list. A link already in the same year is skipped, never added twice.
export function addDocs(rows, { group, items, where, kick = DEFAULT_KICK, defaultTag = '' }) {
  const g = normalizeYear(group)
  const have = new Set(rows.filter((r) => r.group === g).map((r) => r.pdf))
  const fresh = []
  const skipped = []
  for (const it of items) {
    if (have.has(it.pdf)) {
      skipped.push(it.label || nameFrom(it.pdf))
      continue
    }
    have.add(it.pdf)
    const label = it.label || nameFrom(it.pdf) || 'Document'
    fresh.push({ id: newId(), pdf: it.pdf, label, title: titleFor(label, g), kick, group: g, tag: it.tag || String(defaultTag || '').slice(0, 40), date: it.date || '', sha256: '', auto: false })
  }
  const next = rows.slice()
  let at
  if (where === 'top') {
    at = next.findIndex((r) => r.group === g)
    if (at < 0) at = 0
  } else {
    at = -1
    next.forEach((r, i) => {
      if (r.group === g) at = i + 1
    })
    if (at < 0) at = next.length
  }
  next.splice(at, 0, ...fresh)
  return { rows: next, added: fresh.length, skipped }
}

// Years come newest first, whatever order they were added in (AY 2026 - 2027 before AY 2025 - 2026); other names follow in the order they were added.
const yearKey = (name) => {
  const m = /([0-9]{4})(?:\D+([0-9]{2,4}))?/.exec(name)
  return m ? [Number(m[1]), m[2] ? Number(m[2]) : 0] : null
}
export const groupNames = (rows) => {
  const names = [...new Set(rows.filter((r) => r.group).map((r) => r.group))]
  const years = names.filter((n) => yearKey(n)).sort((a, b) => {
    const x = yearKey(a), y = yearKey(b)
    return y[0] - x[0] || y[1] - x[1]
  })
  return [...years, ...names.filter((n) => !yearKey(n))]
}

// swap a document with its neighbour in the same year
export function move(rows, id, dir) {
  const i = rows.findIndex((r) => r.id === id)
  if (i < 0) return rows
  const g = rows[i].group
  let j = i + dir
  while (j >= 0 && j < rows.length && rows[j].group !== g) j += dir
  if (j < 0 || j >= rows.length) return rows
  const next = rows.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function renameGroup(rows, from, to) {
  const t = normalizeYear(to)
  return rows.map((r) => (r.group === from ? { ...r, group: t, title: r.title === titleFor(r.label, from) ? titleFor(r.label, t) : r.title } : r))
}

export const setField = (rows, id, field, value) => rows.map((r) => (r.id === id ? { ...r, [field]: value } : r))

export function setLabel(rows, id, label) {
  return rows.map((r) => (r.id === id ? { ...r, label, title: titleFor(label || 'Document', r.group) } : r))
}

const icon = (d) => `<svg aria-hidden="true" class="pdffolio-i" viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round">${d}</svg>`

export function rowHtml(r) {
  const meta = r.tag || r.date ? `<span class="pdffolio-yl-m">${r.tag ? `<span class="pdffolio-yl-tag">${esc(r.tag)}</span>` : ''}${r.date ? `<span class="pdffolio-yl-date">${esc(r.date)}</span>` : ''}</span>` : ''
  return (
    `<a aria-label="View ${esc(r.title)}" class="pdffolio-yl-row" ${linkAttrs(r)}>` +
    `<span aria-hidden="true" class="pdffolio-yl-ic">${icon('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path><path d="M9 13h6"></path><path d="M9 17h4"></path>')}</span>` +
    `<span class="pdffolio-yl-t"><span class="pdffolio-yl-y">${esc(r.label)}</span>${meta}</span>` +
    `<span aria-hidden="true" class="pdffolio-yl-go">${icon('<path d="M5 12h14"></path><path d="M13 6l6 6-6 6"></path>')}</span></a>`
  )
}

function groupHtml(name, rows, n) {
  const count = `${rows.length} ${rows.length === 1 ? 'document' : 'documents'}`
  return (
    `<section class="pdffolio-grp" data-pdffolio-group><h3 class="pdffolio-grp-h"><button aria-controls="pdffolio-g-${n}" aria-expanded="true" class="pdffolio-grp-b" type="button">` +
    `<span class="pdffolio-grp-t">${esc(name)}</span><span class="pdffolio-grp-n">${count}</span><span aria-hidden="true" class="pdffolio-grp-c">${icon('<path d="M6 9l6 6 6-6"></path>')}</span></button></h3>` +
    `<div class="pdffolio-grp-p" id="pdffolio-g-${n}"><div class="pdffolio-yl">${rows.map(rowHtml).join('\n')}</div></div></section>`
  )
}

// ---- the two looks ---------------------------------------------------------------------------------------------
// "list": year tabs (pills) and rows with a type tag, a title, a date and a button (the Quality initiatives page look)
// "accordion": a button per year that opens to show cards
export const LOOKS = ['cards', 'pills', 'list', 'accordion']
export const DEFAULT_MORE = 6
export const OVERFLOWS = ['more', 'scroll']
export const DEFAULT_BUTTON = 'View report'

const linkAttrs = (r) =>
  `data-pdffolio-kick="${esc(r.kick)}" data-pdffolio-pdf="${esc(r.pdf)}" data-pdffolio-title="${esc(r.title)}"${r.sha256 ? ` data-pdffolio-sha256="${esc(r.sha256)}"` : ''}${r.auto ? ' data-pdffolio-autoopen=""' : ''} href="${esc(r.pdf)}" rel="noopener noreferrer" target="_blank"`

const DOC_ICON = '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path><path d="M9 13h6"></path><path d="M9 17h4"></path>'

export function listRowHtml(r, button = DEFAULT_BUTTON) {
  const b = button || DEFAULT_BUTTON
  // the first column is always filled: the tag, or a document icon when there is none
  return (
    '<li class="pdffolio-row">' +
    (r.tag ? `<span class="pdffolio-type">${esc(r.tag)}</span>` : `<span aria-hidden="true" class="pdffolio-ico">${icon(DOC_ICON)}</span>`) +
    `<div class="pdffolio-body"><h3 class="pdffolio-title">${esc(r.label)}</h3>${r.date ? `<p class="pdffolio-date">${esc(r.date)}</p>` : ''}</div>` +
    `<a aria-label="${esc(b)} (PDF): ${esc(r.title)}" class="pdffolio-btn" ${linkAttrs(r)}>${esc(b)}</a></li>`
  )
}

function listHtml(rows, button) {
  const plain = rows.filter((r) => !r.group)
  const names = groupNames(rows)
  let html = ''
  if (plain.length) html += `<ul class="pdffolio-rows">${plain.map((r) => listRowHtml(r, button)).join('\n')}</ul>\n`
  if (names.length === 1) {
    // one year: no tabs to switch, so the year is a heading above its documents
    html += `<h3 class="pdffolio-year">${esc(names[0])}</h3>\n<ul class="pdffolio-rows">${rows.filter((r) => r.group === names[0]).map((r) => listRowHtml(r, button)).join('\n')}</ul>\n`
  } else if (names.length > 1) {
    html += `<div aria-label="Academic year" class="pdffolio-tabs" role="tablist">${names.map((n, i) => `<button aria-controls="pdffolio-p${i}" aria-selected="${i === 0}" class="pdffolio-tab" id="pdffolio-t${i}" role="tab" tabindex="${i === 0 ? 0 : -1}" type="button">${esc(n)}</button>`).join('')}</div>\n`
    html += names.map((n, i) => `<div aria-labelledby="pdffolio-t${i}" class="pdffolio-panel" id="pdffolio-p${i}" role="tabpanel"><ul class="pdffolio-rows">${rows.filter((r) => r.group === n).map((r) => listRowHtml(r, button)).join('\n')}</ul></div>`).join('\n') + '\n'
  }
  return `<div class="pdffolio-ls">${html}</div>\n`
}

function accordionHtml(rows) {
  const plain = rows.filter((r) => !r.group)
  const names = groupNames(rows)
  let html = ''
  if (plain.length) html += `<div class="pdffolio-yl">${plain.map(rowHtml).join('\n')}</div>\n`
  if (names.length) html += `<div class="pdffolio-grps">${names.map((n, i) => groupHtml(n, rows.filter((r) => r.group === n), i + 1)).join('\n')}</div>\n`
  return html
}

// the whole block for the CMS page: stylesheet, the cards, script
// "cards": white cards, every year shown one after the other (a heading per year), nothing to click open
function cardsHtml(rows) {
  const plain = rows.filter((r) => !r.group)
  const names = groupNames(rows)
  let html = ''
  if (plain.length) html += `<div class="pdffolio-yl">${plain.map(rowHtml).join('\n')}</div>\n`
  for (const n of names) html += `<h3 class="pdffolio-year">${esc(n)}</h3>\n<div class="pdffolio-yl">${rows.filter((r) => r.group === n).map(rowHtml).join('\n')}</div>\n`
  return `<div class="pdffolio-ls">${html}</div>\n`
}

// "pills": year pills (buttons) that open to show that year's white cards, one year at a time; a year with more than `more`
// cards shows a View more button, or (overflow "scroll") a list that scrolls. A card opens its PDF only when it is clicked.
function pillsHtml(rows, opts) {
  const more = Number.isFinite(Number(opts.more)) ? Math.max(0, Math.min(50, Math.floor(Number(opts.more)))) : DEFAULT_MORE
  const overflow = opts.overflow === 'scroll' ? 'scroll' : 'more'
  const plain = rows.filter((r) => !r.group)
  const names = groupNames(rows)
  const panel = (n, i, role) =>
    `<div ${role ? `aria-labelledby="pdffolio-t${i}" ` : ''}class="pdffolio-pl-panel${overflow === 'scroll' ? ' pdffolio-scroll' : ''}" id="pdffolio-p${i}"${role ? ' role="region"' : ''}${overflow === 'scroll' ? ' tabindex="0"' : ''}${overflow === 'scroll' && !role ? ' aria-label="Documents"' : ''}><div class="pdffolio-yl">${rows.filter((r) => r.group === n).map(rowHtml).join('\n')}</div></div>`
  let html = ''
  if (plain.length) html += `<div class="pdffolio-yl">${plain.map(rowHtml).join('\n')}</div>\n`
  if (names.length === 1) html += `<h3 class="pdffolio-year">${esc(names[0])}</h3>\n${panel(names[0], 0, false)}\n`
  else if (names.length > 1) {
    html += `<div aria-label="Academic year" class="pdffolio-tabs" role="group">${names.map((n, i) => `<button aria-controls="pdffolio-p${i}" aria-expanded="${i === 0}" class="pdffolio-tab" id="pdffolio-t${i}" type="button">${esc(n)}</button>`).join('')}</div>\n`
    html += names.map((n, i) => panel(n, i, true)).join('\n') + '\n'
  }
  return `<div class="pdffolio-ls pdffolio-pl" data-pdffolio-more="${more}" data-pdffolio-overflow="${overflow}">${html}</div>\n`
}

export function buildHtml(rows, opts = {}) {
  if (!rows.length) return ''
  if (opts.look === 'accordion') return accordionHtml(rows)
  if (opts.look === 'list') return listHtml(rows, opts.button)
  if (opts.look === 'pills') return pillsHtml(rows, opts)
  return cardsHtml(rows)
}

export const wrapHtml = (body) => (body ? `<link href="${BASE}viewer.css" rel="stylesheet" />\n${body}<script src="${BASE}viewer.js" defer></script>\n` : '')

// read the cards back from code made earlier: the list look, year groups or plain cards
const first = (el, sel) => (el ? el.querySelector(sel) : null)
export function parseExisting(code) {
  const out = []
  const doc = new DOMParser().parseFromString(String(code), 'text/html')
  for (const a of doc.querySelectorAll('a[data-pdffolio-pdf]')) {
    const p = 'data-pdffolio-'
    const pdf = a.getAttribute(`${p}pdf`) || ''
    if (!isHttps(pdf)) continue
    const row = a.closest('li.pdffolio-row')
    const lab = first(row, '.pdffolio-title') || first(a, '.pdffolio-yl-y')
    const tag = first(row, '.pdffolio-type') || first(a, '.pdffolio-yl-tag')
    const date = first(row, '.pdffolio-date') || first(a, '.pdffolio-yl-date')
    const title = a.getAttribute(`${p}title`) || nameFrom(pdf)
    let group = ''
    const accordion = a.closest('[data-pdffolio-group]')
    const panel = a.closest('[role=tabpanel]')
    if (accordion) group = normalizeYear(first(accordion, '.pdffolio-grp-t')?.textContent || '')
    else if (panel) group = normalizeYear(doc.getElementById(panel.getAttribute('aria-labelledby') || '')?.textContent || '')
    else if (a.closest('.pdffolio-pl-panel')) {
      const pl = a.closest('.pdffolio-pl-panel')
      const tab = doc.getElementById(pl.getAttribute('aria-labelledby') || '')
      group = normalizeYear(tab ? tab.textContent || '' : pl.previousElementSibling?.classList.contains('pdffolio-year') ? pl.previousElementSibling.textContent || '' : '')
    }
    else if (row && row.closest('ul')?.previousElementSibling?.classList.contains('pdffolio-year')) group = normalizeYear(row.closest('ul').previousElementSibling.textContent || '')
    else if (a.closest('.pdffolio-yl')?.previousElementSibling?.classList.contains('pdffolio-year')) group = normalizeYear(a.closest('.pdffolio-yl').previousElementSibling.textContent || '')
    out.push({
      id: newId(),
      pdf,
      title,
      kick: a.getAttribute(`${p}kick`) || DEFAULT_KICK,
      label: lab ? lab.textContent.trim() : title,
      group,
      tag: tag ? tag.textContent.trim().slice(0, 40) : '',
      date: date ? date.textContent.trim().slice(0, 80) : '',
      sha256: a.getAttribute(`${p}sha256`) || '',
      auto: a.hasAttribute(`${p}autoopen`),
    })
  }
  return out
}

// which look the pasted code has, and its button text, so loading it keeps both
export function detectLook(code) {
  const doc = new DOMParser().parseFromString(String(code), 'text/html')
  const btn = doc.querySelector('a.pdffolio-btn')
  const pl = doc.querySelector('.pdffolio-pl')
  const list = !!doc.querySelector('li.pdffolio-row,.pdffolio-tabs[role=tablist]')
  const acc = !!doc.querySelector('[data-pdffolio-group],.pdffolio-yl-row')
  const more = pl ? parseInt(pl.getAttribute('data-pdffolio-more') || String(DEFAULT_MORE), 10) : DEFAULT_MORE
  return {
    look: pl ? 'pills' : list || !acc ? 'list' : 'accordion',
    button: btn ? btn.textContent.trim().slice(0, 40) || DEFAULT_BUTTON : DEFAULT_BUTTON,
    more: Number.isFinite(more) ? Math.max(0, Math.min(50, more)) : DEFAULT_MORE,
    overflow: pl && pl.getAttribute('data-pdffolio-overflow') === 'scroll' ? 'scroll' : 'more',
  }
}

// ---- document fingerprints -------------------------------------------------------------------------------------
// "sha256-<base64>" of the file's bytes: the viewer works out the same value in the browser and opens the document only if they match.
export async function fingerprint(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf))
  let bin = ''
  for (const b of d) bin += String.fromCharCode(b)
  return `sha256-${btoa(bin)}`
}
export const isPdfBytes = (buf) => {
  const h = new Uint8Array(buf.slice(0, 5))
  return h.length === 5 && String.fromCharCode(...h) === '%PDF-'
}
const norm = (s) => String(s).toLowerCase().replace(/[.]pdf$/i, '').replace(/[^a-z0-9]+/g, ' ').trim()

// which documents in this section (a year, or the plain cards) a file belongs to: same name as the link's file name or as the card text
export function matchFile(rows, fileName, group) {
  const n = norm(fileName)
  if (!n) return []
  return rows.filter((r) => r.group === group && (norm(nameFrom(r.pdf)) === n || norm(r.label) === n))
}

export function setFingerprint(rows, ids, sha256) {
  return rows.map((r) => (ids.includes(r.id) ? { ...r, sha256 } : r))
}
export const clearFingerprint = (rows, id) => rows.map((r) => (r.id === id ? { ...r, sha256: '' } : r))
