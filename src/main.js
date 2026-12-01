// pdffolio: any link with data-pdffolio-pdf opens in a full PDF reader (pdf.js, print, share, contents, selectable text,
// links, flipbook). One script and one stylesheet.
import startEngine from './engine/engine.js'
import READER_PROTO from './engine/reader-proto.js'
import READER_SPRITE from './engine/reader-sprite.js'
import './engine/reader-engine.css'
import './engine/reader-dialog.css'
import './engine/reader-ext.css'
import './card.css'
import { hookPdfjs, watchHost, setFlipSound } from './flipbook.js'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
const scoped = (node, id) => node.querySelector(`[id="${id}"]`)

// Options read from the viewer's own <script> tag: data-pdfjs-assets (folder with cmaps/, standard_fonts/, wasm/)
// and data-flip-sound (an audio file for the flipbook; without it a sound is made with the Web Audio API).
const ownTag = typeof document !== "undefined" ? document.currentScript : null
const option = (name) => (ownTag && ownTag.getAttribute(name)) || ""
if (typeof window !== "undefined" && option("data-pdfjs-assets")) window.__pdffolioAssets = option("data-pdfjs-assets").replace(/[/]?$/, "/")

// the name a shared link uses for a document: the file name, lower case, letters and digits only
const documentSlug = (u) => {
  let s = String(u || '').split('?')[0].split('#')[0]
  s = s.substring(s.lastIndexOf('/') + 1)
  try {
    s = decodeURIComponent(s)
  } catch {
    /* keep as is */
  }
  return s.replace(/[.]pdf$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
}

// Only https documents are opened. A relative link is resolved against the page, and plain http is allowed only
// when both the page and the document are on this computer (localhost), so the demo and local testing work.
const LOCAL = /^(localhost|127[.]0[.]0[.]1|[[]::1[]])$/
function pdfAddress(u) {
  try {
    const a = new URL(String(u || ''), document.baseURI)
    if (a.protocol === 'https:') return a.href
    if (a.protocol === 'http:' && LOCAL.test(a.hostname) && LOCAL.test(window.location.hostname)) return a.href
  } catch {
    /* not a link */
  }
  return ''
}

function dress(clone, d) {
  const eyebrow = clone.querySelector('.cvb-eyebrow')
  if (eyebrow) eyebrow.textContent = d.kick || 'Document'
  const title = scoped(clone, 'cvb-title')
  if (title) title.textContent = d.title
  const shell = scoped(clone, 'cvb-shell')
  if (shell) shell.setAttribute('aria-label', `${d.title} viewer`)
  const frame = scoped(clone, 'cvb-frame')
  if (frame) frame.setAttribute('title', `${d.title} (PDF)`)
  for (const a of clone.querySelectorAll('a[href="#"]')) a.setAttribute('href', d.pdf)
  clone.setAttribute('data-pdf', d.pdf)
  if (d.alt) clone.setAttribute('data-pdf-alt', d.alt)
  else clone.removeAttribute('data-pdf-alt')
  // a card with a fingerprint is only opened if the file matches it; a malformed one is refused by the engine
  if (d.sha256 !== null && d.sha256 !== undefined) clone.setAttribute('data-pdf-sha256', d.sha256)
  if (d.startPage > 0) clone.setAttribute('data-start-page', String(d.startPage))
  clone.removeAttribute('data-cvb-ready')
  clone.className = clone.className.replace(' pdffolio-vb-proto-root', '').replace('pdffolio-vb-proto-root', '')
  if (clone.className.indexOf('cvb-js') === -1) clone.className += ' cvb-js'
}

function autoStart(h, d) {
  let n = 0
  let fsDone = !d.full
  const t = window.setInterval(() => {
    n += 1
    if (n > 200) { window.clearInterval(t); return }
    if (!fsDone) {
      const fs = h.querySelector('[id="cvb-fs"]')
      if (fs) {
        fsDone = true
        const shell = h.querySelector('[id="cvb-shell"]')
        const gesture = !navigator.userActivation || navigator.userActivation.isActive
        if (gesture) fs.click()
        if (shell && !gesture) {
          shell.classList.add('cvb-cinema')
          window.dispatchEvent(new Event('resize'))
          let keep = true
          const fsBtn = h.querySelector('[id="cvb-fs"]')
          const stop = () => { keep = false }
          if (fsBtn) fsBtn.addEventListener('click', stop, true)
          h.addEventListener('keydown', (e) => { if (e.key === 'Escape') stop() }, true)
          const mo = new MutationObserver(() => {
            if (!shell.isConnected) { mo.disconnect(); return }
            if (keep && !document.fullscreenElement && !shell.classList.contains('cvb-cinema')) {
              shell.classList.add('cvb-cinema')
              window.dispatchEvent(new Event('resize'))
            }
          })
          mo.observe(shell, { attributes: true, attributeFilter: ['class'] })
          const real = () => {
            h.removeEventListener('pointerdown', real, true)
            h.removeEventListener('keydown', real, true)
            if (document.fullscreenElement || !shell.isConnected || !keep) return
            const req = shell.requestFullscreen || shell.webkitRequestFullscreen
            if (req) {
              try {
                const p = req.call(shell)
                if (p && p.catch) p.catch(() => {})
              } catch {
              }
            }
          }
          h.addEventListener('pointerdown', real, true)
          h.addEventListener('keydown', real, true)
        }
      }
    }
    if (!d.flip) { if (fsDone) window.clearInterval(t); return }
    const fl = h.querySelector('.cvb-fl-toggle')
    const tot = (h.querySelector('[id="cvb-tot"]')?.textContent || '').trim()
    const num = h.querySelector('[id="cvb-num"]')
    const onPage = !d.startPage || (num && String(num.value) === String(d.startPage)) || n > 60
    if (fsDone && fl && onPage && /^[0-9]+$/.test(tot) && h.querySelector('canvas')) {
      window.clearInterval(t)
      window.setTimeout(() => {
        fl.click()
        if (!d.startPage) return
        let k = 0
        const w = window.setInterval(() => {
          k += 1
          const book = h.querySelector('.cvb-fl-book')
          if (k > 100 || !h.isConnected) { window.clearInterval(w); return }
          if (!book || book.hidden || !h.querySelector('canvas.cvb-fl-pg:not(.cvb-fl-off)')) return
          window.clearInterval(w)
          window.setTimeout(() => {
            const nb = h.querySelector('[id="cvb-num"]')
            if (!nb) return
            nb.value = String(d.startPage)
            nb.dispatchEvent(new Event('change', { bubbles: true }))
          }, 400)
        }, 100)
      }, 250)
    }
  }, 100)
}

function init() {
  if (window.__pdffolioReady) return
  window.__pdffolioReady = true
  setFlipSound(option("data-flip-sound"))
  hookPdfjs()
  try {
    startEngine()
  } catch (e) {
    console.error('reader engine failed to start', e)
  }

  const sprite = document.createElement('div')
  sprite.style.display = 'contents'
  sprite.innerHTML = READER_SPRITE
  const dialog = document.createElement('div')
  dialog.id = 'pdffolio-vb'
  dialog.className = 'pdffolio-vb'
  dialog.hidden = true
  dialog.setAttribute('role', 'dialog')
  dialog.setAttribute('aria-modal', 'true')
  dialog.setAttribute('aria-label', 'Document viewer')
  dialog.innerHTML =
    '<button aria-label="Close the document viewer" title="Close" class="pdffolio-vb-x" id="pdffolio-vb-x" type="button"><svg aria-hidden="true" class="pdffolio-ri" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"></path></svg> <span>Close</span></button>' +
    '<div class="pdffolio-vb-card" id="pdffolio-vb-card"><div class="pdffolio-vb-body" id="pdffolio-vb-body"></div></div>'
  document.body.appendChild(sprite)
  document.body.appendChild(dialog)
  const host = scoped(dialog, 'pdffolio-vb-body')
  watchHost(host)
  const closeBtn = scoped(dialog, 'pdffolio-vb-x')
  let opener = null
  let scrollY = 0

  const teardown = () => {
    while (host.firstChild) {
      const c = host.firstChild
      try {
        if (c.__cvbDestroy) c.__cvbDestroy()
      } catch {
        /* ignore */
      }
      host.removeChild(c)
    }
  }
  const open = (d, from) => {
    const pdf = pdfAddress(d.pdf)
    if (!pdf) return
    d = { ...d, pdf }
    teardown()
    opener = from || null
    scrollY = window.pageYOffset || 0
    const tpl = document.createElement('template')
    tpl.innerHTML = READER_PROTO
    const clone = tpl.content.firstElementChild
    dress(clone, d)
    host.appendChild(clone)
    dialog.hidden = false
    dialog.setAttribute('aria-hidden', 'false')
    document.body.classList.add('pdffolio-vb-lock')
    try {
      window.dispatchEvent(new Event('resize'))
    } catch {
      /* ignore */
    }
    if (d.flip || d.full) autoStart(host, d)
    setTimeout(() => closeBtn.focus({ preventScroll: true }), 0)
    window.dispatchEvent(new CustomEvent('pdffolio:open'))
  }
  const close = () => {
    teardown()
    dialog.hidden = true
    dialog.setAttribute('aria-hidden', 'true')
    document.body.classList.remove('pdffolio-vb-lock')
    if (opener && typeof opener.focus === 'function') {
      try {
        opener.focus({ preventScroll: true })
      } catch {
        opener.focus()
      }
    }
    opener = null
    window.dispatchEvent(new CustomEvent('pdffolio:close'))
    try {
      window.scrollTo(0, scrollY)
    } catch {
      /* ignore */
    }
  }

  window.__pdffolio = { api: 1, open, close, isOpen: () => !dialog.hidden }
  window.dispatchEvent(new CustomEvent('pdffolio:ready'))
  closeBtn.addEventListener('click', close)
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close()
  })
  document.addEventListener('keydown', (e) => {
    if (dialog.hidden) return
    if (e.key === 'Escape') {
      if (dialog.querySelector('.cvb-shell.cvb-cinema')) return
      if (document.fullscreenElement || document.webkitFullscreenElement) return
      close()
      return
    }
    if (e.key === 'Tab') {
      const f = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (!f.length) return
      const first = f[0]
      const last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      } else if (!dialog.contains(document.activeElement)) {
        e.preventDefault()
        first.focus()
      }
    }
  })

  // year groups: every group starts closed except the first; a button opens and closes the documents under it
  const groups = [...document.querySelectorAll('[data-pdffolio-group]')]
  const setGroup = (g, openIt) => {
    const b = g.querySelector('.pdffolio-grp-b')
    const p = g.querySelector('.pdffolio-grp-p')
    if (!b || !p) return
    b.setAttribute('aria-expanded', openIt ? 'true' : 'false')
    p.hidden = !openIt
  }
  groups.forEach((g, i) => {
    const b = g.querySelector('.pdffolio-grp-b')
    const p = g.querySelector('.pdffolio-grp-p')
    if (!b || !p) return
    if (!p.id) p.id = `pdffolio-g-${i + 1}`
    b.setAttribute('aria-controls', p.id)
    setGroup(g, i === 0 || g.hasAttribute('data-pdffolio-open'))
    b.addEventListener('click', () => setGroup(g, p.hidden))
  })

  // year tabs: the first year is shown, the others hidden; arrow keys, Home and End move between the years
  const tabLists = [...document.querySelectorAll('.pdffolio-tabs')]
  const selectTab = (tab, focus) => {
    const list = tab.closest('.pdffolio-tabs')
    for (const t of list.querySelectorAll('[role=tab]')) {
      const on = t === tab
      t.setAttribute('aria-selected', on ? 'true' : 'false')
      t.tabIndex = on ? 0 : -1
      const panel = document.getElementById(t.getAttribute('aria-controls'))
      if (panel) panel.hidden = !on
    }
    if (focus) tab.focus()
  }
  tabLists.forEach((list) => {
    const tabs = [...list.querySelectorAll('[role=tab]')]
    if (!tabs.length) return
    selectTab(tabs[0], false)
    list.addEventListener('click', (e) => {
      const t = e.target.closest && e.target.closest('[role=tab]')
      if (t && list.contains(t)) selectTab(t, false)
    })
    list.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(document.activeElement)
      if (i < 0) return
      let n = i
      if (e.key === 'ArrowRight') n = (i + 1) % tabs.length
      else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length
      else if (e.key === 'Home') n = 0
      else if (e.key === 'End') n = tabs.length - 1
      else return
      e.preventDefault()
      selectTab(tabs[n], true)
    })
  })

  // pills look: each year pill opens its white cards (one year at a time; the open pill closes again when clicked).
  // A year with more cards than data-pdffolio-more shows that many and a View more button (or scrolls, when the list says so).
  const plLists = [...document.querySelectorAll('.pdffolio-pl')]
  const openPill = (btn, openIt) => {
    const wrap = btn.closest('.pdffolio-pl')
    for (const t of wrap.querySelectorAll('.pdffolio-tabs button[aria-controls]')) {
      const on = t === btn && openIt
      t.setAttribute('aria-expanded', on ? 'true' : 'false')
      const panel = document.getElementById(t.getAttribute('aria-controls'))
      if (panel) panel.hidden = !on
    }
  }
  const limitCards = (panel, wrap) => {
    const limit = parseInt(wrap.getAttribute('data-pdffolio-more') || '0', 10)
    if (wrap.getAttribute('data-pdffolio-overflow') === 'scroll') {
      panel.classList.add('pdffolio-scroll')
      panel.tabIndex = 0
      if (!panel.getAttribute('aria-label') && !panel.getAttribute('aria-labelledby')) panel.setAttribute('aria-label', 'Documents')
      return
    }
    const cards = [...panel.querySelectorAll('.pdffolio-yl-row')]
    if (!(limit > 0) || cards.length <= limit) return
    const extra = cards.slice(limit)
    extra.forEach((c) => { c.hidden = true })
    const more = document.createElement('button')
    more.type = 'button'
    more.className = 'pdffolio-more'
    more.setAttribute('aria-expanded', 'false')
    const label = (open) => (open ? 'Show fewer' : `View more (${extra.length})`)
    more.textContent = label(false)
    more.addEventListener('click', () => {
      const open = more.getAttribute('aria-expanded') !== 'true'
      extra.forEach((c) => { c.hidden = !open })
      more.setAttribute('aria-expanded', open ? 'true' : 'false')
      more.textContent = label(open)
      if (!open) more.scrollIntoView({ block: 'nearest' })
    })
    panel.appendChild(more)
  }
  plLists.forEach((wrap) => {
    const pills = [...wrap.querySelectorAll('.pdffolio-tabs button[aria-controls]')]
    wrap.querySelectorAll('.pdffolio-pl-panel').forEach((p) => limitCards(p, wrap))
    if (pills.length) {
      pills.forEach((b, i) => b.addEventListener('click', () => openPill(b, b.getAttribute('aria-expanded') !== 'true')))
      openPill(pills[0], true)
    }
  })

  const fromLink = (a, startPage) => ({
    pdf: a.getAttribute('data-pdffolio-pdf') || '',
    title: a.getAttribute('data-pdffolio-title') || 'Document',
    kick: a.getAttribute('data-pdffolio-kick') || '',
    sha256: a.getAttribute('data-pdffolio-sha256'),
    startPage: startPage || 0,
    alt: a.getAttribute('data-pdffolio-alt') || '',
    flip: a.hasAttribute('data-pdffolio-flip'),
    full: a.hasAttribute('data-pdffolio-full'),
  })
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('[data-pdffolio-pdf]') : null
    if (!a) return
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    open(fromLink(a), a)
  })

  // a shared link (#read=<document>&page=<n>) opens the viewer on that document and page.
  // The name only selects one of the document links already on this page; it is never used as an address.
  const m = /(?:^|[#&])read=([a-z0-9-]{1,60})(?:&page=([0-9]{1,4}))?/.exec(window.location.hash || '')
  const auto = () => {
    if (m) {
      const link = [...document.querySelectorAll('[data-pdffolio-pdf]')].find((a) => documentSlug(a.getAttribute('data-pdffolio-pdf')) === m[1])
      if (link) {
        const g = link.closest('[data-pdffolio-group]')
        if (g) setGroup(g, true)
        const pp = link.closest('.pdffolio-pl-panel')
        if (pp) {
          const pb = document.querySelector(`.pdffolio-tabs button[aria-controls="${pp.id}"]`)
          if (pb) openPill(pb, true)
          if (link.hidden) pp.querySelector('.pdffolio-more')?.click()
        }
        const pn = link.closest('.pdffolio-panel')
        const tb = pn && document.getElementById(pn.getAttribute('aria-labelledby'))
        if (tb) selectTab(tb, false)
        return open(fromLink(link, m[2] ? parseInt(m[2], 10) : 0), link)
      }
    }
    const a = document.querySelector('[data-pdffolio-autoopen]')
    if (a) a.click()
  }
  if (document.readyState === 'complete') setTimeout(auto, 300)
  else window.addEventListener('load', () => setTimeout(auto, 300))
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
else init()
