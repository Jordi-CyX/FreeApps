/* Saving Lines – CyX Arcade. Teken één lijn, bescherm het hondje tegen de bijen. Vanilla JS + Canvas 2D. */
(function () {
  'use strict';
  var L = window.DTSLogic, LV = window.DTSLevels, KEY = 'freeapps.drawtosave.v1', NL = LV.count, WW = L.WW, WH = L.WH, DT = L.DT, DUR = L.DURATION;
  var BOT = /[?&]bot=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };
  var FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

  /* ---------- opslag ---------- */
  var save = { v: 1, unlocked: 1, stars: {}, muted: false, level: 1, tips: {} };
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o) return;
      save.unlocked = Math.max(1, Math.min(NL, o.unlocked | 0 || 1));
      save.stars = o.stars && typeof o.stars === 'object' ? o.stars : {};
      save.muted = !!o.muted; save.musicOff = !!o.musicOff; save.level = Math.max(1, Math.min(save.unlocked, o.level | 0 || save.unlocked));
      save.tips = o.tips && typeof o.tips === 'object' ? o.tips : {};
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }

  /* ---------- geluid (WebAudio, gegenereerd) ---------- */
  var ac = null, buzz = null, noiseBuf = null;
  function ensureAudio() {
    try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended') ac.resume(); } catch (e) {}
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function thud(vol) {
    if (save.muted || !ac) return;
    try {
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      var t0 = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(700, t0); f.frequency.exponentialRampToValueAtTime(120, t0 + 0.16);
      g.gain.setValueAtTime(vol || 0.25, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + 0.2);
    } catch (e) {}
  }
  // gezoem van de zwerm: twee licht ontstemde zaagtand-oscillatoren met een snelle trilling, volume naar aantal levende bijen
  function buzzStart() {
    buzzStop(); if (!ac) return;
    try {
      var o1 = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), f = ac.createBiquadFilter(), vib = ac.createGain();
      o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 168; o2.frequency.value = 176; lfo.frequency.value = 31; lg.gain.value = 0.5; vib.gain.value = 9;
      f.type = 'lowpass'; f.frequency.value = 820; g.gain.value = 0;
      lfo.connect(lg); lg.connect(g.gain); lfo.connect(vib); vib.connect(o1.frequency); vib.connect(o2.frequency);
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(ac.destination); o1.start(); o2.start(); lfo.start();
      buzz = { o1: o1, o2: o2, lfo: lfo, g: g };
    } catch (e) { buzz = null; }
  }
  function buzzLevel(v) { if (buzz && ac) { try { buzz.g.gain.setTargetAtTime(save.muted ? 0 : Math.max(0, v), ac.currentTime, 0.08); } catch (e) {} } }
  function buzzStop() { if (buzz) { try { buzz.g.gain.setTargetAtTime(0, ac.currentTime, 0.05); var b = buzz; setTimeout(function () { try { b.o1.stop(); b.o2.stop(); b.lfo.stop(); } catch (e) {} }, 400); } catch (e) {} buzz = null; } }
  var sfx = {
    pen: function () { tone(520 + Math.random() * 80, 0.04, 'triangle', 0.035); },
    go: function () { tone(330, 0.12, 'square', 0.08, 1.8); tone(660, 0.14, 'square', 0.06, 1.5, 0.1); },
    pop: function () { tone(700, 0.08, 'sine', 0.07, 0.4); },
    splash: function () { thud(0.1); },
    sting: function () { tone(240, 0.35, 'sawtooth', 0.14, 0.35); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.13, 1, i * 0.1); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.26, 'sawtooth', 0.09, 0.97, i * 0.14); }); },
    tap: function () { tone(440, 0.05, 'triangle', 0.06); },
    star: function (i) { tone(700 + i * 160, 0.2, 'triangle', 0.1, 1, i * 0.18); }
  };

  /* ---------- scherm ---------- */
  var cv = $('c'), ctx = cv.getContext('2d');
  var elMenu = $('menu'), elRes = $('result'), elLvl = $('lvl'), elMute = $('mute'), elToast = $('toast'), elTimer = $('timer');
  var elInk = $('ink'), elInkFill = elInk.firstElementChild, elInkTxt = $('inkTxt');
  var W = 390, H = 844, DPR = 1, S = 1, OX = 0, OY = 0;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var top = $('hud').getBoundingClientRect().bottom + 2, bot = $('bar').getBoundingClientRect().top - 2;
    var availH = Math.max(240, bot - top), view = WH - 36; // de onderste 36 eenheden (grond/water) mogen onder de knoppen doorlopen
    S = Math.min(W / WW, availH / view); OX = (W - WW * S) / 2; OY = top + (availH - view * S) / 2;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  /* ---------- toestand ---------- */
  var state = 'menu', level = null, sim = null, menuLevel = save.level;
  var stroke = [], drawing = false, inkUsed = 0, inkOut = false, fast = false, acc = 0, time = 0, evIdx = 0, hintT = 0, endT = 0, endShown = false, prevContacts = 0, shake = 0, lastPenInk = 0;
  var parts = [], toastT = null, activePointer = null;
  var themes = [
    { sky: ['#5db7f5', '#cdeeff'], dirt: ['#a5714a', '#7b4f31'], grass: '#5ac24a', cloud: 'rgba(255,255,255,.85)' },
    { sky: ['#ff9a8b', '#ffe6b8'], dirt: ['#9a5f55', '#6e3e3c'], grass: '#8fc24a', cloud: 'rgba(255,240,230,.85)' },
    { sky: ['#1b2a5c', '#6a5fb3'], dirt: ['#5c5a78', '#3b3a58'], grass: '#4fa58a', cloud: 'rgba(200,200,255,.35)' },
    { sky: ['#8fd6e8', '#f4fdff'], dirt: ['#8e8ea8', '#62627e'], grass: '#f2fbff', cloud: 'rgba(255,255,255,.9)' }
  ];
  function theme() { return themes[Math.min(3, Math.floor(((level ? level.n : 1) - 1) / 9))]; }

  function setOv(on) { document.body.classList.toggle('ov', !!on); }
  function toast(msg, ms) {
    elToast.textContent = msg; elToast.classList.remove('hidden'); elToast.style.animation = 'none'; void elToast.offsetWidth; elToast.style.animation = '';
    clearTimeout(toastT); toastT = setTimeout(function () { elToast.classList.add('hidden'); }, ms || 3200);
  }
  function hud() {
    elLvl.textContent = 'Level ' + (level ? level.n : save.level);
    elMute.textContent = save.muted ? '🔇' : '🔊';
    var left = state === 'play' && sim ? Math.max(0, Math.ceil(DUR - sim.t - 1e-9)) : DUR;
    elTimer.textContent = '🐝 ' + left;
    $('btnFast').classList.toggle('on', fast); $('btnFast').disabled = state !== 'play'; $('btnHint').disabled = state !== 'draw';
  }
  function setInk(frac, txt) {
    frac = Math.max(0, Math.min(1, frac)); elInkFill.style.width = (frac * 100).toFixed(1) + '%';
    elInk.classList.toggle('low', frac < 0.3 && frac >= 0.1); elInk.classList.toggle('out', frac < 0.1); elInkTxt.textContent = txt;
  }

  function loadLevel(n) {
    level = LV.get(n); save.level = n; persist(); sim = L.createSim(level, null);
    stroke = []; drawing = false; inkUsed = 0; inkOut = false; acc = 0; evIdx = 0; endShown = false; hintT = 0; parts = []; shake = 0; prevContacts = 0; activePointer = null;
    buzzStop(); state = 'draw'; setOv(false); elMenu.classList.add('hidden'); elRes.classList.add('hidden');
    setInk(1, 'Teken je lijn · inkt ' + level.ink); hud();
    if (level.tip && !save.tips[n]) { save.tips[n] = 1; persist(); toast(level.tip, 5200); }
    else if (n === 1) toast('Tik en sleep om te tekenen', 2600);
  }
  function restart() { sfx.tap(); loadLevel(level.n); }
  function showMenu() {
    state = 'menu'; buzzStop(); setOv(true); elRes.classList.add('hidden'); elMenu.classList.remove('hidden'); menuLevel = Math.min(save.unlocked, level ? level.n : save.level); renderMenu(); hud();
  }
  function renderMenu() {
    var g = $('levels'), html = '', tot = 0; g.innerHTML = '';
    for (var n = 1; n <= NL; n++) {
      var st = save.stars[n] | 0, lock = n > save.unlocked; tot += st;
      var b = document.createElement('button'); b.className = 'lv' + (st ? ' done' : '') + (lock ? ' lock' : '') + (n === menuLevel ? ' on' : ''); b.setAttribute('role', 'option'); b.dataset.n = n;
      b.innerHTML = '<b>' + (lock ? '🔒' : n) + '</b><i>' + (lock ? '' : st ? '★'.repeat(st) : '') + '</i>';
      if (!lock) b.addEventListener('click', (function (k) { return function () { menuLevel = k; sfx.tap(); renderMenu(); }; })(n));
      g.appendChild(b);
    }
    $('lvlCount').textContent = '★ ' + tot + ' / ' + NL * 3;
    $('start').textContent = 'Speel level ' + menuLevel;
    var on = g.querySelector('.on'); if (on) { var gr = g.getBoundingClientRect(), orr = on.getBoundingClientRect(); g.scrollTop = Math.max(0, g.scrollTop + (orr.top - gr.top) - g.clientHeight / 2 + orr.height / 2); }
  }

  /* ---------- tekenen met de vinger ---------- */
  function toWorld(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - OX) / S, y: (e.clientY - r.top - OY) / S }; }
  function addPoint(p, force) {
    p = L.clampPt(p); var last = stroke[stroke.length - 1];
    if (!last) { if (!L.canDraw(level, p, p)) return false; stroke.push(p); return true; }
    var d = Math.hypot(p.x - last.x, p.y - last.y); if (d < 2.2 && !force) return true;
    if (!L.canDraw(level, last, p)) return false;
    var left = level.ink - inkUsed;
    if (d >= left) { var t = left / d; p = { x: last.x + (p.x - last.x) * t, y: last.y + (p.y - last.y) * t }; d = left; inkOut = true; }
    stroke.push(p); inkUsed += d; return true;
  }
  function onDown(e) {
    if (state !== 'draw' || drawing) return; ensureAudio(); e.preventDefault();
    var p = toWorld(e); stroke = []; inkUsed = 0; inkOut = false; hintT = 0;
    if (!addPoint(p)) { toast('Hier kun je niet tekenen: dat is een muur.', 1800); return; }
    drawing = true; activePointer = e.pointerId; lastPenInk = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    updateInk();
  }
  function onMove(e) {
    if (!drawing || e.pointerId !== activePointer) return; e.preventDefault();
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (!evs || !evs.length) evs = [e];
    for (var i = 0; i < evs.length && drawing; i++) { addPoint(toWorld(evs[i])); if (inkOut) { finishStroke(); } }
    if (drawing) { updateInk(); if (inkUsed - lastPenInk > 28) { lastPenInk = inkUsed; sfx.pen(); } }
  }
  function onUp(e) { if (!drawing || (e && e.pointerId !== activePointer)) return; if (e) e.preventDefault(); finishStroke(); }
  function updateInk() { var f = 1 - inkUsed / level.ink; setInk(f, inkOut ? 'Inkt op!' : 'Inkt over: ' + Math.max(0, Math.round(level.ink - inkUsed))); }
  function finishStroke() {
    drawing = false; activePointer = null;
    if (inkUsed < L.MINLEN || stroke.length < 2) { stroke = []; inkUsed = 0; inkOut = false; setInk(1, 'Teken je lijn · inkt ' + level.ink); toast('Teken een langere lijn.', 1600); return; }
    release();
  }
  function release() {
    sim = L.createSim(level, stroke); evIdx = 0; acc = 0; state = 'play'; prevContacts = 0; endShown = false;
    setInk(1 - inkUsed / level.ink, 'Inkt gebruikt: ' + Math.round(inkUsed) + ' / ' + level.ink); sfx.go(); buzzStart(); buzzLevel(0.0001); hud();
  }
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('lostpointercapture', function (e) { if (drawing && e.pointerId === activePointer) finishStroke(); });
  ['touchstart', 'touchmove', 'touchend'].forEach(function (n) { cv.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  /* ---------- spelverloop ---------- */
  function addParts(x, y, n, col, spd, life, size, grav) {
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = (0.3 + Math.random()) * spd; parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.3, life: life * (0.6 + Math.random() * 0.6), max: life, col: col, size: size, g: grav || 0 }); }
  }
  function handleEvents() {
    for (; evIdx < sim.events.length; evIdx++) {
      var ev = sim.events[evIdx];
      if (ev.e === 'die') { addParts(ev.x, ev.y, 7, '#ffd23f', 60, 0.6, 2, 200); sfx.pop(); }
      else if (ev.e === 'splash') { addParts(ev.x, ev.y, 8, '#7fd0ff', 70, 0.7, 2, 300); sfx.splash(); }
      else if (ev.e === 'sting') { addParts(ev.x, ev.y, 10, '#ff5a5a', 80, 0.7, 2.5, 100); shake = 0.4; sfx.sting(); }
    }
    if (sim.body && !sim.body.gone && prevContacts === 0 && sim.contacts > 0 && sim.body.vy > 120) { thud(Math.min(0.3, 0.08 + sim.body.vy / 4000)); }
    prevContacts = sim.contacts;
  }
  function endLevel() {
    state = 'end'; endT = 0; buzzStop(); hud();
    if (sim.status === 'win') {
      var d = sim.dogs; d.forEach(function (g) { addParts(g.x, g.y - 12, 14, '#ff4f87', 50, 1.4, 3.5, -40); }); sfx.win();
    } else { sfx.lose(); }
  }
  function showResult() {
    endShown = true; setOv(true); elRes.classList.remove('hidden');
    var win = sim.status === 'win', st = win ? L.stars(level, inkUsed) : 0, stars = $('resStars'); stars.innerHTML = '';
    $('resTitle').textContent = win ? 'Gewonnen!' : 'Gestoken!';
    if (win) {
      for (var i = 0; i < 3; i++) { var s = document.createElement('span'); s.className = 'star' + (i < st ? ' on' : ''); s.style.animationDelay = (0.15 + i * 0.18) + 's'; s.textContent = '★'; stars.appendChild(s); if (i < st) sfx.star(i); }
      var prev = save.stars[level.n] | 0; if (st > prev) save.stars[level.n] = st;
      if (level.n < NL) save.unlocked = Math.max(save.unlocked, level.n + 1);
      persist();
      $('resSub').textContent = 'Je gebruikte ' + Math.round(inkUsed) + ' van ' + level.ink + ' inkt.' + (st < 3 ? ' Met minder inkt krijg je meer sterren.' : ' Perfect!') + (level.n >= NL ? ' Je hebt alle levels gehaald!' : '');
      $('btnNext').textContent = level.n >= NL ? 'Naar het menu' : 'Volgende level'; $('btnNext').classList.remove('hidden');
    } else {
      $('resSub').textContent = 'Een bij heeft het hondje gestoken. Probeer het met een andere vorm, bijvoorbeeld een deksel of een dichte doos.';
      $('btnNext').classList.add('hidden');
    }
  }

  function bind(id, fn) { $(id).addEventListener('click', function (e) { ensureAudio(); fn(e); }); }
  bind('start', function () { sfx.tap(); loadLevel(menuLevel); });
  bind('btnMenu', function () { sfx.tap(); showMenu(); });
  bind('btnRestart', restart);
  bind('btnAgain', restart);
  bind('resMenu', function () { sfx.tap(); showMenu(); });
  bind('btnNext', function () { sfx.tap(); if (level.n >= NL) { showMenu(); } else { menuLevel = level.n + 1; loadLevel(level.n + 1); } });
  bind('btnHint', function () { if (state !== 'draw') return; hintT = 3.2; sfx.tap(); });
  bind('btnFast', function () { fast = !fast; sfx.tap(); hud(); });
  bind('mute', function () { save.muted = !save.muted; persist(); if (save.muted) buzzLevel(0); hud(); if (!save.muted) sfx.tap(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { buzzLevel(0); } });

  /* ---------- tekenen op het canvas ---------- */
  function ext(v, lo, hi) { return v <= lo ? -2400 : v >= hi ? 2800 : v; }
  function path(flat, n, closed) { ctx.beginPath(); for (var i = 0; i < n; i++) { var x = flat[2 * i], y = flat[2 * i + 1]; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } if (closed) ctx.closePath(); }
  function drawSky(th, dt) {
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = th.cloud;
    for (var i = 0; i < 5; i++) { var cx = ((i * 173 + time * (6 + i * 2)) % (W + 160)) - 80, cy = H * (0.12 + i * 0.13), r = 16 + (i % 3) * 6; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.arc(cx + r * 1.1, cy + 4, r * 0.8, 0, 6.283); ctx.arc(cx - r * 1.1, cy + 5, r * 0.7, 0, 6.283); ctx.fill(); }
    if (level && level.n > 18 && level.n <= 27) { ctx.fillStyle = 'rgba(255,255,255,.7)'; for (var k = 0; k < 24; k++) { ctx.fillRect((k * 97 % W), (k * 61 % (H * 0.5)), 2, 2); } }
  }
  function drawTerrain(p, th) {
    var w = p.w, n = p.n, flat = [], i;
    for (i = 0; i < n; i++) { flat.push(ext(w[2 * i], -39, 399), w[2 * i + 1] >= 619 ? 2800 : w[2 * i + 1]); }
    var b = p.bb, g = ctx.createLinearGradient(0, b[1], 0, Math.min(b[3], b[1] + 220)); g.addColorStop(0, th.dirt[0]); g.addColorStop(1, th.dirt[1]);
    path(flat, n, true); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(40,20,10,.55)'; ctx.stroke();
    // gras langs de bovenkant (randen waarvan de buitennormaal omhoog wijst)
    ctx.strokeStyle = th.grass; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n, dx = flat[2 * j] - flat[2 * i], dy = flat[2 * j + 1] - flat[2 * i + 1], l = Math.hypot(dx, dy) || 1, ny = -dx / l * p.sgn;
      if (ny < -0.55 && l > 6) { ctx.beginPath(); ctx.moveTo(flat[2 * i], flat[2 * i + 1] + 1); ctx.lineTo(flat[2 * j], flat[2 * j + 1] + 1); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(0,0,0,.12)'; var sd = (p.n * 7 + Math.round(b[0])) | 0;
    for (i = 0; i < 14; i++) { sd = (sd * 1103515245 + 12345) & 0x7fffffff; var rx = Math.max(b[0], -30) + (sd % 1000) / 1000 * (Math.min(b[2], 390) - Math.max(b[0], -30)); sd = (sd * 1103515245 + 12345) & 0x7fffffff; var ry = b[1] + 12 + (sd % 1000) / 1000 * Math.min(b[3] - b[1] - 14, 200); if (L.pip(rx, ry, p)) { ctx.beginPath(); ctx.arc(rx, ry, 2 + (sd % 3), 0, 6.283); ctx.fill(); } }
  }
  function drawMover(p) {
    var w = p.w; path(w, p.n, true); var g = ctx.createLinearGradient(0, p.bb[1], 0, p.bb[3]); g.addColorStop(0, '#d9a066'); g.addColorStop(1, '#a8703a'); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#5a3a1a'; ctx.stroke();
    ctx.strokeStyle = 'rgba(90,58,26,.5)'; ctx.lineWidth = 1.5; for (var x = p.bb[0] + 15; x < p.bb[2] - 6; x += 15) { ctx.beginPath(); ctx.moveTo(x, p.bb[1] + 2); ctx.lineTo(x, p.bb[3] - 2); ctx.stroke(); }
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(p.bb[0] + 7, p.bb[1] + 8, 2, 0, 6.283); ctx.arc(p.bb[2] - 7, p.bb[1] + 8, 2, 0, 6.283); ctx.fill();
  }
  function drawSpikes(p) {
    path(p.w, p.n, true); var g = ctx.createLinearGradient(0, p.bb[1], 0, p.bb[3]); g.addColorStop(0, '#eef2f7'); g.addColorStop(1, '#7d8794'); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#3b4350'; ctx.lineJoin = 'round'; ctx.stroke();
  }
  function drawWater(wa) {
    var x0 = ext(wa.x, -9, 369), x1 = wa.x + wa.w >= 369 ? 2800 : wa.x + wa.w, y1 = wa.y + wa.h >= 560 ? 2800 : wa.y + wa.h, y0 = wa.y;
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); for (var x = Math.max(x0, -60); x <= Math.min(x1, 420); x += 8) ctx.lineTo(x, y0 + Math.sin(x * 0.07 + time * 2.4) * 1.8); ctx.lineTo(Math.min(x1, 420), y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1); ctx.closePath();
    var g = ctx.createLinearGradient(0, y0, 0, y0 + 50); g.addColorStop(0, 'rgba(70,170,240,.78)'); g.addColorStop(1, 'rgba(20,90,190,.9)'); ctx.fillStyle = g; ctx.fill();
  }
  function drawHive(h) {
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(h.x, h.y - 16); ctx.lineTo(h.x, -400); ctx.stroke();
    var cols = ['#e8a33a', '#d68f26', '#c27c1a'], ys = [-9, 0, 9], rs = [11, 15, 12];
    for (var i = 0; i < 3; i++) { ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.ellipse(h.x, h.y + ys[i], rs[i], 8, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#7a4a10'; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.fillStyle = '#3a2208'; ctx.beginPath(); ctx.ellipse(h.x, h.y + 10, 5, 4, 0, 0, 6.283); ctx.fill();
  }
  function drawDog(dg, mood, i) {
    var x = dg.x, y = dg.y, t = time * 1.3 + i, sc = 1.12, shk = mood === 'scared' ? Math.sin(time * 40) * 0.8 : 0;
    ctx.save(); ctx.translate(x + shk, y + 14 * (1 - sc)); ctx.scale(sc, sc); ctx.translate(-x, -y);
    var tan = '#e9a14b', dark = '#c97d2c', cream = '#fff3df';
    // staart
    ctx.strokeStyle = tan; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x + 12, y + 3, 6, 3.6, 5.2 + Math.sin(t * 7) * (mood === 'happy' ? 0.5 : 0.1)); ctx.stroke();
    // lijf
    ctx.fillStyle = tan; ctx.beginPath(); ctx.ellipse(x, y + 6, 12, 8.5, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = cream; ctx.beginPath(); ctx.ellipse(x, y + 9, 7.5, 5.5, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(x - 6, y + 13.5, 3.2, 2.2, 0, 0, 6.283); ctx.ellipse(x + 6, y + 13.5, 3.2, 2.2, 0, 0, 6.283); ctx.fill();
    // oren
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(x - 11, y - 3); ctx.lineTo(x - 9, y - 15); ctx.lineTo(x - 2.5, y - 9); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + 11, y - 3); ctx.lineTo(x + 9, y - 15); ctx.lineTo(x + 2.5, y - 9); ctx.fill();
    ctx.fillStyle = '#f4a6a6'; ctx.beginPath(); ctx.moveTo(x - 9, y - 6); ctx.lineTo(x - 8.6, y - 12); ctx.lineTo(x - 5, y - 8.5); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + 9, y - 6); ctx.lineTo(x + 8.6, y - 12); ctx.lineTo(x + 5, y - 8.5); ctx.fill();
    // kop
    ctx.fillStyle = tan; ctx.beginPath(); ctx.ellipse(x, y - 2.5, 11.5, 10, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = cream; ctx.beginPath(); ctx.ellipse(x, y + 2, 7.4, 5.4, 0, 0, 6.283); ctx.fill();
    // ogen
    ctx.fillStyle = '#2a1608'; ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 1.6;
    if (mood === 'happy') { ctx.beginPath(); ctx.arc(x - 4.6, y - 3.5, 2.2, 3.3, 6.1); ctx.arc(x + 4.6, y - 3.5, 2.2, 3.3, 6.1); ctx.stroke(); }
    else if (mood === 'dead') { [-4.6, 4.6].forEach(function (o) { ctx.beginPath(); ctx.moveTo(x + o - 2, y - 5.5); ctx.lineTo(x + o + 2, y - 1.5); ctx.moveTo(x + o + 2, y - 5.5); ctx.lineTo(x + o - 2, y - 1.5); ctx.stroke(); }); }
    else { var r = mood === 'scared' ? 2.9 : 2, blink = Math.sin(t * 1.7) > 0.985 ? 0.2 : 1; ctx.beginPath(); ctx.ellipse(x - 4.6, y - 3.5, r, r * blink, 0, 0, 6.283); ctx.ellipse(x + 4.6, y - 3.5, r, r * blink, 0, 0, 6.283); ctx.fill(); if (blink === 1) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 4, y - 4.3, 0.8, 0, 6.283); ctx.arc(x + 5.2, y - 4.3, 0.8, 0, 6.283); ctx.fill(); } }
    ctx.fillStyle = '#2a1608'; ctx.beginPath(); ctx.ellipse(x, y + 0.3, 2.3, 1.7, 0, 0, 6.283); ctx.fill();
    if (mood === 'happy') { ctx.fillStyle = '#ff6b8b'; ctx.beginPath(); ctx.ellipse(x, y + 5.4, 2, 2.6, 0, 0, 6.283); ctx.fill(); }
    else if (mood === 'dead' || mood === 'scared') { ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y + 6.5, 2.4, 3.6, 5.8); ctx.stroke(); }
    else { ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x - 1.8, y + 2.4, 1.8, 0.2, 2.9); ctx.arc(x + 1.8, y + 2.4, 1.8, 0.2, 2.9); ctx.stroke(); }
    if (mood === 'scared') { ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.ellipse(x + 11, y - 9 + (time * 20 % 6), 1.6, 2.4, 0, 0, 6.283); ctx.fill(); }
    ctx.restore();
  }
  function drawBee(b, i) {
    var f = b.vx >= 0 ? 1 : -1, fl = Math.sin(time * 70 + i * 1.7) * 0.5 + 0.7;
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(f, 1);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(-1.5, -4, 3.2, 2 * fl + 0.4, -0.5, 0, 6.283); ctx.ellipse(1.5, -4.4, 3.2, 2.1 * fl + 0.4, 0.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffcf33'; ctx.beginPath(); ctx.ellipse(0, 0, 5.8, 4.1, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#2a1c05'; ctx.fillRect(-2.6, -3.8, 1.9, 7.6); ctx.fillRect(0.9, -3.6, 1.9, 7.2);
    ctx.beginPath(); ctx.moveTo(-5.6, 0); ctx.lineTo(-8, 0.4); ctx.lineTo(-5.4, 1.4); ctx.fill();
    ctx.beginPath(); ctx.arc(4, -0.6, 1.1, 0, 6.283); ctx.fillStyle = '#fff'; ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(4.3, -0.6, 0.55, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function drawInk(pts, n, wxs, wys, alpha) {
    if (n < 1) return; ctx.save(); ctx.globalAlpha = alpha === undefined ? 1 : alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function trace() { ctx.beginPath(); for (var i = 0; i < n; i++) { var x = wxs ? wxs[i] : pts[i].x, y = wys ? wys[i] : pts[i].y; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } if (n === 1) ctx.lineTo((wxs ? wxs[0] : pts[0].x) + 0.1, wys ? wys[0] : pts[0].y); }
    trace(); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2 * L.LR + 3; ctx.stroke();
    trace(); ctx.strokeStyle = '#2b2a4a'; ctx.lineWidth = 2 * L.LR; ctx.stroke();
    ctx.restore();
  }
  function render(dt) {
    var th = theme(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); drawSky(th, dt);
    if (!level || !sim) return;
    ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * OX + (shake > 0 ? (Math.random() - 0.5) * shake * 14 * DPR : 0), DPR * OY);
    var i, p;
    (level.caves || []).forEach(function (c) { var cg = ctx.createLinearGradient(0, c.y, 0, c.y + c.h); cg.addColorStop(0, 'rgba(40,24,14,.55)'); cg.addColorStop(1, 'rgba(30,16,10,.85)'); ctx.fillStyle = cg; ctx.fillRect(c.x - 1, c.y, c.w + 2, c.h + 2); });
    for (i = 0; i < sim.polys.length; i++) { p = sim.polys[i]; if (p.kind === 0) drawTerrain(p, th); }
    for (i = 0; i < sim.polys.length; i++) { p = sim.polys[i]; if (p.kind === 2) drawMover(p); else if (p.kind === 1) drawSpikes(p); }
    drawHive(level.hive);
    var minD = 1e9, k;
    if (sim.status === 'run' && state === 'play') for (i = 0; i < sim.bees.length; i++) { var bb = sim.bees[i]; if (!bb.on || bb.dead) continue; for (k = 0; k < sim.dogs.length; k++) minD = Math.min(minD, Math.hypot(bb.x - sim.dogs[k].x, bb.y - sim.dogs[k].y)); }
    var mood = sim.status === 'win' ? 'happy' : sim.status === 'lose' ? 'dead' : minD < 90 ? 'scared' : 'ok';
    for (i = 0; i < sim.dogs.length; i++) drawDog(sim.dogs[i], sim.status === 'lose' && sim.hit !== i ? 'scared' : mood, i);
    // lijn
    if (state === 'draw') { if (stroke.length) drawInk(stroke, stroke.length); }
    else if (sim.body && !sim.body.gone) drawInk(null, sim.body.n, sim.body.wx, sim.body.wy);
    // hint: de bekende tekening, gestippeld
    if (hintT > 0 && state === 'draw' && !drawing) {
      ctx.save(); ctx.globalAlpha = Math.min(1, hintT) * 0.9; ctx.setLineDash([7, 6]); ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.beginPath();
      var rf = level.ref; for (i = 0; i < rf.length; i++) { if (i) ctx.lineTo(rf[i].x, rf[i].y); else ctx.moveTo(rf[i].x, rf[i].y); } ctx.stroke(); ctx.restore();
    }
    for (i = 0; i < sim.bees.length; i++) { var b = sim.bees[i]; if (b.on && !b.dead) drawBee(b, i); }
    (level.water || []).forEach(drawWater);
    for (i = 0; i < parts.length; i++) { var q = parts[i]; ctx.globalAlpha = Math.max(0, q.life / q.max); ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
    // timer-ring boven de honden tijdens het spel
    if (state === 'play' && sim.status === 'run') { var fr = Math.min(1, sim.t / DUR); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; var d0 = sim.dogs[0]; ctx.beginPath(); ctx.arc(d0.x, d0.y - 34, 7, -1.5708, -1.5708 + 6.283 * fr); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.arc(d0.x, d0.y - 34, 7, 0, 6.283); ctx.stroke(); }
  }

  /* ---------- hoofdlus ---------- */
  var last = 0, fastN = 0;
  function frame(ts) {
    requestAnimationFrame(frame); var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; time += dt;
    if (shake > 0) shake = Math.max(0, shake - dt);
    if (hintT > 0) hintT -= dt;
    if (state === 'play') {
      acc += dt * (fast ? 3 : 1); var n = 0;
      while (acc >= DT && sim.status === 'run' && n < 80) { L.stepSim(sim); acc -= DT; n++; }
      handleEvents();
      var near = 1e9; for (var i = 0; i < sim.bees.length; i++) { var b = sim.bees[i]; if (b.on && !b.dead) near = Math.min(near, Math.hypot(b.x - sim.dogs[0].x, b.y - sim.dogs[0].y)); }
      buzzLevel(sim.alive > 0 ? Math.min(0.1, 0.012 + sim.alive * 0.003) * (near < 1e8 ? 0.6 + 0.4 * Math.max(0, 1 - near / 300) : 0.4) : 0);
      if (sim.status !== 'run') endLevel(); hud();
    } else if (state === 'end') { endT += dt; if (!endShown && endT > (sim.status === 'win' ? 1.2 : 1.1)) showResult(); }
    for (var j = parts.length - 1; j >= 0; j--) { var q = parts[j]; q.life -= dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.life <= 0) parts.splice(j, 1); }
    render(dt);
  }

  resize(); loadLevel(save.level); showMenu();
  requestAnimationFrame(frame);
  if (BOT) window.__dts = {
    L: L, LV: LV, save: save, get level() { return level; }, get sim() { return sim; }, get state() { return state; }, get stroke() { return stroke; },
    play: function (n) { loadLevel(n); }, menu: showMenu, w2s: function (x, y) { var r = cv.getBoundingClientRect(); return { x: r.left + OX + x * S, y: r.top + OY + y * S }; },
    scale: function () { return { S: S, OX: OX, OY: OY, W: W, H: H }; }, step: function (sec) { var n = Math.ceil(sec / DT); for (var i = 0; i < n && sim.status === 'run'; i++) L.stepSim(sim); handleEvents(); if (state === 'play' && sim.status !== 'run') endLevel(); },
    release: function (pts) { stroke = pts; inkUsed = L.pathLength(pts); release(); }, result: showResult, hud: hud
  };
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !save.musicOff; }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('savinglines');
    } catch (e) {}
  }
})();
