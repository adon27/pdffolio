// Reader engine: opens one PDF with pdf.js inside the viewer dialog.
export default function startCvbEngine() {

(function(){
  var CVB_VERSION = "6.2";

  try { window.console && console.log("cvb viewbook v" + CVB_VERSION + " active") } catch(e){}

  var all = document.querySelectorAll(".cvb-page[data-pdf]");
  for(var k = 0; k < all.length; k++){
    if(all[k].className.indexOf("cvb-js") === -1){ all[k].className += " cvb-js" }
    all[k].setAttribute("data-cvb-version", CVB_VERSION);
  }

  function cvbSafeUrl(u){
    u = (u || "").trim();
    if(!u){ return "" }
    try {
      var p = new URL(u, document.baseURI).protocol;
      return (p === "http:" || p === "https:") ? u : "";
    } catch(e){ return "" }
  }
  function shown(e){ return !!(e.offsetParent || e.getClientRects().length) }
  function sweep(){
    var copies = document.querySelectorAll(".cvb-page[data-pdf]");
    for(var n = 0; n < copies.length; n++){
      var c = copies[n];
      if(c.getAttribute("data-cvb-ready") === "1" || !shown(c)){ continue }
      c.setAttribute("data-cvb-ready","1");
      try {
        boot(c);
      } catch(e){

        try { window.console && console.error("cvb boot failed:", e) } catch(x){}
        c.className += " cvb-degraded";
        var f = c.querySelector('[id="cvb-frame"]');
        var degraded = f ? cvbSafeUrl(c.getAttribute("data-pdf")) : "";
        if(f && degraded){ f.setAttribute("src", degraded + "#view=FitH") }
      }
    }
  }
  function later(){ window.setTimeout(sweep, 60) }
  sweep();

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", later);
  }
  window.addEventListener("load", later);
  window.addEventListener("resize", sweep);

  document.addEventListener("click", later, true);
  var sweeps = 0, settle = window.setInterval(function(){
    sweep();
    if(++sweeps > 3){ window.clearInterval(settle) }
  }, 600);

function boot(root){

  var LISTENERS = [], loadTask = null;
  function cvbOn(target, ev, fn, opt){
    target.addEventListener(ev, fn, opt);
    LISTENERS.push([target, ev, fn, opt]);
  }

  var URL_PDF = cvbSafeUrl(root.getAttribute("data-pdf"));

  var URL_USE = URL_PDF;
  var SRC_OK  = false;
  var DIAG    = "";
  var V       = "6.5.438";
  // pdf.js helper files (character maps, fonts, decoders): a self-hosted folder if the page set one, else the pinned npm package
  var OWN     = window.__pdffolioAssets || ("https://cdn.jsdelivr.net/npm/pdfjs-dist@" + V + "/");
  var DPR     = Math.min(window.devicePixelRatio || 1, 2);
  var MAXCV   = 3200;

  var CSS_UNITS = 96 / 72;
  var ZOOMS   = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
  var MIN_ZOOM = 0.25, MAX_ZOOM = 4;
  var MAX_READ = 1080;
  var AHEAD = 2, BEHIND = 1;
  var MOVING = 170;
  var MAXHITS = 1500;

  var SMALL = Math.min(window.innerWidth || 1024, window.screen ? (window.screen.width || 1024) : 1024) < 760;
  var PIXBUDGET = SMALL ? 11e6 : 26e6;

  function q(id, tag){
    return root.querySelector('[id="' + id + '"]') || document.createElement(tag || "span");
  }
  var shell = q("cvb-shell","div"), bar = q("cvb-bar","div");
  var body = q("cvb-body","div"), stage = q("cvb-stage","div"), docEl = q("cvb-doc","div");
  var load = q("cvb-load","div"), loadMsg = q("cvb-load-msg","p"), fill = null;
  var zOut = q("cvb-zout","button"), zSel = q("cvb-zsel","select"), zIn = q("cvb-zin","button");
  var bFit = q("cvb-fit","button");
  var num = q("cvb-num","input"), tot = q("cvb-tot","b"), live = q("cvb-live","p");
  var bSearch = q("cvb-search","button"), bThumbs = q("cvb-thumbs","button"), bFs = q("cvb-fs","button");
  var find = q("cvb-find","div"), qBox = q("cvb-q","input"), fCount = q("cvb-fn","span");
  var fPrev = q("cvb-fprev","button"), fNext = q("cvb-fnext","button"), fClose = q("cvb-fx","button");
  var rail = q("cvb-rail","div"), strip = q("cvb-strip","div");
  var railX = q("cvb-rail-x","button"), scrim = q("cvb-scrim","div");
  var bMore = q("cvb-more","button"), menu = q("cvb-menu","div");
  var bk = q("cvb-bk","span"), mz = q("cvb-mz","span"), miFsT = q("cvb-mi-fs-t","span");

  var doc = null, total = 0;
  var base = { w: 595, h: 842 };
  var sizes = [];
  var pgEls = [], pgCvs = [], pgScale = [], pgFail = [], pgTask = {};
  var thumbs = {}, tJobs = {}, thumbBtns = [];
  var zoom = 1, fitMode = "width", cur = 1;
  var busyRender = false, ready = false;
  var lastScrollAt = 0, lastScrollY = 0, scrollDir = 1;
  var index = null, indexing = null, matches = [], active = -1;
  var reduce = false;
  try {
    var mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduce = mqReduce.matches;

    if(mqReduce.addEventListener){
      cvbOn(mqReduce, "change", function(){ reduce = mqReduce.matches });
    }
  } catch(e){}
  var GAP = 16;
  try {
    var gv = parseFloat(window.getComputedStyle(root).getPropertyValue("--cvb-gap"));
    if(gv > 0){ GAP = gv }
  } catch(e){}

  var sayT = null;
  function say(msg){
    if(!live){ return }
    if(sayT){ window.clearTimeout(sayT) }
    sayT = window.setTimeout(function(){ try { live.textContent = msg } catch(e){} }, 350);
  }
  function setIcon(id, symbol){
    var svg = q(id, "svg"), use = svg.firstChild;
    if(use && use.setAttribute){ use.setAttribute("href", symbol) }
  }
  function el(tag, cls, text){
    var e = document.createElement(tag);
    if(cls){ e.className = cls }
    if(text != null){ e.textContent = text }
    return e;
  }
  function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)) }

  var chipPages = null;
  function buildChrome(){
    if(load.appendChild && !load.querySelector(".cvb-spin")){
      load.insertBefore(el("span","cvb-spin"), load.firstChild);
      var track = el("span","cvb-track");
      fill = el("span","cvb-fill");
      track.appendChild(fill);
      load.appendChild(track);
    }
    if(docEl.innerHTML === "&nbsp;" || !String(docEl.textContent || "").trim()){ docEl.innerHTML = "" }
    if(strip.innerHTML === "&nbsp;" || !String(strip.textContent || "").trim()){ strip.innerHTML = "" }
    buildZoomOptions();
    var head = q("cvb-head","header");
    if(!head.appendChild){ return }
    var lede = root.getAttribute("data-lede");
    if(lede && !head.querySelector(".cvb-lede")){
      head.appendChild(el("p","cvb-lede", lede));
    }
    var meta = (root.getAttribute("data-meta") || "").split("|");
    var wanted = 0;
    for(var i = 0; i < meta.length; i++){ if(meta[i]){ wanted++ } }
    if(head.querySelector(".cvb-chips")){
      chipPages = head.querySelector(".cvb-chips li");
    } else if(wanted){

      var ul = el("ul","cvb-chips");
      ul.appendChild(el("li", null, "40 pages"));
      chipPages = ul.firstChild;
      for(var n = 0; n < meta.length; n++){
        if(meta[n]){ ul.appendChild(el("li", null, meta[n])) }
      }
      head.appendChild(ul);
    }
  }

  function guard(pr, ms){
    return new Promise(function(res){
      var done = false;
      function fin(){ if(!done){ done = true; res() } }
      pr.then(fin, fin);
      window.setTimeout(fin, ms);
    });
  }
  function whenVisible(){
    if(!document.hidden){ return Promise.resolve() }
    return new Promise(function(res){
      function on(){
        if(!document.hidden){
          document.removeEventListener("visibilitychange", on);
          res();
        }
      }
      document.addEventListener("visibilitychange", on);
    });
  }
  function big(){
    return shell.classList.contains("cvb-cinema") ||
           (document.fullscreenElement === shell) ||
           (document.webkitFullscreenElement === shell);
  }

  function sizeOf(n){ return sizes[n - 1] || base }
  function scaleOf(){ return zoom * CSS_UNITS }
  function avail(){
    var pad = GAP * 2 + 2;
    return {
      w: Math.max(140, (stage.clientWidth || 320) - pad),
      h: Math.max(180, (stage.clientHeight || 420) - pad)
    };
  }
  function fitZoom(mode){
    var a = avail();
    var zw = Math.min(a.w, MAX_READ) / (base.w * CSS_UNITS);
    if(mode === "page"){
      var zh = a.h / (base.h * CSS_UNITS);
      return clamp(Math.min(a.w / (base.w * CSS_UNITS), zh), MIN_ZOOM, MAX_ZOOM);
    }
    return clamp(zw, MIN_ZOOM, MAX_ZOOM);
  }
  function boxOf(n){
    var s = sizeOf(n), w = Math.max(40, Math.round(s.w * scaleOf()));
    return { w: w, h: Math.max(40, Math.round(w * (s.h / s.w))) };
  }
  function sizePage(n){
    var e = pgEls[n - 1];
    if(!e){ return 0 }
    var b = boxOf(n), was = e.offsetHeight;
    e.style.width = b.w + "px";
    e.style.height = b.h + "px";
    return b.h - was;
  }
  function applyLayout(){
    for(var n = 1; n <= total; n++){ sizePage(n) }
    markPannable();
    extStale();
  }
  function markPannable(){
    stage.classList.toggle("cvb-pannable", stage.scrollWidth > stage.clientWidth + 2);
  }

  function buildDoc(){
    docEl.innerHTML = "";
    pgEls = []; pgCvs = []; pgScale = []; pgFail = []; pgTask = {};
    for(var n = 1; n <= total; n++){
      var sec = document.createElement("section");
      sec.className = "cvb-pg";
      sec.setAttribute("data-page", String(n));
      sec.setAttribute("aria-label", "Page " + n + " of " + total);
      var cv = document.createElement("canvas");
      cv.className = "cvb-cv";
      cv.width = 0; cv.height = 0;
      sec.appendChild(cv);
      docEl.appendChild(sec);
      pgEls.push(sec); pgCvs.push(cv);
      pgScale[n] = 0; pgFail[n] = 0;
    }
    applyLayout();
    watchPages();
  }

  function visRange(){
    if(!total){ return { a:1, b:1 } }
    var top = stage.scrollTop, bot = top + stage.clientHeight, a = 0, b = 0;
    for(var n = 1; n <= total; n++){
      var e = pgEls[n - 1];
      if(!e){ continue }
      var t = e.offsetTop, h = e.offsetHeight;
      if(t + h > top && t < bot){ if(!a){ a = n } b = n }
      else if(a){ break }
    }
    if(!a){ a = b = clamp(cur, 1, total) }
    return { a:a, b:b };
  }
  function pageAt(y){
    for(var n = 1; n <= total; n++){
      var e = pgEls[n - 1];
      if(!e){ continue }
      if(y < e.offsetTop + e.offsetHeight + GAP / 2){ return n }
    }
    return total || 1;
  }

  function currentPage(){
    return clamp(pageAt(stage.scrollTop + stage.clientHeight * 0.38), 1, total || 1);
  }

  function wanted(){
    var r = visRange(), list = [], seen = {}, n, k;
    function add(p){ if(p >= 1 && p <= total && !seen[p]){ seen[p] = 1; list.push(p) } }
    for(n = r.a; n <= r.b; n++){ add(n) }
    if(Date.now() - lastScrollAt < MOVING){ return list }
    var back = scrollDir < 0;
    for(k = 1; k <= (back ? BEHIND : AHEAD); k++){ add(back ? r.a - k : r.b + k) }
    for(k = 1; k <= (back ? AHEAD : BEHIND); k++){ add(back ? r.b + k : r.a - k) }
    return list;
  }
  var pumpT = null;
  function pumpSoon(ms){
    if(pumpT){ window.clearTimeout(pumpT) }
    pumpT = window.setTimeout(function(){ pumpT = null; pump() }, ms || 90);
  }
  function pump(){
    if(!doc || busyRender || !total){ return }
    var list = wanted(), s = scaleOf();
    for(var i = 0; i < list.length; i++){
      var n = list[i];
      if(pgScale[n] !== s && pgFail[n] < 2){ renderPage(n, s); return }
    }
    evict(list);
  }
  function cancelAll(){
    for(var n in pgTask){
      try { pgTask[n].cancel() } catch(e){}
    }
    pgTask = {};
  }
  function renderPage(n, s){
    var cv = pgCvs[n - 1];
    if(!cv){ return }
    busyRender = true;
    doc.getPage(n).then(function(page){
      var v1 = page.getViewport({ scale: 1 });

      var known = sizes[n - 1];
      if(!known || Math.abs(known.w - v1.width) > 0.5 || Math.abs(known.h - v1.height) > 0.5){
        sizes[n - 1] = { w: v1.width, h: v1.height };
        var e = pgEls[n - 1], above = e && (e.offsetTop + e.offsetHeight <= stage.scrollTop);
        var delta = sizePage(n);
        if(above && delta){ stage.scrollTop += delta }
      }
      if(scaleOf() !== s){ return null }
      var wantCss = sizeOf(n).w * s;
      var rs = (wantCss * DPR) / v1.width;
      var vp = page.getViewport({ scale: rs });
      if(vp.width > MAXCV || vp.height > MAXCV){
        rs = rs * Math.min(MAXCV / vp.width, MAXCV / vp.height);
        vp = page.getViewport({ scale: rs });
      }
      cv.width  = Math.max(1, Math.floor(vp.width));
      cv.height = Math.max(1, Math.floor(vp.height));
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cv.width, cv.height);
      var task = page.render({ canvasContext: ctx, viewport: vp });
      pgTask[n] = task;
      return task.promise.then(function(){
        delete pgTask[n];
        pgScale[n] = s;
        pgFail[n] = 0;
        var pe = pgEls[n - 1];
        if(pe){ pe.className = "cvb-pg cvb-on" }
        extDecorate(n, page, s);
      });
    }).then(done, function(err){

      var name = err && (err.name || err.message) ? String(err.name || err.message) : "";
      if(name.indexOf("Cancel") === -1){ pgFail[n] = (pgFail[n] || 0) + 1 }
      delete pgTask[n];
      done();
    });
    function done(){
      busyRender = false;
      window.setTimeout(pump, 0);
    }
  }

  function evict(keep){
    var live = [], px = 0, k = {}, i, n, cv;
    for(i = 0; i < keep.length; i++){ k[keep[i]] = 1 }
    for(n = 1; n <= total; n++){
      cv = pgCvs[n - 1];
      if(cv && cv.width > 1){ live.push(n); px += cv.width * cv.height }
    }
    if(px <= PIXBUDGET){ return }
    live.sort(function(a, b){ return Math.abs(b - cur) - Math.abs(a - cur) });
    for(i = 0; i < live.length && px > PIXBUDGET; i++){
      n = live[i];
      if(k[n]){ continue }
      cv = pgCvs[n - 1];
      px -= cv.width * cv.height;
      cv.width = 0; cv.height = 0;
      pgScale[n] = 0;
      if(pgEls[n - 1]){ pgEls[n - 1].className = "cvb-pg" }
    }
  }

  function thumbScroll(){
    if(strip.scrollWidth > strip.clientWidth + 2){ return { el:strip, vertical:false } }
    return { el:rail, vertical: rail.scrollHeight > rail.clientHeight + 2 };
  }
  function syncPage(){
    if(document.activeElement !== num){ num.value = String(cur) }
    var inRail = strip.contains && strip.contains(document.activeElement);
    for(var i = 0; i < thumbBtns.length; i++){
      thumbBtns[i].setAttribute("aria-current", (i + 1 === cur) ? "true" : "false");
      if(!inRail){ thumbBtns[i].tabIndex = (i + 1 === cur) ? 0 : -1 }
    }
    var act = thumbBtns[cur - 1];
    if(act && rail && !rail.hidden){
      var s = thumbScroll(), box = s.el;
      if(s.vertical){
        var lo = act.offsetTop, hi = lo + act.offsetHeight;
        if(lo < box.scrollTop || hi > box.scrollTop + box.clientHeight){
          box.scrollTop = lo - (box.clientHeight - act.offsetHeight) / 2;
        }
      } else {
        var l = act.offsetLeft, r = l + act.offsetWidth;
        if(l < box.scrollLeft || r > box.scrollLeft + box.clientWidth){
          box.scrollLeft = l - (box.clientWidth - act.offsetWidth) / 2;
        }
      }
      drawVisibleThumbs();
    }
    say("Page " + cur + " of " + total);
  }
  var sTimer = null;
  function onScroll(){

    var y = stage.scrollTop;
    if(y !== lastScrollY){ scrollDir = (y > lastScrollY) ? 1 : -1; lastScrollY = y }
    lastScrollAt = Date.now();
    if(sTimer){ return }
    sTimer = window.setTimeout(function(){
      sTimer = null;
      var n = currentPage();
      if(n !== cur){ cur = n; syncPage() }
      pump();

      pumpSoon(MOVING + 60);
    }, 80);
  }
  function goToPage(p, smooth){
    p = clamp(p | 0, 1, total || 1);
    var e = pgEls[p - 1];
    if(!e){ return }
    scrollStageTo(Math.max(0, e.offsetTop - GAP), smooth);
    cur = p; syncPage(); pumpSoon(40);
  }
  function scrollStageTo(top, smooth){
    top = Math.max(0, Math.min(top, Math.max(0, stage.scrollHeight - stage.clientHeight)));
    if(smooth && !reduce && stage.scrollTo){
      var from = stage.scrollTop;
      try {
        stage.scrollTo({ top: top, behavior: "smooth" });

        window.setTimeout(function(){
          if(Math.abs(stage.scrollTop - from) < 2 && Math.abs(top - from) > 2){
            stage.scrollTop = top;
          }
        }, 260);
        return;
      } catch(e){}
    }
    stage.scrollTop = top;
  }

  function anchorAt(clientX, clientY){
    var r = stage.getBoundingClientRect();
    var dx = (clientX == null) ? stage.clientWidth / 2 : (clientX - r.left);
    var dy = (clientY == null) ? stage.clientHeight * 0.38 : (clientY - r.top);
    var y = stage.scrollTop + dy, x = stage.scrollLeft + dx;
    var n = clamp(pageAt(y), 1, total || 1);
    var e = pgEls[n - 1];
    var f = e ? (y - e.offsetTop) / (e.offsetHeight || 1) : 0;
    var fx = stage.scrollWidth ? (x / stage.scrollWidth) : 0.5;
    return { n:n, f:f, fx:fx, dx:dx, dy:dy };
  }
  function restoreAnchor(a){
    if(!a){ return }
    var e = pgEls[a.n - 1];
    if(e){ stage.scrollTop = Math.max(0, e.offsetTop + a.f * e.offsetHeight - a.dy) }
    stage.scrollLeft = Math.max(0, a.fx * stage.scrollWidth - a.dx);
  }
  function setZoom(z, mode, a){
    if(!total){ fitMode = mode || fitMode; return }
    z = clamp(z, MIN_ZOOM, MAX_ZOOM);
    var same = Math.abs(z - zoom) < 0.0005 && (mode || null) === fitMode;
    fitMode = mode || null;
    if(same){ updateZoomUI(); return }
    if(!a){ a = anchorAt(null, null) }
    cancelAll();
    zoom = z;
    applyLayout();
    restoreAnchor(a);
    cur = currentPage();
    syncPage();
    updateZoomUI();
    pumpSoon(110);
  }
  function applyFit(mode){ setZoom(fitZoom(mode), mode, anchorAt(null, null)) }
  function stepZoom(dir){
    var i, t = null;
    if(dir > 0){
      for(i = 0; i < ZOOMS.length; i++){ if(ZOOMS[i] > zoom + 0.005){ t = ZOOMS[i]; break } }
      if(t === null){ t = MAX_ZOOM }
    } else {
      for(i = ZOOMS.length - 1; i >= 0; i--){ if(ZOOMS[i] < zoom - 0.005){ t = ZOOMS[i]; break } }
      if(t === null){ t = MIN_ZOOM }
    }
    setZoom(t, null, anchorAt(null, null));
  }
  function buildZoomOptions(){
    if(!zSel.appendChild || zSel.getAttribute("data-built") === "1"){ return }
    zSel.innerHTML = "";
    function add(v, label){
      var o = document.createElement("option");
      o.value = v; o.textContent = label;
      zSel.appendChild(o);
      return o;
    }
    add("width", "Fit width");
    add("page", "Fit page");
    for(var i = 0; i < ZOOMS.length; i++){
      add(String(ZOOMS[i]), Math.round(ZOOMS[i] * 100) + "%");
    }
    zSel.setAttribute("data-built","1");
  }
  function updateZoomUI(){
    var custom = zSel.querySelector ? zSel.querySelector('option[value="custom"]') : null;
    var exact = null, i;
    if(!fitMode){
      for(i = 0; i < ZOOMS.length; i++){
        if(Math.abs(ZOOMS[i] - zoom) < 0.005){ exact = String(ZOOMS[i]); break }
      }
    }
    if(fitMode || exact){
      if(custom && custom.parentNode){ custom.parentNode.removeChild(custom) }
      try { zSel.value = fitMode || exact } catch(e){}
    } else if(zSel.appendChild){
      if(!custom){
        custom = document.createElement("option");
        custom.value = "custom";
        zSel.appendChild(custom);
      }
      custom.textContent = Math.round(zoom * 100) + "%";
      try { zSel.value = "custom" } catch(e){}
    }
    zOut.disabled = zoom <= MIN_ZOOM + 0.001;
    zIn.disabled  = zoom >= MAX_ZOOM - 0.001;
    mz.textContent = Math.round(zoom * 100) + "%";
    var mOut = menu.querySelector ? menu.querySelector('[data-act="zout"]') : null;
    var mIn  = menu.querySelector ? menu.querySelector('[data-act="zin"]')  : null;
    if(mOut){ mOut.disabled = zOut.disabled }
    if(mIn){ mIn.disabled = zIn.disabled }
  }

  function buildRail(){
    strip.innerHTML = "";
    thumbBtns = [];
    for(var p = 1; p <= total; p++){
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cvb-thumb";
      b.setAttribute("data-p", String(p));
      b.setAttribute("aria-label", "Go to page " + p);
      b.setAttribute("aria-current", p === cur ? "true" : "false");

      b.tabIndex = (p === cur) ? 0 : -1;
      var skel = document.createElement("span");
        skel.className = "cvb-tskel";
        b.appendChild(skel);
        var num = document.createElement("span");
        num.className = "cvb-tn";
        num.textContent = String(p);
        b.appendChild(num);
      strip.appendChild(b);
      thumbBtns.push(b);
    }
    cvbOn(strip, "click", function(ev){
      var t = ev.target;
      while(t && t !== strip && !t.getAttribute("data-p")){ t = t.parentNode }
      if(t && t.getAttribute("data-p")){ goToPage(parseInt(t.getAttribute("data-p"), 10), true) }
    });

    cvbOn(strip, "keydown", function(ev){
      var i = thumbBtns.indexOf(document.activeElement);
      if(i === -1){ return }
      var k = ev.key, to = -1;
      if(k === "ArrowDown" || k === "ArrowRight"){ to = i + 1 }
      else if(k === "ArrowUp" || k === "ArrowLeft"){ to = i - 1 }
      else if(k === "Home"){ to = 0 }
      else if(k === "End"){ to = thumbBtns.length - 1 }
      else { return }
      ev.preventDefault();
      focusThumb(clamp(to, 0, thumbBtns.length - 1));
    });
    var tScroll = null;
    function onRailScroll(){
      if(tScroll){ window.clearTimeout(tScroll) }
      tScroll = window.setTimeout(drawVisibleThumbs, 90);
    }

    cvbOn(rail, "scroll", onRailScroll, { passive:true });
    cvbOn(strip, "scroll", onRailScroll, { passive:true });
    drawVisibleThumbs();
  }
  function focusThumb(i){
    var b = thumbBtns[i];
    if(!b){ return }
    for(var j = 0; j < thumbBtns.length; j++){ thumbBtns[j].tabIndex = (j === i) ? 0 : -1 }
    try { b.focus({ preventScroll:true }) } catch(e){ try { b.focus() } catch(x){} }
    drawVisibleThumbs();
  }
  function drawThumb(btn){
    var p = parseInt(btn.getAttribute("data-p"), 10);
    if(!doc || thumbs[p] || tJobs[p]){ return }
    tJobs[p] = doc.getPage(p).then(function(page){
      var v1 = page.getViewport({ scale: 1 });
      var w = Math.max(48, btn.clientWidth || 120);
      var vp = page.getViewport({ scale: (w * Math.min(DPR, 2)) / v1.width });
      var cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.floor(vp.width));
      cv.height = Math.max(1, Math.floor(vp.height));
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
      return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function(){
        thumbs[p] = true;
        var skel = btn.querySelector(".cvb-tskel");
        if(skel){ btn.replaceChild(cv, skel) }
      });
    })["catch"](function(){ delete tJobs[p] });
  }

  function drawVisibleThumbs(){
    if(!doc || rail.hidden){ return }
    var s = thumbScroll(), box = s.el, lo, hi, i, b;
    if(s.vertical){
      lo = box.scrollTop - 400; hi = box.scrollTop + box.clientHeight + 400;
      for(i = 0; i < thumbBtns.length; i++){
        b = thumbBtns[i];
        if(b.offsetTop + b.offsetHeight >= lo && b.offsetTop <= hi){ drawThumb(b) }
      }
    } else {
      lo = box.scrollLeft - 280; hi = box.scrollLeft + box.clientWidth + 280;
      for(i = 0; i < thumbBtns.length; i++){
        b = thumbBtns[i];
        if(b.offsetLeft + b.offsetWidth >= lo && b.offsetLeft <= hi){ drawThumb(b) }
      }
    }
  }

  function indexPage(pg, tc){
    var vp = pg.getViewport({ scale: 1 });
    var W = vp.width || 1, H = vp.height || 1;
    var text = "", items = [], list = (tc && tc.items) || [];
    var Util = (window.pdfjsLib && window.pdfjsLib.Util) || null;
    for(var i = 0; i < list.length; i++){
      var it = list[i];
      var s = (it && it.str != null) ? String(it.str) : "";
      var start = text.length;
      text += s;
      var rect = null;
      if(s && Util && it.transform){
        try {
          var tx = Util.transform(vp.transform, it.transform);
          var fh = Math.sqrt(tx[2] * tx[2] + tx[3] * tx[3]) || 10;
          rect = { x: tx[4] / W, y: (tx[5] - fh) / H, w: (it.width || 0) / W, h: fh / H };
        } catch(e){ rect = null }
      }
      if(s){ items.push({ s:start, e:text.length, r:rect }) }
      if(it && it.hasEOL){ text += " " }
    }
    return { low: text.toLowerCase(), items: items };
  }
  function buildIndex(){
    if(index){ return Promise.resolve(index) }
    if(indexing){ return indexing }
    var out = [], chain = Promise.resolve();
    function step(p){
      return function(){
        if(!doc){ return null }
        fCount.textContent = "Reading " + p + "/" + total;
        return doc.getPage(p).then(function(pg){
          return pg.getTextContent().then(function(tc){ out[p - 1] = indexPage(pg, tc) });
        })["catch"](function(){ out[p - 1] = { low:"", items:[] } });
      };
    }
    for(var p = 1; p <= total; p++){ chain = chain.then(step(p)) }
    indexing = chain.then(function(){ index = out; indexing = null; return out });
    return indexing;
  }
  function rectsFor(m){
    var pg = index && index[m.page - 1], out = [];
    if(!pg){ return out }
    for(var i = 0; i < pg.items.length; i++){
      var it = pg.items[i];
      if(it.e <= m.s || it.s >= m.e || !it.r){ continue }
      var len = it.e - it.s;
      if(len <= 0){ continue }
      var a = Math.max(m.s, it.s) - it.s;
      var b = Math.min(m.e, it.e) - it.s;
      out.push({
        x: it.r.x + it.r.w * (a / len),
        y: it.r.y,
        w: Math.max(0.002, it.r.w * ((b - a) / len)),
        h: it.r.h
      });
    }
    return out;
  }
  function clearHl(){
    for(var n = 1; n <= total; n++){
      var e = pgEls[n - 1];
      if(!e){ continue }
      var lay = e.querySelector(".cvb-hlw");
      if(lay){ e.removeChild(lay) }
    }
  }
  function paintHl(){
    clearHl();
    if(!matches.length){ return }
    var byPage = {}, i, p;
    for(i = 0; i < matches.length; i++){
      p = matches[i].page;
      if(!byPage[p]){ byPage[p] = [] }
      byPage[p].push(i);
    }
    for(p in byPage){
      var e = pgEls[(p | 0) - 1];
      if(!e){ continue }
      var lay = document.createElement("div");
      lay.className = "cvb-hlw";
      var ids = byPage[p];
      for(i = 0; i < ids.length; i++){
        var rs = rectsFor(matches[ids[i]]);
        for(var j = 0; j < rs.length; j++){
          var d = document.createElement("div");
          d.className = "cvb-hl" + (ids[i] === active ? " cvb-hl-on" : "");
          d.style.left = (rs[j].x * 100) + "%";
          d.style.top = (rs[j].y * 100) + "%";
          d.style.width = (rs[j].w * 100) + "%";
          d.style.height = (rs[j].h * 100) + "%";
          lay.appendChild(d);
        }
      }
      e.appendChild(lay);
    }
  }
  function updateFn(){
    if(!qBox.value){ fCount.textContent = ""; return }
    if(!matches.length){ fCount.textContent = "No results"; return }
    fCount.textContent = (active + 1) + " of " + matches.length + (matches.length >= MAXHITS ? "+" : "");
  }
  function runSearch(){
    var needle = String(qBox.value || "").toLowerCase();
    matches = []; active = -1;
    if(!needle || !index){ paintHl(); updateFn(); return }
    for(var p = 0; p < index.length && matches.length < MAXHITS; p++){
      var pg = index[p];
      if(!pg || !pg.low){ continue }
      var from = 0, at;
      while((at = pg.low.indexOf(needle, from)) !== -1){
        matches.push({ page: p + 1, s: at, e: at + needle.length });
        from = at + needle.length;
        if(matches.length >= MAXHITS){ break }
      }
    }
    if(matches.length){ goToMatch(0) } else { paintHl(); updateFn() }
  }
  function goToMatch(i){
    if(!matches.length){ return }
    active = (i + matches.length) % matches.length;
    var m = matches[active];
    paintHl();
    updateFn();
    var e = pgEls[m.page - 1];
    if(e){
      var rs = rectsFor(m);
      var y = e.offsetTop + (rs.length ? rs[0].y * e.offsetHeight : 0) - stage.clientHeight * 0.3;
      scrollStageTo(Math.max(0, y), true);
      cur = m.page; syncPage(); pumpSoon(40);
    }
    say("Result " + (active + 1) + " of " + matches.length + ", page " + m.page);
  }
  var findT = null;
  function scheduleSearch(){
    if(findT){ window.clearTimeout(findT) }
    findT = window.setTimeout(function(){
      findT = null;
      if(!doc){ return }
      if(!String(qBox.value || "")){ matches = []; active = -1; paintHl(); updateFn(); return }
      fCount.textContent = "Searching";
      buildIndex().then(runSearch, function(){ fCount.textContent = "Search unavailable" });
    }, 240);
  }
  function openFind(on){
    find.hidden = !on;
    bSearch.setAttribute("aria-pressed", on ? "true" : "false");
    if(on){
      try { qBox.focus() } catch(e){}
      if(qBox.value){ scheduleSearch() }
    } else {
      matches = []; active = -1;
      clearHl(); fCount.textContent = "";
      try { stage.focus({ preventScroll:true }) } catch(e){ try { stage.focus() } catch(x){} }
    }
  }

  zOut.onclick = function(){ stepZoom(-1) };
  zIn.onclick  = function(){ stepZoom(1) };
  bFit.onclick = function(){ applyFit("width") };
  cvbOn(zSel, "change", function(){
    var v = zSel.value;
    if(v === "width" || v === "page"){ applyFit(v) }
    else if(v !== "custom"){ setZoom(parseFloat(v), null, anchorAt(null, null)) }
  });

  cvbOn(num, "keydown", function(ev){
    if(ev.key === "Enter"){ ev.preventDefault(); commitNum() }
  });
  cvbOn(num, "change", commitNum);
  cvbOn(num, "blur", commitNum);
  function commitNum(){
    if(!doc){ return }
    var v = parseInt(String(num.value).replace(/[^0-9]/g, ""), 10);
    if(!v){
      num.value = String(cur);
      return;
    }
    var t = clamp(v, 1, total);
    num.value = String(t);
    goToPage(t, true);
  }

  function setRail(open){
    rail.hidden = !open;
    scrim.hidden = !open;
    bThumbs.setAttribute("aria-pressed", open ? "true" : "false");
    var mi = menu.querySelector ? menu.querySelector('[data-act="thumbs"]') : null;
    if(mi){ mi.setAttribute("aria-pressed", open ? "true" : "false") }
    window.setTimeout(function(){

      if(fitMode){ setZoom(fitZoom(fitMode), fitMode, anchorAt(null, null)) } else { markPannable() }
      if(open){ syncPage(); drawVisibleThumbs() }
      pump();
    }, 30);
  }
  bThumbs.onclick = function(){ setRail(rail.hidden) };
  railX.onclick = function(){ setRail(false) };
  cvbOn(scrim, "click", function(){ setRail(false) });

  function openMenu(on){
    menu.hidden = !on;
    bMore.setAttribute("aria-expanded", on ? "true" : "false");
    if(on){
      var first = menu.querySelector ? menu.querySelector(".cvb-mb,.cvb-mi") : null;

      if(first){ try { first.focus({ preventScroll:true }) } catch(e){ try { first.focus() } catch(x){} } }
    }
  }
  bMore.onclick = function(ev){ ev.stopPropagation(); openMenu(menu.hidden) };
  cvbOn(menu, "click", function(ev){
    var t = ev.target;
    while(t && t !== menu && !t.getAttribute("data-act")){ t = t.parentNode }
    var act = t && t.getAttribute ? t.getAttribute("data-act") : null;
    if(!act){ return }
    if(act === "zin"){ stepZoom(1); return }
    if(act === "zout"){ stepZoom(-1); return }
    openMenu(false);
    if(act === "fitw"){ applyFit("width") }
    else if(act === "fitp"){ applyFit("page") }
    else if(act === "search"){ openFind(true) }
    else if(act === "thumbs"){ setRail(rail.hidden) }
    else if(act === "fs"){ bFs.onclick() }
    else if(act === "dl"){ q("cvb-dl","a").click() }
  });

  cvbOn(document, "click", function(ev){
    if(menu.hidden){ return }
    if(menu.contains && (menu.contains(ev.target) || bMore.contains(ev.target))){ return }
    openMenu(false);
  });

  bSearch.onclick = function(){ openFind(find.hidden) };
  fClose.onclick = function(){ openFind(false) };
  fNext.onclick = function(){ if(matches.length){ goToMatch(active + 1) } };
  fPrev.onclick = function(){ if(matches.length){ goToMatch(active - 1) } };
  cvbOn(qBox, "input", scheduleSearch);
  cvbOn(qBox, "keydown", function(ev){
    if(ev.key === "Enter"){
      ev.preventDefault();
      if(matches.length){ goToMatch(active + (ev.shiftKey ? -1 : 1)) } else { scheduleSearch() }
    } else if(ev.key === "Escape"){
      ev.preventDefault(); openFind(false);
    }
  });

  bFs.onclick = function(){
    var on = big();
    if(on){
      if(document.fullscreenElement){ document.exitFullscreen() }
      else if(document.webkitFullscreenElement){ document.webkitExitFullscreen() }
      shell.classList.remove("cvb-cinema");
      afterFs(false);
    } else {
      var req = shell.requestFullscreen || shell.webkitRequestFullscreen;
      if(req){
        try {
          var r = req.call(shell);
          if(r && r["catch"]){ r["catch"](cinema) }
        } catch(e){ cinema() }
      } else { cinema() }
      afterFs(true);
    }
    function cinema(){ shell.classList.add("cvb-cinema"); afterFs(true) }
  };
  function afterFs(on){
    q("cvb-fs-t").textContent = on ? "Exit full screen" : "Full screen";
    miFsT.textContent = on ? "Exit full screen" : "Full screen";
    bFs.setAttribute("title", on ? "Exit full screen" : "Enter full screen");
    setIcon("cvb-fs-i", on ? "#cvb-i-exit" : "#cvb-i-full");
    say(on ? "Full screen" : "Full screen closed");
    window.setTimeout(function(){
      if(!doc){ return }
      if(fitMode){ setZoom(fitZoom(fitMode), fitMode, anchorAt(null, null)) }
      else { markPannable() }
      pump();
    }, 120);
  }
  ["fullscreenchange","webkitfullscreenchange"].forEach(function(ev){
    cvbOn(document, ev, function(){ afterFs(big()) });
  });

  function typing(t){
    if(!t || !t.tagName){ return false }
    var n = t.tagName.toLowerCase();
    return n === "input" || n === "textarea" || n === "select" || t.isContentEditable;
  }
  cvbOn(shell, "keydown", function(ev){
    var k = ev.key;
    if((ev.ctrlKey || ev.metaKey) && (k === "f" || k === "F")){
      ev.preventDefault(); openFind(true); return;
    }
    if(k === "Escape"){

      if(!menu.hidden){ ev.preventDefault(); ev.stopPropagation(); openMenu(false); try { bMore.focus() } catch(e){} return }
      if(!rail.hidden && scrim.offsetParent){ ev.preventDefault(); ev.stopPropagation(); setRail(false); return }
      if(!find.hidden){ ev.preventDefault(); ev.stopPropagation(); openFind(false); return }
      if(shell.classList.contains("cvb-cinema")){
        ev.preventDefault();
        ev.stopPropagation();
        shell.classList.remove("cvb-cinema");
        afterFs(false);
        return;
      }
    }
    if(typing(ev.target)){ return }
    var step = Math.max(80, stage.clientHeight * 0.9);
    if(k === "PageDown" || k === " " || k === "Spacebar"){ ev.preventDefault(); scrollStageTo(stage.scrollTop + step, false) }
    else if(k === "PageUp"){ ev.preventDefault(); scrollStageTo(stage.scrollTop - step, false) }
    else if(k === "ArrowDown"){ ev.preventDefault(); scrollStageTo(stage.scrollTop + 90, false) }
    else if(k === "ArrowUp"){ ev.preventDefault(); scrollStageTo(stage.scrollTop - 90, false) }
    else if(k === "Home"){ ev.preventDefault(); scrollStageTo(0, false) }
    else if(k === "End"){ ev.preventDefault(); scrollStageTo(stage.scrollHeight, false) }
    else if(k === "+" || k === "="){ ev.preventDefault(); stepZoom(1) }
    else if(k === "-" || k === "_"){ ev.preventDefault(); stepZoom(-1) }
    else if(k === "0"){ ev.preventDefault(); applyFit("width") }
  });
  shell.setAttribute("tabindex","-1");

  cvbOn(stage, "wheel", function(ev){
    if(!(ev.ctrlKey || ev.metaKey) || !doc){ return }
    ev.preventDefault();
    var f = Math.exp(-(ev.deltaY || 0) * 0.0022);
    setZoom(zoom * f, null, anchorAt(ev.clientX, ev.clientY));
  }, { passive:false });

  var pinchOn = false, pinchDist = 0, pinchFrom = 1, pinchLive = 1, pinchX = 0, pinchY = 0;
  function touchDist(a, b){
    var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function pinchOrigin(){
    var r = docEl.getBoundingClientRect();
    return (pinchX - r.left) + "px " + (pinchY - r.top) + "px";
  }
  function endPinch(){
    if(!pinchOn){ return }
    pinchOn = false;
    docEl.style.willChange = "";
    docEl.style.transform = "";
    docEl.style.transformOrigin = "";
    setZoom(pinchLive, null, anchorAt(pinchX, pinchY));
  }
  cvbOn(stage, "touchstart", function(ev){

    if(pinchOn && ev.touches.length !== 2){ endPinch(); return }
    if(ev.touches.length !== 2 || !doc){ return }
    ev.preventDefault();
    pinchOn = true;
    pinchDist = touchDist(ev.touches[0], ev.touches[1]) || 1;
    pinchFrom = zoom;
    pinchLive = zoom;
    pinchX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
    pinchY = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
    docEl.style.willChange = "transform";
  }, { passive:false });
  cvbOn(stage, "touchmove", function(ev){
    if(!pinchOn || ev.touches.length !== 2){ return }
    ev.preventDefault();
    var d = touchDist(ev.touches[0], ev.touches[1]) || 1;
    pinchLive = clamp(pinchFrom * (d / pinchDist), MIN_ZOOM, MAX_ZOOM);
    pinchX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
    pinchY = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
    docEl.style.transformOrigin = pinchOrigin();
    docEl.style.transform = "scale(" + (pinchLive / (zoom || 1)) + ")";
  }, { passive:false });
  cvbOn(stage, "touchend", function(ev){
    if(pinchOn && ev.touches.length < 2){ endPinch() }
  }, { passive:true });
  cvbOn(stage, "touchcancel", function(){
    if(pinchOn){
      pinchOn = false;
      docEl.style.willChange = "";
      docEl.style.transform = "";
      docEl.style.transformOrigin = "";
    }
  }, { passive:true });

  var tapAt = 0, tapX = 0, tapY = 0, tapStart = null, tapMulti = false, lastDouble = 0;
  function toggleZoomAt(x, y){
    if(!doc){ return }
    var fit = fitZoom("width");
    if(zoom > fit * 1.15){ setZoom(fit, "width", anchorAt(x, y)) }
    else { setZoom(Math.min(fit * 2, MAX_ZOOM), null, anchorAt(x, y)) }
    lastDouble = Date.now();
  }
  function onControl(t){ return !!(t && t.closest && t.closest("button,a,input,select,textarea")) }
  cvbOn(stage, "touchstart", function(ev){
    if(ev.touches.length > 1){ tapMulti = true; tapStart = null; tapAt = 0; return }
    tapMulti = false;
    var t0 = ev.touches[0];
    tapStart = t0 ? { x:t0.clientX, y:t0.clientY, t:Date.now(), target:ev.target } : null;
  }, { passive:true });
  cvbOn(stage, "touchend", function(ev){
    if(tapMulti){ if(ev.touches.length === 0){ tapMulti = false } tapAt = 0; return }
    if(!tapStart || ev.touches.length){ return }
    var c = ev.changedTouches[0], s = tapStart, now = Date.now();
    tapStart = null;
    if(!c || Math.abs(c.clientX - s.x) > 12 || Math.abs(c.clientY - s.y) > 12 || now - s.t > 350 || onControl(s.target)){ tapAt = 0; return }
    if(tapAt && now - tapAt < 320 && Math.abs(c.clientX - tapX) < 40 && Math.abs(c.clientY - tapY) < 40){
      tapAt = 0;
      toggleZoomAt(c.clientX, c.clientY);
    } else {
      tapAt = now; tapX = c.clientX; tapY = c.clientY;
    }
  }, { passive:true });
  cvbOn(stage, "touchcancel", function(){ tapStart = null; tapAt = 0 }, { passive:true });
  cvbOn(stage, "dblclick", function(ev){
    if(onControl(ev.target) || (ev.target.closest && ev.target.closest(".cvb-tl span"))){ return }
    ev.preventDefault();
    if(Date.now() - lastDouble < 600){ return }
    toggleZoomAt(ev.clientX, ev.clientY);
  });

  var panning = false, panX = 0, panY = 0;
  cvbOn(stage, "mousedown", function(ev){
    if(ev.button !== 0 || !stage.classList.contains("cvb-pannable")){ return }
    if(ev.target && ev.target.closest && ev.target.closest("button,a,input,select,.cvb-tl span")){ return }
    panning = true; panX = ev.clientX; panY = ev.clientY;
    stage.classList.add("cvb-grabbing");
    ev.preventDefault();
  });
  cvbOn(window, "mousemove", function(ev){
    if(!panning){ return }
    stage.scrollLeft -= (ev.clientX - panX);
    stage.scrollTop  -= (ev.clientY - panY);
    panX = ev.clientX; panY = ev.clientY;
  });
  cvbOn(window, "mouseup", function(){
    panning = false; stage.classList.remove("cvb-grabbing");
  });

  cvbOn(stage, "scroll", onScroll, { passive:true });

  var io = null;
  function watchPages(){
    try {
      if(io){ io.disconnect() }
      if(!window.IntersectionObserver){ return }
      io = new window.IntersectionObserver(function(){ pumpSoon(30) },
        { root: stage, rootMargin: "220px 0px 220px 0px", threshold: 0 });
      for(var n = 0; n < pgEls.length; n++){ io.observe(pgEls[n]) }
    } catch(e){ io = null }
  }

  var rt = null;
  cvbOn(window, "resize", function(){
    if(rt){ window.clearTimeout(rt) }
    rt = window.setTimeout(function(){
      if(!doc){ return }
      if(fitMode){ setZoom(fitZoom(fitMode), fitMode, anchorAt(null, null)) }
      else { markPannable(); pump() }
      drawVisibleThumbs();
    }, 200);
  });

  function fallback(msg){
    if(ready){ return }
    load.hidden = true;

    root.className += " cvb-degraded";
    q("cvb-fb-msg").textContent = msg ||
      "The document viewer could not start in this browser, so the document is embedded below. If the frame stays blank your browser is blocking embedded PDFs - use the buttons above to read it.";

    if(SRC_OK){
      q("cvb-frame").setAttribute("src", URL_USE + "#view=FitH");
    } else {
      root.className += " cvb-noframe";
    }

    try {
      var note = q("cvb-fb-msg").parentNode;
      if(note && note.appendChild && !note.querySelector(".cvb-diag")){
        note.appendChild(el("p","cvb-diag", DIAG));
      }
    } catch(e){}
  }

  function firstPaint(){

    return new Promise(function(res){
      var tries = 0;
      (function check(){
        if(!doc){ res(); return }
        if(pgScale[cur] === scaleOf()){ res(); return }
        if(++tries > 400){ res(); return }
        pump();
        window.setTimeout(check, 60);
      })();
    });
  }
  function bufToB64(buf){
    var bytes = new Uint8Array(buf), bin = "", i;
    for(i = 0; i < bytes.length; i++){ bin += String.fromCharCode(bytes[i]) }
    return window.btoa(bin);
  }

  function verifiedWorkerSrc(src){
    if(!src.workerIntegrity || !window.fetch || !window.crypto || !window.crypto.subtle){
      return Promise.resolve(null);
    }
    return fetch(src.worker, { credentials: "omit" }).then(function(res){
      if(!res || !res.ok){ return null }
      return res.arrayBuffer().then(function(buf){
        return window.crypto.subtle.digest("SHA-512", buf).then(function(digest){
          var want = src.workerIntegrity.replace(/^sha512-/, "");
          if(bufToB64(digest) !== want){
            try {
              window.console && console.warn(
                "cvb: pdf.worker.min.js from " + src.worker +
                " failed its integrity check - refusing to run it");
            } catch(e){}
            return null;
          }
          return URL.createObjectURL(new Blob([buf], { type: "application/javascript" }));
        });
      });
    })["catch"](function(){ return null });
  }

  function start(src){
    var lib = window.pdfjsLib;
    if(!lib || !lib.getDocument){ fallback(libBlocked); return }
    verifiedWorkerSrc(src).then(function(workerSrc){
      if(workerSrc === null){
        fallback("This document's viewer library failed a safety check here, so the document is embedded below.");
        return;
      }
      try { lib.GlobalWorkerOptions.workerSrc = workerSrc } catch(e){}
      startWithWorker(src);
    });
  }

  // A card may carry the document's fingerprint (data-pdf-sha256="sha256-<base64>"). Then the file is downloaded in
  // full, its SHA-256 is worked out here, and the viewer opens it only if the two match. Any failure refuses the
  // document: nothing is embedded and no link to it is left on screen.
  function refuse(msg){
    if(ready){ return }
    load.hidden = true;
    root.className += " cvb-degraded cvb-refused";
    q("cvb-fb-msg").textContent = msg;
    try { q("cvb-frame").removeAttribute("src") } catch(e){}
    var as = root.querySelectorAll("a[href]");
    for(var i = 0; i < as.length; i++){ as[i].removeAttribute("href"); as[i].removeAttribute("download") }
  }
  var refusedMsg = "This document could not be verified, so it has not been opened. Please tell the website team.";

  function readAll(r){
    var total = parseInt(r.headers.get("content-length") || "0", 10);
    if(!r.body || !r.body.getReader){ return r.arrayBuffer() }
    var rd = r.body.getReader(), chunks = [], got = 0;
    function pull(){
      return rd.read().then(function(x){
        if(x.done){
          var all = new Uint8Array(got), at = 0;
          for(var i = 0; i < chunks.length; i++){ all.set(chunks[i], at); at += chunks[i].length }
          return all.buffer;
        }
        chunks.push(x.value); got += x.value.length;
        try {
          if(total){
            var pc = Math.max(2, Math.min(100, Math.round((got / total) * 100)));
            if(fill){ fill.style.width = pc + "%" }
            loadMsg.textContent = "Loading the document - " + pc + "%";
          } else {
            loadMsg.textContent = "Loading the document";
          }
        } catch(e){}
        return pull();
      });
    }
    return pull();
  }

  function loadVerified(want){
    return new Promise(function(res, rej){
      var m = /^sha256-([A-Za-z0-9+/]{43}=)$/.exec(String(want).trim());
      if(!m || !window.crypto || !window.crypto.subtle || !window.fetch){ rej(new Error("cannot verify")); return }
      var timer = window.setTimeout(function(){ rej(new Error("timeout")) }, 45000);
      fetch(URL_USE, { credentials: "omit" }).then(function(r){
        if(!r.ok){ throw new Error("status " + r.status) }
        return readAll(r);
      }).then(function(buf){
        return window.crypto.subtle.digest("SHA-256", buf).then(function(d){
          window.clearTimeout(timer);
          if(bufToB64(d) !== m[1]){ throw new Error("fingerprint mismatch") }
          res(new Uint8Array(buf));
        });
      })["catch"](function(e){ window.clearTimeout(timer); rej(e) });
    });
  }

  function startWithWorker(src){
    var lib = window.pdfjsLib;
    var want = root.getAttribute("data-pdf-sha256");
    if(want === null){ openTask(lib, src, { url: URL_USE }); return }
    loadVerified(want).then(function(bytes){
      openTask(lib, src, { data: bytes });
    }, function(err){
      try { window.console && console.warn("cvb: " + (err && err.message)) } catch(e){}
      refuse(refusedMsg);
    });
  }

  function openTask(lib, src, source){
    var task;
    try {
      var opts = {
        cMapUrl: src.cmaps,
        cMapPacked: true,
        standardFontDataUrl: src.fonts,
        wasmUrl: src.wasm,

        isEvalSupported: false
      };
      for(var k in source){ if(Object.prototype.hasOwnProperty.call(source, k)){ opts[k] = source[k] } }
      task = lib.getDocument(opts);
      loadTask = task;
    } catch(e){ fallback(); return }

    var watchdog = window.setTimeout(function(){
      fallback("This document is taking too long to load here, so it is embedded below.");
    }, 30000);

    function mb(bytes){ return (Math.round(bytes / 104857.6) / 10) + " MB" }
    task.onProgress = function(p){
      try {
        if(!p || !p.loaded || ready){ return }
        if(p.total){
          var pc = Math.max(2, Math.min(100, Math.round((p.loaded / p.total) * 100)));
          if(fill){ fill.style.width = pc + "%" }
          loadMsg.textContent = "Loading the document - " + pc +
            "% (" + mb(p.loaded) + " of " + mb(p.total) + ")";
        } else {

          if(fill){ fill.className = "cvb-fill cvb-fill-idle" }
          loadMsg.textContent = "Loading the document - " + mb(p.loaded);
        }
      } catch(e){}
    };

    task.promise.then(function(pdf){
      doc = pdf;
      total = pdf.numPages;
      try {
        tot.textContent = String(total);
        num.setAttribute("max", String(total));
        if(chipPages){ chipPages.textContent = total + " pages" }
        if(fill){ fill.className = "cvb-fill"; fill.style.width = "100%" }
        loadMsg.textContent = "Preparing " + total + " pages";
      } catch(e){}
      return pdf.getPage(1);
    }).then(function(p1){
      var vp = p1.getViewport({ scale: 1 });
      base = { w: vp.width, h: vp.height };
      sizes[0] = { w: vp.width, h: vp.height };
      if(window.innerWidth >= 900){
        rail.hidden = false;
        bThumbs.setAttribute("aria-pressed","true");
      }
      buildDoc();
      buildRail();
      extLoaded();

      fitMode = "width";
      zoom = fitZoom("width");
      applyLayout();
      updateZoomUI();
      var open = 1;
      var m = /(?:^|[#&])cvb-p([0-9]+)/.exec(window.location.hash || "");
      if(m){ open = clamp(parseInt(m[1], 10), 1, total) }
      var startPage = parseInt(root.getAttribute("data-start-page") || "0", 10);
      if(startPage > 0){ open = clamp(startPage, 1, total) }

      return whenVisible().then(function(){
        if(open > 1){ goToPage(open, false) }
        cur = currentPage();
        syncPage();
        pump();
        return guard(firstPaint(), 20000).then(function(){
          // The first jump used page sizes from before the layout settled, so it can land a little short. Until the reader
          // moves the document themself, check again as the layout settles and put the chosen page back where it belongs.
          if(open > 1){
            var moved = false, wanted = open;
            var mark = function(){ moved = true };
            ["wheel","touchstart","pointerdown","keydown"].forEach(function(t){ stage.addEventListener(t, mark, { passive:true }) });
            [350, 900, 1800].forEach(function(ms){
              window.setTimeout(function(){
                if(moved || !doc || !total || currentPage() === wanted){ return }
                goToPage(wanted, false);
                cur = currentPage();
                syncPage();
                pump();
              }, ms);
            });
          }
        });
      });
    }).then(function(){
      ready = true;
      window.clearTimeout(watchdog);
      load.hidden = true;
      markPannable();
    })["catch"](function(err){
      window.clearTimeout(watchdog);
      try { window.console && console.warn("cvb: " + (err && err.message)) } catch(e){}
      fallback();
    });
  }

  var PDFJS_SRI = "sha512-/8gPBtGYXEsYb17mod/VXbLAE1H2+0VqfXijvuvmAejCIgPjBenk5YRMwzKU37WBUWwgfMhZTPsLufRz57mlVQ==";
  var PDFJS_WORKER_SRI = "sha512-X7IzOHJq124Hyzt5gs9QD3xBzETKKvyhi9YYD59TsM/QnP6Ekrs1shuiuXWQ93wHFSBZfiK+5cyZ0fiKc7Z1zQ==";
  function source(lib, worker, cmaps, fonts, wasm, integrity, workerIntegrity){
    return { lib:lib, worker:worker, cmaps:cmaps, fonts:fonts, wasm:wasm,
             integrity:integrity, workerIntegrity:workerIntegrity };
  }
  function npmSource(base, integrity, workerIntegrity){
    return source(base + "legacy/build/pdf.mjs", base + "legacy/build/pdf.worker.mjs",
                  OWN + "cmaps/", OWN + "standard_fonts/", OWN + "wasm/", integrity, workerIntegrity);
  }

  var SOURCES = [];
  SOURCES.push(npmSource("https://cdn.jsdelivr.net/npm/pdfjs-dist@" + V + "/", PDFJS_SRI, PDFJS_WORKER_SRI));
  SOURCES.push(npmSource("https://unpkg.com/pdfjs-dist@" + V + "/", PDFJS_SRI, PDFJS_WORKER_SRI));

  var libBlocked = "This browser is blocking the viewer library, so the document is embedded below. If the frame stays blank, use the buttons above.";

  var noSource   = "This document is served from a different address to this page, so the browser will not let the viewer read it. Use the buttons above to download it or open it in a new tab.";

  // Reader extras: selectable text for screen readers, working links, a contents panel, share and print.
  var bContents = null, bShare = null, bPrint = null, mContents = null, tocPanel = null, tocList = null, toastEl = null, toastT = null;

  function extIcon(d){
    var ns = "http://www.w3.org/2000/svg";
    var s = document.createElementNS(ns, "svg");
    s.setAttribute("class", "cvb-i");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    s.appendChild(p);
    return s;
  }
  var EXT_ICON = {
    list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
    share: "M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13",
    print: "M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M6 14h12v7H6z"
  };
  function extBar(id, label, icon){
    var b = el("button", "cvb-btn");
    b.type = "button";
    b.id = "cvb-" + id;
    b.title = label;
    b.setAttribute("aria-label", label);
    b.appendChild(extIcon(EXT_ICON[icon]));
    return b;
  }
  function extMenu(act, label, icon){
    var b = el("button", "cvb-mi");
    b.type = "button";
    b.setAttribute("data-act", act);
    b.setAttribute("role", "menuitem");
    b.appendChild(extIcon(EXT_ICON[icon]));
    b.appendChild(el("span", null, label));
    return b;
  }

  function slugOf(u){
    var s = String(u || "").split("?")[0].split("#")[0];
    s = s.substring(s.lastIndexOf("/") + 1);
    try { s = decodeURIComponent(s) } catch(e){}
    return s.replace(/\.pdf$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  }
  function sharePage(){
    var p = cur;
    try {
      var fl = root.querySelector(".cvb-fl-pos");
      if(fl && root.querySelector(".cvb-flip-on")){ var m = /(\d+)/.exec(fl.textContent || ""); if(m){ p = parseInt(m[1], 10) } }
    } catch(e){}
    return p;
  }
  function shareUrl(){
    return window.location.href.split("#")[0] + "#read=" + slugOf(root.getAttribute("data-pdf")) + "&page=" + sharePage();
  }
  function showToast(msg){
    if(!toastEl){ return }
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if(toastT){ window.clearTimeout(toastT) }
    toastT = window.setTimeout(function(){ toastEl.hidden = true }, 2600);
    say(msg);
  }
  function doShare(){
    var url = shareUrl();
    var coarse = false;
    try { coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches) } catch(e){}
    if(coarse && navigator.share){
      navigator.share({ title: String((q("cvb-title","h2").textContent || "Document")).trim(), url: url })["catch"](function(){});
      return;
    }
    var done = function(){ showToast("Link to page " + sharePage() + " copied") };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(url).then(done, function(){ window.prompt("Copy this link", url) });
    } else {
      window.prompt("Copy this link", url);
    }
  }
  function doPrint(){
    var u = URL_USE || URL_PDF;
    if(!u){ return }
    showToast("Opening the print dialog");
    var f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    f.setAttribute("tabindex", "-1");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none";
    var fired = false;
    f.onload = function(){
      if(fired){ return }
      fired = true;
      try {
        f.contentWindow.focus();
        f.contentWindow.print();
      } catch(e){
        window.open(u, "_blank", "noopener");
      }
      window.setTimeout(function(){ if(f.parentNode){ f.parentNode.removeChild(f) } }, 120000);
    };
    f.src = u;
    document.body.appendChild(f);
  }

  function safeLink(u){
    try {
      var p = new URL(String(u), window.location.href).protocol;
      return (p === "http:" || p === "https:" || p === "mailto:" || p === "tel:");
    } catch(e){ return false }
  }
  function goDest(dest){
    if(!doc || dest == null){ return Promise.resolve(false) }
    var p = (typeof dest === "string") ? doc.getDestination(dest) : Promise.resolve(dest);
    return p.then(function(arr){
      if(!arr || !arr.length){ return false }
      var ref = arr[0];
      if(typeof ref === "number"){ goToPage(ref + 1, true); return true }
      return doc.getPageIndex(ref).then(function(i){ goToPage(i + 1, true); return true });
    })["catch"](function(){ return false });
  }

  // a rectangle in PDF units as [left, top, right, bottom] in screen pixels of this viewport
  function pageRect(vp, rect){
    var t = vp.transform, xs = [rect[0], rect[2]], ys = [rect[1], rect[3]], px = [], py = [], i, j;
    for(i = 0; i < 2; i++){
      for(j = 0; j < 2; j++){
        px.push(t[0] * xs[i] + t[2] * ys[j] + t[4]);
        py.push(t[1] * xs[i] + t[3] * ys[j] + t[5]);
      }
    }
    return [Math.min.apply(null, px), Math.min.apply(null, py), Math.max.apply(null, px), Math.max.apply(null, py)];
  }
  function extDecorate(n, page, s){
    var sec = pgEls[n - 1], lib = window.pdfjsLib;
    if(!sec || !lib){ return }
    var old = sec.querySelectorAll(".cvb-tl,.cvb-ln"), i;
    for(i = 0; i < old.length; i++){ sec.removeChild(old[i]) }
    var vp = page.getViewport({ scale: s });
    if(lib.TextLayer){
      var tl = el("div", "cvb-tl textLayer");
      tl.setAttribute("data-scale", String(s));
      tl.style.setProperty("--total-scale-factor", String(s));
      tl.style.setProperty("--scale-round-x", "1px");
      tl.style.setProperty("--scale-round-y", "1px");
      sec.appendChild(tl);
      try {
        new lib.TextLayer({ textContentSource: page.streamTextContent(), container: tl, viewport: vp }).render()["catch"](function(){});
      } catch(e){}
    }
    if(page.getAnnotations){
      page.getAnnotations({ intent: "display" }).then(function(list){
        if(scaleOf() !== s || !sec.parentNode){ return }
        var wrap = el("div", "cvb-ln"), k, a, r, x, y, w, h, node;
        wrap.setAttribute("data-scale", String(s));
        for(k = 0; k < list.length; k++){
          a = list[k];
          if(!a || a.subtype !== "Link" || !a.rect){ continue }
          r = pageRect(vp, a.rect);
          x = r[0]; y = r[1]; w = r[2] - r[0]; h = r[3] - r[1];
          if(w < 1 || h < 1){ continue }
          if(a.url && safeLink(a.url)){
            node = document.createElement("a");
            node.href = a.url;
            node.target = "_blank";
            node.rel = "noopener noreferrer";
            node.setAttribute("aria-label", "Link: " + String(a.url).slice(0, 120));
          } else if(a.dest){
            node = document.createElement("a");
            node.href = "#";
            node.setAttribute("aria-label", "Go to another page in this document");
            (function(d){
              node.addEventListener("click", function(ev){ ev.preventDefault(); goDest(d) });
            })(a.dest);
          } else { continue }
          node.style.cssText = "left:" + x.toFixed(1) + "px;top:" + y.toFixed(1) + "px;width:" + w.toFixed(1) + "px;height:" + h.toFixed(1) + "px";
          wrap.appendChild(node);
        }
        if(wrap.firstChild){ sec.appendChild(wrap) }
      })["catch"](function(){});
    }
  }
  // layers drawn for an older zoom no longer fit; they come back when the page is drawn again
  function extStale(){
    var want = String(scaleOf()), n, e, l, i;
    for(n = 1; n <= total; n++){
      e = pgEls[n - 1];
      if(!e){ continue }
      l = e.querySelectorAll(".cvb-tl,.cvb-ln");
      for(i = 0; i < l.length; i++){
        if(l[i].getAttribute("data-scale") !== want){ e.removeChild(l[i]) }
      }
    }
  }

  function tocItems(items, depth){
    var ul = el("ul", "cvb-toc-l"), i, it, li, b;
    for(i = 0; i < items.length && i < 400; i++){
      it = items[i];
      if(!it || !String(it.title || "").trim()){ continue }
      li = document.createElement("li");
      b = el("button", "cvb-toc-i", String(it.title).replace(/\s+/g, " ").trim().slice(0, 140));
      b.type = "button";
      b.style.paddingLeft = (0.7 + Math.min(depth, 4) * 0.9) + "rem";
      (function(item){
        b.addEventListener("click", function(){
          if(item.dest){ goDest(item.dest).then(function(){ if(window.innerWidth < 900){ openToc(false) } }) }
          else if(item.url && safeLink(item.url)){ window.open(item.url, "_blank", "noopener") }
        });
      })(it);
      li.appendChild(b);
      if(it.items && it.items.length && depth < 5){ li.appendChild(tocItems(it.items, depth + 1)) }
      ul.appendChild(li);
    }
    return ul;
  }
  function openToc(on){
    if(!tocPanel){ return }
    tocPanel.hidden = !on;
    if(on){ tocPanel.style.top = Math.round(bar.getBoundingClientRect().bottom - shell.getBoundingClientRect().top + 6) + "px" }
    if(bContents){ bContents.setAttribute("aria-expanded", on ? "true" : "false") }
    if(on){
      var first = tocPanel.querySelector(".cvb-toc-i");
      if(first){ try { first.focus({ preventScroll: true }) } catch(e){} }
    } else if(bContents && tocPanel.contains(document.activeElement)){
      try { bContents.focus({ preventScroll: true }) } catch(e){}
    }
  }
  function extLoaded(){
    if(!doc || !doc.getOutline){ return }
    doc.getOutline().then(function(o){
      if(!o || !o.length || !tocPanel){ return }
      tocList.innerHTML = "";
      tocList.appendChild(tocItems(o, 0));
      bContents.hidden = false;
      mContents.hidden = false;
    })["catch"](function(){});
  }

  (function extBuild(){
    var acts = q("cvb-acts", "div");
    if(!acts.insertBefore){ return }
    bContents = extBar("contents", "Contents", "list");
    bContents.hidden = true;
    bContents.setAttribute("aria-controls", "cvb-toc");
    bContents.setAttribute("aria-expanded", "false");
    bShare = extBar("share", "Share", "share");
    bPrint = extBar("print", "Print", "print");
    var anchor = bFs && bFs.parentNode === acts ? bFs : null;
    acts.insertBefore(bContents, anchor);
    acts.insertBefore(bShare, anchor);
    acts.insertBefore(bPrint, anchor);
    mContents = extMenu("contents", "Contents", "list");
    mContents.hidden = true;
    menu.appendChild(mContents);
    menu.appendChild(extMenu("share", "Share a link to this page", "share"));
    menu.appendChild(extMenu("print", "Print", "print"));

    tocPanel = el("div", "cvb-toc");
    tocPanel.id = "cvb-toc";
    tocPanel.hidden = true;
    tocPanel.setAttribute("role", "region");
    tocPanel.setAttribute("aria-label", "Contents");
    var th = el("div", "cvb-toc-h");
    th.appendChild(el("b", null, "Contents"));
    var tx = el("button", "cvb-btn cvb-toc-x", null);
    tx.type = "button";
    tx.setAttribute("aria-label", "Close contents");
    tx.appendChild(extIcon("M6 6l12 12M18 6L6 18"));
    th.appendChild(tx);
    tocList = el("div", "cvb-toc-b");
    tocPanel.appendChild(th);
    tocPanel.appendChild(tocList);
    shell.appendChild(tocPanel);
    toastEl = el("div", "cvb-toast");
    toastEl.hidden = true;
    toastEl.setAttribute("role", "status");
    shell.appendChild(toastEl);

    cvbOn(bContents, "click", function(){ openToc(tocPanel.hidden) });
    cvbOn(tx, "click", function(){ openToc(false) });
    cvbOn(bShare, "click", doShare);
    cvbOn(bPrint, "click", doPrint);
    cvbOn(tocPanel, "keydown", function(ev){ if(ev.key === "Escape"){ ev.stopPropagation(); openToc(false) } });
    cvbOn(menu, "click", function(ev){
      var t = ev.target;
      while(t && t !== menu && !t.getAttribute("data-act")){ t = t.parentNode }
      var act = t && t.getAttribute ? t.getAttribute("data-act") : null;
      if(act === "contents"){ openToc(true) }
      else if(act === "share"){ doShare() }
      else if(act === "print"){ doPrint() }
    });
  })();

  buildChrome();
  updateZoomUI();

  try {
    var t = q("cvb-title","h2").textContent;
    if(t && String(t).trim()){ bk.textContent = t }
  } catch(e){}

  function originHere(){ return window.location.protocol + "//" + window.location.host + "/" }
  function pathTail(u){
    var t = String(u || ""), i = t.indexOf("://");
    if(i !== -1){
      t = t.substring(i + 3);
      var j = t.indexOf("/");
      t = (j === -1) ? "" : t.substring(j + 1);
    } else if(t.charAt(0) === "/"){
      t = t.substring(1);
    }
    return t;
  }
  function candidates(){
    var out = [], seen = {}, here = originHere();
    function add(u){
      u = String(u || "").trim();
      if(!u){ return }
      if(u.charAt(0) === "/"){ u = here + u.substring(1) }
      if(seen[u]){ return }
      seen[u] = 1; out.push(u);
    }
    var alt = (root.getAttribute("data-pdf-alt") || "").split("|");
    for(var i = 0; i < alt.length; i++){ add(alt[i]) }
    var t = pathTail(URL_PDF);
    if(t){
      add(here + t);
    }
    add(URL_PDF);
    return out;
  }

  function probe(url){
    return new Promise(function(res){
      var x, settled = false;
      function done(v){
        if(settled){ return }
        settled = true;
        try { x.abort() } catch(e){}
        res(!!v);
      }
      try { x = new XMLHttpRequest(); x.open("GET", url, true) } catch(e){ res(false); return }
      function head(){
        var t = "";
        try { t = x.responseText || "" } catch(e){}
        return t;
      }
      x.onprogress = function(){
        var t = head();
        if(t.length >= 5){ done(t.indexOf("%PDF") === 0) }
      };
      x.onload  = function(){ done(x.status >= 200 && x.status < 400 && head().indexOf("%PDF") === 0) };
      x.onerror = function(){ done(false) };
      x.onabort = function(){ done(false) };
      window.setTimeout(function(){ done(false) }, 9000);
      try { x.send() } catch(e){ done(false) }
    });
  }

  function resolveSource(){
    var list = candidates();
    return new Promise(function(res){
      var verdict = [], settled = 0, done = false;
      function finish(found){
        if(done){ return }
        done = true;
        var log = [];
        for(var n = 0; n < list.length; n++){
          log.push((verdict[n] === true ? "READABLE  "
                  : verdict[n] === false ? "blocked   "
                  : "no answer ") + list[n]);
        }
        DIAG = "Source check - " + log.join("   |   ");
        try { window.console && console.log("cvb pdf source check", log) } catch(e){}
        res(found || null);
      }
      function review(){
        for(var i = 0; i < list.length; i++){
          if(verdict[i] === true){ finish(list[i]); return }
          if(verdict[i] === undefined){ return }
        }
        finish(null);
      }
      function run(i){
        probe(list[i])["catch"](function(){ return false }).then(function(ok){
          verdict[i] = !!ok;
          settled++;
          review();
        });
      }
      for(var k = 0; k < list.length; k++){ run(k) }
      if(!list.length){ finish(null) }

      window.setTimeout(function(){
        for(var i = 0; i < list.length; i++){
          if(verdict[i] === true){ finish(list[i]); return }
        }
        finish(null);
      }, 10000);
    });
  }

  function verifiedModuleSrc(src){
    if(!src.integrity || !window.fetch || !window.crypto || !window.crypto.subtle){
      return Promise.resolve(null);
    }
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = window.setTimeout(function(){ if(ctl){ try { ctl.abort() } catch(e){} } }, 20000);
    var opts = { credentials: "omit" };
    if(ctl){ opts.signal = ctl.signal }
    return fetch(src.lib, opts).then(function(res){
      if(!res || !res.ok){ return null }
      return res.arrayBuffer().then(function(buf){
        return window.crypto.subtle.digest("SHA-512", buf).then(function(digest){
          var want = src.integrity.replace(/^sha512-/, "");
          if(bufToB64(digest) !== want){
            try {
              window.console && console.warn(
                "cvb: pdf.mjs from " + src.lib + " failed its integrity check - refusing to run it");
            } catch(e){}
            return null;
          }
          return URL.createObjectURL(new Blob([buf], { type: "text/javascript" }));
        });
      });
    }).then(function(u){ window.clearTimeout(timer); return u },
            function(){ window.clearTimeout(timer); return null });
  }

  function loadLib(i){
    if(window.pdfjsLib && window.pdfjsLib.getDocument){
      start(SOURCES[i] || SOURCES[0]);
      return;
    }
    if(i >= SOURCES.length){ fallback(libBlocked); return }
    var chosen = SOURCES[i], settled = false;
    verifiedModuleSrc(chosen).then(function(url){
      if(url === null){ loadLib(i + 1); return }
      return import(/* @vite-ignore */ url).then(function(){
        try { URL.revokeObjectURL(url) } catch(e){}
        if(settled){ return }
        settled = true;
        if(window.pdfjsLib && window.pdfjsLib.getDocument){
          try { window.console && console.log("cvb: loaded " + chosen.lib) } catch(e){}
          start(chosen);
        } else {
          loadLib(i + 1);
        }
      });
    })["catch"](function(){ if(!settled){ settled = true; loadLib(i + 1) } });
  }


  root.__cvbDestroy = function(){
    for(var li = 0; li < LISTENERS.length; li++){
      try { LISTENERS[li][0].removeEventListener(LISTENERS[li][1], LISTENERS[li][2], LISTENERS[li][3]) } catch(e){}
    }
    LISTENERS.length = 0;
    [sTimer, pumpT, findT, rt, sayT].forEach(function(t){ if(t){ try { window.clearTimeout(t) } catch(e){} } });
    sTimer = pumpT = findT = rt = sayT = null;
    try { if(io){ io.disconnect() } } catch(e){}
    io = null;
    cancelAll();
    try { if(loadTask && loadTask.destroy){ loadTask.destroy() } } catch(e){}
    loadTask = null;
    var n;
    for(n = 0; n < pgCvs.length; n++){
      try { pgCvs[n].width = 0; pgCvs[n].height = 0 } catch(e){}
    }
    for(n = 0; n < thumbBtns.length; n++){
      var c = thumbBtns[n].querySelector ? thumbBtns[n].querySelector("canvas") : null;
      if(c){ try { c.width = 0; c.height = 0 } catch(e){} }
    }
    pgEls = []; pgCvs = []; pgScale = []; pgFail = []; pgTask = {};
    thumbs = {}; tJobs = {}; thumbBtns = [];
    index = null; indexing = null; matches = []; active = -1;
    try { menu.hidden = true; scrim.hidden = true } catch(e){}
    try { if(doc && doc.destroy){ doc.destroy() } } catch(e){}
    doc = null; total = 0;
  };

  resolveSource().then(function(found){
    if(found){
      URL_USE = found;
      SRC_OK  = true;
      try { root.setAttribute("data-cvb-source", found) } catch(e){}
      try { window.console && console.log("cvb: reading " + found) } catch(e){}
      try {
        var dlBtn = q("cvb-dl","a");
        if(dlBtn && dlBtn.setAttribute){ dlBtn.setAttribute("href", found) }
      } catch(e){}
      loadLib(0);
    } else {

      try { root.setAttribute("data-cvb-source", "none") } catch(e){}
      try { window.console && console.warn("cvb: no readable PDF source - " + DIAG) } catch(e){}
      fallback(noSource);
    }
  });
}
})();

}
