/* Mixin' – interface, tekenen, animatie, geluid en opslag. De regels staan in logic.js (zonder DOM). */
(function () {
  'use strict';
  var WS = window.WSLogic, LEVELS = window.WS_LEVELS || [], NL = LEVELS.length, CAP = WS.CAP, KEY = 'freeapps.watersort.v1';
  var BOT = /[?&]bot=1/.test(location.search);
  function $(id) { return document.getElementById(id); }

  /* ---------- kleuren (kleurenblind-vriendelijk: Okabe-Ito + Tol) en symbolen ---------- */
  var COLORS = ['#E69F00', '#56B4E9', '#117733', '#F0E442', '#0072B2', '#CC6677', '#882255', '#44AA99', '#F2F2F2', '#777777', '#AA4499', '#999933'];
  function hex(c) { return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)]; }
  function mix(c, t, w) { var a = hex(c), b = hex(t); return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * w) + ',' + Math.round(a[1] + (b[1] - a[1]) * w) + ',' + Math.round(a[2] + (b[2] - a[2]) * w) + ')'; }
  var LIGHT = COLORS.map(function (c) { return mix(c, '#ffffff', 0.38); }), DARK = COLORS.map(function (c) { return mix(c, '#000000', 0.28); });
  var SYMDARK = COLORS.map(function (c) { var h = hex(c); return (0.299 * h[0] + 0.587 * h[1] + 0.114 * h[2]) > 150; });
  function symbol(ctx, i, x, y, r) {
    ctx.beginPath();
    switch (i % 12) {
      case 0: ctx.arc(x, y, r, 0, 6.2832); break;
      case 1: ctx.moveTo(x, y - r); ctx.lineTo(x + r * 1.05, y + r * 0.8); ctx.lineTo(x - r * 1.05, y + r * 0.8); ctx.closePath(); break;
      case 2: ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); break;
      case 3: ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.15); ctx.lineTo(x - r, y); ctx.closePath(); break;
      case 4: for (var k = 0; k < 10; k++) { var a = -1.5708 + k * 0.62832, rr = k % 2 ? r * 0.45 : r * 1.12; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); break;
      case 5: var q = r * 0.36; ctx.moveTo(x - q, y - r); ctx.lineTo(x + q, y - r); ctx.lineTo(x + q, y - q); ctx.lineTo(x + r, y - q); ctx.lineTo(x + r, y + q); ctx.lineTo(x + q, y + q); ctx.lineTo(x + q, y + r); ctx.lineTo(x - q, y + r); ctx.lineTo(x - q, y + q); ctx.lineTo(x - r, y + q); ctx.lineTo(x - r, y - q); ctx.lineTo(x - q, y - q); ctx.closePath(); break;
      case 6: var p = r * 0.34, d = r * 0.9; ctx.moveTo(x - d, y - d + p); ctx.lineTo(x - d + p, y - d); ctx.lineTo(x, y - p); ctx.lineTo(x + d - p, y - d); ctx.lineTo(x + d, y - d + p); ctx.lineTo(x + p, y); ctx.lineTo(x + d, y + d - p); ctx.lineTo(x + d - p, y + d); ctx.lineTo(x, y + p); ctx.lineTo(x - d + p, y + d); ctx.lineTo(x - d, y + d - p); ctx.lineTo(x - p, y); ctx.closePath(); break;
      case 7: for (var h = 0; h < 6; h++) { var b = h * 1.0472; ctx.lineTo(x + Math.cos(b) * r * 1.05, y + Math.sin(b) * r * 1.05); } ctx.closePath(); break;
      case 8: ctx.moveTo(x, y + r * 0.95); ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.4); ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.95); break;
      case 9: ctx.moveTo(x, y + r); ctx.lineTo(x + r * 1.05, y - r * 0.8); ctx.lineTo(x - r * 1.05, y - r * 0.8); ctx.closePath(); break;
      case 10: ctx.arc(x, y, r, 0, 6.2832); ctx.moveTo(x + r * 0.5, y); ctx.arc(x, y, r * 0.5, 0, 6.2832, true); break;
      default: ctx.rect(x - r * 1.1, y - r * 0.38, r * 2.2, r * 0.76);
    }
  }

  /* ---------- opslag ---------- */
  var save = { v: 1, unlocked: 1, stars: {}, level: 1, muted: false, symbols: false };
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o) return;
      save.unlocked = Math.max(1, Math.min(NL, o.unlocked | 0 || 1));
      save.stars = o.stars && typeof o.stars === 'object' ? o.stars : {};
      save.level = Math.max(1, Math.min(save.unlocked, o.level | 0 || save.unlocked));
      save.muted = !!o.muted; save.musicOff = !!o.musicOff; save.symbols = !!o.symbols;
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }

  /* ---------- geluid (WebAudio, gegenereerd) ---------- */
  var ac = null, noiseBuf = null;
  function ensureAudio() {
    try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended') ac.resume(); } catch (e) {}
  }
  function tone(f, dur, type, vol, slide, delay, lp) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain(), out = g;
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); if (lp) { var fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; g.connect(fl); out = fl; }
      out.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, vol, delay, freq, sweep) {
    if (save.muted || !ac) return;
    try {
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.8, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      var t0 = ac.currentTime + (delay || 0), s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 1000, t0); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, (freq || 1000) * sweep), t0 + dur);
      g.gain.setValueAtTime(vol || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + dur);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(660, 0.05, 'sine', 0.08); },
    select: function () { tone(520, 0.09, 'sine', 0.13, 1.35); },
    deselect: function () { tone(420, 0.08, 'sine', 0.1, 0.8); },
    pour: function (dur, n, fill) { /* borrelende toontjes die stijgen terwijl het buisje vol raakt */
      noise(dur, 0.07, 0, 1400, 0.5);
      var k = Math.max(4, Math.round(dur * 14)); for (var i = 0; i < k; i++) tone(300 + (fill + i / k * n) * 110 + (i % 3) * 40, 0.07, 'sine', 0.06, 1.5, i * dur / k);
    },
    nope: function () { tone(180, 0.18, 'square', 0.07, 0.7, 0, 900); },
    undo: function () { tone(520, 0.09, 'triangle', 0.12, 0.7); tone(390, 0.12, 'triangle', 0.1, 0.7, 0.07); },
    tube: function () { noise(0.25, 0.08, 0, 800, 4); tone(330, 0.2, 'triangle', 0.12, 2, 0.02); },
    done: function () { tone(880, 0.14, 'triangle', 0.14); tone(1320, 0.24, 'triangle', 0.12, 0, 0.08); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.17, 0, i * 0.11); }); tone(1568, 0.5, 'sine', 0.12, 0, 0.6); }
  };

  /* ---------- canvas en indeling ---------- */
  var cv = $('c'), ctx = cv.getContext('2d'), DPR = 1, W = 360, H = 640, area = { top: 70, bot: 560 };
  var elMenu = $('menu'), elRes = $('result'), elLvl = $('lvl'), elMute = $('mute'), elSym = $('sym'), elToast = $('toast');
  var elUndo = $('btnUndo'), elTube = $('btnTube'), elMoves = $('moves'), elPar = $('par');
  var geo = null, dirty = true;

  function computeLayout(n) {
    var availW = W - 20, availH = Math.max(120, area.bot - area.top), best = null;
    for (var r = 1; r <= 3; r++) {
      var c = Math.ceil(n / r), tw = Math.min(W > 600 ? 84 : 62, availW / (c * 1.32)), rowH = availH / r, pad = 0.3;
      var lh = Math.min(tw * 1.0, (rowH - 0.9 * tw - 12) / (CAP + pad)); if (lh < 14) continue;
      var score = Math.min(tw, lh / 0.95) - (r > 1 && c * r - n > 1 ? 2 : 0);
      if (!best || score > best.score) best = { r: r, c: c, tw: tw, lh: lh, score: score, rowH: rowH, pad: pad };
    }
    if (!best) { var c3 = Math.ceil(n / 3), t3 = Math.min(40, availW / (c3 * 1.3)); best = { r: 3, c: c3, tw: t3, lh: 16, score: 0, rowH: availH / 3, pad: 0.3 }; }
    var tubeH = best.lh * (CAP + best.pad), gap = Math.max(4, (availW - best.c * best.tw) / Math.max(1, best.c)), pos = [];
    gap = Math.min(gap, best.tw * 0.55);
    for (var i = 0; i < n; i++) {
      var row = Math.floor(i / best.c), inRow = Math.min(best.c, n - row * best.c), col = i - row * best.c;
      var rowW = inRow * best.tw + (inRow - 1) * gap, x0 = (W - rowW) / 2;
      pos.push({ x: x0 + col * (best.tw + gap) + best.tw / 2, y: area.top + best.rowH * row + best.rowH / 2 + tubeH / 2 + best.lh * 0.25 });
    }
    return { n: n, tw: best.tw, lh: best.lh, th: tubeH, gap: gap, pos: pos, rows: best.r };
  }
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    area.top = $('hud').getBoundingClientRect().bottom + 6; area.bot = $('bar').getBoundingClientRect().top - 6;
    if (tubes) geo = computeLayout(tubes.length); dirty = true;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  /* ---------- toestand ---------- */
  var level = 1, par = 0, tubes = null, sel = -1, undoStack = [], undosLeft = WS.UNDOS, extraLeft = 1, moves = 0, anim = null, ended = false, shownResult = false;
  var shakes = {}, appear = {}, parts = [], doneSet = {}, toastT = 0, timers = [], menuLevel = save.level, menuOpen = true;

  function toast(msg, ms) {
    elToast.textContent = msg; elToast.classList.remove('hidden'); clearTimeout(toastT);
    toastT = setTimeout(function () { elToast.classList.add('hidden'); }, ms || 2200);
  }
  function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function loadLevel(n) {
    clearTimers(); level = Math.max(1, Math.min(NL, n)); var L = LEVELS[level - 1];
    tubes = WS.copy(L.t); par = L.p; sel = -1; undoStack = []; undosLeft = WS.UNDOS; extraLeft = 1; moves = 0; anim = null; ended = false; shownResult = false;
    shakes = {}; appear = {}; parts = []; doneSet = {}; for (var i = 0; i < tubes.length; i++) if (WS.isDone(tubes[i])) doneSet[i] = 1;
    save.level = level; persist(); geo = computeLayout(tubes.length); updateUI(); dirty = true;
  }
  function updateUI() {
    elLvl.textContent = 'Level ' + level; elMoves.textContent = 'Zetten ' + moves; elPar.textContent = 'Doel ' + par;
    $('undoN').textContent = undosLeft; $('tubeN').textContent = extraLeft;
    elUndo.disabled = !undoStack.length || !undosLeft || !!anim || ended; elTube.disabled = !extraLeft || !!anim || ended; $('btnRestart').disabled = !!anim;
    elMute.textContent = save.muted ? '🔇' : '🔊'; elMute.setAttribute('aria-pressed', save.muted ? 'true' : 'false');
    elSym.setAttribute('aria-pressed', save.symbols ? 'true' : 'false'); $('menuSym').setAttribute('aria-pressed', save.symbols ? 'true' : 'false');
    $('menuSym').querySelector('b').textContent = save.symbols ? 'aan' : 'uit';
  }

  /* ---------- tekenen ---------- */
  function clipPoly(poly, f) {
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { var t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  function polyArea(p) { var s = 0; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  /* hoeveel lagen (lh-eenheden) past onder de horizontale lijn ys in een buis die hoek th gedraaid is (pivot onderaan het midden op (0,py)) */
  function rectLocal(tw, th) { return [[-tw / 2, 0], [tw / 2, 0], [tw / 2, -th], [-tw / 2, -th]]; }
  function areaBelow(tw, th, ang, py, ys) {
    var s = Math.sin(ang), c = Math.cos(ang);
    return polyArea(clipPoly(rectLocal(tw, th), function (p) { return py + p[0] * s + p[1] * c - ys; }));
  }
  function capacityAtLip(tw, lh, th, ang) { /* lagen die in de buis blijven als het lipje het laagste punt van de rand is */
    var s = Math.sin(ang), c = Math.cos(ang), side = ang >= 0 ? 1 : -1, lipY = side * tw / 2 * s + (-th) * c;
    return areaBelow(tw, th, ang, 0, lipY) / (tw * lh);
  }
  function minAngle(tw, lh, th, V, side) {
    for (var a = 0.3; a <= 1.5; a += 0.03) if (capacityAtLip(tw, lh, th, a * side) >= V + 0.05) return a * side;
    return 1.55 * side;
  }
  /* tekent één buis. units = [{c, a}] onder -> boven (a = hoeveelheid 0..1) */
  function drawTube(cx, by, ang, units, o) {
    var tw = geo.tw, lh = geo.lh, th = geo.th, r = tw * 0.42;
    ctx.save(); ctx.translate(cx, by); if (ang) ctx.rotate(ang);
    if (o && o.scale && o.scale !== 1) ctx.scale(o.scale, o.scale);
    var path = new Path2D();
    path.moveTo(-tw / 2, -th); path.lineTo(-tw / 2, -r); path.arc(-tw / 2 + r, -r, r, Math.PI, Math.PI / 2, true); path.lineTo(tw / 2 - r, 0); path.arc(tw / 2 - r, -r, r, Math.PI / 2, 0, true); path.lineTo(tw / 2, -th);
    ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill(path);
    ctx.save(); ctx.clip(path);
    var V = 0; units.forEach(function (u) { V += u.a; });
    if (V > 0) {
      var s = Math.sin(ang), co = Math.cos(ang), ys = -1e9;
      if (ang) {
        var lo = -1e4, hi = 1e4, target = V * lh * tw;
        var corners = rectLocal(tw, th).map(function (p) { return by + p[0] * s + p[1] * co; }); lo = Math.min.apply(null, corners); hi = Math.max.apply(null, corners);
        for (var it = 0; it < 18; it++) { var mid = (lo + hi) / 2; if (areaBelow(tw, th, ang, by, mid) > target) lo = mid; else hi = mid; }
        ys = (lo + hi) / 2;
      }
      var acc = 0;
      units.forEach(function (u) {
        if (u.a <= 0) return;
        var y0 = -acc * lh + (acc === 0 ? 3 : 0), y1 = -(acc + u.a) * lh, poly = [[-tw / 2 - 1, y0], [tw / 2 + 1, y0], [tw / 2 + 1, y1], [-tw / 2 - 1, y1]];
        if (ang) poly = clipPoly(poly, function (p) { return by + p[0] * s + p[1] * co - ys; });
        if (poly.length > 2) {
          ctx.beginPath(); poly.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath();
          var g = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0); g.addColorStop(0, DARK[u.c]); g.addColorStop(0.3, COLORS[u.c]); g.addColorStop(0.55, LIGHT[u.c]); g.addColorStop(1, DARK[u.c]);
          ctx.fillStyle = g; ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-tw / 2, y1); ctx.lineTo(tw / 2, y1); ctx.stroke();
        }
        if (save.symbols && u.a >= 0.6) {
          var syy = -(acc + u.a / 2) * lh;
          if (!ang || by + 0 * s + syy * co - ys > lh * 0.2) {
            var sr = Math.min(tw, lh) * 0.26; symbol(ctx, u.c, 0, syy, sr);
            ctx.fillStyle = SYMDARK[u.c] ? 'rgba(20,20,40,.88)' : 'rgba(255,255,255,.95)'; ctx.fill('evenodd');
            ctx.lineWidth = 1.2; ctx.strokeStyle = SYMDARK[u.c] ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.55)'; ctx.stroke();
          }
        }
        acc += u.a;
      });
    }
    ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = o && o.done ? '#ffd23f' : 'rgba(255,255,255,.75)'; ctx.stroke(path);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.beginPath(); ctx.moveTo(-tw / 2 + 5, -th * 0.9); ctx.lineTo(-tw / 2 + 5, -lh * 0.8); ctx.stroke();
    ctx.restore();
  }
  function unitsOf(t) { return t.map(function (c) { return { c: c, a: 1 }; }); }
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* gieten: bron kantelt naar doel, straal, lagen schuiven over, bron zwaait terug */
  var T_IN = 0.34, T_OUT = 0.26;
  function startPour(a, b) {
    var r = WS.pour(tubes, a, b), side = geo.pos[b].x >= geo.pos[a].x ? 1 : -1;
    var tw = geo.tw, lh = geo.lh, th = geo.th;
    function pivotFor(sd, ang) { /* waar moet de pivot staan zodat het lipje net boven de doelbuis hangt */
      var s = Math.sin(ang), c = Math.cos(ang), lx = sd * tw / 2, ly = -th, tx = geo.pos[b].x - sd * tw * 0.3, ty = geo.pos[b].y - geo.th - lh * 0.35;
      return { x: tx - (lx * c - ly * s), y: ty - (lx * s + ly * c) };
    }
    var V0 = tubes[a].length, ang0 = minAngle(tw, lh, th, V0, side) + side * 0.06, pv = pivotFor(side, ang0);
    if (pv.x < tw || pv.x > W - tw) { var s2 = -side, ang2 = minAngle(tw, lh, th, V0, s2) + s2 * 0.06, pv2 = pivotFor(s2, ang2); if (pv2.x > tw * 0.5 && pv2.x < W - tw * 0.5) { side = s2; ang0 = ang2; pv = pv2; } }
    var pourT = 0.3 + 0.2 * r.n;
    anim = { a: a, b: b, n: r.n, color: r.color, side: side, t: 0, tIn: T_IN, tPour: pourT, tOut: T_OUT, total: T_IN + pourT + T_OUT, ang0: ang0, pvx: pv.x, pvy: pv.y, V0: V0, VT0: tubes[b].length, next: r.state, startAng: 0 };
    SFX.pour(pourT, r.n, tubes[b].length);
    sel = -1; updateUI(); dirty = true;
  }
  function liftOf(i) { return i === sel ? geo.lh * 0.55 : 0; }
  var liftT = {}; /* zachte lift per buis */

  function draw(dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!tubes || !geo) return;
    var N = tubes.length, i, drawn = {};
    for (i = 0; i < N; i++) { var want = i === sel ? 1 : 0; liftT[i] = (liftT[i] || 0) + (want - (liftT[i] || 0)) * Math.min(1, dt * 18); }
    var an = anim, front = null;
    for (i = 0; i < N; i++) {
      if (an && i === an.a) { front = i; continue; }
      var p = geo.pos[i], units = unitsOf(tubes[i]), sh = 0, sc = 1;
      if (an && i === an.b) {
        var pp = an.t < an.tIn ? 0 : Math.min(1, (an.t - an.tIn) / an.tPour); var amt = an.n * ease(pp);
        for (var j = 0; j < an.n; j++) units.push({ c: an.color, a: Math.max(0, Math.min(1, amt - j)) });
      }
      if (shakes[i] > 0) sh = Math.sin(shakes[i] * 60) * geo.tw * 0.08 * Math.min(1, shakes[i] * 4);
      if (appear[i] != null) sc = 0.3 + 0.7 * ease(appear[i]);
      drawTube(p.x + sh, p.y - (liftT[i] || 0) * geo.lh * 0.55, 0, units, { done: WS.isDone(tubes[i]) && !(an && i === an.b), scale: sc });
    }
    if (an) {
      var a = an.a, P = geo.pos[a], t = an.t, ang, px, py, pour = 0;
      var homeY = P.y - (liftT[a] || 0) * geo.lh * 0.55;
      if (t < an.tIn) { var e = ease(t / an.tIn); ang = an.ang0 * e; px = lerp(P.x, an.pvx, e); py = lerp(homeY, an.pvy, e); }
      else if (t < an.tIn + an.tPour) {
        pour = (t - an.tIn) / an.tPour; var Vleft = an.V0 - an.n * ease(pour);
        ang = Math.max(Math.abs(an.ang0), Math.abs(minAngle(geo.tw, geo.lh, geo.th, Vleft, an.side))) * an.side; px = an.pvx; py = an.pvy;
        an.curAng = ang;
      } else { var e2 = ease((t - an.tIn - an.tPour) / an.tOut), ca = an.curAng || an.ang0; ang = ca * (1 - e2); px = lerp(an.pvx, P.x, e2); py = lerp(an.pvy, P.y, e2); }
      var u2 = unitsOf(tubes[a]); var rem = an.n * (t < an.tIn ? 0 : t < an.tIn + an.tPour ? ease(pour) : 1);
      for (var q = 0; q < an.n; q++) { var idx = u2.length - 1 - q; u2[idx].a = 1 - Math.max(0, Math.min(1, rem - q)); }
      /* straal */
      if (t >= an.tIn && t < an.tIn + an.tPour) {
        var s = Math.sin(ang), c = Math.cos(ang), lipx = px + an.side * geo.tw / 2 * c + geo.th * s, lipy = py + an.side * geo.tw / 2 * s - geo.th * c;
        var tgt = geo.pos[an.b], surf = tgt.y - (an.VT0 + an.n * ease(pour)) * geo.lh;
        var sx = tgt.x - an.side * geo.tw * 0.3 + an.side * geo.tw * 0.0; var w = geo.tw * 0.2;
        ctx.save(); ctx.fillStyle = COLORS[an.color]; ctx.strokeStyle = LIGHT[an.color]; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(lipx - w / 2, lipy); ctx.lineTo(lipx + w / 2, lipy); ctx.lineTo(lipx + w / 2, surf); ctx.lineTo(lipx - w / 2, surf); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.4; ctx.stroke(); ctx.restore();
      }
      var pivotYDraw = py; drawTube(px, pivotYDraw, ang, u2, {});
    }
    /* confetti */
    for (i = parts.length - 1; i >= 0; i--) {
      var pt = parts[i]; pt.vy += 520 * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.r += pt.vr * dt; pt.life -= dt;
      if (pt.life <= 0 || pt.y > H + 20) { parts.splice(i, 1); continue; }
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.r); ctx.globalAlpha = Math.min(1, pt.life * 2); ctx.fillStyle = COLORS[pt.c]; ctx.fillRect(-pt.s / 2, -pt.s / 3, pt.s, pt.s * 0.66); ctx.restore();
    }
  }
  function confetti() {
    for (var i = 0; i < 90; i++) parts.push({ x: W / 2 + (Math.random() - 0.5) * 80, y: H * 0.45, vx: (Math.random() - 0.5) * 520, vy: -200 - Math.random() * 520, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, s: 6 + Math.random() * 7, c: (Math.random() * 12) | 0, life: 1.8 + Math.random() * 1.2 });
  }

  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    var moving = !!anim || parts.length > 0, k;
    for (k in shakes) { shakes[k] -= dt; if (shakes[k] <= 0) delete shakes[k]; else moving = true; }
    for (k in appear) { appear[k] += dt / 0.35; if (appear[k] >= 1) delete appear[k]; else moving = true; }
    for (k in liftT) { var want = +k === sel ? 1 : 0; if (Math.abs(liftT[k] - want) > 0.01) moving = true; }
    if (anim) { anim.t += dt; if (anim.t >= anim.total) finishPour(); }
    if (moving || dirty) { draw(dt); dirty = false; }
    requestAnimationFrame(frame);
  }

  /* ---------- spel ---------- */
  function finishPour() {
    var an = anim; anim = null; tubes = an.next; moves++;
    var newlyDone = false; for (var i = 0; i < tubes.length; i++) { if (WS.isDone(tubes[i]) && !doneSet[i]) { doneSet[i] = 1; newlyDone = true; } }
    updateUI(); dirty = true;
    if (WS.isSolved(tubes)) { win(); return; }
    if (newlyDone) SFX.done();
    if (!WS.hasMoves(tubes)) toast(extraLeft ? 'Geen zetten meer. Gebruik Ongedaan of voeg een extra buisje toe.' : 'Geen zetten meer. Gebruik Ongedaan of begin opnieuw.', 3200);
  }
  function win() {
    ended = true; var stars = WS.starsFor(moves, par); SFX.win(); confetti();
    var prev = save.stars[level] | 0; if (stars > prev) save.stars[level] = stars;
    if (level < NL && save.unlocked < level + 1) save.unlocked = level + 1;
    persist(); updateUI(); dirty = true;
    later(function () { showResult(stars); }, 1100);
  }
  function showResult(stars) {
    if (shownResult) return; shownResult = true; var last = level >= NL;
    $('resTitle').textContent = last ? 'Alle levels gehaald!' : 'Level gehaald!';
    var st = ''; for (var i = 1; i <= 3; i++) st += '<span class="star' + (i <= stars ? ' on" style="animation-delay:' + (i * 0.18) + 's' : '') + '">★</span>';
    $('resStars').innerHTML = st;
    $('resSub').textContent = 'Level ' + level + ' in ' + moves + ' zetten (doel ' + par + ').' + (last ? ' Je hebt alle ' + NL + ' levels uitgespeeld!' : '');
    $('btnNext').classList.toggle('hidden', last); setOverlay(elRes, true);
  }
  function setOverlay(el, on) { el.classList.toggle('hidden', !on); updateBodyOv(); }
  function updateBodyOv() { document.body.classList.toggle('ov', !elMenu.classList.contains('hidden') || !elRes.classList.contains('hidden')); }

  function tubeAt(x, y) {
    if (!geo) return -1; var best = -1, bd = 1e9;
    for (var i = 0; i < tubes.length; i++) {
      var p = geo.pos[i], hw = geo.tw / 2 + geo.gap * 0.45; if (Math.abs(x - p.x) > hw) continue;
      if (y < p.y - geo.th - geo.lh * 0.9 || y > p.y + geo.lh * 0.5) continue;
      var d = Math.abs(x - p.x) + Math.abs(y - (p.y - geo.th / 2)) * 0.2; if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function tapTube(t) {
    if (anim || ended || t < 0) return; ensureAudio();
    if (sel < 0) { if (!tubes[t].length) return; sel = t; SFX.select(); dirty = true; return; }
    if (sel === t) { sel = -1; SFX.deselect(); dirty = true; return; }
    if (WS.canPour(tubes, sel, t)) {
      undoStack.push({ t: WS.copy(tubes), m: moves, d: JSON.stringify(doneSet) }); startPour(sel, t); return;
    }
    SFX.nope(); shakes[t] = 0.4; dirty = true;
    if (tubes[t].length) { sel = t; toast('Dat past niet: andere kleur of geen ruimte.', 1600); } else sel = -1;
  }
  function doUndo() {
    if (anim || ended || !undoStack.length || !undosLeft) return; ensureAudio();
    var s = undoStack.pop(); undosLeft--; var t = WS.copy(s.t); while (t.length < tubes.length) t.push([]);
    tubes = t; moves = s.m; try { doneSet = JSON.parse(s.d); } catch (e) { doneSet = {}; } sel = -1; SFX.undo(); updateUI(); dirty = true;
  }
  function doTube() {
    if (anim || ended || !extraLeft) return; ensureAudio();
    tubes.push([]); extraLeft--; geo = computeLayout(tubes.length); appear[tubes.length - 1] = 0; sel = -1; SFX.tube(); updateUI(); dirty = true;
  }
  function restart() { if (anim) return; ensureAudio(); loadLevel(level); SFX.click(); setOverlay(elRes, false); }

  /* ---------- menu ---------- */
  function buildMenu() {
    var g = $('levels'); g.innerHTML = '';
    for (var n = 1; n <= NL; n++) {
      var b = document.createElement('button'), st = save.stars[n] | 0, locked = n > save.unlocked;
      b.className = 'lv' + (st ? ' done' : '') + (locked ? ' lock' : '') + (n === menuLevel ? ' on' : ''); b.setAttribute('role', 'option'); b.dataset.n = n;
      b.setAttribute('aria-label', 'Level ' + n + (locked ? ' (vergrendeld)' : st ? ', ' + st + ' sterren' : ''));
      b.innerHTML = '<b>' + (locked ? '🔒' : n) + '</b><i>' + (locked ? '' : st ? '★★★'.substr(0, st) : '') + '</i>'; g.appendChild(b);
    }
    var done = 0; for (var k in save.stars) if (save.stars[k]) done++;
    $('lvlCount').textContent = done + '/' + NL + ' gehaald'; $('start').textContent = 'Speel level ' + menuLevel;
  }
  function showMenu() { menuLevel = Math.min(save.unlocked, level); buildMenu(); setOverlay(elRes, false); setOverlay(elMenu, true); var on = $('levels').querySelector('.on'); if (on && on.scrollIntoView) { try { $('levels').scrollTop = Math.max(0, on.offsetTop - 70); } catch (e) {} } }
  function startLevel(n) {
    ensureAudio(); loadLevel(n); setOverlay(elRes, false); setOverlay(elMenu, false); SFX.click();
    if (n === 1 && !save.stars[1]) toast('Tik een buisje en daarna een ander om te gieten.', 3600);
  }
  $('levels').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.lv') : null; if (!b || b.classList.contains('lock')) return;
    menuLevel = +b.dataset.n; ensureAudio(); SFX.click(); var o = $('levels').querySelector('.on'); if (o) o.classList.remove('on'); b.classList.add('on'); $('start').textContent = 'Speel level ' + menuLevel;
  });
  $('start').addEventListener('click', function () { startLevel(menuLevel); });
  $('btnMenu').addEventListener('click', function () { if (anim) return; ensureAudio(); SFX.click(); showMenu(); });
  $('btnRestart').addEventListener('click', restart);
  $('btnUndo').addEventListener('click', doUndo);
  $('btnTube').addEventListener('click', doTube);
  $('btnNext').addEventListener('click', function () { startLevel(Math.min(NL, level + 1)); });
  $('btnAgain').addEventListener('click', function () { startLevel(level); });
  $('resMenu').addEventListener('click', function () { ensureAudio(); SFX.click(); showMenu(); });
  function toggleSym() { save.symbols = !save.symbols; persist(); ensureAudio(); SFX.click(); updateUI(); dirty = true; }
  elSym.addEventListener('click', toggleSym); $('menuSym').addEventListener('click', toggleSym);
  elMute.addEventListener('click', function () { save.muted = !save.muted; persist(); updateUI(); ensureAudio(); SFX.click(); });

  /* ---------- invoer ---------- */
  cv.addEventListener('pointerdown', function (e) { e.preventDefault(); var r = cv.getBoundingClientRect(); tapTube(tubeAt(e.clientX - r.left, e.clientY - r.top)); });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('visibilitychange', function () { dirty = true; });

  if (BOT) window.__ws = {
    state: function () { return { level: level, tubes: WS.copy(tubes), sel: sel, moves: moves, par: par, undosLeft: undosLeft, extraLeft: extraLeft, anim: !!anim, ended: ended, symbols: save.symbols, muted: save.muted, unlocked: save.unlocked }; },
    pos: function (i) { var r = cv.getBoundingClientRect(), p = geo.pos[i]; return { x: r.left + p.x, y: r.top + p.y - geo.th / 2 }; },
    count: function () { return tubes.length; }, load: function (n) { startLevel(n); }, geo: function () { return geo; }, save: function () { return JSON.parse(JSON.stringify(save)); }
  };

  resize(); loadLevel(save.level); resize(); showMenu(); updateUI(); requestAnimationFrame(frame);
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !save.musicOff; }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('mixin');
    } catch (e) {}
  }
})();
