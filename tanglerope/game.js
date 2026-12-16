/* Tangled – interface, tekenen, slepen, geluid, muziek en opslag. De regels staan in logic.js (zonder DOM). */
(function () {
  'use strict';
  var TR = window.TRLogic, LEVELS = window.TR_LEVELS || [], NL = LEVELS.length, KEY = 'freeapps.tanglerope.v1', NAME = TR.NAME;
  var BOT = /[?&]bot=1/.test(location.search);
  function $(id) { return document.getElementById(id); }
  document.title = NAME + ' – CyX Arcade'; $('title').textContent = NAME;
  var ROPE = ['#ff6b6b', '#ffd23f', '#4dd0e1', '#a5e05a', '#c792ea', '#ff9f43', '#f78fb3', '#7fb3ff', '#e8e8e8', '#ff8a65', '#80cbc4', '#dce775'];
  var PEG = ['#e8553e', '#f2b632', '#2aa7b8', '#6fae2e', '#8e5cc2', '#e07b1f', '#d9568a', '#3f78d6', '#cfcfcf', '#c9542f', '#3f948c', '#9aa62e'];

  /* ---------- opslag ---------- */
  var save = { v: 1, unlocked: 1, stars: {}, level: 1, muted: false, music: true };
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o || typeof o !== 'object') return;
      save.unlocked = Math.max(1, Math.min(NL, o.unlocked | 0 || 1));
      save.stars = {}; if (o.stars && typeof o.stars === 'object') for (var k in o.stars) { var s = o.stars[k] | 0; if (s > 0) save.stars[k] = Math.min(3, s); }
      save.level = Math.max(1, Math.min(save.unlocked, o.level | 0 || save.unlocked));
      save.muted = !!o.muted; save.music = o.music !== false;
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }

  /* ---------- geluid (WebAudio, gegenereerd) ---------- */
  var ac = null, master = null;
  function ensureAudio() {
    try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) { ac = new C(); master = ac.createGain(); master.gain.value = 1; master.connect(ac.destination); } } if (ac && ac.state === 'suspended' && !document.hidden) ac.resume(); } catch (e) {}
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(660, 0.05, 'sine', 0.08); },
    pick: function () { tone(420, 0.08, 'triangle', 0.12, 1.3); },
    drop: function (fewer) { tone(fewer ? 620 : 330, 0.1, 'triangle', 0.13, fewer ? 1.25 : 0.9); },
    nope: function () { tone(180, 0.16, 'square', 0.06, 0.7); },
    undo: function () { tone(520, 0.09, 'triangle', 0.12, 0.7); tone(390, 0.12, 'triangle', 0.1, 0.7, 0.07); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.17, 0, i * 0.11); }); tone(1568, 0.5, 'sine', 0.12, 0, 0.6); }
  };

  /* ---------- muziek: eigen, rustig lusje (plukmelodie + bas), procedureel ---------- */
  var MUS = { on: false, timer: 0, step: 0, next: 0, gain: null };
  var STEP = 0.3;                                        /* achtste noten bij ~100 bpm */
  /* 32 stappen, 0 = rust; eigen melodietje in C-majeur */
  var MEL = [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 69, 72, 0, 74, 0, 0, 71, 0, 74, 77, 0, 74, 72, 0, 69, 0, 67, 69, 71, 0, 72, 0];
  var BASS = [48, 45, 41, 43];                            /* C A F G, één per 8 stappen */
  function mf(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function pluck(f, t, dur, vol, type) {
    var o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(MUS.gain); o.start(t); o.stop(t + dur + 0.05);
  }
  function schedule() {
    if (!ac || !MUS.on) return;
    while (MUS.next < ac.currentTime + 0.6) {
      var s = MUS.step % 32, t = Math.max(MUS.next, ac.currentTime + 0.02);
      if (save.music && !document.hidden) {
        if (MEL[s]) pluck(mf(MEL[s]), t, 0.55, 0.05, 'triangle');
        if (s % 8 === 0) pluck(mf(BASS[s / 8]), t, 1.6, 0.045, 'sine');
        if (s % 8 === 4) pluck(mf(BASS[(s - 4) / 8] + 7), t, 1.0, 0.025, 'sine');
      }
      MUS.step++; MUS.next += STEP;
    }
  }
  function musicStart() {
    if (!ac || MUS.on || !save.music) return;
    if (!MUS.gain) { MUS.gain = ac.createGain(); MUS.gain.gain.value = 1; MUS.gain.connect(master); }
    MUS.on = true; MUS.next = ac.currentTime + 0.1; MUS.timer = setInterval(schedule, 150); schedule();
  }
  function musicStop() { MUS.on = false; clearInterval(MUS.timer); }
  function firstTap() { ensureAudio(); musicStart(); }
  document.addEventListener('pointerdown', firstTap, true);
  document.addEventListener('keydown', firstTap, true);

  /* ---------- canvas en indeling ---------- */
  var cv = $('c'), ctx = cv.getContext('2d'), DPR = 1, W = 360, H = 640;
  var elMenu = $('menu'), elRes = $('result'), elLvl = $('lvl'), elMute = $('mute'), elMusic = $('music'), elToast = $('toast');
  var geo = null, dirty = true, toastT = 0;
  var level = 1, lv = null, pos = null, startPos = null, moves = 0, undoStack = [], ended = false, shownResult = false;
  var drag = null, anim = null, parts = [], menuLevel = save.level, timers = [];

  function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function toast(msg, ms) { elToast.textContent = msg; elToast.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { elToast.classList.add('hidden'); }, ms || 2200); }

  function layout() {
    if (!lv) return;
    var top = $('hud').getBoundingClientRect().bottom + 8, bot = $('bar').getBoundingClientRect().top - 8;
    var aw = Math.min(W, 640) - 16, ah = Math.max(120, bot - top);
    var cell = Math.min(aw / lv.cols, ah / lv.rows, 96), bw = cell * lv.cols, bh = cell * lv.rows;
    geo = { cell: cell, x0: (W - bw) / 2 + cell / 2, y0: top + (ah - bh) / 2 + cell / 2, r: cell * 0.2 };
  }
  function holeXY(h) { return { x: geo.x0 + (h % lv.cols) * geo.cell, y: geo.y0 + Math.floor(h / lv.cols) * geo.cell }; }
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    layout(); dirty = true;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  function loadLevel(n) {
    clearTimers(); level = Math.max(1, Math.min(NL, n)); var L = LEVELS[level - 1];
    lv = { cols: L.cols, rows: L.rows, ropes: L.ropes, par: L.par, solution: L.solution };
    pos = L.start.slice(); startPos = L.start.slice(); moves = 0; undoStack = []; ended = false; shownResult = false; drag = null; anim = null; parts = [];
    save.level = level; persist(); layout(); updateUI(); dirty = true;
  }
  function updateUI() {
    var c = TR.countCross(lv, pos);
    elLvl.textContent = 'Level ' + level; $('cross').textContent = 'Kruisingen ' + c; $('cross').style.color = c ? '#ffb3a7' : '#b6f5a8';
    $('moves').textContent = 'Zetten ' + moves; $('par').textContent = 'Doel ' + lv.par;
    $('btnUndo').disabled = !undoStack.length || ended || !!anim; $('btnRestart').disabled = !!anim;
    elMute.textContent = save.muted ? '🔇' : '🔊'; elMute.setAttribute('aria-pressed', save.muted ? 'true' : 'false');
    elMusic.setAttribute('aria-pressed', save.music ? 'true' : 'false'); elMusic.style.opacity = save.music ? '1' : '.55';
  }

  /* ---------- tekenen ---------- */
  function pegPos(p) {
    if (drag && drag.p === p && drag.moved) return { x: drag.x, y: drag.y };
    if (anim && anim.p === p) { var t = Math.min(1, (performance.now() - anim.t0) / 160); t = t * (2 - t); var a = holeXY(anim.from), b = holeXY(anim.to); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    return holeXY(pos[p]);
  }
  function segInt(a, b, c, d) { /* snijpunt van twee lijnstukken, of midden bij overlap */
    var r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y }, den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-9) return { x: (a.x + b.x + c.x + d.x) / 4, y: (a.y + b.y + c.y + d.y) / 4 };
    var t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den; return { x: a.x + r.x * t, y: a.y + r.y * t };
  }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!lv || !geo) return;
    var bw = geo.cell * lv.cols, bh = geo.cell * lv.rows, bx = geo.x0 - geo.cell / 2, by = geo.y0 - geo.cell / 2, h, p, i;
    /* bord van hout */
    ctx.fillStyle = '#8a5a34'; rr(bx - 6, by - 6, bw + 12, bh + 12, 18); ctx.fill();
    ctx.fillStyle = '#a8703f'; rr(bx, by, bw, bh, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,10,.18)'; ctx.lineWidth = 2;
    for (i = 1; i < lv.rows; i++) { ctx.beginPath(); ctx.moveTo(bx, by + i * geo.cell); ctx.lineTo(bx + bw, by + i * geo.cell); ctx.stroke(); }
    /* gaten */
    for (h = 0; h < lv.cols * lv.rows; h++) { var q = holeXY(h); ctx.beginPath(); ctx.arc(q.x, q.y, geo.r * 0.62, 0, 6.2832); ctx.fillStyle = '#4a2a14'; ctx.fill(); ctx.beginPath(); ctx.arc(q.x, q.y + 1.5, geo.r * 0.5, 0, 6.2832); ctx.fillStyle = '#5e3719'; ctx.fill(); }
    var P = pos.map(function (_, k) { return pegPos(k); });
    /* touwen: donkere rand + kleur */
    var lw = Math.max(4, geo.cell * 0.11);
    for (var pass = 0; pass < 2; pass++) for (i = 0; i < lv.ropes.length; i++) {
      var a = P[lv.ropes[i][0]], b = P[lv.ropes[i][1]];
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineCap = 'round';
      ctx.strokeStyle = pass ? ROPE[i % ROPE.length] : 'rgba(40,20,8,.75)'; ctx.lineWidth = pass ? lw : lw + 3; ctx.stroke();
    }
    /* kruisingen markeren */
    var cr = drag && drag.moved ? crossForDrag() : TR.crossings(lv, pos);
    for (i = 0; i < cr.length; i++) {
      var c = cr[i], pt, r1 = lv.ropes[c[0]];
      if (c[1] >= 0) { var r2 = lv.ropes[c[1]]; pt = segInt(P[r1[0]], P[r1[1]], P[r2[0]], P[r2[1]]); } else pt = P[c[2]];
      ctx.beginPath(); ctx.arc(pt.x, pt.y, lw * 0.95, 0, 6.2832); ctx.fillStyle = 'rgba(255,40,40,.9)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
    /* pinnetjes */
    for (p = 0; p < pos.length; p++) {
      var pp = P[p], held = drag && drag.p === p && drag.moved, R = geo.r * (held ? 1.15 : 1);
      ctx.beginPath(); ctx.arc(pp.x + 1, pp.y + R * 0.28, R, 0, 6.2832); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
      ctx.beginPath(); ctx.arc(pp.x, pp.y, R, 0, 6.2832); ctx.fillStyle = PEG[p % PEG.length]; ctx.fill();
      ctx.lineWidth = Math.max(2, R * 0.18); ctx.strokeStyle = held ? '#fff' : 'rgba(255,255,255,.55)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(pp.x - R * 0.3, pp.y - R * 0.32, R * 0.28, 0, 6.2832); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
    }
    if (sel >= 0 && !ended) { var sq = holeXY(pos[sel]); ctx.beginPath(); ctx.arc(sq.x, sq.y, geo.r * 1.45, 0, 6.2832); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]); }
    /* kruisingsstippen bovenop de pinnetjes, zodat een pinnetje op een vreemd touw ook gemarkeerd is */
    for (i = 0; i < cr.length; i++) {
      var c2 = cr[i]; if (c2[1] >= 0) continue; var q2 = P[c2[2]];
      ctx.beginPath(); ctx.arc(q2.x, q2.y, lw * 0.8, 0, 6.2832); ctx.fillStyle = 'rgba(255,40,40,.95)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
    /* confetti */
    for (i = 0; i < parts.length; i++) { var pt2 = parts[i]; ctx.save(); ctx.translate(pt2.x, pt2.y); ctx.rotate(pt2.r); ctx.fillStyle = pt2.c; ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  /* tijdens slepen: kruisingen alsof het pinnetje op het dichtstbijzijnde gat staat (voor de teller niet, alleen markering op basis van huidige stand) */
  function crossForDrag() { return TR.crossings(lv, pos); }
  function confetti() { for (var i = 0; i < 60; i++) parts.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.3, vy: 2 + Math.random() * 3, vx: (Math.random() - 0.5) * 2, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: ROPE[i % ROPE.length] }); }
  var last = 0;
  function frame(ts) {
    var dt = Math.min(50, ts - last || 16) / 16.7; last = ts;
    if (anim && performance.now() - anim.t0 >= 160) { anim = null; dirty = true; afterMove(); }
    if (anim || drag) dirty = true;
    if (parts.length) { for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.y += p.vy * dt; p.x += p.vx * dt; p.r += p.vr * dt; if (p.y > H + 20) parts.splice(i, 1); } dirty = true; }
    if (dirty) { draw(); dirty = false; }
    requestAnimationFrame(frame);
  }

  /* ---------- zetten ---------- */
  function doMove(p, h, animate) {
    var before = TR.countCross(lv, pos), from = pos[p], np = TR.move(lv, pos, p, h); if (!np) return false;
    undoStack.push({ pos: pos.slice(), moves: moves }); pos = np; moves++;
    if (animate) anim = { p: p, from: from, to: h, t0: performance.now() }; else afterMove();
    SFX.drop(TR.countCross(lv, pos) < before); updateUI(); dirty = true; return true;
  }
  function afterMove() {
    updateUI();
    if (!ended && TR.isSolved(lv, pos)) win();
  }
  function win() {
    ended = true; var stars = TR.starsFor(moves, lv.par); SFX.win(); confetti();
    var prev = save.stars[level] | 0; if (stars > prev) save.stars[level] = stars;
    if (level < NL && save.unlocked < level + 1) save.unlocked = level + 1;
    persist(); updateUI(); dirty = true;
    later(function () { showResult(stars); }, 1100);
  }
  function showResult(stars) {
    if (shownResult) return; shownResult = true; var lastL = level >= NL;
    $('resTitle').textContent = lastL ? 'Alle levels gehaald!' : 'Level gehaald!';
    var st = ''; for (var i = 1; i <= 3; i++) st += '<span class="star' + (i <= stars ? ' on" style="animation-delay:' + (i * 0.18) + 's' : '') + '">★</span>';
    $('resStars').innerHTML = st;
    $('resSub').textContent = 'Level ' + level + ' ontward in ' + moves + ' zetten (doel ' + lv.par + ').' + (lastL ? ' Je hebt alle ' + NL + ' levels uitgespeeld!' : '');
    $('btnNext').classList.toggle('hidden', lastL); setOverlay(elRes, true);
  }
  function setOverlay(el, on) { el.classList.toggle('hidden', !on); document.body.classList.toggle('ov', !elMenu.classList.contains('hidden') || !elRes.classList.contains('hidden')); dirty = true; }
  function undo() { if (ended || anim || !undoStack.length) return; var s = undoStack.pop(); pos = s.pos; moves = s.moves; SFX.undo(); updateUI(); dirty = true; }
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
  function showMenu() { menuLevel = Math.min(save.unlocked, level); buildMenu(); setOverlay(elRes, false); setOverlay(elMenu, true); var on = $('levels').querySelector('.on'); if (on) { try { $('levels').scrollTop = Math.max(0, on.offsetTop - 70); } catch (e) {} } }
  function startLevel(n) { ensureAudio(); loadLevel(n); setOverlay(elRes, false); setOverlay(elMenu, false); SFX.click(); }

  $('start').addEventListener('click', function () { startLevel(menuLevel); });
  press('btnMenu', function () { if (anim) return; ensureAudio(); SFX.click(); showMenu(); });
  press('btnRestart', restart);
  /* Tikken vlak na een sleepbeweging op het canvas geeft in Chromium soms geen click-event; daarom reageren de spelknoppen ook op pointerup. */
  function press(id, fn) {
    var last = 0, down = false;
    function run() { var n = Date.now(); if (n - last < 500) return; last = n; fn(); }
    $(id).addEventListener('pointerdown', function () { down = true; });
    $(id).addEventListener('pointerup', function () { if (down) { down = false; if (!$(id).disabled) run(); } });
    $(id).addEventListener('pointerleave', function () { down = false; });
    $(id).addEventListener('click', function () { run(); });
  }
  press('btnUndo', function () { ensureAudio(); undo(); });
  $('btnNext').addEventListener('click', function () { startLevel(Math.min(NL, level + 1)); });
  $('btnAgain').addEventListener('click', function () { startLevel(level); });
  $('resMenu').addEventListener('click', function () { ensureAudio(); SFX.click(); showMenu(); });
  $('levels').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.lv') : null; if (!b || b.classList.contains('lock')) return;
    menuLevel = +b.dataset.n; ensureAudio(); SFX.click(); buildMenu();
  });
  elMute.addEventListener('click', function () { save.muted = !save.muted; persist(); updateUI(); ensureAudio(); SFX.click(); });
  elMusic.addEventListener('click', function () { ensureAudio(); save.music = !save.music; persist(); if (save.music) musicStart(); else musicStop(); updateUI(); SFX.click(); });

  /* ---------- invoer: pinnetje slepen naar een leeg gat (of tik pinnetje, tik gat) ---------- */
  var sel = -1;
  function local(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function pegHit(x, y) { var best = -1, bd = geo.cell * 0.48; for (var p = 0; p < pos.length; p++) { var q = holeXY(pos[p]), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = p; } } return best; }
  function holeHit(x, y) { var best = -1, bd = geo.cell * 0.5; for (var h = 0; h < lv.cols * lv.rows; h++) { var q = holeXY(h), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = h; } } return best; }
  function busy() { return ended || anim || !elMenu.classList.contains('hidden') || !elRes.classList.contains('hidden'); }
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault(); if (busy()) return; ensureAudio();
    var m = local(e), p = pegHit(m.x, m.y);
    if (p >= 0) { drag = { p: p, x: m.x, y: m.y, sx: m.x, sy: m.y, moved: false, id: e.pointerId }; SFX.pick(); }
    else drag = { p: -1, x: m.x, y: m.y, sx: m.x, sy: m.y, moved: false, id: e.pointerId };
    dirty = true;
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return; var m = local(e); drag.x = m.x; drag.y = m.y;
    if (drag.p >= 0 && Math.hypot(m.x - drag.sx, m.y - drag.sy) > 6) drag.moved = true; dirty = true;
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return; var d = drag; drag = null; dirty = true;
    try { if (cv.hasPointerCapture(d.id)) cv.releasePointerCapture(d.id); } catch (x) {}   /* anders gaan latere tikken op knoppen naar het canvas */
    if (busy()) return;
    var m = e ? local(e) : { x: d.x, y: d.y }, h = holeHit(m.x, m.y);
    if (d.p >= 0 && d.moved) { sel = -1; if (h >= 0 && TR.canMove(lv, pos, d.p, h)) doMove(d.p, h, false); else if (h !== pos[d.p]) SFX.nope(); return; }
    if (d.p >= 0) { sel = sel === d.p ? -1 : d.p; return; }             /* tik op pinnetje: selecteren */
    if (sel >= 0 && h >= 0) { if (TR.canMove(lv, pos, sel, h)) { doMove(sel, h, true); sel = -1; } else SFX.nope(); }
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', function () { drag = null; dirty = true; });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('visibilitychange', function () {
    dirty = true;
    if (!ac) return;
    try { if (document.hidden) { musicStop(); ac.suspend(); } else { ac.resume(); if (save.music) musicStart(); } } catch (e) {}
  });

  if (BOT) window.__tr = {
    state: function () { return { level: level, pos: pos.slice(), cols: lv.cols, rows: lv.rows, ropes: lv.ropes, cross: TR.countCross(lv, pos), moves: moves, par: lv.par, solution: lv.solution, ended: ended, anim: !!anim, muted: save.muted, music: save.music, musicPlaying: MUS.on, unlocked: save.unlocked, name: NAME }; },
    hole: function (h) { var r = cv.getBoundingClientRect(), q = holeXY(h); return { x: r.left + q.x, y: r.top + q.y }; },
    peg: function (p) { return pos[p]; }, load: function (n) { startLevel(n); }, save: function () { return JSON.parse(JSON.stringify(save)); }
  };

  resize(); loadLevel(save.level); resize(); showMenu(); updateUI(); requestAnimationFrame(frame);
})();
