// Where viewer.js and viewer.css live. Call setViewerBase() once, or load this file from the same folder as the viewer.
let FALLBACK = ''
export function setViewerBase(url) {
  FALLBACK = String(url || '').replace(/[/]+$/, '')
}
const ownScript = typeof document !== 'undefined' && document.currentScript && document.currentScript.src ? document.currentScript.src : ''

function folder() {
  const own = ownScript || [...document.scripts].map((s) => s.src).find((u) => /[/](latest|v\d+[.]\d+[.]\d+)[/][a-z0-9-]+[.]js(?:[?#]|$)/i.test(u)) || ''
  const m = /^(https?:[/][/][^?#]*[/](?:latest|v\d+[.]\d+[.]\d+))[/][^/]*$/i.exec(own)
  if (FALLBACK) return FALLBACK
  return m ? m[1] : ""
}

let loading = null

export function warmViewer() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'))
  if (window.__pdffolio && window.__pdffolio.api >= 1) return Promise.resolve(window.__pdffolio)
  if (loading) return loading
  const base = folder()
  if (!base) return Promise.reject(new Error('viewer address not set: call setViewerBase()'))
  loading = new Promise((resolve, reject) => {
    const done = () => (window.__pdffolio && window.__pdffolio.api >= 1 ? resolve(window.__pdffolio) : reject(new Error('viewer missing')))
    if (!document.querySelector('link[data-pdffolio-css]')) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = `${base}/viewer.css`
      link.setAttribute('data-pdffolio-css', '')
      document.head.appendChild(link)
    }
    const script = document.createElement('script')
    script.src = `${base}/viewer.js`
    script.async = true
    script.onload = done
    script.onerror = () => reject(new Error('viewer failed to load'))
    document.head.appendChild(script)
  })
  loading.catch(() => {
    loading = null
  })
  return loading
}

export function openShared(d, from) {
  return warmViewer().then(
    (v) => v.open(d, from),
    () => {
      const w = window.open(d.pdf, '_blank', 'noopener,noreferrer')
      if (!w) window.location.href = d.pdf
    },
  )
}

const hasPdfAttr = (a) => a.hasAttribute('data-pdffolio-pdf') || [...a.attributes].some((x) => /^data-[a-z]+-pdf$/.test(x.name))
export function warmOnIntent() {
  if (typeof document === 'undefined' || window.__pdffolioWarm) return
  window.__pdffolioWarm = true
  const on = (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a') : null
    if (a && hasPdfAttr(a)) warmViewer().catch(() => {})
  }
  for (const t of ['pointerover', 'touchstart', 'focusin']) document.addEventListener(t, on, { passive: true, once: false })
}
