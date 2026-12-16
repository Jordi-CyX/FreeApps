/* Mazy – interface, tekenen, vegen/slepen, geluid, muziek en opslag. De regels staan in logic.js (zonder DOM). */
(function () {
  'use strict';
  var GAME_NAME = 'Mazy';
  var MZ = window.MZLogic, NL = MZ.NLEVELS, KEY = 'freeapps.mazy.v1';
  var BOT = /[?&]bot=1/.test(location.search);
  function $(id) { return document.getElementById(id); }
  document.title = GAME_NAME + ' – CyX Arcade'; $('title').textContent = GAME_NAME;

  /* ---------- opslag ---------- */
  var save = { v: 1, unlocked: 1, stars: {}, coins: {}, level: 1, muted: false, musicOff: false };
  function clampInt(x, lo, hi, dflt) { x = typeof x === 'number' && isFinite(x) ? Math.floor(x) : NaN; return isNaN(x) ? dflt : Math.max(lo, Math.min(hi, x)); }
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o || typeof o !== 'object' || Array.isArray(o)) return;
      save.unlocked = clampInt(o.unlocked, 1, NL, 1);
      save.stars = {}; save.coins = {};
      for (var n = 1; n <= NL; n++) {
        var s = o.stars && typeof o.stars === 'object' ? o.stars[n] : 0; s = clampInt(s, 0, 3, 0); if (s > 0) save.stars[n] = s;
        var c = o.coins && typeof o.coins === 'object' ? o.coins[n] : 0; c = clampInt(c, 0, MZ.NCOINS, 0); if (c > 0) save.coins[n] = c;
      }
      save.level = clampInt(o.level, 1, save.unlocked, save.unlocked);
      save.muted = o.muted === true; save.musicOff = o.musicOff === true;
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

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
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(660, 0.05, 'sine', 0.08); },
    step: function () { tone(300 + Math.random() * 40, 0.05, 'triangle', 0.06, 0.9); },
    bump: function () { tone(140, 0.09, 'square', 0.05, 0.7); },
    coin: function () { tone(1180, 0.07, 'sine', 0.12); tone(1760, 0.16, 'sine', 0.1, 0, 0.06); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.17, 0, i * 0.11); }); tone(1568, 0.5, 'sine', 0.12, 0, 0.6); }
  };
  function firstTap() { ensureAudio(); if (window.FAMusic && !save.musicOff) window.FAMusic.start('mazy'); }
  document.addEventListener('pointerdown', firstTap, true);
  document.addEventListener('keydown', firstTap, true);

  /* ---------- toestand ---------- */
  var cv = $('c'), ctx = cv.getContext('2d');
  var level = 1, maze = null, run = null, menuLevel = 1;
  var elapsed = 0, tStart = 0, running = false, ended = false, shownResult = false;
  var queue = [], anim = null, px = 0, py = 0, facing = 0, bumpT = 0, bumpDir = 0, parts = [], trail = [];
  var geo = { cs: 20, ox: 0, oy: 0 };
  var elMenu = $('menu'), elRes = $('result'), toastEl = $('toast'), toastT = 0;

  function bannerH() { return document.documentElement.classList.contains('fa-banner') ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fa-banner-h')) || 0) : 0; }
  function overlayOpen() { return !elMenu.classList.contains('hidden') || !elRes.classList.contains('hidden'); }
  function setOverlay(el, on) { el.classList.toggle('hidden', !on); document.body.classList.toggle('ov', overlayOpen()); }

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }
  function layout() {
    if (!maze) return;
    var top = $('hud').getBoundingClientRect().bottom + 8, bot = $('bar').getBoundingClientRect().top - 8;
    var aw = innerWidth - 16, ah = Math.max(80, bot - top);
    var cs = Math.floor(Math.min(aw / maze.w, ah / maze.h));
    geo.cs = Math.max(8, cs);
    geo.ox = Math.round((innerWidth - geo.cs * maze.w) / 2);
    geo.oy = Math.round(top + (ah - geo.cs * maze.h) / 2);
  }
  function cellXY(c) { var x = c % maze.w; return { x: x, y: (c - x) / maze.w }; }

  function loadLevel(n) {
    level = Math.max(1, Math.min(NL, n | 0)); save.level = level; persist();
    maze = MZ.generate(level); run = MZ.newRun(maze);
    queue = []; anim = null; parts = []; trail = []; ended = false; shownResult = false; running = false; elapsed = 0; bumpT = 0;
    var p = cellXY(run.pos); px = p.x; py = p.y; facing = 0;
    $('lvl').textContent = 'Level ' + level;
    layout(); updateInfo();
  }
  function updateInfo() {
    $('timer').textContent = '⏱ ' + fmt(elapsed);
    var got = 0; for (var i = 0; i < run.coins.length; i++) if (run.coins[i]) got++;
    $('coins').textContent = '🪙 ' + got + '/' + maze.coins.length;
    $('steps').textContent = 'Stappen ' + run.steps;
    $('mute').textContent = save.muted ? '🔇' : '🔊';
  }
  function toast(msg, ms) { toastEl.textContent = msg; toastEl.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.add('hidden'); }, ms || 2200); }

  /* ---------- bewegen ---------- */
  function requestDir(d) {
    if (ended || overlayOpen()) return;
    if (queue.length < 3) queue.push(d);
    processQueue();
  }
  function processQueue() {
    if (anim || ended) return;
    while (queue.length) {
      var d = queue.shift();
      if (!MZ.canStep(maze, run.pos, d)) { bumpT = 0.18; bumpDir = d; SFX.bump(); continue; }
      if (!running) { running = true; tStart = Date.now() - elapsed * 1000; }
      var from = cellXY(run.pos), r = MZ.step(maze, run, d), to = cellXY(run.pos);
      facing = d;
      anim = { fx: from.x, fy: from.y, tx: to.x, ty: to.y, t: 0, dur: 0.085, coin: r.coin, won: r.won };
      if (r.coin) { SFX.coin(); burst(to.x, to.y, '#ffd23f'); } else SFX.step();
      trail.push(run.pos); if (trail.length > 400) trail.shift();
      updateInfo();
      return;
    }
  }
  function finishAnim() {
    var a = anim; anim = null; px = a.tx; py = a.ty;
    if (a.won) { win(); return; }
    processQueue();
  }
  /* sleep: loop naar een aangrenzende cel als de vinger daar is, anders de eerste stap van het kortste pad ernaartoe */
  function dragTo(cx, cy) {
    if (ended || overlayOpen() || anim && queue.length) return;
    var here = run.pos, tx = Math.floor(cx), ty = Math.floor(cy);
    if (tx < 0 || ty < 0 || tx >= maze.w || ty >= maze.h) return;
    var target = ty * maze.w + tx; if (target === here) return;
    var d = MZ.dirBetween(maze, here, target);
    if (d >= 0) { if (MZ.canStep(maze, here, d)) { queue = [d]; processQueue(); } return; }
    var path = MZ.bfsPath(maze, here, target);
    if (path && path.length > 1 && path.length <= 6) { d = MZ.dirBetween(maze, here, path[1]); if (d >= 0) { queue = [d]; processQueue(); } }
  }

  function win() {
    ended = true; running = false; queue = [];
    var stars = MZ.starsFor(elapsed, maze), got = 0; for (var i = 0; i < run.coins.length; i++) if (run.coins[i]) got++;
    SFX.win();
    for (var k = 0; k < 40; k++) parts.push({ x: px, y: py, vx: (Math.random() - 0.5) * 8, vy: -Math.random() * 7 - 2, life: 1.4, col: ['#ffd23f', '#ff6bd6', '#7fe3ff', '#9cf29c'][k % 4] });
    if (stars > (save.stars[level] | 0)) save.stars[level] = stars;
    if (got > (save.coins[level] | 0)) save.coins[level] = got;
    if (level < NL && save.unlocked < level + 1) save.unlocked = level + 1;
    persist(); updateInfo();
    setTimeout(function () { showResult(stars, got); }, 900);
  }
  function showResult(stars, got) {
    if (shownResult || !ended) return; shownResult = true; var last = level >= NL;
    $('resTitle').textContent = last ? 'Alle doolhoven gehaald!' : 'Uitgang gevonden!';
    var st = ''; for (var i = 1; i <= 3; i++) st += '<span class="star' + (i <= stars ? ' on" style="animation-delay:' + (i * 0.18) + 's' : '') + '">★</span>';
    $('resStars').innerHTML = st;
    $('resSub').innerHTML = 'Level ' + level + ' in <b>' + fmt(elapsed) + '</b> · ' + run.steps + ' stappen · 🪙 ' + got + '/' + maze.coins.length +
      (stars < 3 ? '<br><small>Voor 3 sterren: binnen ' + fmt(maze.t3) + '</small>' : '') + (last ? '<br>Je hebt alle ' + NL + ' levels uitgespeeld!' : '');
    $('btnNext').classList.toggle('hidden', last); setOverlay(elRes, true);
  }

  /* ---------- tekenen ---------- */
  function burst(x, y, col) { for (var k = 0; k < 8; k++) { var a = k * 0.785; parts.push({ x: x, y: y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 0.5, col: col }); } }
  function star(c, x, y, r, col) {
    c.beginPath(); for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fillStyle = col; c.fill();
  }
  function draw() {
    var W = innerWidth, H = innerHeight, cs = geo.cs, ox = geo.ox, oy = geo.oy, w = maze.w, h = maze.h, x, y, c;
    ctx.clearRect(0, 0, W, H);
    /* vloer */
    ctx.fillStyle = '#2c2560'; roundRect(ox - 4, oy - 4, w * cs + 8, h * cs + 8, 10); ctx.fill();
    ctx.fillStyle = '#3a3278'; ctx.fillRect(ox, oy, w * cs, h * cs);
    /* spoor */
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    for (var i = 0; i < trail.length; i++) { var t = cellXY(trail[i]); ctx.fillRect(ox + t.x * cs + cs * 0.3, oy + t.y * cs + cs * 0.3, cs * 0.4, cs * 0.4); }
    /* uitgang */
    var e = cellXY(maze.exit), ex = ox + (e.x + 0.5) * cs, ey = oy + (e.y + 0.5) * cs;
    var pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
    ctx.fillStyle = 'rgba(90,230,140,' + (0.25 + 0.25 * pulse) + ')'; ctx.beginPath(); ctx.arc(ex, ey, cs * 0.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#1d6b3c'; roundRect(ex - cs * 0.3, ey - cs * 0.36, cs * 0.6, cs * 0.72, cs * 0.12); ctx.fill();
    ctx.fillStyle = '#7dffab'; ctx.fillRect(ex - cs * 0.22, ey - cs * 0.28, cs * 0.44, cs * 0.64);
    ctx.fillStyle = '#1d6b3c'; ctx.beginPath(); ctx.arc(ex + cs * 0.12, ey + cs * 0.04, Math.max(1.2, cs * 0.06), 0, 6.2832); ctx.fill();
    /* muntjes */
    for (i = 0; i < maze.coins.length; i++) {
      if (run.coins[i]) continue;
      var q = cellXY(maze.coins[i]), qx = ox + (q.x + 0.5) * cs, qy = oy + (q.y + 0.5) * cs, r = cs * 0.27;
      ctx.fillStyle = '#c98a00'; ctx.beginPath(); ctx.arc(qx, qy + r * 0.12, r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(qx, qy, r, 0, 6.2832); ctx.fill();
      star(ctx, qx, qy, r * 0.6, '#e09b00');
    }
    /* muren */
    ctx.strokeStyle = '#d9ccff'; ctx.lineWidth = Math.max(2, cs * 0.13); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      c = maze.walls[y * w + x]; var X = ox + x * cs, Y = oy + y * cs;
      if (c & 1) { ctx.moveTo(X, Y); ctx.lineTo(X + cs, Y); }
      if (c & 8) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + cs); }
      if (x === w - 1 && (c & 2)) { ctx.moveTo(X + cs, Y); ctx.lineTo(X + cs, Y + cs); }
      if (y === h - 1 && (c & 4)) { ctx.moveTo(X, Y + cs); ctx.lineTo(X + cs, Y + cs); }
    }
    ctx.stroke();
    /* poppetje */
    var bx = 0, by = 0;
    if (bumpT > 0) { var k = Math.sin(bumpT / 0.18 * Math.PI) * cs * 0.12; bx = MZ.DX[bumpDir] * k; by = MZ.DY[bumpDir] * k; }
    var pxp = ox + (px + 0.5) * cs + bx, pyp = oy + (py + 0.5) * cs + by, pr = cs * 0.32;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(pxp, pyp + pr * 0.9, pr * 0.9, pr * 0.35, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ff8a3d'; ctx.beginPath(); ctx.arc(pxp, pyp, pr, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ffb27a'; ctx.beginPath(); ctx.arc(pxp - pr * 0.25, pyp - pr * 0.3, pr * 0.45, 0, 6.2832); ctx.fill();
    var lx = MZ.DX[facing] * pr * 0.18, ly = MZ.DY[facing] * pr * 0.18;
    for (var s = -1; s <= 1; s += 2) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pxp + s * pr * 0.36, pyp - pr * 0.12, pr * 0.27, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#1b1440'; ctx.beginPath(); ctx.arc(pxp + s * pr * 0.36 + lx, pyp - pr * 0.12 + ly, pr * 0.14, 0, 6.2832); ctx.fill();
    }
    /* deeltjes */
    for (i = 0; i < parts.length; i++) { var p = parts[i]; ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5)); ctx.fillStyle = p.col; ctx.fillRect(ox + (p.x + 0.5) * cs - 2, oy + (p.y + 0.5) * cs - 2, 4, 4); }
    ctx.globalAlpha = 1;
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    if (anim) {
      anim.t += dt / anim.dur; var k = Math.min(1, anim.t);
      px = anim.fx + (anim.tx - anim.fx) * k; py = anim.fy + (anim.ty - anim.fy) * k;
      if (anim.t >= 1) finishAnim();
    }
    if (bumpT > 0) bumpT -= dt;
    if (running && !document.hidden) { var ne = (Date.now() - tStart) / 1000; if (Math.floor(ne) !== Math.floor(elapsed)) { elapsed = ne; $('timer').textContent = '⏱ ' + fmt(elapsed); } else elapsed = ne; }
    for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 9 * dt; if (p.life <= 0) parts.splice(i, 1); }
    if (maze) draw();
    requestAnimationFrame(frame);
  }

  /* ---------- menu ---------- */
  function buildMenu() {
    var g = $('levels'); g.innerHTML = '';
    for (var n = 1; n <= NL; n++) {
      var b = document.createElement('button'), st = save.stars[n] | 0, locked = n > save.unlocked;
      b.className = 'lv' + (st ? ' done' : '') + (locked ? ' lock' : '') + (n === menuLevel ? ' on' : ''); b.setAttribute('role', 'option'); b.dataset.n = n;
      b.innerHTML = '<b>' + (locked ? '🔒' : n) + '</b><i>' + (locked ? '' : st ? '★★★'.substr(0, st) : '') + '</i>'; g.appendChild(b);
    }
    var done = 0; for (var k in save.stars) if (save.stars[k]) done++;
    $('lvlCount').textContent = done + '/' + NL + ' gehaald'; $('start').textContent = 'Speel level ' + menuLevel;
  }
  function showMenu() { menuLevel = Math.min(save.unlocked, level); buildMenu(); setOverlay(elRes, false); setOverlay(elMenu, true); var on = $('levels').querySelector('.on'); if (on && on.scrollIntoView) { try { $('levels').scrollTop = Math.max(0, on.offsetTop - 70); } catch (e) {} } }
  function startLevel(n) {
    ensureAudio(); loadLevel(n); setOverlay(elRes, false); setOverlay(elMenu, false); SFX.click();
    if (n === 1 && !save.stars[1]) toast('Veeg of sleep om te lopen. Zoek de groene uitgang!', 3400);
  }
  $('levels').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.lv') : null; if (!b || b.classList.contains('lock')) return;
    menuLevel = +b.dataset.n; ensureAudio(); SFX.click(); buildMenu();
  });
  $('start').addEventListener('click', function () { startLevel(menuLevel); });
  $('btnMenu').addEventListener('click', function () { ensureAudio(); SFX.click(); showMenu(); });
  $('btnRestart').addEventListener('click', function () { ensureAudio(); SFX.click(); loadLevel(level); });
  $('btnNext').addEventListener('click', function () { startLevel(Math.min(NL, level + 1)); });
  $('btnAgain').addEventListener('click', function () { startLevel(level); });
  $('resMenu').addEventListener('click', function () { ensureAudio(); SFX.click(); showMenu(); });
  $('mute').addEventListener('click', function () { save.muted = !save.muted; persist(); updateInfo(); ensureAudio(); SFX.click(); });

  /* ---------- invoer: vegen, slepen, toetsen ---------- */
  var ptr = null;
  function canvasPt(e) { return { x: (e.clientX - geo.ox) / geo.cs, y: (e.clientY - geo.oy) / geo.cs }; }
  cv.addEventListener('pointerdown', function (e) {
    if (ended || overlayOpen()) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    ptr = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, dragging: false };
  });
  cv.addEventListener('pointermove', function (e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    var dx = e.clientX - ptr.sx, dy = e.clientY - ptr.sy, th = Math.max(14, geo.cs * 0.45);
    if (!ptr.dragging && Math.max(Math.abs(dx), Math.abs(dy)) >= th) {
      ptr.dragging = true; ptr.moved = true;
      requestDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
      ptr.sx = e.clientX; ptr.sy = e.clientY;
      return;
    }
    if (ptr.dragging && !anim) { var p = canvasPt(e); if (!(Math.floor(p.x) === run.pos % maze.w && Math.floor(p.y) === (run.pos - run.pos % maze.w) / maze.w)) dragTo(p.x, p.y); }
  });
  function endPtr(e) { if (ptr && e.pointerId === ptr.id) ptr = null; }
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  var KEYS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3 };
  document.addEventListener('keydown', function (e) {
    if (!(e.key in KEYS) || overlayOpen()) return;
    e.preventDefault(); requestDir(KEYS[e.key]);
  });

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (running && !document.hidden) tStart = Date.now() - elapsed * 1000; if (ac && document.hidden) { try { ac.suspend(); } catch (e) {} } });
  if (window.MutationObserver) new MutationObserver(function () { layout(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !save.musicOff; }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('mazy');
    } catch (e) {}
  }

  if (BOT) window.__mz = {
    state: function () { return { level: level, w: maze.w, h: maze.h, pos: run.pos, start: maze.start, exit: maze.exit, coins: maze.coins.slice(), got: run.coins.slice(), steps: run.steps, elapsed: elapsed, running: running, ended: ended, anim: !!anim, unlocked: save.unlocked, stars: JSON.parse(JSON.stringify(save.stars)), muted: save.muted, musicOff: save.musicOff, t3: maze.t3, t2: maze.t2 }; },
    maze: function () { return { w: maze.w, h: maze.h, walls: Array.prototype.slice.call(maze.walls), start: maze.start, exit: maze.exit, coins: maze.coins.slice() }; },
    cellPos: function (c) { var p = cellXY(c); return { x: geo.ox + (p.x + 0.5) * geo.cs, y: geo.oy + (p.y + 0.5) * geo.cs, cs: geo.cs }; },
    load: function (n) { startLevel(n); },
    dir: function (a, b) { return MZ.dirBetween(maze, a, b); },
    save: function () { return JSON.parse(JSON.stringify(save)); }
  };

  loadLevel(save.level); resize(); showMenu(); requestAnimationFrame(frame);
})();
