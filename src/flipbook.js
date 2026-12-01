// Flipbook view for the standalone viewer: two-page spreads, a bending paper leaf you can drag, and a paper sound.
// It is an add-on. The reader engine is not touched: this file only adds one button to its toolbar, and reads the
// PDF the engine has already opened (and, for fingerprinted cards, already verified) by watching pdf.js getDocument.
import './flipbook.css'

const N = 22 // strips the leaf is cut into: more strips, smoother bend
const BEND = 1.5 // degrees of extra curl per strip at the peak of a turn
const SVG = 'http://www.w3.org/2000/svg'
const PAPER = '#fdfcf8'
const SOUND_KEY = 'cvb-flip-sound'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
const el = (tag, cls, text) => {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text !== undefined) n.textContent = text
  return n
}
const icon = (paths) => {
  const s = document.createElementNS(SVG, 'svg')
  s.setAttribute('class', P + '-i')
  s.setAttribute('viewBox', '0 0 24 24')
  s.setAttribute('aria-hidden', 'true')
  for (const d of paths) {
    const p = document.createElementNS(SVG, 'path')
    p.setAttribute('d', d)
    s.appendChild(p)
  }
  return s
}
const ICON_BOOK = ['M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z', 'M12 6v13.5']
const ICON_SCROLL = ['M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M9 8h6M9 12h6M9 16h4']
const ICON_PREV = ['M15 6l-6 6 6 6']
const ICON_NEXT = ['M9 6l6 6-6 6']
const ICON_SND_ON = ['M4 10v4h4l5 4V6L8 10z', 'M16.5 9a4 4 0 0 1 0 6', 'M19 6.5a8 8 0 0 1 0 11']
const ICON_SND_OFF = ['M4 10v4h4l5 4V6L8 10z', 'M17 9.5l4 5M21 9.5l-4 5']
const ICON_MINUS = ['M5 12h14']
const ICON_PLUS = ['M12 5v14', 'M5 12h14']
const ICON_CHEV = ['M6 9l6 6 6-6']
const ICON_X = ['M6 6l12 12', 'M18 6L6 18']
const ICON_EXITFS = ['M4 14h6v6', 'M20 10h-6V4', 'M14 10l7-7', 'M3 21l7-7']

// ---- the PDF the engine opened ------------------------------------------------------------------------------
let P = 'cvb' // the engine's class prefix (cvb, nvb, ivb or pvb)
let latestDoc = null
const docWaiters = new Set()
export function hookPdfjs() {
  try {
    if (window.__cvbFlipHooked) return
    window.__cvbFlipHooked = true
    let current = window.pdfjsLib
    const wrap = (lib) => {
      if (!lib || typeof lib.getDocument !== 'function' || lib.__cvbFlip) return lib
      const copy = Object.assign({}, lib)
      copy.__cvbFlip = true
      copy.getDocument = function () {
        const task = lib.getDocument.apply(lib, arguments)
        try {
          task.promise.then(
            (pdf) => {
              latestDoc = pdf
              docWaiters.forEach((f) => f(pdf))
            },
            () => {},
          )
        } catch {
          /* ignore */
        }
        return task
      }
      return copy
    }
    Object.defineProperty(window, 'pdfjsLib', {
      configurable: true,
      enumerable: true,
      get: () => current,
      set: (v) => {
        current = wrap(v)
      },
    })
    if (current) current = wrap(current)
  } catch {
    /* the flipbook button just will not find a document */
  }
}
function whenDoc(totalText, ms) {
  const ok = (d) => d && !(d.loadingTask && d.loadingTask.destroyed) && (!totalText() || String(d.numPages) === totalText())
  return new Promise((res) => {
    if (ok(latestDoc)) return res(latestDoc)
    const t = window.setTimeout(() => {
      docWaiters.delete(f)
      res(null)
    }, ms)
    const f = (d) => {
      if (ok(d)) {
        window.clearTimeout(t)
        docWaiters.delete(f)
        res(d)
      }
    }
    docWaiters.add(f)
  })
}

// ---- sound: made with the Web Audio API, so there is no audio file to host --------------------------------
let actx = null
// a recorded page flip replaces the made-up rustle once it has been decoded (falls back to the made-up one)
let flipUrl = ''
let flipBuf = null
let flipLoading = false
export function setFlipSound(url) {
  flipUrl = url || ''
}
function loadFlip(c) {
  if (flipBuf || flipLoading || !flipUrl || !c) return
  flipLoading = true
  fetch(flipUrl)
    .then((r) => r.arrayBuffer())
    .then((b) => new Promise((res, rej) => c.decodeAudioData(b, res, rej)))
    .then((buf) => {
      flipBuf = buf
    })
    .catch(() => {
      flipUrl = ''
    })
}
let noise = null
function audio() {
  try {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      actx = new AC()
      const len = actx.sampleRate
      noise = actx.createBuffer(1, len, actx.sampleRate)
      const d = noise.getChannelData(0)
      let last = 0
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1
        last = (last + 0.02 * w) / 1.02 // soft, paper-like rather than hiss
        d[i] = last * 3.5
      }
    }
    if (actx.state === 'suspended') actx.resume()
    loadFlip(actx)
    return actx
  } catch {
    return null
  }
}
function burst(c, t, dur, f0, f1, peak, type) {
  const src = c.createBufferSource()
  src.buffer = noise
  const f = c.createBiquadFilter()
  f.type = type || 'bandpass'
  f.Q.value = 0.8
  f.frequency.setValueAtTime(f0, t)
  f.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + Math.min(0.05, dur * 0.25))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f)
  f.connect(g)
  g.connect(c.destination)
  src.start(t, Math.random() * 0.4)
  src.stop(t + dur + 0.05)
}
function rustle(dur) {
  if (flipBuf) {
    const c = audio()
    if (!c) return
    const src = c.createBufferSource()
    src.buffer = flipBuf
    // a quick flick plays a little faster, a slow drag a little slower; never sounds chipmunk-like
    src.playbackRate.value = clamp(0.9 / Math.max(0.35, dur || 0.9), 0.85, 1.25)
    const g = c.createGain()
    g.gain.value = 0.85
    src.connect(g)
    g.connect(c.destination)
    src.start()
    return
  }
  const c = audio()
  if (!c) return
  const t = c.currentTime
  const d = clamp(dur, 0.3, 0.9)
  burst(c, t, d, 1500, 4600, 0.42, 'bandpass')
  burst(c, t + d * 0.15, d * 0.8, 700, 2400, 0.16, 'bandpass')
  for (let i = 0; i < 3; i++) burst(c, t + 0.02 + Math.random() * d * 0.5, 0.05, 5200, 3000, 0.08, 'highpass')
}
function thump() {
  if (flipBuf) return // the recording already has the landing in it
  const c = audio()
  if (!c) return
  burst(c, c.currentTime, 0.16, 520, 160, 0.3, 'lowpass')
}

// ---- the flipbook for one reader ----------------------------------------------------------------------------
function createFlipbook(root) {
  const shell = root.querySelector('.' + P + '-shell')
  const body = root.querySelector('.' + P + '-body')
  const acts = root.querySelector('.' + P + '-acts')
  const menu = root.querySelector('.' + P + '-menu')
  const num = root.querySelector('.' + P + '-num')
  const totEl = root.querySelector('.' + P + '-of b')
  if (!shell || !body || !acts || !num) return null

  let on = false
  let doc = null
  let total = 0
  let ar = 1.414
  let two = true
  let pw = 0
  let ph = 0
  let pwPx = 0
  let phPx = 0
  let spreads = []
  let k = 0 // the spread at rest
  let leafJ = -1 // the leaf between spread leafJ and leafJ + 1
  let theta = 0
  let busy = false
  let token = 0
  let raf = 0
  let syncing = false
  // zoom: Z is what is drawn, T is where it is heading; the book is scaled with the CSS scale/translate properties,
  // and the page canvases are redrawn sharper once the zoom has settled (zq = render quality)
  let zq = 1
  const Z = { z: 1, x: 0, y: 0 }
  const T = { z: 1, x: 0, y: 0 }
  let anchor = null
  let zraf = 0
  let zlast = 0
  let zdirect = false
  let qTimer = 0
  let idleTimer = 0
  const zwaiters = []
  const ZCAP = 4
  let soundOn = true
  try {
    soundOn = window.localStorage.getItem(SOUND_KEY) !== '0'
  } catch {
    /* default on */
  }
  const cache = new Map()
  const inflight = new Map()
  const strips = []

  // toolbar button and menu item
  const btn = el('button', P + '-btn cvb-fl-toggle')
  btn.type = 'button'
  btn.title = 'Flipbook view'
  btn.setAttribute('aria-pressed', 'false')
  const btnIcon = icon(ICON_BOOK)
  const btnText = el('span', P + '-t', 'Flipbook')
  btn.append(btnIcon, btnText)
  const fsBtn = acts.querySelector('.' + P + '-btn[title*="full screen" i], [id="' + P + '-fs"]')
  acts.insertBefore(btn, fsBtn || acts.lastElementChild)
  let mi = null
  let miIcon = null
  let miText = null
  if (menu) {
    mi = el('button', P + '-mi cvb-fl-mi')
    mi.type = 'button'
    mi.setAttribute('role', 'menuitem')
    mi.setAttribute('data-act', 'flip')
    miIcon = icon(ICON_BOOK)
    miText = el('span', null, 'Flipbook view')
    mi.append(miIcon, miText)
    const fsItem = menu.querySelector('[data-act="fs"]')
    menu.insertBefore(mi, fsItem || null)
  }

  // overlay
  const fb = el('div', 'cvb-fl')
  fb.hidden = true
  fb.tabIndex = -1
  fb.setAttribute('role', 'region')
  fb.setAttribute('aria-label', 'Flipbook view')
  const wrap = el('div', 'cvb-fl-wrap')
  const book = el('div', 'cvb-fl-book')
  const cL = el('canvas', 'cvb-fl-pg cvb-fl-L cvb-fl-off')
  const cR = el('canvas', 'cvb-fl-pg cvb-fl-R cvb-fl-off')
  const shL = el('div', 'cvb-fl-shL')
  const shR = el('div', 'cvb-fl-shR')
  const gut = el('div', 'cvb-fl-gut')
  const leaf = el('div', 'cvb-fl-leaf')
  leaf.hidden = true
  book.append(cL, cR, shL, shR, gut, leaf)
  wrap.appendChild(book)
  const msg = el('p', 'cvb-fl-msg', 'Preparing the flipbook')
  wrap.appendChild(msg)
  const bar = el('div', 'cvb-fl-bar')
  const bPrev = el('button', 'cvb-fl-btn')
  bPrev.type = 'button'
  bPrev.setAttribute('aria-label', 'Previous page')
  bPrev.title = 'Previous page'
  bPrev.appendChild(icon(ICON_PREV))
  const pos = el('span', 'cvb-fl-pos', '')
  const bNext = el('button', 'cvb-fl-btn')
  bNext.type = 'button'
  bNext.setAttribute('aria-label', 'Next page')
  bNext.title = 'Next page'
  bNext.appendChild(icon(ICON_NEXT))
  const hint = el('span', 'cvb-fl-hint', 'Drag a page or tap it to turn')
  const bSnd = el('button', 'cvb-fl-btn cvb-fl-snd')
  bSnd.type = 'button'
  const sndIcon = el('span', 'cvb-fl-sndi')
  bSnd.appendChild(sndIcon)
  const zgrp = el('span', 'cvb-fl-zgrp')
  const bZo = el('button', 'cvb-fl-btn')
  bZo.type = 'button'
  bZo.setAttribute('aria-label', 'Zoom out')
  bZo.title = 'Zoom out (-)'
  bZo.appendChild(icon(ICON_MINUS))
  const zlbl = el('button', 'cvb-fl-zlbl', '100%')
  zlbl.type = 'button'
  zlbl.title = 'Back to 100% (0)'
  zlbl.setAttribute('aria-label', 'Zoom level, press to reset')
  const bZi = el('button', 'cvb-fl-btn')
  bZi.type = 'button'
  bZi.setAttribute('aria-label', 'Zoom in')
  bZi.title = 'Zoom in (+)'
  bZi.appendChild(icon(ICON_PLUS))
  zgrp.append(bZo, zlbl, bZi)
  const bXfs = el('button', 'cvb-fl-btn cvb-fl-xfs')
  bXfs.type = 'button'
  bXfs.setAttribute('aria-label', 'Exit full screen')
  bXfs.title = 'Exit full screen (Esc)'
  bXfs.appendChild(icon(ICON_EXITFS))
  bar.append(bPrev, pos, bNext, zgrp, hint, bSnd, bXfs)
  const live = el('p', P + '-sr')
  live.setAttribute('aria-live', 'polite')
  const tophint = el('button', 'cvb-fl-tophint')
  tophint.type = 'button'
  tophint.setAttribute('aria-label', 'Show the toolbar: download, print, share and more')
  tophint.setAttribute('aria-expanded', 'false')
  tophint.title = 'Toolbar: download, print, share'
  tophint.append(icon(ICON_CHEV), el('span', null, 'Options'))
  const closehint = el('button', 'cvb-fl-closehint')
  closehint.type = 'button'
  closehint.setAttribute('aria-label', 'Close the viewer')
  closehint.title = 'Close the viewer'
  closehint.appendChild(icon(ICON_X))
  fb.append(wrap, bar, tophint, closehint, live)
  body.appendChild(fb)

  const setSndUi = () => {
    bSnd.setAttribute('aria-pressed', soundOn ? 'true' : 'false')
    bSnd.setAttribute('aria-label', soundOn ? 'Page sound on' : 'Page sound off')
    bSnd.title = soundOn ? 'Turn page sound off' : 'Turn page sound on'
    sndIcon.textContent = ''
    sndIcon.appendChild(icon(soundOn ? ICON_SND_ON : ICON_SND_OFF))
  }
  setSndUi()
  const setToggleUi = () => {
    const label = on ? 'Scroll view' : 'Flipbook'
    btnText.textContent = label
    btn.title = on ? 'Back to the scrolling view' : 'Flipbook view'
    btn.setAttribute('aria-pressed', on ? 'true' : 'false')
    btn.replaceChild(icon(on ? ICON_SCROLL : ICON_BOOK), btn.querySelector('svg'))
    if (mi) {
      miText.textContent = on ? 'Scroll view' : 'Flipbook view'
      mi.replaceChild(icon(on ? ICON_SCROLL : ICON_BOOK), mi.querySelector('svg'))
    }
  }

  // ---- pages -------------------------------------------------------------------------------------------------
  function spreadsFor() {
    if (!two) return Array.from({ length: total }, (_, i) => ({ l: null, r: i + 1 }))
    const s = [{ l: null, r: 1 }]
    for (let p = 2; p <= total; p += 2) s.push({ l: p, r: p + 1 <= total ? p + 1 : null })
    return s
  }
  const spreadOf = (p) => {
    const i = spreads.findIndex((s) => s.l === p || s.r === p)
    return i < 0 ? 0 : i
  }
  const key = () => pwPx + 'x' + phPx
  function page(n) {
    if (!n || !doc) return Promise.resolve(null)
    const hit = cache.get(n)
    if (hit && hit.k === key()) {
      cache.delete(n)
      cache.set(n, hit)
      return Promise.resolve(hit.c)
    }
    const fk = n + '@' + key()
    if (inflight.has(fk)) return inflight.get(fk)
    const kk = key()
    const p = doc
      .getPage(n)
      .then((pg) => {
        const v1 = pg.getViewport({ scale: 1 })
        const sc = Math.min(pwPx / v1.width, phPx / v1.height)
        const vp = pg.getViewport({ scale: sc })
        const c = document.createElement('canvas')
        c.width = pwPx
        c.height = phPx
        const x = c.getContext('2d')
        x.fillStyle = PAPER
        x.fillRect(0, 0, c.width, c.height)
        return pg
          .render({ canvasContext: x, viewport: vp, transform: [1, 0, 0, 1, (pwPx - vp.width) / 2, (phPx - vp.height) / 2] })
          .promise.then(() => {
            if (kk === key()) {
              cache.set(n, { c, k: kk })
              while (cache.size > (zq > 1 ? 6 : 16)) cache.delete(cache.keys().next().value)
            }
            return c
          })
      })
      .catch(() => null)
      .then((c) => {
        inflight.delete(fk)
        return c
      })
    inflight.set(fk, p)
    return p
  }
  function paint(cv, n) {
    const x = cv.getContext('2d')
    x.clearRect(0, 0, cv.width, cv.height)
    if (!n) {
      cv.classList.add('cvb-fl-off')
      return
    }
    cv.classList.remove('cvb-fl-off')
    const hit = cache.get(n)
    if (hit && hit.k === key()) x.drawImage(hit.c, 0, 0)
    else {
      x.fillStyle = PAPER
      x.fillRect(0, 0, cv.width, cv.height)
    }
  }
  // draw the columns x0 .. x0 + cv.width of a page canvas into a strip canvas
  function slice(cv, src, x0) {
    const x = cv.getContext('2d')
    x.fillStyle = PAPER
    x.fillRect(0, 0, cv.width, cv.height)
    if (!src) return
    const sx = Math.max(0, Math.round(x0))
    const dx = sx - Math.round(x0)
    const w = Math.min(cv.width - dx, pwPx - sx)
    if (w > 0) x.drawImage(src, sx, 0, w, phPx, dx, 0, w, phPx)
  }

  // ---- leaf --------------------------------------------------------------------------------------------------
  function buildLeaf(front, back) {
    leaf.textContent = ''
    strips.length = 0
    const swPx = pwPx / N
    const cw = Math.ceil(swPx) + 2
    const ratio = pwPx / pw
    let parent = leaf
    for (let i = 0; i < N; i++) {
      const s = el('div', 'cvb-fl-s')
      s.style.width = cw / ratio + 'px'
      const f = el('div', 'cvb-fl-fc')
      const fc = document.createElement('canvas')
      fc.width = cw
      fc.height = phPx
      const fs = el('div', 'cvb-fl-sh')
      f.append(fc, fs)
      const b = el('div', 'cvb-fl-fc cvb-fl-bk')
      const bc = document.createElement('canvas')
      bc.width = cw
      bc.height = phPx
      const bs = el('div', 'cvb-fl-sh')
      b.append(bc, bs)
      s.append(f, b)
      const sx = i * swPx
      slice(fc, front, sx)
      slice(bc, back, pwPx - sx - cw)
      if (i > 0) s.style.left = swPx / ratio + 'px'
      parent.appendChild(s)
      strips.push({ s, fs, bs })
      parent = s
    }
  }
  const shiftFor = (i) => {
    if (!two || !spreads.length) return 0
    if (i <= 0) return -pw / 2
    if (i === spreads.length - 1 && spreads[i].r === null) return pw / 2
    return 0
  }
  function apply(th) {
    theta = th
    const t = (th * Math.PI) / 180
    const rho = BEND * Math.sin(2 * t)
    const th0 = th - (rho * (N - 1)) / 2
    for (let i = 0; i < N; i++) {
      const st = strips[i]
      if (!st) break
      const abs = th0 + rho * i
      st.s.style.transform = 'rotateY(' + -(i === 0 ? th0 : rho) + 'deg)'
      const c = Math.cos((abs * Math.PI) / 180)
      let fade = two ? 0 : clamp((th - 110) / 70, 0, 1)
      fade = Math.max(fade, 0)
      st.fs.style.opacity = String(Math.max(c > 0 ? 0.32 * Math.pow(1 - c, 1.2) : 0, fade))
      st.bs.style.opacity = String(Math.max(c < 0 ? 0.32 * Math.pow(1 + c, 1.2) : 0, fade))
    }
    const sinT = Math.sin(t)
    shR.style.opacity = String(sinT * (th <= 90 ? 1 : Math.max(0, 1 - (th - 90) / 50)))
    shL.style.opacity = String(sinT * (th >= 90 ? 1 : Math.max(0, 1 - (90 - th) / 50)))
    const a = shiftFor(leafJ)
    const b = shiftFor(leafJ + 1)
    book.style.setProperty('--shift', a + (b - a) * (th / 180) + 'px')
  }

  // ---- turning -----------------------------------------------------------------------------------------------
  function ui() {
    const s = spreads[k] || { l: null, r: 1 }
    let text
    if (!two || !s.l || !s.r) text = 'Page ' + (s.r || s.l || 1) + ' of ' + total
    else text = 'Pages ' + s.l + '–' + s.r + ' of ' + total
    pos.textContent = text
    live.textContent = text
    if (document.activeElement !== num) num.value = String(s.r || s.l || 1)
    bPrev.setAttribute('aria-disabled', k <= 0 ? 'true' : 'false')
    bNext.setAttribute('aria-disabled', k >= spreads.length - 1 ? 'true' : 'false')
    book.classList.toggle('cvb-fl-edge', !(s.l && s.r))
  }
  function rest(i) {
    k = clamp(i, 0, spreads.length - 1)
    leafJ = -1
    leaf.hidden = true
    leaf.textContent = ''
    strips.length = 0
    book.classList.remove('cvb-fl-turning')
    shL.style.opacity = '0'
    shR.style.opacity = '0'
    const s = spreads[k]
    paint(cL, s.l)
    paint(cR, s.r)
    book.style.setProperty('--shift', shiftFor(k) + 'px')
    ui()
    window.setTimeout(() => {
      for (const j of [k + 1, k - 1, k + 2]) if (spreads[j]) Promise.all([page(spreads[j].l), page(spreads[j].r)])
    }, 60)
  }
  async function begin(dir) {
    const my = token
    const j = dir > 0 ? k : k - 1
    if (j < 0 || j + 1 >= spreads.length) return false
    busy = true
    const a = spreads[j]
    const b = spreads[j + 1]
    const [front, back] = await Promise.all([page(a.r), page(b.l), page(b.r), page(a.l)])
    if (my !== token || !on) {
      busy = false
      return false
    }
    leafJ = j
    buildLeaf(front, back)
    paint(cL, a.l)
    paint(cR, b.r)
    book.classList.add('cvb-fl-turning')
    leaf.hidden = false
    apply(dir > 0 ? 0 : 180)
    return true
  }
  function finish(target) {
    const turned = (target === 180 && leafJ + 1 !== k) || (target === 0 && leafJ !== k)
    const to = target === 180 ? leafJ + 1 : leafJ
    rest(to)
    busy = false
    if (turned && soundOn) thump()
  }
  function animate(target, ms) {
    return new Promise((res) => {
      const my = token
      const from = theta
      const dur = reduced() ? 0 : ms * (Math.abs(target - from) / 180 + 0.25)
      if (soundOn && dur > 0 && Math.abs(target - from) > 60) rustle(dur / 1000)
      const t0 = performance.now()
      const step = (now) => {
        if (my !== token) return res()
        const p = dur === 0 ? 1 : clamp((now - t0) / dur, 0, 1)
        apply(from + (target - from) * ease(p))
        if (p < 1) raf = window.requestAnimationFrame(step)
        else {
          finish(target)
          res()
        }
      }
      raf = window.requestAnimationFrame(step)
    })
  }
  async function turn(dir) {
    if (busy || !on) return
    if (zoomed()) {
      await zoomHome()
      if (!on) return
    }
    if (dir > 0 ? k >= spreads.length - 1 : k <= 0) return
    if (!(await begin(dir))) return
    await animate(dir > 0 ? 180 : 0, 950)
  }
  function jump(p) {
    if (!on || !spreads.length) return
    zoomResetNow()
    token++
    window.cancelAnimationFrame(raf)
    busy = false
    rest(spreadOf(clamp(p, 1, total)))
  }

  // dragging a page
  let drag = null
  book.addEventListener('pointerdown', (e) => {
    if (busy || e.button > 0 || !spreads.length) return
    const r = book.getBoundingClientRect()
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, spine: r.left + (two ? r.width / 2 : 0), started: false, dir: 0, pending: false, s: [] }
    try {
      book.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  })
  const dragAngle = (x) => {
    const dg = two ? clamp(Math.abs(drag.x0 - drag.spine), pw * 0.2, pw) : pw
    const xr0 = two ? drag.x0 - drag.spine : drag.dir > 0 ? dg : -dg
    const xr = xr0 + (x - drag.x0)
    return (Math.acos(clamp(xr / dg, -1, 1)) * 180) / Math.PI
  }
  book.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const now = performance.now()
    drag.s.push([now, e.clientX])
    while (drag.s.length > 1 && now - drag.s[0][0] > 100) drag.s.shift()
    drag.last = e.clientX
    if (!drag.started) {
      const dx = e.clientX - drag.x0
      if (drag.pending || Math.abs(dx) < 8) return
      const dir = dx < 0 ? 1 : -1
      if (two && (drag.x0 >= drag.spine ? 1 : -1) !== dir) {
        drag = null
        return
      }
      if (dir > 0 ? k >= spreads.length - 1 : k <= 0) {
        drag = null
        return
      }
      drag.dir = dir
      drag.pending = true
      const me = drag
      begin(dir).then((ok) => {
        if (drag !== me) {
          if (ok) finish(dir > 0 ? 0 : 180)
          return
        }
        if (!ok) {
          drag = null
          return
        }
        me.started = true
        me.pending = false
        me.heard = false
        apply(dragAngle(me.last))
      })
      return
    }
    const th = dragAngle(e.clientX)
    if (!drag.heard && Math.abs(th - (drag.dir > 0 ? 0 : 180)) > 8) {
      drag.heard = true
      if (soundOn) rustle(0.55)
    }
    apply(th)
  })
  const release = (e, cancelled) => {
    if (!drag || e.pointerId !== drag.id) return
    const d = drag
    drag = null
    try {
      book.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    if (d.pending) return
    if (!d.started) {
      if (cancelled || Math.abs(e.clientX - d.x0) > 8 || Math.abs(e.clientY - d.y0) > 8) return
      const rel = e.clientX - d.spine
      const dir = two ? (rel >= 0 ? 1 : -1) : rel > pw * 0.33 ? 1 : -1
      turn(dir)
      return
    }
    const s = d.s
    // speed of the last moments of the drag; a finger that rested before letting go is not a flick
    const held = s.length ? performance.now() - s[s.length - 1][0] > 80 : true
    const v = !held && s.length > 1 ? (s[s.length - 1][1] - s[0][1]) / Math.max(1, s[s.length - 1][0] - s[0][0]) : 0
    let target = theta > 90 ? 180 : 0
    if (v < -0.45) target = 180
    else if (v > 0.45) target = 0
    if (cancelled) target = d.dir > 0 ? 0 : 180
    busy = true
    animate(target, 650)
  }
  book.addEventListener('pointerup', (e) => release(e, false))
  book.addEventListener('pointercancel', (e) => release(e, true))

  bPrev.addEventListener('click', () => turn(-1))
  bNext.addEventListener('click', () => turn(1))
  bSnd.addEventListener('click', () => {
    soundOn = !soundOn
    try {
      window.localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0')
    } catch {
      /* ignore */
    }
    setSndUi()
    if (soundOn) rustle(0.4)
  })
  fb.addEventListener('keydown', (e) => {
    const k2 = e.key
    const onCtl = e.target && (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT')
    if (k2 === '+' || k2 === '=') zoomStep(1.4)
    else if (k2 === '-' || k2 === '_') zoomStep(1 / 1.4)
    else if (k2 === '0') zoomHome()
    else if (zoomed() && (k2 === 'ArrowRight' || k2 === 'ArrowLeft' || k2 === 'ArrowUp' || k2 === 'ArrowDown')) {
      const d = 90
      panBy(k2 === 'ArrowRight' ? -d : k2 === 'ArrowLeft' ? d : 0, k2 === 'ArrowDown' ? -d : k2 === 'ArrowUp' ? d : 0)
    } else if (k2 === 'ArrowRight' || k2 === 'PageDown' || (k2 === ' ' && !onCtl)) turn(1)
    else if (k2 === 'ArrowLeft' || k2 === 'PageUp') turn(-1)
    else if (k2 === 'Home') jump(1)
    else if (k2 === 'End') jump(total)
    else return
    e.preventDefault()
    e.stopPropagation()
  })


  // ---- zoom --------------------------------------------------------------------------------------------------
  const immersive = () => shell.classList.contains(P + '-cinema') || document.fullscreenElement === shell || document.webkitFullscreenElement === shell
  const zoomed = () => T.z > 1.02 || Z.z > 1.02
  // Pixels drawn per screen pixel. Always at least 2 (so letters stay clean when the browser scales the page down),
  // and enough for the current zoom when zoomed in. The same number is used zoomed and not zoomed, so reading feels even.
  const dprC = () => Math.min(window.devicePixelRatio || 1, 3)
  const baseScale = () => {
    const d = dprC()
    return Math.max(d, Math.min(2.5, Math.max(2, d * 1.5)))
  }
  const pxScale = (q) => Math.max(baseScale(), dprC() * q * 1.15)
  const setPx = () => {
    const sc = pxScale(zq)
    pwPx = Math.round(pw * sc)
    phPx = Math.round(ph * sc)
  }
  const maxQ = () => {
    const sMax = Math.min(4096 / Math.max(pw, ph, 1), Math.sqrt(9e6 / Math.max(1, pw * ph)))
    return Math.max(1, Math.min(ZCAP, sMax / (dprC() * 1.15)))
  }
  // the furthest zoom at which the pages can still be drawn sharp (a very tall page gets less than a small one)
  const zmax = () => (pw ? clamp(maxQ() * 1.15, 1.6, ZCAP) : ZCAP)
  function bounds(z) {
    const s = spreads[k] || { l: null, r: 1 }
    const pages = two ? (s.l ? 1 : 0) + (s.r ? 1 : 0) || 1 : 1
    const mx = Math.max(0, (pages * pw * z - wrap.clientWidth) / 2)
    const my = Math.max(0, (ph * z - wrap.clientHeight) / 2)
    return { mx, my }
  }
  function clampPan(o, z) {
    const b = bounds(z)
    o.x = clamp(o.x, -b.mx, b.mx)
    o.y = clamp(o.y, -b.my, b.my)
  }
  function paintZ() {
    book.style.scale = Z.z === 1 ? '' : String(Z.z)
    book.style.translate = Z.x || Z.y ? Z.x + 'px ' + Z.y + 'px' : ''
    book.style.willChange = Z.z === 1 && !zraf ? '' : 'transform, scale, translate'
  }
  function updateZUi() {
    zlbl.textContent = Math.round(T.z * 100) + '%'
    bZo.setAttribute('aria-disabled', T.z <= 1.001 ? 'true' : 'false')
    bZi.setAttribute('aria-disabled', T.z >= zmax() - 0.001 ? 'true' : 'false')
    fb.classList.toggle('cvb-fl-zoomed', zoomed())
  }
  const settleWake = () => {
    while (zwaiters.length) zwaiters.shift()()
  }
  function zloop(now) {
    const dt = Math.min(64, now - zlast)
    zlast = now
    const a = zdirect || reduced() ? 1 : 1 - Math.exp(-dt / (anchor && anchor.tau ? anchor.tau : 120))
    // zoom in log space, so in and out feel the same
    Z.z = Math.exp(Math.log(Z.z) + (Math.log(T.z) - Math.log(Z.z)) * a)
    if (anchor) {
      Z.x = anchor.fx - anchor.ux * Z.z
      Z.y = anchor.fy - anchor.uy * Z.z
    } else {
      const pa = zdirect || reduced() ? 1 : 1 - Math.exp(-dt / 140)
      Z.x += (T.x - Z.x) * pa
      Z.y += (T.y - Z.y) * pa
    }
    clampPan(Z, Z.z)
    const done = Math.abs(T.z - Z.z) < 0.0006 && (anchor ? true : Math.abs(T.x - Z.x) < 0.2 && Math.abs(T.y - Z.y) < 0.2)
    if (done) {
      Z.z = T.z
      if (anchor) {
        Z.x = anchor.fx - anchor.ux * Z.z
        Z.y = anchor.fy - anchor.uy * Z.z
        clampPan(Z, Z.z)
        T.x = Z.x
        T.y = Z.y
        anchor = null
      } else {
        Z.x = T.x
        Z.y = T.y
      }
      zraf = 0
      paintZ()
      updateZUi()
      queueQuality()
      settleWake()
      return
    }
    paintZ()
    zraf = window.requestAnimationFrame(zloop)
  }
  function zkick(direct) {
    zdirect = !!direct
    if (!zraf) {
      zlast = performance.now()
      zraf = window.requestAnimationFrame(zloop)
    }
    updateZUi()
  }
  // the page point under (fx, fy) stays under it while the zoom changes
  function zoomAt(nz, fx, fy, tau) {
    nz = clamp(nz, 1, zmax())
    const wr = wrap.getBoundingClientRect()
    const cx = wr.left + wr.width / 2
    const cy = wr.top + wr.height / 2
    const ux = (fx - cx - Z.x) / Z.z
    const uy = (fy - cy - Z.y) / Z.z
    anchor = { fx: fx - cx, fy: fy - cy, ux, uy, tau: tau || 120 }
    T.z = nz
    zkick(false)
  }
  function zoomStep(f) {
    const wr = wrap.getBoundingClientRect()
    zoomAt(T.z * f, wr.left + wr.width / 2, wr.top + wr.height / 2, 150)
  }
  function panBy(dx, dy) {
    if (anchor) {
      T.x = Z.x
      T.y = Z.y
      anchor = null
    }
    T.x += dx
    T.y += dy
    clampPan(T, T.z)
    zkick(false)
  }
  function zoomHome() {
    return new Promise((res) => {
      if (!zoomed() && Math.abs(Z.z - 1) < 0.001) return res()
      anchor = null
      T.z = 1
      T.x = 0
      T.y = 0
      zwaiters.push(res)
      zkick(false)
    }).then(() => lowerQuality())
  }
  function zoomResetNow() {
    window.cancelAnimationFrame(zraf)
    window.clearTimeout(qTimer)
    zraf = 0
    anchor = null
    Z.z = T.z = 1
    Z.x = T.x = 0
    Z.y = T.y = 0
    if (zq !== 1 && pw) {
      zq = 1
      setPx()
    }
    paintZ()
    updateZUi()
    settleWake()
  }
  // sharper pages once the zoom has settled: render the current spread at a higher resolution off screen, then swap
  const queueQuality = () => {
    window.clearTimeout(qTimer)
    qTimer = window.setTimeout(() => updateQuality(), 170)
  }
  async function lowerQuality() {
    if (zq > 1 && Z.z <= 1.02) await updateQuality(true)
  }
  async function updateQuality(force) {
    if (!on || busy || leafJ >= 0 || !spreads.length || !pw) return
    const want = Z.z <= 1.02 ? 1 : Math.min(Math.ceil(Z.z * 2) / 2, maxQ())
    if (!force && want <= zq && want > zq - 0.5) return
    if (Math.abs(want - zq) < 0.01) return
    const my = token
    const spread = spreads[k]
    const oldQ = zq
    if (Math.round(pw * pxScale(want)) === pwPx) {
      zq = want
      return
    }
    busy = true
    zq = want
    setPx()
    try {
      await Promise.all([page(spread.l), page(spread.r)])
    } catch {
      /* keep the old picture */
    }
    if (my !== token || !on || spreads[k] !== spread) {
      busy = false
      if (my === token && on) {
        zq = oldQ
        setPx()
      }
      return
    }
    for (const c of [cL, cR]) {
      c.width = pwPx
      c.height = phPx
    }
    paint(cL, spread.l)
    paint(cR, spread.r)
    busy = false
  }
  // ---- zoom input: wheel, pinch, drag, buttons, tap-free exit ------------------------------------------------
  const ptrs = new Map()
  let pinch = null
  let pan = null
  wrap.addEventListener(
    'wheel',
    (e) => {
      if (!on || !spreads.length || busy) return
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
      if (e.shiftKey && zoomed()) {
        panBy(-(e.deltaY || e.deltaX) * unit, 0)
        return
      }
      const dy = e.deltaY * unit
      zoomAt((anchor ? T.z : Z.z) * Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0018)), e.clientX, e.clientY, 110)
    },
    { passive: false },
  )
  wrap.addEventListener(
    'pointerdown',
    (e) => {
      if (!on || !spreads.length || e.button > 0) return
      if (e.target.closest && e.target.closest('.cvb-fl-bar')) return
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (ptrs.size === 2 && !busy && !(drag && (drag.started || drag.pending))) {
        // two fingers: pinch. Cancel a page turn that the first finger may have begun.
        if (drag) {
          try {
            book.releasePointerCapture(drag.id)
          } catch {
            /* ignore */
          }
          drag = null
        }
        pan = null
        const [a, b] = [...ptrs.values()]
        const wr = wrap.getBoundingClientRect()
        const mx = (a.x + b.x) / 2 - (wr.left + wr.width / 2)
        const my = (a.y + b.y) / 2 - (wr.top + wr.height / 2)
        pinch = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), z0: Z.z, ux: (mx - Z.x) / Z.z, uy: (my - Z.y) / Z.z }
        anchor = null
        T.z = Z.z
        e.stopPropagation()
        e.preventDefault()
        return
      }
      if (pinch) {
        e.stopPropagation()
        return
      }
      if (zoomed() && !busy) {
        // zoomed in: dragging moves the page instead of turning it
        pan = { id: e.pointerId, x: e.clientX, y: e.clientY, s: [[performance.now(), e.clientX, e.clientY]], moved: false }
        anchor = null
        T.x = Z.x
        T.y = Z.y
        try {
          wrap.setPointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
        wrap.classList.add('cvb-fl-panning')
        e.stopPropagation()
        e.preventDefault()
      }
    },
    true,
  )
  wrap.addEventListener(
    'pointermove',
    (e) => {
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()]
        const wr = wrap.getBoundingClientRect()
        const mx = (a.x + b.x) / 2 - (wr.left + wr.width / 2)
        const my = (a.y + b.y) / 2 - (wr.top + wr.height / 2)
        const f = Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0
        // a little give below 100% and above the maximum; it settles back when the fingers lift
        const z = clamp(pinch.z0 * f, 0.9, zmax() * 1.12)
        Z.z = z
        T.z = z
        Z.x = mx - pinch.ux * z
        Z.y = my - pinch.uy * z
        if (z >= 1) clampPan(Z, z)
        T.x = Z.x
        T.y = Z.y
        paintZ()
        zlbl.textContent = Math.round(z * 100) + '%'
        e.stopPropagation()
        e.preventDefault()
        return
      }
      if (pan && e.pointerId === pan.id) {
        const dx = e.clientX - pan.x
        const dy = e.clientY - pan.y
        pan.x = e.clientX
        pan.y = e.clientY
        if (Math.abs(dx) + Math.abs(dy) > 0) pan.moved = true
        const now = performance.now()
        pan.s.push([now, e.clientX, e.clientY])
        while (pan.s.length > 1 && now - pan.s[0][0] > 90) pan.s.shift()
        Z.x += dx
        Z.y += dy
        clampPan(Z, Z.z)
        T.x = Z.x
        T.y = Z.y
        paintZ()
        e.stopPropagation()
        e.preventDefault()
      }
    },
    true,
  )
  const endPtr = (e) => {
    const had = ptrs.delete(e.pointerId)
    if (pinch && had && ptrs.size < 2) {
      pinch = null
      T.z = clamp(Z.z, 1, zmax())
      if (T.z <= 1.02) {
        T.z = 1
        T.x = 0
        T.y = 0
      } else {
        // the zoom settles into its limits (1x to the maximum) with the page where the fingers left it
        anchor = null
        T.x = Z.x
        T.y = Z.y
        clampPan(T, T.z)
      }
      zkick(false)
      const rest1 = [...ptrs.keys()][0]
      if (rest1 !== undefined && zoomed()) {
        const p = ptrs.get(rest1)
        pan = { id: rest1, x: p.x, y: p.y, s: [[performance.now(), p.x, p.y]], moved: false }
      }
      e.stopPropagation()
      return
    }
    if (pan && e.pointerId === pan.id) {
      const d = pan
      pan = null
      wrap.classList.remove('cvb-fl-panning')
      try {
        wrap.releasePointerCapture(e.pointerId)
      } catch {
        /* ignore */
      }
      const s = d.s
      const dtm = s.length > 1 ? Math.max(1, s[s.length - 1][0] - s[0][0]) : 0
      const held = s.length ? performance.now() - s[s.length - 1][0] > 70 : true
      if (dtm && !held) {
        // let the page glide on after a flick
        const vx = (s[s.length - 1][1] - s[0][1]) / dtm
        const vy = (s[s.length - 1][2] - s[0][2]) / dtm
        T.x = Z.x + vx * 260
        T.y = Z.y + vy * 260
        clampPan(T, T.z)
        zkick(false)
      } else {
        T.x = Z.x
        T.y = Z.y
      }
      e.stopPropagation()
    }
  }
  wrap.addEventListener('pointerup', endPtr, true)
  wrap.addEventListener('pointercancel', endPtr, true)
  bZo.addEventListener('click', () => zoomStep(1 / 1.5))
  bZi.addEventListener('click', () => zoomStep(1.5))
  zlbl.addEventListener('click', () => zoomHome())
  bXfs.addEventListener('click', () => {
    const b = root.querySelector('[id$="-fs"]')
    if (b) b.click()
  })

  // ---- the toolbar slides down from the top in full screen, with pulsing hints that it (and Close) are there ---
  const tbar = root.querySelector('.' + P + '-bar')
  let tbHide = 0
  const tbShown = () => shell.classList.contains('cvb-fl-topbar')
  function showTb(v) {
    window.clearTimeout(tbHide)
    shell.classList.toggle('cvb-fl-topbar', v)
    tophint.setAttribute('aria-expanded', v ? 'true' : 'false')
  }
  function hideTbLater(ms) {
    window.clearTimeout(tbHide)
    tbHide = window.setTimeout(() => {
      if (!tbar) return
      if (tbar.matches(':hover') || tbar.contains(document.activeElement) || tbar.querySelector('[aria-expanded="true"]')) return hideTbLater(900)
      showTb(false)
    }, ms || 1100)
  }
  fb.addEventListener(
    'pointermove',
    (e) => {
      if (!immersive()) return
      if (fb.getBoundingClientRect().right - e.clientX < 64) showTb(true)
      else if (tbShown()) hideTbLater()
    },
    { passive: true },
  )
  if (tbar) {
    tbar.addEventListener('pointerenter', () => window.clearTimeout(tbHide))
    tbar.addEventListener('pointerleave', () => hideTbLater())
    tbar.addEventListener('focusin', () => {
      if (immersive()) showTb(true)
    })
    tbar.addEventListener('focusout', () => hideTbLater(1500))
  }
  tophint.addEventListener('click', (e) => {
    const v = !tbShown()
    showTb(v)
    if (v && e.pointerType === 'touch') hideTbLater(6000)
    if (v && tbar) window.setTimeout(() => { const f = tbar.querySelector('button,input,select'); if (f && e.detail === 0) f.focus() }, 60)
  })
  closehint.addEventListener('click', () => {
    const x = document.querySelector('[class$="-vb-x"]')
    const go = () => {
      if (x) x.click()
    }
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const p = document.exitFullscreen ? document.exitFullscreen() : null
      if (p && p.then) p.then(go, go)
      else go()
    } else go()
  })
  // in full screen the controls fade away when nothing moves, so the pages get the whole screen
  const wake = () => {
    fb.classList.remove('cvb-fl-idle')
    window.clearTimeout(idleTimer)
    if (!immersive()) {
      showTb(false)
      return
    }
    idleTimer = window.setTimeout(() => {
      if (immersive() && !bar.matches(':hover') && !bar.contains(document.activeElement)) fb.classList.add('cvb-fl-idle')
    }, 2600)
  }
  fb.addEventListener('pointermove', wake, { passive: true })
  fb.addEventListener('pointerdown', wake, { passive: true })
  fb.addEventListener('keydown', wake, { passive: true })
  document.addEventListener('fullscreenchange', wake)
  document.addEventListener('webkitfullscreenchange', wake)
  // ---- sizing ------------------------------------------------------------------------------------------------
  function layout() {
    const bw = wrap.clientWidth
    const bh = wrap.clientHeight
    if (!bw || !bh || !total) return false
    const nextTwo = bw >= 620
    const imm = immersive()
    const aw = bw - (nextTwo ? (imm ? 28 : 48) : imm ? 10 : 20)
    const ah = bh - (imm ? 64 : 28)
    const w = Math.floor(Math.min(aw / (nextTwo ? 2 : 1), ah / ar))
    if (w < 60) return false
    const h = Math.floor(w * ar)
    if (w === pw && h === ph && nextTwo === two) return false
    zq = 1
    const px = Math.round(w * baseScale())
    const py = Math.round(h * baseScale())
    two = nextTwo
    pw = w
    ph = h
    pwPx = px
    phPx = py
    cache.clear()
    inflight.clear()
    for (const c of [cL, cR]) {
      c.width = pwPx
      c.height = phPx
    }
    book.classList.toggle('cvb-fl-single', !two)
    book.style.setProperty('--pw', pw + 'px')
    book.style.setProperty('--ph', ph + 'px')
    book.style.setProperty('--bw', (two ? pw * 2 : pw) + 'px')
    book.style.setProperty('--spine', (two ? pw : 0) + 'px')
    return true
  }
  let ro = null
  async function relayout() {
    const cur = spreads[k] || { r: 1 }
    const p = cur.r || cur.l || 1
    token++
    window.cancelAnimationFrame(raf)
    busy = false
    drag = null
    zoomResetNow()
    if (!layout()) return
    spreads = spreadsFor()
    const i = spreadOf(p)
    rest(i)
    await Promise.all([page(spreads[k].l), page(spreads[k].r)])
    if (on) rest(k)
  }

  // ---- on and off --------------------------------------------------------------------------------------------
  async function enter() {
    if (on) return
    if (root.classList.contains(P + '-degraded')) return
    on = true
    audio()
    token++
    setToggleUi()
    shell.classList.add('cvb-flip-on')
    fb.hidden = false
    msg.hidden = false
    msg.textContent = 'Preparing the flipbook'
    book.hidden = true
    bar.hidden = true
    try {
      fb.focus({ preventScroll: true })
    } catch {
      /* ignore */
    }
    const my = token
    doc = await whenDoc(() => (totEl ? totEl.textContent.trim() : ''), 20000)
    if (my !== token || !on) return
    if (!doc) {
      msg.textContent = 'The flipbook could not open this document. Use the scrolling view.'
      return
    }
    total = doc.numPages
    try {
      const p1 = await doc.getPage(1)
      const v = p1.getViewport({ scale: 1 })
      ar = clamp(v.height / v.width, 0.6, 2)
    } catch {
      ar = 1.414
    }
    if (my !== token || !on) return
    book.hidden = false
    bar.hidden = false
    msg.hidden = true
    pw = 0
    const want = parseInt(String(num.value).replace(/[^0-9]/g, ''), 10) || 1
    spreads = []
    layout()
    spreads = spreadsFor()
    rest(spreadOf(want))
    await Promise.all([page(spreads[k].l), page(spreads[k].r)])
    if (my === token && on) rest(k)
    ro = new ResizeObserver(() => {
      if (on) relayout()
    })
    ro.observe(wrap)
  }
  function exit() {
    if (!on) return
    zoomResetNow()
    window.clearTimeout(idleTimer)
    showTb(false)
    fb.classList.remove('cvb-fl-idle')
    const cur = spreads[k] || { r: 1 }
    const p = cur.r || cur.l || 1
    on = false
    token++
    window.cancelAnimationFrame(raf)
    busy = false
    drag = null
    if (ro) ro.disconnect()
    ro = null
    fb.hidden = true
    shell.classList.remove('cvb-flip-on')
    setToggleUi()
    syncing = true
    num.value = String(p)
    num.dispatchEvent(new Event('change', { bubbles: true }))
    syncing = false
    try {
      btn.focus({ preventScroll: true })
    } catch {
      /* ignore */
    }
  }
  const toggle = () => (on ? exit() : enter())
  btn.addEventListener('click', toggle)
  if (mi) mi.addEventListener('click', toggle)
  // a page number typed while the flipbook is open moves the book
  num.addEventListener('change', () => {
    if (!on || syncing) return
    window.setTimeout(() => {
      const p = parseInt(String(num.value).replace(/[^0-9]/g, ''), 10)
      if (p) jump(p)
    }, 0)
  })
  return {
    destroy() {
      on = false
      token++
      window.clearTimeout(idleTimer)
      window.clearTimeout(qTimer)
      window.cancelAnimationFrame(zraf)
      document.removeEventListener('fullscreenchange', wake)
      document.removeEventListener('webkitfullscreenchange', wake)
      window.cancelAnimationFrame(raf)
      if (ro) ro.disconnect()
      cache.clear()
      inflight.clear()
    },
  }
}

// mount the flipbook on every reader the viewer puts into its dialog
export function watchHost(host, prefix) {
  if (prefix) P = prefix
  const live = new WeakMap()
  const add = (n) => {
    if (n && n.nodeType === 1 && n.classList.contains(P + '-page') && !live.has(n)) {
      try {
        const f = createFlipbook(n)
        if (f) live.set(n, f)
      } catch (e) {
        try {
          console.error('flipbook failed to start', e)
        } catch {
          /* ignore */
        }
      }
    }
  }
  new MutationObserver((muts) => {
    for (const m of muts) {
      m.addedNodes.forEach(add)
      m.removedNodes.forEach((n) => {
        const f = live.get(n)
        if (f) {
          f.destroy()
          live.delete(n)
        }
      })
    }
  }).observe(host, { childList: true })
  for (const n of host.children) add(n)
}
