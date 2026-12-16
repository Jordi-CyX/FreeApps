/* Army Grow – CyX Arcade. Vanilla JS + Canvas 2D, pseudo-3D. No libraries, no network. */
(function () {
  'use strict';
  var LV = window.ArmyLevels, TOTAL = LV.TOTAL;
  var KEY = 'freeapps.armygrow.v1';
  var PD = 1.6;            // camera depth of the crowd
  var SEG = 2;             // road segment length
  var DFAR = 46;
  var ULEN = 0.2;          // unit height in world units
  var CAP = 150, ECAP = 40;

  /* ---------- save ---------- */
  /* v2: voortgang per stand (makkelijk/normaal/moeilijk). Oude opslag (v1) wordt naar "normaal" gemigreerd.
     De velden unlocked/stars bovenaan blijven staan (beste van alle standen) voor de CyX Arcade-hub. */
  var MODES = LV.MODES, MODE_KEYS = ['easy', 'normal', 'hard'];
  var save = { coins: 0, muted: false, mode: 'normal', modes: {} };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var o = JSON.parse(raw);
      save.coins = isFinite(o.coins) && o.coins > 0 ? Math.floor(o.coins) : 0; save.muted = !!o.muted; save.musicOff = !!o.musicOff;
      if (MODE_KEYS.indexOf(o.mode) >= 0) save.mode = o.mode;
      if (o.modes && typeof o.modes === 'object') { MODE_KEYS.forEach(function (m) { if (o.modes[m] && typeof o.modes[m] === 'object') save.modes[m] = o.modes[m]; }); }
      else {
        var un = o.unlocked || 1, st0 = o.stars || {};
        if (un >= 12 && st0[12]) un = 13;           // level 12 was the old last level
        save.modes.normal = { unlocked: un, stars: st0, level: Math.min(o.level || 1, un) };
      }
    }
  } catch (e) {}
  MODE_KEYS.forEach(function (m) {
    var s = save.modes[m] || (save.modes[m] = {});
    s.unlocked = Math.max(1, Math.min(TOTAL, Math.floor(+s.unlocked) || 1)); s.stars = s.stars && typeof s.stars === 'object' ? s.stars : {};
    s.level = Math.min(Math.max(1, Math.floor(+s.level) || 1), s.unlocked);
  });
  function ms() { return save.modes[save.mode]; }
  function persist() {
    var u = 1, st = {};
    MODE_KEYS.forEach(function (m) { var s = save.modes[m]; u = Math.max(u, s.unlocked); for (var l in s.stars) st[l] = Math.max(st[l] || 0, s.stars[l]); });
    try { localStorage.setItem(KEY, JSON.stringify({ v: 2, coins: save.coins, muted: save.muted, musicOff: !!save.musicOff, mode: save.mode, modes: save.modes, unlocked: u, stars: st })); } catch (e) {}
  }

  /* ---------- DOM ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('c'), ctx = cv.getContext('2d');
  var elMenu = $('menu'), elRes = $('result'), elLvl = $('lvl'), elCoins = $('coins'), elMute = $('mute'), elProg = $('prog').firstElementChild;
  var elGrid = $('levels'), elModes = $('modes'), elModeInfo = $('modeInfo'), elLvlCount = $('lvlCount'), elStart = $('start'), elHint = $('hint');

  /* ---------- sizing ---------- */
  var W = 390, H = 844, DPR = 1, CX = 195, horizon = 250, K = 1, K2 = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    var vv = window.visualViewport;
    W = Math.max(200, Math.round(vv ? vv.width : window.innerWidth));
    H = Math.max(300, Math.round(vv ? vv.height : window.innerHeight));
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    CX = W / 2;
    var bs = Math.min(W, H * 0.6);
    horizon = H * 0.3;
    K2 = bs * 0.42 * PD;
    K = (H * 0.78 - horizon) * PD;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize();

  /* ---------- themes ---------- */
  var THEMES = [
    { skyT: '#4aa8ff', skyB: '#bfe8ff', grassA: '#58c254', grassB: '#4db04a', roadA: '#5b6475', roadB: '#535c6c', hill: '#7ed57c', sun: '#fff3a0', deco: 'tree', boss: '#8e44ad' },
    { skyT: '#ff7e5f', skyB: '#ffd9a0', grassA: '#d8a14a', grassB: '#cc9440', roadA: '#6a5a66', roadB: '#615160', hill: '#e0a96b', sun: '#fff0c0', deco: 'cactus', boss: '#c0392b' },
    { skyT: '#1b2a6b', skyB: '#6f7fe0', grassA: '#2f6f6a', grassB: '#2a6560', roadA: '#454a6e', roadB: '#3e4366', hill: '#3b5f9c', sun: '#e8eaff', deco: 'tree', boss: '#16a085' },
    { skyT: '#7fb8ff', skyB: '#eaf6ff', grassA: '#f2f8ff', grassB: '#e1eef9', roadA: '#7b8aa0', roadB: '#718096', hill: '#cfe3f5', sun: '#ffffff', deco: 'pine', boss: '#2e86c1' },
    { skyT: '#a259e6', skyB: '#ffb3e0', grassA: '#5fc7a0', grassB: '#55b894', roadA: '#6a5a9a', roadB: '#615290', hill: '#9be0c0', sun: '#fff7b0', deco: 'tree', boss: '#d35400' },
    { skyT: '#3b0f1f', skyB: '#ff8a4a', grassA: '#4a2a2a', grassB: '#42241f', roadA: '#2e2a36', roadB: '#28242f', hill: '#7a2f2a', sun: '#ffd27a', deco: 'cactus', boss: '#27ae60' },
    { skyT: '#2ec5ff', skyB: '#d9fbff', grassA: '#f3d99a', grassB: '#ebce88', roadA: '#6f8fa8', roadB: '#65869f', hill: '#8fe0d0', sun: '#fff6a8', deco: 'pine', boss: '#e84393' }
  ];

  /* ---------- audio ---------- */
  var ac = null;
  function ensureAudio() {
    try {
      if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
      if (ac && ac.state === 'suspended') ac.resume();
    } catch (e) {}
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  var noiseBuf = null;
  function noise(dur, vol, delay, hp) {
    if (save.muted || !ac) return;
    try {
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
        var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = ac.currentTime + (delay || 0), s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = hp || 1200;
      g.gain.setValueAtTime(vol || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + dur);
    } catch (e) {}
  }
  var SFX = {
    good: function () { tone(520, 0.1, 'triangle', 0.18); tone(780, 0.14, 'triangle', 0.18, 0, 0.07); tone(1040, 0.18, 'triangle', 0.16, 0, 0.14); },
    bad: function () { tone(300, 0.28, 'sawtooth', 0.13, 0.45); },
    coin: function () { tone(1250, 0.07, 'square', 0.07); tone(1670, 0.12, 'square', 0.07, 0, 0.06); },
    hit: function () { noise(0.25, 0.3, 0, 900); tone(150, 0.2, 'square', 0.12, 0.5); },
    boss: function () { tone(90, 0.5, 'sawtooth', 0.14, 0.7); },
    clash: function () { noise(0.08, 0.14, 0, 2500); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.18, 0, i * 0.11); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'sawtooth', 0.12, 0, i * 0.16); }); },
    tap: function () { tone(660, 0.06, 'sine', 0.1); }
  };

  /* ---------- game state ---------- */
  var level = ms().level;
  var data = null;           // current level data
  var state = 'menu';        // menu | play | fight | win | lose
  var cz = 0, cxw = 0, targetX = 0, N = 10, dispN = 10, pop = 0;
  var rows = [], coinsArr = [], runCoins = 0, tState = 0, tFight = 0, B0 = 0, bossDisp = 0, N0 = 0, fightMax = 0;
  var shake = 0, flash = 0, endTimer = 0, perfectN = 0, hintT = 0, bossFade = 0;
  var particles = [], floats = [];
  var keyDir = 0, botMode = /[?&]bot=1/.test(location.search);
  var time = 0;

  function setLevel(n) { level = Math.max(1, Math.min(TOTAL, n)); ms().level = level; persist(); }
  function setMode(m) { save.mode = m; persist(); level = ms().level; }

  function loadLevel(n) {
    setLevel(n);
    data = LV.gen(level, save.mode);
    rows = data.rows.map(function (r) { return { z: r.z, kind: r.kind, move: r.move, done: false, cells: r.cells.map(function (c) { return Object.assign({ dead: false }, c); }) }; });
    coinsArr = data.coins.map(function (c) { return { z: c.z, x: c.x, got: false }; });
    cz = 0; cxw = 0; targetX = 0; N = data.start; dispN = N; runCoins = 0; tState = 0; tFight = 0; bossFade = 0;
    particles.length = 0; floats.length = 0; shake = 0; flash = 0;
    B0 = data.bossHP; bossDisp = B0; hintT = level === 1 ? 4 : 0;
    updateHud(); elProg.style.width = '0%';
  }

  function updateHud() {
    elLvl.textContent = 'Level ' + level + ' · ' + MODES[save.mode].name;
    elCoins.textContent = '🪙 ' + (save.coins + runCoins);
    elMute.textContent = save.muted ? '🔇' : '🔊';
    elMute.setAttribute('aria-pressed', save.muted ? 'true' : 'false');
  }

  /* ---------- screens ---------- */
  var MODE_INFO = { easy: 'Rustig tempo (0,8×), ruime marge tegen de baas', normal: 'Normaal tempo (1×)', hard: 'Snel! (1,4×) en een sterkere baas' };
  function buildModes() {
    elModes.innerHTML = '';
    MODE_KEYS.forEach(function (m) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = MODES[m].name; b.dataset.mode = m;
      b.className = 'm-' + m + (m === save.mode ? ' on' : ''); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', m === save.mode ? 'true' : 'false');
      b.addEventListener('click', function () { if (m === save.mode) return; ensureAudio(); SFX.tap(); setMode(m); loadLevel(level); buildModes(); buildGrid(true); });
      elModes.appendChild(b);
    });
    elModeInfo.textContent = MODE_INFO[save.mode];
  }
  function buildGrid(scroll) {
    var m = ms(), done = 0;
    elGrid.innerHTML = '';
    for (var i = 1; i <= TOTAL; i++) {
      var b = document.createElement('button'), s = m.stars[i] || 0, locked = i > m.unlocked;
      if (s) done++;
      b.type = 'button'; b.className = 'lv' + (i === level ? ' on' : '') + (locked ? ' lock' : '') + (s ? ' done' : '');
      b.dataset.level = i; b.disabled = locked; b.setAttribute('role', 'option'); b.setAttribute('aria-label', 'Level ' + i + (locked ? ' vergrendeld' : ''));
      b.innerHTML = '<b>' + (locked ? '🔒' : i) + '</b><i>' + (locked ? '' : (s ? '★'.repeat(s) : '·')) + '</i>';
      elGrid.appendChild(b);
    }
    elLvlCount.textContent = done + '/' + TOTAL + ' gehaald';
    if (scroll) { var on = elGrid.querySelector('.on'); if (on) elGrid.scrollTop = Math.max(0, on.offsetTop - elGrid.offsetTop - 40); }
  }
  elGrid.addEventListener('click', function (e) {
    var b = e.target.closest('button.lv'); if (!b || b.disabled) return;
    ensureAudio(); SFX.tap(); setLevel(parseInt(b.dataset.level, 10)); loadLevel(level);
    var on = elGrid.querySelector('.on'); if (on) on.classList.remove('on'); b.classList.add('on');
    elHint.textContent = hintText();
  });
  function hintText() { return level === 1 && save.mode !== 'hard' ? 'Sleep naar links of rechts om te sturen. Kies de beste poortjes!' : 'Kies de beste poortjes en versla de baas.'; }
  function showMenu() {
    state = 'menu'; level = ms().level; loadLevel(level); buildModes(); buildGrid(true);
    elRes.classList.add('hidden'); elMenu.classList.remove('hidden');
    elHint.textContent = hintText();
  }
  function startGame() {
    ensureAudio(); SFX.tap();
    loadLevel(level);
    elMenu.classList.add('hidden'); elRes.classList.add('hidden');
    state = 'play';
  }
  elStart.addEventListener('click', startGame);
  elMute.addEventListener('click', function () { ensureAudio(); save.muted = !save.muted; persist(); updateHud(); if (!save.muted) SFX.tap(); });
  $('btnNext').addEventListener('click', function () { ensureAudio(); SFX.tap(); if (level >= TOTAL) { setLevel(1); showMenu(); } else { setLevel(level + 1); restartLevel(); } });
  $('btnAgain').addEventListener('click', function () { ensureAudio(); SFX.tap(); restartLevel(); });
  $('btnMenu').addEventListener('click', function () { ensureAudio(); SFX.tap(); showMenu(); });
  function restartLevel() {
    loadLevel(level); elRes.classList.add('hidden'); elMenu.classList.add('hidden'); state = 'play';
  }

  function fmt(n) { n = Math.round(n); return n >= 10000 ? Math.round(n / 1000) + 'K' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'K' : String(n); }

  function showResult(won) {
    var t = $('resTitle'), sub = $('resSub'), st = $('resStars'), nb = $('btnNext');
    var stars = 0;
    if (won) {
      var ratio = perfectN > 0 ? N0 / perfectN : 0;
      stars = ratio >= 0.95 ? 3 : ratio >= 0.6 ? 2 : 1;
      save.coins += runCoins; runCoins = 0;
      var m = ms();
      m.stars[level] = Math.max(m.stars[level] || 0, stars);
      m.unlocked = Math.max(m.unlocked, Math.min(TOTAL, level + 1));
      persist(); updateHud();
      var left = Math.max(0, Math.round(N));
      t.textContent = level >= TOTAL ? 'Alle levels gehaald!' : 'Level gehaald!';
      sub.textContent = left + ' soldaten over' + (stars === 3 ? ' – perfect!' : '') + ' · ' + MODES[save.mode].name;
      nb.textContent = level >= TOTAL ? 'Opnieuw beginnen' : 'Volgende level';
      nb.classList.remove('hidden');
    } else {
      t.textContent = 'Game over';
      sub.textContent = 'Je leger is verslagen. Probeer het nog eens! · ' + MODES[save.mode].name;
      nb.classList.add('hidden');
    }
    st.innerHTML = '';
    for (var i = 1; i <= 3; i++) { var s = document.createElement('span'); s.textContent = '★'; s.className = 'star' + (won && i <= stars ? ' on' : ''); s.style.animationDelay = (0.25 + i * 0.2) + 's'; st.appendChild(s); }
    st.style.display = won ? '' : 'none';
    $('resCoins').textContent = '🪙 ' + save.coins + ' munten';
    elRes.classList.remove('hidden');
  }

  /* ---------- input ---------- */
  var drag = null;
  function pxPerUnit() { return K2 / PD; }
  cv.addEventListener('pointerdown', function (e) {
    ensureAudio();
    drag = { id: e.pointerId, x: e.clientX, tx: targetX };
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    targetX = clampX(drag.tx + (e.clientX - drag.x) / pxPerUnit() * 1.2);
    e.preventDefault();
  });
  function endDrag(e) { if (drag && drag.id === e.pointerId) drag = null; }
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  ['touchstart', 'touchmove'].forEach(function (n) { document.addEventListener(n, function (e) { if (e.target === cv) e.preventDefault(); }, { passive: false }); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keyDir = -1; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keyDir = 1; e.preventDefault(); }
    else if ((k === 'Enter' || k === ' ') && state === 'menu' && !/^(BUTTON|SELECT|A)$/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); startGame(); }
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key;
    if ((k === 'ArrowLeft' || k === 'a' || k === 'A') && keyDir < 0) keyDir = 0;
    if ((k === 'ArrowRight' || k === 'd' || k === 'D') && keyDir > 0) keyDir = 0;
  });
  function clampX(x) { return Math.max(-0.82, Math.min(0.82, x)); }

  /* ---------- effects ---------- */
  function toScreen(wx, wz, cam) { var d = wz - cam + PD; return { x: CX + wx * K2 / d, y: horizon + K / d, s: K2 / d }; }
  function burst(x, y, n, cols, spd, size, up) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, v = (0.3 + Math.random()) * spd;
      particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up || 0), life: 0.6 + Math.random() * 0.5, max: 1.1, col: cols[(Math.random() * cols.length) | 0], r: size * (0.5 + Math.random()) });
    }
    if (particles.length > 300) particles.splice(0, particles.length - 300);
  }
  function floatText(x, y, text, col) { floats.push({ x: x, y: y, text: text, col: col, life: 1.1 }); }
  function crowdPos() { return toScreen(cxw, cz, camZ()); }
  function camZ() { return state === 'fight' || state === 'win' || state === 'lose' && data && cz > data.zEnd ? data.zEnd + (cz - data.zEnd) * 0.4 : cz; }

  /* ---------- logic ---------- */
  function setN(v, popIt) { N = Math.max(0, Math.round(v)); if (popIt) pop = 1; }
  function crowdR() { return unitSpacing(Math.min(N, CAP)) * Math.sqrt(Math.min(N, CAP)); }

  /* position of a moving divider / barrier. Depends only on how far the crowd has run, so it is deterministic. */
  function swing(r) { return r.move ? r.move.amp * Math.sin(r.move.ph + cz * r.move.freq) : 0; }
  function resolveRow(r) {
    r.done = true;
    var p = crowdPos();
    if (r.kind === 'barrier') {
      if (Math.abs(cxw - swing(r)) < 0.5) {
        var loss = N > 1 ? Math.min(N - 1, Math.max(2, Math.ceil(N * 0.3))) : 0;
        SFX.hit(); shake = 0.4; flash = 0.15; burst(p.x, p.y - 30, 22, ['#ffd23f', '#222', '#ff6b6b'], 200, 4, 40);
        floatText(p.x, p.y - 80, loss ? '-' + loss : 'Au!', '#ffd23f'); setN(N - loss, true);
      }
      return;
    }
    var cell = r.cells[cxw < swing(r) ? 0 : 1];
    if (cell.t === 'gate') {
      var nn = LV.applyGate(N, cell), good = nn > N || (nn === N);
      var label = (cell.op === '/' ? '÷' : cell.op === 'x' ? '×' : cell.op) + cell.v;
      if (nn > N) { SFX.good(); burst(p.x, p.y - 40, 18, ['#7fe3ff', '#ffffff', '#4aa8ff'], 160, 3, 60); floatText(p.x, p.y - 80, label, '#7fe3ff'); }
      else { SFX.bad(); burst(p.x, p.y - 30, 14, ['#ff6b6b', '#ffb3b3'], 140, 3, 20); floatText(p.x, p.y - 80, label, '#ff6b6b'); shake = 0.25; }
      setN(nn, true);
      if (N <= 0) lose();
    } else if (cell.t === 'enemy') {
      SFX.hit(); shake = 0.4; flash = 0.25;
      burst(p.x, p.y - 30, 26, ['#ff5252', '#ffd166', '#ffffff'], 220, 4, 40);
      floatText(p.x, p.y - 80, '-' + cell.n, '#ff6b6b');
      cell.dead = true; setN(N - cell.n, true);
      if (N <= 0) lose();
    }
  }

  function lose() {
    if (state === 'lose') return;
    state = 'lose'; endTimer = 1.1; SFX.lose(); shake = 0.3;
  }

  function update(dt) {
    time += dt;
    if (pop > 0) pop = Math.max(0, pop - dt * 3.5);
    if (shake > 0) shake = Math.max(0, shake - dt);
    if (flash > 0) flash = Math.max(0, flash - dt);
    if (hintT > 0) hintT -= dt;
    // count animation
    var diff = N - dispN;
    if (Math.abs(diff) < 0.6) dispN = N; else dispN += diff * Math.min(1, dt * 9);

    // particles
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i]; p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (i = floats.length - 1; i >= 0; i--) { var f = floats[i]; f.life -= dt; f.y -= 55 * dt; if (f.life <= 0) floats.splice(i, 1); }

    if (state === 'play') {
      tState += dt;
      if (keyDir) targetX = clampX(targetX + keyDir * dt * 1.7);
      if (botMode) botSteer();
      cxw += (targetX - cxw) * Math.min(1, dt * 12);
      var sp = data.speed * Math.min(1, tState / 0.6);
      cz += sp * dt;
      for (i = 0; i < rows.length; i++) { var r = rows[i]; if (!r.done && cz >= r.z) { resolveRow(r); if (state !== 'play') break; } }
      if (state === 'play') {
        for (i = 0; i < coinsArr.length; i++) {
          var c = coinsArr[i];
          if (!c.got && cz >= c.z - 0.2 && cz <= c.z + 0.6 && Math.abs(c.x - cxw) < 0.2 + Math.min(0.4, crowdR() * 0.8)) {
            c.got = true; runCoins++; SFX.coin(); elCoins.textContent = '🪙 ' + (save.coins + runCoins);
            var cp = toScreen(c.x, c.z, cz); burst(cp.x, cp.y - 15, 5, ['#ffd23f', '#fff6b0'], 90, 2.5, 50);
          }
        }
        elProg.style.width = Math.min(100, cz / data.zEnd * 100) + '%';
        if (cz >= data.zEnd) {
          state = 'fight'; tFight = 0; N0 = N; fightMax = Math.min(N0, B0); cz = data.zEnd; SFX.boss();
          perfectN = data.best;
        }
      }
    } else if (state === 'fight') {
      tFight += dt;
      cxw += (0 - cxw) * Math.min(1, dt * 4); targetX = 0;
      var DUR = 3.0, pr = Math.min(1, tFight / DUR), e = pr * pr * (3 - 2 * pr);
      cz = data.zEnd + Math.min(1, tFight / 1.2) * 4.2;
      var lost = fightMax * e;
      N = Math.max(0, Math.round(N0 - lost)); dispN = N;
      bossDisp = Math.max(0, Math.round(B0 - lost));
      if (Math.random() < dt * 14) {
        var bp = toScreen(0, data.zEnd + 6.2, camZ()); SFX.clash();
        burst(bp.x + (Math.random() - 0.5) * 80, bp.y - bp.s * 1.2, 5, ['#ffffff', '#ffd166', '#ff7b7b', '#7fe3ff'], 180, 3, 60);
        shake = Math.max(shake, 0.08);
      }
      if (tFight >= DUR) {
        if (N0 > B0) {
          N = N0 - B0; dispN = N; bossDisp = 0; state = 'win'; endTimer = 1.6; SFX.win();
          var wp = toScreen(0, data.zEnd + 6.2, camZ());
          burst(wp.x, wp.y - wp.s * 2, 80, ['#ffd23f', '#ff6b6b', '#7fe3ff', '#8aff8a', '#ffffff'], 330, 4, 150);
          shake = 0.5; flash = 0.3;
        } else { N = 0; dispN = 0; bossDisp = Math.max(1, B0 - N0); lose(); }
      }
    } else if (state === 'win') {
      bossFade = Math.min(1, bossFade + dt * 1.5);
      cxw += (0 - cxw) * Math.min(1, dt * 4);
      endTimer -= dt;
      if (Math.random() < dt * 20) { burst(Math.random() * W, H * 0.2, 6, ['#ffd23f', '#ff6b6b', '#7fe3ff', '#8aff8a'], 90, 3.5, -40); }
      if (endTimer <= 0 && elRes.classList.contains('hidden')) { N0 = N + B0; showResult(true); }
    } else if (state === 'lose') {
      endTimer -= dt;
      if (endTimer <= 0 && elRes.classList.contains('hidden')) showResult(false);
    }
  }

  function botSteer() {
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i]; if (r.done) continue;
      if (r.kind === 'barrier') { var bc = r.move.amp * Math.sin(r.move.ph + r.z * r.move.freq); targetX = bc >= 0 ? -0.75 : 0.75; return; }
      var a = LV.cellResult(N, r.cells[0]), b = LV.cellResult(N, r.cells[1]);
      targetX = a >= b ? -0.75 : 0.75; return;
    }
    targetX = 0;
  }

  /* ---------- drawing helpers ---------- */
  function poly(a, b, c, d, e, f, g, h) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.lineTo(g, h); ctx.closePath(); ctx.fill(); }
  function rrect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function pill(x, y, text, fill, size, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.font = '900 ' + size + 'px -apple-system, system-ui, "Segoe UI", Roboto, sans-serif';
    var w = ctx.measureText(text).width + size * 0.9, h = size * 1.35;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rrect(-w / 2 + 1, -h + 3, w, h, h / 2); ctx.fill();
    ctx.fillStyle = fill; rrect(-w / 2, -h, w, h, h / 2); ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.1); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, -h / 2 + size * 0.05);
    ctx.restore();
  }

  /* Units: golden-angle sunflower layout */
  var UNITS = [];
  for (var ui = 0; ui < CAP + 1; ui++) { var ua = ui * 2.39996; UNITS.push({ sr: Math.sqrt(ui + 0.5), c: Math.cos(ua), s: Math.sin(ua), ph: (ui * 1.7) % 6.283 }); }
  function unitSpacing(n) { return n <= 40 ? 0.062 : 0.062 * Math.pow(40 / n, 0.36); }

  var PAL_ME = { body: '#2f8bff', head: '#ffd7b0', legs: '#1b4fb0', hat: '#ffd23f' };
  var PAL_EN = { body: '#e74c3c', head: '#f2c6a0', legs: '#8c1d18', hat: '#ffffff' };

  /* draws a group of little men. returns {x, topY} for the label */
  function drawGroup(wx, wz, n, cam, pal, leader, spread) {
    if (n <= 0) return null;
    var sp = unitSpacing(n) * (spread || 1), bands = [[], [], [], []], sn = Math.sqrt(n + 0.5), i, u;
    var farD = 1e9;
    for (i = 0; i < n; i++) {
      u = UNITS[i];
      var d = (wz + u.s * u.sr * sp * 1.25) - cam + PD;
      if (d < 0.25) continue;
      if (d < farD || true) { }
      var b = Math.min(3, Math.max(0, Math.floor((u.s * u.sr / sn + 1) * 2)));
      bands[3 - b].push(i);   // far first (larger oz = farther)
    }
    var topY = 1e9, topX = CX, lastD = 0;
    for (var bi = 0; bi < 4; bi++) {
      var arr = bands[bi]; if (!arr.length) continue;
      var pb = new Path2D(), ph = new Path2D(), pl = new Path2D();
      for (var j = 0; j < arr.length; j++) {
        i = arr[j]; u = UNITS[i];
        var ux = wx + u.c * u.sr * sp, uz = wz + u.s * u.sr * sp * 1.25;
        var dd = uz - cam + PD, s = K2 / dd, x = CX + ux * s, y = horizon + K / dd, hh = ULEN * s;
        var bob = Math.abs(Math.sin(time * 11 + u.ph)) * hh * 0.07, leg = Math.sin(time * 11 + u.ph) * hh * 0.07;
        y -= bob;
        pl.rect(x - hh * 0.2, y - hh * 0.3 + leg, hh * 0.15, hh * 0.3);
        pl.rect(x + hh * 0.05, y - hh * 0.3 - leg, hh * 0.15, hh * 0.3);
        pb.rect(x - hh * 0.22, y - hh * 0.64, hh * 0.44, hh * 0.38);
        ph.moveTo(x + hh * 0.18, y - hh * 0.8); ph.arc(x, y - hh * 0.8, hh * 0.18, 0, 6.2832);
        var ty = y - hh * 1.0; if (ty < topY) { topY = ty; topX = x; }
      }
      ctx.fillStyle = pal.legs; ctx.fill(pl);
      ctx.fillStyle = pal.body; ctx.fill(pb);
      ctx.fillStyle = pal.head; ctx.fill(ph);
    }
    if (leader) {
      var d0 = wz - cam + PD, s0 = K2 / d0, x0 = CX + wx * s0, y0 = horizon + K / d0, h0 = ULEN * s0 * 1.3;
      var bb = Math.abs(Math.sin(time * 11)) * h0 * 0.07; y0 -= bb;
      ctx.fillStyle = pal.legs; ctx.fillRect(x0 - h0 * 0.2, y0 - h0 * 0.3, h0 * 0.15, h0 * 0.3); ctx.fillRect(x0 + h0 * 0.05, y0 - h0 * 0.3, h0 * 0.15, h0 * 0.3);
      ctx.fillStyle = pal.body; rrect(x0 - h0 * 0.24, y0 - h0 * 0.68, h0 * 0.48, h0 * 0.42, h0 * 0.08); ctx.fill();
      ctx.fillStyle = pal.head; ctx.beginPath(); ctx.arc(x0, y0 - h0 * 0.82, h0 * 0.2, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#222'; ctx.fillRect(x0 - h0 * 0.08, y0 - h0 * 0.85, h0 * 0.04, h0 * 0.05); ctx.fillRect(x0 + h0 * 0.04, y0 - h0 * 0.85, h0 * 0.04, h0 * 0.05);
      ctx.fillStyle = pal.hat; ctx.beginPath();
      ctx.moveTo(x0 - h0 * 0.18, y0 - h0 * 0.97); ctx.lineTo(x0 - h0 * 0.18, y0 - h0 * 1.12); ctx.lineTo(x0 - h0 * 0.08, y0 - h0 * 1.03);
      ctx.lineTo(x0, y0 - h0 * 1.15); ctx.lineTo(x0 + h0 * 0.08, y0 - h0 * 1.03); ctx.lineTo(x0 + h0 * 0.18, y0 - h0 * 1.12); ctx.lineTo(x0 + h0 * 0.18, y0 - h0 * 0.97); ctx.closePath(); ctx.fill();
      if (y0 - h0 * 1.15 < topY) { topY = y0 - h0 * 1.15; topX = x0; }
    }
    return { x: topX, y: topY };
  }

  function drawGate(cell, x0, x1, z, cam, t) {
    var d = z - cam + PD; if (d < PD - 0.2) return;
    var s = K2 / d, y = horizon + K / d, xl = CX + x0 * s, xr = CX + x1 * s, hg = 0.95 * s, post = Math.max(2, 0.05 * s);
    var isGood = cell.op === '+' || cell.op === 'x';
    var base = isGood ? '40,140,255' : '255,70,80';
    var fog = Math.max(0.35, 1 - Math.max(0, d - 22) / 24);
    ctx.globalAlpha = fog;
    var g = ctx.createLinearGradient(0, y - hg, 0, y);
    g.addColorStop(0, 'rgba(' + base + ',0.30)'); g.addColorStop(1, 'rgba(' + base + ',0.75)');
    ctx.fillStyle = g; ctx.fillRect(xl, y - hg, xr - xl, hg);
    ctx.fillStyle = isGood ? '#bfe6ff' : '#ffc2c2';
    ctx.fillRect(xl, y - hg, xr - xl, post * 1.3);
    ctx.fillStyle = isGood ? '#1a6fd1' : '#c8283a';
    ctx.fillRect(xl - post / 2, y - hg, post, hg); ctx.fillRect(xr - post / 2, y - hg, post, hg);
    var txt = (cell.op === '/' ? '÷' : cell.op === 'x' ? '×' : cell.op) + cell.v;
    var fs = Math.min((xr - xl) * 0.5, hg * 0.62);
    ctx.font = '900 ' + fs + 'px -apple-system, system-ui, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, fs * 0.12); ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.strokeText(txt, (xl + xr) / 2, y - hg * 0.5);
    ctx.fillStyle = '#fff'; ctx.fillText(txt, (xl + xr) / 2, y - hg * 0.5);
    ctx.globalAlpha = 1;
  }

  function drawBarrier(r, cam) {
    var d = r.z - cam + PD; if (d < PD - 0.2) return;
    var s = K2 / d, y = horizon + K / d, c = swing(r), xl = CX + (c - 0.42) * s, xr = CX + (c + 0.42) * s, h = 0.5 * s;
    ctx.globalAlpha = Math.max(0.35, 1 - Math.max(0, d - 22) / 24);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(xl, y - 0.03 * s, xr - xl, 0.07 * s);
    ctx.fillStyle = '#2b2f3a'; ctx.fillRect(xl, y - h, xr - xl, h);
    ctx.save(); ctx.beginPath(); ctx.rect(xl, y - h, xr - xl, h); ctx.clip();
    ctx.fillStyle = '#ffd23f'; var sw = 0.22 * s;
    for (var x = xl - h; x < xr + h; x += sw * 2) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sw, y); ctx.lineTo(x + sw + h * 0.6, y - h); ctx.lineTo(x + h * 0.6, y - h); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#c8283a'; ctx.fillRect(xl - 0.05 * s, y - h - 0.12 * s, 0.1 * s, h + 0.12 * s); ctx.fillRect(xr - 0.05 * s, y - h - 0.12 * s, 0.1 * s, h + 0.12 * s);
    ctx.globalAlpha = 1;
  }

  function drawCoin(c, cam, t) {
    var d = c.z - cam + PD; if (d < 0.5) return;
    var s = K2 / d, x = CX + c.x * s, y = horizon + K / d - 0.16 * s, r = 0.07 * s, w = Math.max(0.2, Math.abs(Math.cos(t * 4 + c.z))) * r;
    ctx.fillStyle = '#e0a800'; ctx.beginPath(); ctx.ellipse(x, y, w + r * 0.12, r * 1.08, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(x, y, w, r, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(x - w * 0.2, y - r * 0.3, w * 0.35, r * 0.3, 0, 0, 6.2832); ctx.fill();
  }

  function drawDecor(kind, x, z, cam) {
    var d = z - cam + PD; if (d < 0.6) return;
    var s = K2 / d, px = CX + x * s, y = horizon + K / d;
    var fog = Math.max(0.25, 1 - Math.max(0, d - 26) / 20); ctx.globalAlpha = fog;
    if (kind === 'cactus') {
      ctx.fillStyle = '#3f9a4a'; rrect(px - 0.12 * s, y - 1.1 * s, 0.24 * s, 1.1 * s, 0.1 * s); ctx.fill();
      rrect(px - 0.36 * s, y - 0.8 * s, 0.14 * s, 0.4 * s, 0.07 * s); ctx.fill(); rrect(px + 0.22 * s, y - 0.9 * s, 0.14 * s, 0.4 * s, 0.07 * s); ctx.fill();
    } else if (kind === 'pine') {
      ctx.fillStyle = '#5b3a29'; ctx.fillRect(px - 0.05 * s, y - 0.3 * s, 0.1 * s, 0.3 * s);
      ctx.fillStyle = '#1f6b57';
      for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px - (0.5 - i * 0.12) * s, y - (0.25 + i * 0.4) * s); ctx.lineTo(px + (0.5 - i * 0.12) * s, y - (0.25 + i * 0.4) * s); ctx.lineTo(px, y - (0.95 + i * 0.4) * s); ctx.fill(); }
    } else {
      ctx.fillStyle = '#6b4226'; ctx.fillRect(px - 0.07 * s, y - 0.7 * s, 0.14 * s, 0.7 * s);
      ctx.fillStyle = '#2f9e44'; ctx.beginPath(); ctx.arc(px, y - 0.95 * s, 0.42 * s, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#3cc058'; ctx.beginPath(); ctx.arc(px - 0.12 * s, y - 1.08 * s, 0.26 * s, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBoss(z, cam, th) {
    var d = z - cam + PD; if (d < 0.8) return;
    var s = K2 / d, x = CX, y = horizon + K / d, hp = Math.max(0, bossDisp);
    var fade = state === 'win' ? 1 - bossFade : 1; if (fade <= 0.01) return;
    var scl = state === 'win' ? 1 - bossFade * 0.4 : 1;
    var wob = state === 'fight' ? Math.sin(time * 30) * 0.03 * s : 0;
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(x + wob, y); ctx.scale(scl, scl);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 0, 1.5 * s, 0.35 * s, 0, 0, 6.2832); ctx.fill();
    var col = th.boss, dark = 'rgba(0,0,0,0.22)', bt = data.bossType;
    if (bt === 'slime') {
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -1.5 * s * (1 + Math.sin(time * 4) * 0.03), 1.8 * s, 1.5 * s, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(-0.7 * s, -2.4 * s, 0.5 * s, 0.3 * s, -0.5, 0, 6.2832); ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(0, -0.5 * s, 1.7 * s, 0.45 * s, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-0.55 * s, -1.9 * s, 0.34 * s, 0, 6.2832); ctx.arc(0.55 * s, -1.9 * s, 0.34 * s, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-0.5 * s, -1.85 * s, 0.15 * s, 0, 6.2832); ctx.arc(0.5 * s, -1.85 * s, 0.15 * s, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(2, 0.09 * s); ctx.beginPath(); ctx.moveTo(-0.95 * s, -2.4 * s); ctx.lineTo(-0.25 * s, -2.15 * s); ctx.moveTo(0.95 * s, -2.4 * s); ctx.lineTo(0.25 * s, -2.15 * s); ctx.stroke();
      ctx.fillStyle = '#2b0f14'; rrect(-0.6 * s, -1.25 * s, 1.2 * s, 0.4 * s, 0.2 * s); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-0.5 * s, -2.95 * s); ctx.lineTo(-0.5 * s, -3.4 * s); ctx.lineTo(-0.25 * s, -3.1 * s); ctx.lineTo(0, -3.5 * s); ctx.lineTo(0.25 * s, -3.1 * s); ctx.lineTo(0.5 * s, -3.4 * s); ctx.lineTo(0.5 * s, -2.95 * s); ctx.fill();
    } else if (bt === 'brute' || bt === 'cyclops') {
      var cy = bt === 'cyclops';
      ctx.fillStyle = '#2b2b3a'; ctx.fillRect(-0.75 * s, -0.9 * s, 0.6 * s, 0.9 * s); ctx.fillRect(0.15 * s, -0.9 * s, 0.6 * s, 0.9 * s);
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -2.0 * s, 1.2 * s, 1.25 * s, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(0, -1.7 * s, 0.8 * s, 0.8 * s, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(-1.45 * s, -2.2 * s + Math.sin(time * 6) * 0.08 * s, 0.5 * s, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(1.45 * s, -2.2 * s - Math.sin(time * 6) * 0.08 * s, 0.5 * s, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -3.5 * s, 0.7 * s, 0, 6.2832); ctx.fill();
      if (!cy) { ctx.fillStyle = '#f4f1e6'; ctx.beginPath(); ctx.moveTo(-0.6 * s, -3.9 * s); ctx.lineTo(-0.95 * s, -4.6 * s); ctx.lineTo(-0.25 * s, -4.1 * s); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.6 * s, -3.9 * s); ctx.lineTo(0.95 * s, -4.6 * s); ctx.lineTo(0.25 * s, -4.1 * s); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.beginPath();
      if (cy) { ctx.arc(0, -3.55 * s, 0.3 * s, 0, 6.2832); } else { ctx.arc(-0.27 * s, -3.55 * s, 0.17 * s, 0, 6.2832); ctx.arc(0.27 * s, -3.55 * s, 0.17 * s, 0, 6.2832); }
      ctx.fill();
      ctx.fillStyle = cy ? '#c0392b' : '#111'; ctx.beginPath();
      if (cy) { ctx.arc(0, -3.52 * s, 0.14 * s, 0, 6.2832); } else { ctx.arc(-0.25 * s, -3.52 * s, 0.08 * s, 0, 6.2832); ctx.arc(0.25 * s, -3.52 * s, 0.08 * s, 0, 6.2832); }
      ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(2, 0.08 * s); ctx.beginPath(); if (cy) { ctx.moveTo(-0.5 * s, -3.95 * s); ctx.lineTo(0.5 * s, -3.95 * s); } else { ctx.moveTo(-0.5 * s, -3.85 * s); ctx.lineTo(-0.1 * s, -3.68 * s); ctx.moveTo(0.5 * s, -3.85 * s); ctx.lineTo(0.1 * s, -3.68 * s); } ctx.stroke();
      ctx.fillStyle = '#2b0f14'; rrect(-0.32 * s, -3.3 * s, 0.64 * s, 0.22 * s, 0.1 * s); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(-0.22 * s, -3.3 * s, 0.1 * s, 0.09 * s); ctx.fillRect(0.12 * s, -3.3 * s, 0.1 * s, 0.09 * s);
    } else {
      ctx.fillStyle = '#9aa0ad'; ctx.fillRect(-1.2 * s, -3.6 * s, 2.4 * s, 3.6 * s);
      ctx.fillStyle = '#868c9a'; for (var r = 0; r < 6; r++) ctx.fillRect(-1.2 * s, -(0.5 + r * 0.6) * s, 2.4 * s, 0.05 * s);
      ctx.fillStyle = '#7b8190'; ctx.fillRect(0.6 * s, -3.6 * s, 0.6 * s, 3.6 * s);
      ctx.fillStyle = '#9aa0ad'; for (var m = 0; m < 4; m++) ctx.fillRect((-1.3 + m * 0.7) * s, -4.05 * s, 0.5 * s, 0.5 * s);
      ctx.fillStyle = col; ctx.fillRect(-1.3 * s, -3.7 * s, 2.6 * s, 0.25 * s);
      ctx.fillStyle = '#3b2a22'; rrect(-0.4 * s, -1.2 * s, 0.8 * s, 1.2 * s, 0.4 * s); ctx.fill();
      ctx.fillStyle = '#ffdd55'; ctx.beginPath(); ctx.arc(-0.5 * s, -2.7 * s, 0.22 * s, 0, 6.2832); ctx.arc(0.5 * s, -2.7 * s, 0.22 * s, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(-0.75 * s, -3.0 * s); ctx.lineTo(-0.25 * s, -2.8 * s); ctx.lineTo(-0.7 * s, -2.55 * s); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.75 * s, -3.0 * s); ctx.lineTo(0.25 * s, -2.8 * s); ctx.lineTo(0.7 * s, -2.55 * s); ctx.fill();
      ctx.fillStyle = '#333'; ctx.fillRect(-0.03 * s, -5.3 * s, 0.06 * s, 1.3 * s);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0.03 * s, -5.3 * s); ctx.lineTo(0.8 * s + Math.sin(time * 5) * 0.08 * s, -5.0 * s); ctx.lineTo(0.03 * s, -4.7 * s); ctx.fill();
    }
    ctx.restore();
    var topY = y - (bt === 'tower' ? 5.5 : bt === 'slime' ? 3.7 : 4.9) * s * scl;
    if (hp > 0) pill(x, topY - 4, fmt(hp), '#c0392b', Math.max(16, Math.min(34, s * 0.55)), 1 + (state === 'fight' ? Math.sin(time * 25) * 0.04 : 0));
    ctx.globalAlpha = 1;
  }

  function drawEnemyCell(cell, x, z, cam) {
    var d = z - cam + PD; if (d < PD - 0.2) return;
    var n = Math.min(cell.n, ECAP), dd = d;
    var info = drawGroup(x, z, n, cam, PAL_EN, false, 1);
    if (info) {
      var s = K2 / d;
      pill(x === 0 ? CX : CX + x * s, info.y - 4, String(cell.n), '#e03a3a', Math.max(14, Math.min(30, s * 0.2)), 1);
    }
  }

  /* ---------- render ---------- */
  function render() {
    var th = THEMES[(data ? data.theme : 0)], cam = camZ();
    ctx.save();
    if (shake > 0) { var m = shake * 14; ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m); }
    // sky
    var g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, th.skyT); g.addColorStop(1, th.skyB);
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, horizon + 21);
    // sun
    ctx.fillStyle = th.sun; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(W * 0.78, horizon * 0.5, Math.min(W, H) * 0.07, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1;
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (var ci = 0; ci < 4; ci++) {
      var cx0 = ((ci * 173 + time * 6) % (W + 160)) - 80, cy0 = horizon * (0.18 + (ci % 3) * 0.17), cr = 14 + (ci % 2) * 6;
      ctx.beginPath(); ctx.arc(cx0, cy0, cr, 0, 6.2832); ctx.arc(cx0 + cr, cy0 + 3, cr * 0.8, 0, 6.2832); ctx.arc(cx0 - cr, cy0 + 4, cr * 0.7, 0, 6.2832); ctx.fill();
    }
    // hills
    ctx.fillStyle = th.hill; ctx.beginPath(); ctx.moveTo(-5, horizon + 1);
    for (var hx = -5; hx <= W + 20; hx += 20) ctx.lineTo(hx, horizon - (Math.sin(hx * 0.013 + 1.2) * 0.5 + 0.5) * H * 0.045 - (Math.sin(hx * 0.031) * 0.5 + 0.5) * H * 0.012);
    ctx.lineTo(W + 20, horizon + 1); ctx.closePath(); ctx.fill();
    // ground + road
    ctx.fillStyle = th.grassA; ctx.fillRect(-20, horizon, W + 40, H - horizon + 20);
    var roadEnd = data ? data.zEnd + 9 : 80;
    var zs = Math.floor((cam - PD + 0.3) / SEG) * SEG;
    for (var z0 = zs; ; z0 += SEG) {
      var d0 = z0 - cam + PD, d1 = d0 + SEG;
      if (d0 > DFAR || z0 >= roadEnd) break;
      if (d1 < 0.25) continue;
      d0 = Math.max(d0, 0.25);
      var y0 = horizon + K / d0, y1 = horizon + K / d1, s0 = K2 / d0, s1 = K2 / d1, par = Math.floor(z0 / SEG) & 1;
      ctx.fillStyle = par ? th.grassA : th.grassB; ctx.fillRect(-20, y1, W + 40, y0 - y1 + 1);
      ctx.fillStyle = par ? '#ffffff' : '#ff5a5a';
      poly(CX - 1.12 * s0, y0, CX + 1.12 * s0, y0, CX + 1.12 * s1, y1, CX - 1.12 * s1, y1);
      ctx.fillStyle = par ? th.roadA : th.roadB;
      poly(CX - 1.0 * s0, y0, CX + 1.0 * s0, y0, CX + 1.0 * s1, y1, CX - 1.0 * s1, y1);
      if (par) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; poly(CX - 0.012 * s0, y0, CX + 0.012 * s0, y0, CX + 0.012 * s1, y1, CX - 0.012 * s1, y1); }
    }
    // end line
    if (data) {
      var de = data.zEnd - cam + PD;
      if (de > 0.3 && de < DFAR) {
        var ye = horizon + K / de, ye2 = horizon + K / (de + 0.9), se = K2 / de, se2 = K2 / (de + 0.9);
        for (var q = 0; q < 10; q++) {
          ctx.fillStyle = q % 2 ? '#fff' : '#111';
          poly(CX + (-1 + q * 0.2) * se, ye, CX + (-0.8 + q * 0.2) * se, ye, CX + (-0.8 + q * 0.2) * se2, ye2, CX + (-1 + q * 0.2) * se2, ye2);
        }
      }
    }
    // fog near horizon
    var fg = ctx.createLinearGradient(0, horizon - 4, 0, horizon + H * 0.12);
    fg.addColorStop(0, th.skyB); fg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.8; ctx.fillStyle = fg; ctx.fillRect(-20, horizon - 4, W + 40, H * 0.12 + 4); ctx.globalAlpha = 1;

    // items
    var items = [], i, k;
    var dz0 = Math.floor((cam - 2) / 6) * 6;
    for (k = dz0; k < dz0 + DFAR + 6 && data && k < roadEnd; k += 6) {
      var par2 = (k / 6) & 1;
      items.push({ d: k - cam + PD, t: 0, z: k, x: -1.55 - (par2 ? 0.25 : 0) });
      items.push({ d: k - cam + PD, t: 0, z: k, x: 1.55 + (par2 ? 0 : 0.25) });
    }
    if (data) {
      for (i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.z - cam + PD > DFAR || r.z - cam + PD < PD - 0.15) continue;
        for (var ci2 = 0; ci2 < 2; ci2++) { var cell = r.cells[ci2]; if (cell.t === 'empty' || cell.dead) continue; items.push({ d: r.z - cam + PD, t: cell.t === 'gate' ? 1 : 2, cell: cell, side: ci2, z: r.z, row: r }); }
        if (r.kind === 'barrier') items.push({ d: r.z - cam + PD, t: 6, row: r });
      }
      for (i = 0; i < coinsArr.length; i++) { var c = coinsArr[i]; if (!c.got && c.z - cam + PD < DFAR) items.push({ d: c.z - cam + PD, t: 3, c: c }); }
      items.push({ d: data.zEnd + 6.2 - cam + PD, t: 4, z: data.zEnd + 6.2 });
    }
    var showCrowd = !(state === 'lose' && N <= 0 && false);
    items.push({ d: (cz - cam + PD) + 0.001, t: 5 });
    items.sort(function (a, b) { return b.d - a.d; });
    var label = null;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.d > DFAR) continue;
      if (it.t === 0) drawDecor(th.deco, it.x, it.z, cam);
      else if (it.t === 1) { var bd = swing(it.row); it.side === 0 ? drawGate(it.cell, -1, bd - 0.01, it.z, cam, time) : drawGate(it.cell, bd + 0.01, 1, it.z, cam, time); }
      else if (it.t === 6) drawBarrier(it.row, cam);
      else if (it.t === 2) drawEnemyCell(it.cell, it.side === 0 ? -0.5 : 0.5, it.z, cam);
      else if (it.t === 3) drawCoin(it.c, cam, time);
      else if (it.t === 4) drawBoss(it.z, cam, th);
      else if (it.t === 5) {
        var shown = Math.min(CAP, Math.round(dispN));
        if (state === 'lose' && N <= 0) shown = 0;
        var info = drawGroup(cxw, cz, shown, cam, PAL_ME, shown > 0, 1);
        if (info) label = info;
      }
    }
    // crowd label
    if (label && dispN >= 0.5) {
      var fs = Math.max(18, Math.min(36, K2 / PD * 0.13));
      pill(label.x, label.y - 6, fmt(dispN), '#1f7ae0', fs, 1 + pop * 0.35);
    }
    // particles
    for (i = 0; i < particles.length; i++) { var p = particles[i]; ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.5)); ctx.fillStyle = p.col; ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
    ctx.globalAlpha = 1;
    for (i = 0; i < floats.length; i++) {
      var f = floats[i]; ctx.globalAlpha = Math.min(1, f.life * 1.5);
      ctx.font = '900 34px -apple-system, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + flash * 1.2 + ')'; ctx.fillRect(-20, -20, W + 40, H + 40); }
    // hint
    if (state === 'play' && hintT > 0) {
      ctx.globalAlpha = Math.min(1, hintT); ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(CX - 140, H * 0.9 - 22, 280, 44, 22); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 16px -apple-system, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('← Sleep om te sturen →', CX, H * 0.9); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* ---------- loop ---------- */
  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000)); last = ts;
    if (state === 'menu') { time += dt; if (pop > 0) pop = 0; } else update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // debug / test hook (read-only info)
  window.ArmyGrow = { get mode() { return save.mode; }, get speed() { return data && data.speed; }, get state() { return state; }, get n() { return N; }, get level() { return level; }, get boss() { return B0; }, start: startGame, get save() { return save; } };

  // service worker + update-melding: zie update-banner.js
  updateHud(); showMenu();
  requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !(save.musicOff); }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('armygrow');
    } catch (e) {}
  }
})();
