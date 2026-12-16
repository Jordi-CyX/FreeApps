/* Commander Force – CyX Arcade. Teken één route voor je leger, versla de rode vesting. Vanilla JS + Canvas 2D. */
(function () {
  'use strict';
  var CF = window.CFLogic, KEY = 'freeapps.commanderforce.v1', NL = CF.NLEVELS, WW = CF.WW, WH = CF.WH, BASE = CF.BASE, HQP = CF.HQP, TICK = CF.TICK;
  var BOT = /[?&]bot=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };
  var FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  var TIPS = {
    1: 'Sleep vanaf je leger onderaan door de poortjes naar de rode vesting. Laat los om aan te vallen!',
    2: 'Rode legers kosten je soldaten. Kies de zwakste of loop eromheen.',
    3: 'Rode poortjes (− en ÷) zijn slecht. Zoek de + en × poortjes!',
    4: '💣 TNT blaast rode legers in de buurt op. Loop er langs!',
    5: 'Een sterk poortje wordt bewaakt. Win het gevecht en je leger groeit hard.',
    6: 'Tip: houd je vinger op het scherm tijdens de aanval om sneller te gaan.',
    7: 'Rotsen blokkeren je route. Zoek de opening!',
    10: 'Baas-level! Kom met zoveel mogelijk soldaten.',
    15: 'Sommige rode legers patrouilleren heen en weer.'
  };
  var WORLDS = ['Sneeuwveld', 'Dennenbos', 'IJsmeer', 'Bergpas', 'Vesting'];

  /* ---------- opslag ---------- */
  var save = { v: 1, unlocked: 1, stars: {}, coins: 0, up: { start: 0, power: 0, coin: 0 }, mode: 'normaal', muted: false, level: 1, tips: {}, hint: 0 };
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o) return;
      save.unlocked = Math.max(1, Math.min(NL, o.unlocked | 0 || 1));
      save.stars = o.stars && typeof o.stars === 'object' ? o.stars : {};
      save.coins = Math.max(0, o.coins | 0);
      ['start', 'power', 'coin'].forEach(function (k) { save.up[k] = Math.max(0, Math.min(CF.MAXLV, (o.up && o.up[k]) | 0)); });
      save.mode = CF.MODES[o.mode] ? o.mode : 'normaal';
      save.muted = !!o.muted; save.musicOff = !!o.musicOff; save.level = Math.max(1, Math.min(save.unlocked, o.level | 0 || save.unlocked));
      save.tips = o.tips && typeof o.tips === 'object' ? o.tips : {}; save.hint = o.hint | 0;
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
    launch: function () { noise(0.35, 0.12, 0, 600, 5); tone(180, 0.3, 'sawtooth', 0.05, 2.5, 0, 900); },
    gateGood: function (m) { var b = 520 + Math.min(m || 0, 5) * 40; tone(b, 0.12, 'triangle', 0.16); tone(b * 1.25, 0.12, 'triangle', 0.14, 0, 0.07); tone(b * 1.5, 0.2, 'triangle', 0.14, 0, 0.14); },
    gateBad: function () { tone(330, 0.14, 'square', 0.09, 0.7, 0, 1500); tone(220, 0.24, 'square', 0.09, 0.6, 0.1, 1200); },
    crate: function () { tone(500, 0.16, 'sine', 0.2, 2.2); noise(0.08, 0.08, 0, 2500); },
    coin: function (k) { var f = 1100 * Math.pow(1.06, Math.min(k, 8)); tone(f, 0.09, 'square', 0.06, 0, 0, 3000); tone(f * 1.5, 0.16, 'square', 0.05, 0, 0.07, 3000); },
    clash: function (big) { noise(big ? 0.45 : 0.28, big ? 0.34 : 0.22, 0, 1800, 0.2); tone(big ? 90 : 130, 0.25, 'square', 0.1, 0.5, 0, 700); tone(240, 0.1, 'sawtooth', 0.05, 0.5, 0.05, 1500); },
    boom: function () { noise(0.9, 0.5, 0, 900, 0.1); tone(70, 0.6, 'sine', 0.3, 0.4); tone(48, 0.8, 'triangle', 0.2, 0.5, 0.05); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.17, 0, i * 0.11); }); tone(1568, 0.5, 'sine', 0.12, 0, 0.6); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.16, 0.9, i * 0.17); }); },
    buy: function () { [660, 880, 1100].forEach(function (f, i) { tone(f, 0.12, 'triangle', 0.14, 0, i * 0.07); }); },
    nope: function () { tone(180, 0.18, 'square', 0.08, 0.7, 0, 900); }
  };

  /* ---------- DOM ---------- */
  var cv = $('c'), ctx = cv.getContext('2d');
  var elMenu = $('menu'), elBase = $('base'), elRes = $('result'), elLvl = $('lvl'), elCoin = $('coinChip'), elMute = $('mute'), elToast = $('toast');
  var elInk = $('ink'), elInkFill = elInk.firstElementChild, elInkTxt = $('inkTxt'), elTroops = $('troops');
  var W = 390, H = 844, DPR = 1, S = 1, OX = 0, OY = 0, staticCv = null, staticKey = '';

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var top = $('hud').getBoundingClientRect().bottom + 2, bot = $('bar').getBoundingClientRect().top - 2;
    var availH = Math.max(240, bot - top);
    S = Math.min(W / WW, availH / WH); OX = (W - WW * S) / 2; OY = top + (availH - WH * S) / 2;
    staticKey = '';
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  /* ---------- toestand ---------- */
  var state = 'menu', level = null, run = null, ups = null, menuLevel = save.level, baseFrom = 'menu';
  var drawing = false, path = [], inkUsed = 0, inkOut = false, fast = false, acc = 0, ended = false, endT = 0, endShown = false, time = 0;
  var parts = [], floats = [], flashes = [], ghosts = [], timers = [], shake = 0, shownTroops = 0, popT = 0, coinCombo = 0, coinComboT = 0, blockedT = 0, runCoins = 0;
  var flakes = []; for (var fi = 0; fi < 70; fi++) flakes.push({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.9, p: Math.random() * 6 });

  function upNow() { return { start: save.up.start, power: save.up.power, coin: save.up.coin }; }
  function toast(msg, ms) { elToast.textContent = msg; elToast.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(function () { elToast.classList.add('hidden'); }, ms || 3200); }
  function setOv(el) { [elMenu, elBase, elRes].forEach(function (x) { x.classList.toggle('hidden', x !== el); }); document.body.classList.toggle('ov', !!el); }
  function updateChips() {
    elLvl.textContent = 'Level ' + (level ? level.n : save.level);
    elCoin.textContent = '🪙 ' + save.coins;
    elMute.textContent = save.muted ? '🔇' : '🔊';
  }

  function loadLevel(n) {
    level = CF.getLevel(n, save.mode); save.level = n; persist();
    ups = upNow(); run = null; path = []; drawing = false; inkUsed = 0; inkOut = false; fast = false; acc = 0; ended = false; endT = 0; endShown = false; runCoins = 0;
    parts = []; floats = []; flashes = []; ghosts = []; timers = []; shake = 0; coinCombo = 0; staticKey = '';
    shownTroops = CF.startTroops(ups.start); state = 'aim';
    updateChips(); updateInk(); elTroops.textContent = '👥 ' + shownTroops + ' ⚔ ' + CF.power(ups.power) + '×';
  }
  function startLevel(n) {
    ensureAudio(); setOv(null); loadLevel(n);
    if (TIPS[n] && !save.tips[n]) { save.tips[n] = 1; persist(); toast(TIPS[n], 6000); }
  }
  function updateInk() {
    var total = level ? level.ink : 1, left = Math.max(0, total - inkUsed), f = left / total;
    elInkFill.style.width = (f * 100).toFixed(1) + '%'; elInk.classList.toggle('low', f < 0.25 && f > 0); elInk.classList.toggle('out', left <= 0.5);
    elInkTxt.textContent = state === 'run' || state === 'end' ? 'Aanval!' : drawing || path.length > 1 ? (left <= 0.5 ? 'Inkt op – laat los!' : 'Laat los om aan te vallen') : 'Teken je route vanaf je leger';
  }

  /* ---------- effecten ---------- */
  function addP(p) { if (parts.length < 600) parts.push(p); }
  function burst(x, y, n, cols, spd, size, life, g) {
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = spd * (0.35 + Math.random() * 0.75); addP({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.2, g: g == null ? 160 : g, life: 0, max: life * (0.6 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), col: cols[i % cols.length], shape: Math.random() < 0.4 ? 'sq' : 'c', rot: Math.random() * 6 }); }
  }
  function explosion(x, y, big) {
    var k = big ? 1.7 : 1;
    burst(x, y, Math.round(20 * k), ['#ffd23f', '#ff9a2e', '#ff5a1f', '#fff3b0'], 150 * k, 5 * k, 0.7, 60);
    for (var i = 0; i < 7 * k; i++) addP({ x: x + (Math.random() - 0.5) * 18, y: y + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 40, g: -10, life: 0, max: 0.9 + Math.random() * 0.6, size: (9 + Math.random() * 9) * k, col: 'rgba(60,60,70,.55)', shape: 'smoke', rot: 0 });
    addP({ x: x, y: y, vx: 0, vy: 0, g: 0, life: 0, max: 0.4, size: 12 * k, col: '#fff3b0', shape: 'ring', rot: 0 });
    flashes.push({ x: x, y: y, r: 46 * k, t: 0 });
    shake = Math.max(shake, big ? 11 : 6);
  }
  function floatTxt(x, y, s, col, size, dur) { floats.push({ x: x, y: y, s: s, col: col, size: size || 20, t: 0, dur: dur || 1.1 }); }
  function later(d, fn) { timers.push({ t: d, fn: fn }); }
  function confetti() {
    var cols = ['#ffd23f', '#ff3d5a', '#5ce1ff', '#6af2c0', '#d56bff', '#ff9a2e'];
    for (var i = 0; i < 120; i++) addP({ x: Math.random() * WW, y: -10 - Math.random() * 120, vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 90, g: 40, life: 0, max: 2.6, size: 3 + Math.random() * 4, col: cols[i % cols.length], shape: 'sq', rot: Math.random() * 6 });
  }

  function handleEvents() {
    var evs = run.events; run.events = [];
    evs.forEach(function (e) {
      if (e.type === 'gate') {
        var good = e.good; flashes.push({ x: e.x, y: e.y, r: 52, t: 0, col: good ? '#9cf2ff' : '#ff9a9a' });
        floatTxt(e.x, e.y - 22, (e.op === '+' ? '+' + CF.fmt(e.v) : e.op === 'x' ? '×' + e.v : e.op === '-' ? '−' + CF.fmt(e.v) : '÷' + e.v) + '  →  ' + CF.fmt(e.after), good ? '#7dffa0' : '#ff8a8a', 17, 1.3);
        burst(e.x, e.y, 16, good ? ['#7dffa0', '#9cf2ff', '#fff'] : ['#ff6b6b', '#ff9a2e', '#fff'], 110, 3.5, 0.7, 120);
        if (good) SFX.gateGood(e.op === 'x' ? e.v : 1); else { SFX.gateBad(); shake = Math.max(shake, 3); }
        popT = 0.3;
      } else if (e.type === 'crate') {
        floatTxt(e.x, e.y - 14, '+' + CF.fmt(e.v), '#7dffa0', 20); burst(e.x, e.y, 12, ['#d9a05b', '#fff', '#7dffa0'], 100, 3, 0.6, 140); SFX.crate(); popT = 0.25;
      } else if (e.type === 'coin') {
        coinCombo++; coinComboT = 0.7; runCoins += e.v; floatTxt(e.x, e.y - 12, '+' + e.v + ' 🪙', '#ffd23f', 16, 0.9); burst(e.x, e.y, 8, ['#ffd23f', '#fff3b0'], 80, 2.6, 0.5, 120); SFX.coin(coinCombo);
      } else if (e.type === 'tnt') {
        explosion(e.x, e.y, true); SFX.boom();
        e.hit.forEach(function (h) { later(0.05, function () { explosion(h.x, h.y, false); floatTxt(h.x, h.y - 28, '−' + CF.fmt(h.before - h.after), '#ff8a8a', 20, 1.2); }); });
      } else if (e.type === 'clash' || e.type === 'hqdown') {
        var lost = e.before - e.after; SFX.clash(e.big);
        shake = Math.max(shake, e.big ? 9 : 5);
        burst(e.x, e.y, e.big ? 26 : 16, ['#fff', '#ffd23f', '#ff6b6b', '#8fe88f'], 130, 3.4, 0.6, 120);
        floatTxt(run.x, run.y - 36, '−' + CF.fmt(lost), '#ff8a8a', 22, 1.2);
        if (e.won) ghosts.push({ x: e.x, y: e.y, from: e.enemy, t: 0, hq: e.type === 'hqdown' });
        if (e.type === 'hqdown') {
          explosion(e.x, e.y, true); SFX.boom();
          later(0.18, function () { explosion(e.x - 34, e.y + 6, true); SFX.boom(); }); later(0.36, function () { explosion(e.x + 32, e.y - 4, true); SFX.boom(); });
          later(0.6, function () { explosion(e.x, e.y - 10, true); confetti(); });
        } else if (e.won) { for (var i = 0; i < 5; i++) burst(e.x + (Math.random() - 0.5) * 20, e.y, 3, ['#e5383b', '#8d0f1a'], 90, 4, 0.7, 200); }
        popT = 0.3;
      } else if (e.type === 'win') {
        later(0.25, function () { SFX.win(); });
      } else if (e.type === 'lose') {
        burst(e.x, e.y, 30, ['#9aa3ad', '#6c757d', '#fff'], 120, 4.5, 1, 40); SFX.lose(); shake = Math.max(shake, 6);
      }
    });
  }

  /* ---------- start / einde van een aanval ---------- */
  function launch() {
    drawing = false;
    var pts = path.slice();
    run = CF.createRun(level, ups, pts); state = 'run'; ended = false; endT = 0; acc = 0; shownTroops = run.troops; runCoins = 0;
    SFX.launch(); updateInk(); toast.t && clearTimeout(toast.t); elToast.classList.add('hidden');
    for (var i = 0; i < 10; i++) burst(BASE.x, BASE.y + 8, 1, ['#fff', '#dbeeff'], 40, 5, 0.6, -10);
  }
  function showResult() {
    endShown = true; state = 'end';
    var rs = CF.result(run, level), n = level.n, isBoss = n % 10 === 0 || n === NL;
    save.coins += rs.coins; var prev = save.stars[n] || 0;
    if (rs.win) { if (rs.stars > prev) save.stars[n] = rs.stars; if (n >= save.unlocked && n < NL) save.unlocked = n + 1; }
    persist(); updateChips();
    $('resTitle').textContent = rs.win ? (n === NL ? 'Commander Force gehaald!' : isBoss ? 'Vesting veroverd!' : 'Gewonnen!') : 'Verslagen!';
    var st = ''; for (var i = 1; i <= 3; i++) st += '<span class="star' + (i <= rs.stars ? ' on' : '') + '" style="animation-delay:' + (i * 0.18) + 's">★</span>';
    $('resStars').innerHTML = rs.win ? st : '<span class="star" style="font-size:54px">💥</span>';
    var cheap = Math.min(CF.upCost(save.up.start), CF.upCost(save.up.power), CF.upCost(save.up.coin)), canBuy = save.coins >= cheap && (save.up.start < CF.MAXLV || save.up.power < CF.MAXLV || save.up.coin < CF.MAXLV);
    $('resSub').innerHTML = rs.win ? '+' + rs.coins + ' 🪙 · ' + rs.troops + ' soldaten over' + (canBuy ? '<br>Je kunt je kazerne upgraden!' : '') :
      'Je leger was te klein of de route te zwak. Kies een andere route' + (canBuy ? ' of upgrade je kazerne' : '') + '.<br>Troostprijs: +' + rs.coins + ' 🪙';
    var nxt = $('btnNext'); nxt.classList.toggle('hidden', false);
    if (rs.win && n < NL) { nxt.textContent = 'Volgende level'; nxt.dataset.act = 'next'; }
    else if (rs.win) { nxt.textContent = 'Menu'; nxt.dataset.act = 'menu'; }
    else { nxt.textContent = 'Opnieuw proberen'; nxt.dataset.act = 'again'; }
    $('btnAgain').classList.toggle('hidden', !rs.win && true); $('btnAgain').textContent = 'Dit level opnieuw';
    $('resBase').classList.toggle('alt', true);
    setOv(elRes);
  }

  /* ---------- invoer ---------- */
  function toWorld(e) { return { x: (e.clientX - OX) / S, y: (e.clientY - OY) / S }; }
  function addPoint(p) {
    if (inkOut) return;
    p.x = Math.max(8, Math.min(WW - 8, p.x)); p.y = Math.max(40, Math.min(WH - 6, p.y));
    var last = path[path.length - 1], d = CF.dist(last.x, last.y, p.x, p.y);
    if (d < 5) return;
    var left = level.ink - inkUsed;
    if (d > left) { var f = left / d; p = { x: last.x + (p.x - last.x) * f, y: last.y + (p.y - last.y) * f }; d = left; inkOut = true; }
    for (var i = 0; i < level.rocks.length; i++) { var r = level.rocks[i]; if (CF.segCircle(last.x, last.y, p.x, p.y, r.x, r.y, r.r + 4)) { blockedT = 0.35; if (inkOut) inkOut = left <= 0.5; return; } }
    path.push({ x: p.x, y: p.y }); inkUsed += d; updateInk();
  }
  function onDown(wp, cx, cy) {
    ensureAudio();
    if (state === 'run') { fast = true; return; }
    if (state !== 'aim') return;
    var near = Math.max(66, 56 / S);
    if (CF.dist(wp.x, wp.y, BASE.x, BASE.y) > near) { toast('Begin bij je groene leger onderaan', 2200); return; }
    drawing = true; path = [{ x: BASE.x, y: BASE.y }]; inkUsed = 0; inkOut = false; save.hint = Math.max(save.hint, level.n <= 2 ? 1 : save.hint); updateInk(); SFX.click();
  }
  function onMove(wp) { if (drawing) addPoint(wp); }
  function onUp() {
    fast = false;
    if (!drawing) return;
    drawing = false;
    if (inkUsed >= 45) launch(); else { path = []; inkUsed = 0; inkOut = false; updateInk(); toast('Teken een langere route naar de vesting', 2200); }
  }
  cv.addEventListener('pointerdown', function (e) { try { cv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); onDown(toWorld(e)); });
  cv.addEventListener('pointermove', function (e) {
    if (!drawing) return; var list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (list && list.length) list.forEach(function (c) { onMove(toWorld(c)); }); else onMove(toWorld(e));
  });
  cv.addEventListener('pointerup', function (e) { onUp(); });
  cv.addEventListener('pointercancel', function () { fast = false; if (drawing) { drawing = false; path = []; inkUsed = 0; inkOut = false; updateInk(); } });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { fast = false; } });

  /* ---------- tekenen: hulpjes ---------- */
  function txt(s, x, y, size, fill, stroke, align) {
    ctx.font = '900 ' + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, size * 0.24); ctx.strokeStyle = stroke || 'rgba(8,20,40,.75)'; ctx.strokeText(s, x, y); ctx.fillStyle = fill || '#fff'; ctx.fillText(s, x, y);
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function tag(s, x, y, col, size) {
    ctx.font = '900 ' + size + 'px ' + FONT; var w = ctx.measureText(s).width + 12, h = size + 6;
    rr(x - w / 2, y - h / 2, w, h, h / 2); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(s, x, y + 0.5);
  }
  function soldier(x, y, body, helm, bob) {
    ctx.fillStyle = 'rgba(20,40,70,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 3.2, 3.8, 1.7, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(x, y - 0.6 + bob, 3.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = helm; ctx.beginPath(); ctx.arc(x, y - 3.2 + bob, 2.5, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 2.7, y - 3.3 + bob, 5.4, 1);
    ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x + 2.4, y - 0.5 + bob); ctx.lineTo(x + 5.4, y - 3 + bob); ctx.stroke();
  }
  function army(x, y, count, enemy, t, jig, showTag, sc) {
    var R = CF.armyR(count) * (sc || 1), m = Math.max(1, Math.min(count, 38)), body = enemy ? '#e5383b' : '#3ddc64', helm = enemy ? '#7d0f19' : '#17803a';
    for (var k = 0; k < m; k++) {
      var a = k * 2.39996, rad = R * 0.85 * Math.sqrt((k + 0.5) / m), jx = jig ? Math.sin(t * 40 + k * 3) * jig : 0;
      soldier(x + Math.cos(a) * rad + jx, y + Math.sin(a) * rad * 0.8, body, helm, Math.sin(t * 9 + k) * 0.7);
    }
    if (showTag !== false) tag(CF.fmt(count), x, y - R * 0.8 - 13, enemy ? '#d62839' : '#2a9d4a', 15);
  }

  /* ---------- tekenen: vaste laag (sneeuw, bomen, rotsen, kazerne) ---------- */
  function pine(c, x, y, s) {
    c.fillStyle = 'rgba(20,50,80,.18)'; c.beginPath(); c.ellipse(x + 3, y + 3, 11 * s, 4 * s, 0, 0, 6.283); c.fill();
    c.fillStyle = '#5b3a1e'; c.fillRect(x - 2 * s, y - 3 * s, 4 * s, 7 * s);
    [[0, 0, 12], [-9, 0.78, 10], [-17, 1.5, 7.5]].forEach(function (L, i) {
      var by = y - 2 * s + L[0] * s, w = L[2] * s; c.fillStyle = i % 2 ? '#1f6b43' : '#27804f'; c.beginPath(); c.moveTo(x, by - 14 * s); c.lineTo(x + w, by + 2 * s); c.lineTo(x - w, by + 2 * s); c.closePath(); c.fill();
      c.fillStyle = '#f4fbff'; c.beginPath(); c.moveTo(x, by - 14 * s); c.lineTo(x + w * 0.55, by - 4 * s); c.quadraticCurveTo(x, by - 1 * s, x - w * 0.55, by - 4 * s); c.closePath(); c.fill();
    });
  }
  function rock(c, x, y, r) {
    c.fillStyle = 'rgba(20,50,80,.2)'; c.beginPath(); c.ellipse(x + 3, y + r * 0.55, r * 1.05, r * 0.45, 0, 0, 6.283); c.fill();
    c.fillStyle = '#8a97a6'; c.beginPath(); c.moveTo(x - r, y + r * 0.4); c.lineTo(x - r * 0.7, y - r * 0.5); c.lineTo(x - r * 0.1, y - r * 0.95); c.lineTo(x + r * 0.7, y - r * 0.55); c.lineTo(x + r, y + r * 0.35); c.lineTo(x + r * 0.4, y + r * 0.75); c.lineTo(x - r * 0.6, y + r * 0.75); c.closePath(); c.fill();
    c.fillStyle = '#6f7c8c'; c.beginPath(); c.moveTo(x + r, y + r * 0.35); c.lineTo(x + r * 0.7, y - r * 0.55); c.lineTo(x + r * 0.1, y - r * 0.1); c.lineTo(x + r * 0.4, y + r * 0.75); c.closePath(); c.fill();
    c.fillStyle = '#f4fbff'; c.beginPath(); c.moveTo(x - r * 0.7, y - r * 0.5); c.lineTo(x - r * 0.1, y - r * 0.95); c.lineTo(x + r * 0.7, y - r * 0.55); c.quadraticCurveTo(x + r * 0.2, y - r * 0.15, x - r * 0.3, y - r * 0.3); c.closePath(); c.fill();
  }
  function barracks(c) {
    var x = BASE.x, y = BASE.y + 30;
    c.fillStyle = 'rgba(20,50,80,.2)'; c.beginPath(); c.ellipse(x + 4, y + 14, 78, 11, 0, 0, 6.283); c.fill();
    c.fillStyle = '#6b7a4a'; rr2(c, x - 70, y - 4, 140, 22, 6); c.fill();
    c.fillStyle = '#4e5c34'; c.fillRect(x - 70, y + 10, 140, 8);
    c.fillStyle = '#2f8f4a'; c.beginPath(); c.moveTo(x - 80, y - 2); c.lineTo(x, y - 34); c.lineTo(x + 80, y - 2); c.closePath(); c.fill();
    c.fillStyle = '#f4fbff'; c.beginPath(); c.moveTo(x - 80, y - 2); c.lineTo(x - 66, y - 8); c.lineTo(x - 40, y - 4); c.lineTo(x - 20, y - 12); c.lineTo(x, y - 34); c.lineTo(x - 28, y - 22); c.closePath(); c.fill();
    c.fillStyle = '#1f6a36'; c.beginPath(); c.moveTo(x - 24, y - 20); c.lineTo(x, y - 34); c.lineTo(x + 24, y - 20); c.closePath(); c.fill();
    c.fillStyle = '#2b3445'; rr2(c, x - 12, y - 2, 24, 20, 4); c.fill();
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 52, y - 4); c.lineTo(x + 52, y - 40); c.stroke();
    c.fillStyle = '#3ddc64'; c.beginPath(); c.moveTo(x + 52, y - 40); c.lineTo(x + 70, y - 34); c.lineTo(x + 52, y - 28); c.closePath(); c.fill();
    c.fillStyle = '#c9b98f'; for (var i = 0; i < 3; i++) { rr2(c, x - 66 + i * 16, y + 14, 14, 8, 4); c.fill(); }
  }
  function rr2(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  var WORLD_COL = [['#e3f1fa', '#f7fcff'], ['#dcebf2', '#eef7f6'], ['#d3e6f4', '#e9f5fc'], ['#e0e6ee', '#f3f6fa'], ['#e4dde6', '#f6f1f7']];
  function buildStatic() {
    var key = level.n + '|' + S + '|' + DPR; if (key === staticKey && staticCv) return; staticKey = key;
    var k = S * DPR; staticCv = staticCv || document.createElement('canvas'); staticCv.width = Math.max(2, Math.round(WW * k)); staticCv.height = Math.max(2, Math.round(WH * k));
    var c = staticCv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, WW, WH);
    var col = WORLD_COL[level.world % WORLD_COL.length], g = c.createLinearGradient(0, 0, 0, WH); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); c.fillStyle = g; c.fillRect(0, 0, WW, WH);
    level.decor.forEach(function (d) { if (d.k === 'patch') { c.fillStyle = 'rgba(160,200,230,.22)'; c.beginPath(); c.ellipse(d.x, d.y, d.s * 1.6, d.s * 0.6, 0, 0, 6.283); c.fill(); } });
    c.strokeStyle = 'rgba(150,185,215,.35)'; c.lineWidth = 1.4; c.setLineDash([3, 5]); for (var i = 0; i < 3; i++) { c.beginPath(); c.moveTo(BASE.x - 12 + i * 12, BASE.y - 30); c.lineTo(BASE.x - 12 + i * 12, HQP.y + 70); c.stroke(); } c.setLineDash([]);
    level.decor.forEach(function (d) { if (d.k === 'mound') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(d.x, d.y, 12 * d.s, 5 * d.s, 0, 0, 6.283); c.fill(); c.fillStyle = 'rgba(160,200,230,.5)'; c.beginPath(); c.ellipse(d.x + 2, d.y + 2, 10 * d.s, 3 * d.s, 0, 0, 3.14); c.fill(); } });
    level.decor.filter(function (d) { return d.k === 'pine'; }).sort(function (a, b) { return a.y - b.y; }).forEach(function (d) { pine(c, d.x, d.y, d.s); });
    level.rocks.forEach(function (r) { rock(c, r.x, r.y, r.r); });
    barracks(c);
  }

  /* ---------- tekenen: objecten ---------- */
  function drawGate(o, t) {
    var good = o.op === '+' || o.op === 'x', col = o.op === 'x' ? '#2f8bff' : o.op === '+' ? '#22b455' : o.op === '-' ? '#e5383b' : '#ff7a00', w = o.w, h = 30, x = o.x, y = o.y + Math.sin(t * 3 + o.x) * 0.8;
    ctx.fillStyle = 'rgba(20,50,80,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 17, w / 2, 5, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#c4ccd6'; rr2(ctx, x - w / 2 - 3, y - 17, 7, 36, 3); ctx.fill(); rr2(ctx, x + w / 2 - 4, y - 17, 7, 36, 3); ctx.fill();
    ctx.fillStyle = col; ctx.fillRect(x - w / 2 - 3, y - 19, 7, 5); ctx.fillRect(x + w / 2 - 4, y - 19, 7, 5);
    var g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2); g.addColorStop(0, col); g.addColorStop(1, good ? 'rgba(255,255,255,.35)' : 'rgba(40,0,0,.45)');
    ctx.globalAlpha = 0.78; rr2(ctx, x - w / 2 + 3, y - h / 2, w - 6, h, 8); ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke();
    txt(o.op === '+' ? '+' + CF.fmt(o.v) : o.op === 'x' ? '×' + o.v : o.op === '-' ? '−' + CF.fmt(o.v) : '÷' + o.v, x, y + 1, 21, '#fff');
  }
  function drawCrate(o, t) {
    var x = o.x, y = o.y + Math.sin(t * 3 + o.x) * 1.2;
    ctx.fillStyle = 'rgba(20,50,80,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 11, 13, 4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#c98a3f'; rr2(ctx, x - 12, y - 10, 24, 21, 3); ctx.fill(); ctx.strokeStyle = '#7a4a17'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 12, y - 10); ctx.lineTo(x + 12, y + 11); ctx.moveTo(x + 12, y - 10); ctx.lineTo(x - 12, y + 11); ctx.stroke();
    ctx.fillStyle = '#3ddc64'; ctx.beginPath(); ctx.arc(x, y - 16, 3, 0, 6.283); ctx.fill();
    tag('+' + CF.fmt(o.v), x, y - 25, '#2a9d4a', 12);
  }
  function drawCoin(o, t) {
    var x = o.x, y = o.y + Math.sin(t * 4 + o.x) * 1.5;
    ctx.fillStyle = 'rgba(20,50,80,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 9, 9, 3, 0, 0, 6.283); ctx.fill();
    for (var i = 2; i >= 0; i--) { var cy = y + i * 3.2 - 3; ctx.fillStyle = '#e09b00'; ctx.beginPath(); ctx.ellipse(x, cy + 2, 8.5, 4.2, 0, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(x, cy, 8.5, 4.2, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#f5a800'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(x - 3 + ((t * 30) % 14) - 7, y - 6, 2, 3);
  }
  function drawTNT(o, t) {
    var x = o.x, y = o.y;
    ctx.fillStyle = 'rgba(20,50,80,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 12, 12, 4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#d62839'; rr2(ctx, x - 10, y - 12, 20, 24, 5); ctx.fill(); ctx.fillStyle = '#9d1220'; ctx.fillRect(x - 10, y - 6, 20, 2.5); ctx.fillRect(x - 10, y + 5, 20, 2.5);
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 8, y - 3, 16, 8); txt('TNT', x, y + 1.5, 8, '#c1121f', 'rgba(255,255,255,0)');
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.quadraticCurveTo(x + 4, y - 18, x + 8, y - 16); ctx.stroke();
    var f = 0.5 + 0.5 * Math.sin(t * 20); ctx.fillStyle = f > 0.5 ? '#ffd23f' : '#ff7a00'; ctx.beginPath(); ctx.arc(x + 8.5, y - 16.5, 2.6 + f * 1.4, 0, 6.283); ctx.fill();
  }
  function drawHQ(h, alive, t) {
    var x = h.x, y = h.y, sc = h.boss ? 1.2 : 1;
    ctx.save(); ctx.translate(x, y + 8); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(20,50,80,.22)'; ctx.beginPath(); ctx.ellipse(4, 34, 74, 11, 0, 0, 6.283); ctx.fill();
    if (alive) {
      ctx.fillStyle = '#7d2a35'; ctx.fillRect(-62, -18, 124, 48);
      ctx.fillStyle = '#9a3745'; ctx.fillRect(-62, -18, 124, 10);
      for (var i = 0; i < 8; i++) { ctx.fillStyle = '#9a3745'; ctx.fillRect(-62 + i * 16.5, -26, 10, 9); }
      [-62, 62].forEach(function (tx) { ctx.fillStyle = '#6b1f2a'; ctx.fillRect(tx - 14, -38, 28, 70); ctx.fillStyle = '#8c2d3a'; for (var j = 0; j < 3; j++) ctx.fillRect(tx - 14 + j * 10, -46, 8, 9); ctx.fillStyle = '#2b1218'; rr2(ctx, tx - 4, -22, 8, 14, 3); ctx.fill(); });
      ctx.fillStyle = '#2b1218'; rr2(ctx, -14, 2, 28, 28, 14); ctx.fill(); ctx.fillStyle = '#f4fbff'; ctx.beginPath(); ctx.moveTo(-62, -18); ctx.lineTo(-40, -22); ctx.lineTo(-20, -18); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, -62); ctx.stroke();
      var w = Math.sin(t * 5) * 3; ctx.fillStyle = '#e5383b'; ctx.beginPath(); ctx.moveTo(0, -62); ctx.quadraticCurveTo(10, -58 + w, 20, -56 + w * 1.5); ctx.lineTo(0, -48); ctx.closePath(); ctx.fill();
      if (h.boss) { ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-14, -66); ctx.lineTo(-14, -78); ctx.lineTo(-7, -72); ctx.lineTo(0, -82); ctx.lineTo(7, -72); ctx.lineTo(14, -78); ctx.lineTo(14, -66); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#b87400'; ctx.lineWidth = 1.5; ctx.stroke(); }
    } else {
      ctx.fillStyle = '#4a3a3a'; for (var r = 0; r < 9; r++) { ctx.beginPath(); ctx.ellipse(-50 + r * 12.5, 18 - (r % 3) * 6, 14, 9, 0, 0, 6.283); ctx.fill(); }
      ctx.fillStyle = '#2b2326'; ctx.beginPath(); ctx.ellipse(0, 12, 40, 12, 0, 0, 6.283); ctx.fill();
      for (var q = 0; q < 3; q++) { var fl = 0.6 + 0.4 * Math.sin(t * 14 + q * 2); ctx.fillStyle = q % 2 ? '#ffd23f' : '#ff7a00'; ctx.beginPath(); ctx.ellipse(-26 + q * 26, 8, 6 * fl, 12 * fl, 0, 0, 6.283); ctx.fill(); }
    }
    ctx.restore();
  }

  /* ---------- tekenen: een frame ---------- */
  function drawPath(t) {
    if (path.length < 2) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var trav = run ? run.d : 0, total = 0;
    ctx.beginPath(); ctx.moveTo(path[0].x, path[0].y); for (var i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = state === 'aim' ? '#1d6bff' : 'rgba(29,107,255,.5)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.setLineDash([2, 12]); ctx.lineDashOffset = -t * 40; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.stroke(); ctx.setLineDash([]);
    var e = path[path.length - 1]; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(e.x, e.y, 8, 0, 6.283); ctx.fill(); ctx.fillStyle = blockedT > 0 ? '#e5383b' : '#1d6bff'; ctx.beginPath(); ctx.arc(e.x, e.y, 5.2, 0, 6.283); ctx.fill();
    if (run && run.path.length > path.length) { var last = path[path.length - 1]; ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(229,56,59,.8)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(HQP.x, HQP.y + 6); ctx.stroke(); ctx.setLineDash([]); }
  }
  function drawHint(t) {
    if (state !== 'aim' || drawing || path.length > 1 || level.n > 2 || save.hint >= 1) return;
    var pts = level.ref, tot = CF.pathLen(pts), d = ((t * 120) % (tot + 80)), acc2 = 0, px = pts[0].x, py = pts[0].y, i;
    ctx.save(); ctx.lineCap = 'round'; ctx.setLineDash([3, 9]); ctx.strokeStyle = 'rgba(29,107,255,.75)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke(); ctx.setLineDash([]);
    for (i = 1; i < pts.length; i++) { var sl = CF.dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y); if (acc2 + sl >= d) { var f = (d - acc2) / sl; px = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f; py = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f; break; } acc2 += sl; px = pts[i].x; py = pts[i].y; }
    ctx.font = '30px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('👆', px + 8, py + 14); ctx.restore();
  }
  function render() {
    var t = time; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var col = WORLD_COL[level.world % WORLD_COL.length], g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    buildStatic();
    var sx = shake > 0.2 ? (Math.random() - 0.5) * shake * 2 : 0, sy = shake > 0.2 ? (Math.random() - 0.5) * shake * 2 : 0;
    ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * (OX + sx), DPR * (OY + sy));
    ctx.drawImage(staticCv, 0, 0, WW, WH);
    var objs = run ? run.objs : level.objs, hq = run ? run.hq : { x: level.hq.x, y: level.hq.y, count: level.hq.count, boss: level.hq.boss, alive: true }, i, o;
    drawPath(t); drawHint(t);
    for (i = 0; i < objs.length; i++) { o = objs[i]; if (o.alive === false) continue; if (o.t === 'coin') drawCoin(o, t); else if (o.t === 'crate') drawCrate(o, t); else if (o.t === 'tnt') drawTNT(o, t); }
    drawHQ(hq, hq.alive !== false, t);
    if (hq.alive !== false) { tag(CF.fmt(hq.count), hq.x, hq.y - (hq.boss ? 114 : 68), '#d62839', hq.boss ? 20 : 17); }
    var en = []; for (i = 0; i < objs.length; i++) { o = objs[i]; if (o.t === 'enemy' && o.alive !== false) en.push(o); }
    en.forEach(function (e) { var p = CF.enemyPos(e, run ? run.t : t); army(p.x, p.y, e.count, true, t, 0, true); });
    ghosts.forEach(function (gh) { var f = Math.max(0, 1 - gh.t / 0.6); if (f > 0) { ctx.globalAlpha = f; army(gh.x, gh.y, Math.max(1, Math.round(gh.from * f)), true, t, 1.2, !gh.hq); ctx.globalAlpha = 1; } });
    for (i = 0; i < objs.length; i++) { o = objs[i]; if (o.alive !== false && o.t === 'gate') drawGate(o, t); }
    // jouw leger
    var bx = run ? run.x : BASE.x, by = run ? run.y : BASE.y;
    if (state === 'aim' || (state === 'run') || (state === 'end' && run.status === 'win')) {
      var n = state === 'aim' ? shownTroops : Math.max(1, Math.round(shownTroops)), hop = state === 'end' ? Math.abs(Math.sin(time * 9)) * 6 : 0, pop = popT > 0 ? 1 + popT * 0.5 : 1;
      if (state === 'aim' && !drawing && path.length < 2) { var pr = 40 + Math.sin(t * 4) * 4; ctx.setLineDash([5, 6]); ctx.strokeStyle = 'rgba(29,107,255,.8)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(bx, by, pr, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); }
      army(bx, by - hop, n, false, t, run && run.fight > 0 ? 1.4 : 0, true, pop);
    }
    // effecten
    flashes.forEach(function (f) { var a = 1 - f.t / 0.35; if (a > 0) { ctx.globalAlpha = a * 0.8; var rg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (0.5 + f.t * 2)); rg.addColorStop(0, f.col || '#fff3b0'); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.5 + f.t * 2), 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; } });
    parts.forEach(function (p) {
      var f = 1 - p.life / p.max; ctx.globalAlpha = Math.max(0, p.shape === 'smoke' ? f * 0.6 : f);
      if (p.shape === 'ring') { ctx.strokeStyle = p.col; ctx.lineWidth = 4 * f + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + (1 - f) * 5), 0, 6.283); ctx.stroke(); }
      else if (p.shape === 'smoke') { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.4 - f * 0.6), 0, 6.283); ctx.fill(); }
      else if (p.shape === 'sq') { ctx.fillStyle = p.col; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore(); }
      else { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, 6.283); ctx.fill(); }
    });
    ctx.globalAlpha = 1;
    floats.forEach(function (f) { var k = f.t / f.dur, sc = k < 0.15 ? 0.5 + k / 0.15 * 0.7 : 1.2 - Math.min(0.2, (k - 0.15)), a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; ctx.globalAlpha = Math.max(0, a); txt(f.s, f.x, f.y - k * 30, f.size * sc, f.col); });
    ctx.globalAlpha = 1;
    // sneeuwval (scherm)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = 'rgba(255,255,255,.85)';
    flakes.forEach(function (f) { var x = ((f.x + Math.sin(t * 0.5 + f.p) * 0.02) % 1) * W, y = (f.y * H); ctx.beginPath(); ctx.arc(x, y, 1.2 + f.z * 1.3, 0, 6.283); ctx.fill(); });
  }

  /* ---------- update ---------- */
  function update(dt) {
    time += dt;
    flakes.forEach(function (f) { f.y += dt * 0.04 * f.z; f.x += dt * 0.006; if (f.y > 1) { f.y = 0; f.x = Math.random(); } if (f.x > 1) f.x -= 1; });
    if (state === 'run' && run) {
      acc += dt * (fast ? 2.2 : 1);
      while (acc >= TICK && run.status === 'run') { acc -= TICK; CF.tick(run); handleEvents(); }
      if (run.status !== 'run' && !ended) { ended = true; endT = 0; handleEvents(); }
      shownTroops += (run.troops - shownTroops) * Math.min(1, dt * 10);
      if (Math.abs(run.troops - shownTroops) < 0.5) shownTroops = run.troops;
      elTroops.textContent = '👥 ' + Math.round(shownTroops) + ' ⚔ ' + run.p + '×';
      if (Math.random() < dt * 14 && run.fight <= 0 && run.status === 'run') addP({ x: run.x + (Math.random() - 0.5) * 14, y: run.y + 10, vx: (Math.random() - 0.5) * 12, vy: -6, g: 0, life: 0, max: 0.6, size: 4 + Math.random() * 3, col: 'rgba(255,255,255,.8)', shape: 'c', rot: 0 });
      if (run.fight > 0) addP({ x: run.x + (Math.random() - 0.5) * 30, y: run.y - 8 + (Math.random() - 0.5) * 22, vx: (Math.random() - 0.5) * 80, vy: -30 - Math.random() * 40, g: 60, life: 0, max: 0.45, size: 3 + Math.random() * 3, col: Math.random() < 0.5 ? '#ffd23f' : '#fff', shape: 'c', rot: 0 });
    }
    if (ended) { endT += dt; if (!endShown && endT > (run.status === 'win' ? 2.1 : 1.0)) showResult(); }
    for (var i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { var fn = timers[i].fn; timers.splice(i, 1); fn(); } }
    parts = parts.filter(function (p) { p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 6; return p.life < p.max; });
    floats = floats.filter(function (f) { f.t += dt; return f.t < f.dur; });
    flashes = flashes.filter(function (f) { f.t += dt; return f.t < 0.35; });
    ghosts = ghosts.filter(function (g) { g.t += dt; return g.t < 0.6; });
    shake *= Math.pow(0.88, dt * 60); if (shake < 0.2) shake = 0;
    if (popT > 0) popT = Math.max(0, popT - dt); if (blockedT > 0) blockedT -= dt;
    if (coinComboT > 0) { coinComboT -= dt; if (coinComboT <= 0) coinCombo = 0; }
  }
  var lastT = 0;
  function frame(now) { var dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now; update(dt); render(); requestAnimationFrame(frame); }

  /* ---------- menu, kazerne, resultaat ---------- */
  var UPS = [
    { k: 'start', icon: '👥', name: 'Startleger', desc: 'Meer soldaten aan het begin', val: function (l) { return CF.startTroops(l) + ' soldaten'; } },
    { k: 'power', icon: '⚔️', name: 'Legerkracht', desc: 'Elke soldaat telt zwaarder mee', val: function (l) { return CF.power(l) + '× kracht'; } },
    { k: 'coin', icon: '🪙', name: 'Muntenbonus', desc: 'Meer munten per level', val: function (l) { return CF.coinMult(l) + '× munten'; } }
  ];
  function renderMenu() {
    $('menuCoins').textContent = '🪙 ' + save.coins + ' munten'; $('mode').value = save.mode;
    var grid = $('levels'); grid.innerHTML = ''; var done = 0;
    for (var n = 1; n <= NL; n++) {
      var st = save.stars[n] || 0; if (st) done++;
      var b = document.createElement('button'), lock = n > save.unlocked;
      b.className = 'lv' + (st ? ' done' : '') + (n === menuLevel ? ' on' : '') + (lock ? ' lock' : '') + (n % 10 === 0 || n === NL ? ' boss' : ''); b.setAttribute('role', 'option'); b.dataset.n = n;
      b.innerHTML = '<b>' + (lock ? '🔒' : n) + '</b><i>' + (st ? '★'.repeat(st) : '') + '</i>'; if (lock) b.disabled = true; grid.appendChild(b);
    }
    $('lvlCount').textContent = done + '/' + NL + ' gehaald · ' + WORLDS[Math.floor((menuLevel - 1) / 9) % WORLDS.length];
    $('start').textContent = 'Speel level ' + menuLevel; updateChips();
  }
  function showMenu() { state = 'menu'; menuLevel = Math.min(save.unlocked, Math.max(1, save.level)); renderMenu(); setOv(elMenu); var on = $('levels').querySelector('.on'); if (on) $('levels').scrollTop = Math.max(0, on.offsetTop - $('levels').offsetTop - 40); }
  function renderBase() {
    $('baseCoins').textContent = '🪙 ' + save.coins + ' munten'; var box = $('ups'); box.innerHTML = '';
    UPS.forEach(function (u) {
      var l = save.up[u.k], max = l >= CF.MAXLV, cost = CF.upCost(l), row = document.createElement('div'); row.className = 'up';
      var pips = ''; for (var i = 0; i < CF.MAXLV; i++) pips += '<i class="' + (i < l ? 'on' : '') + '"></i>';
      row.innerHTML = '<div class="ui">' + u.icon + '</div><div class="ut"><b>' + u.name + ' <span style="opacity:.7;font-weight:700">niv. ' + l + '</span></b><small>' + u.desc + '</small><small><strong>' + u.val(l) + (max ? ' (max)' : ' → ' + u.val(l + 1)) + '</strong></small><div class="pips">' + pips + '</div></div>';
      var btn = document.createElement('button'); btn.textContent = max ? 'MAX' : '🪙 ' + cost; btn.disabled = max || save.coins < cost; btn.dataset.k = u.k; row.appendChild(btn); box.appendChild(row);
    });
    updateChips();
  }
  function openBase(from) { baseFrom = from; renderBase(); setOv(elBase); }
  function buy(k) {
    var l = save.up[k], cost = CF.upCost(l); if (l >= CF.MAXLV || save.coins < cost) { SFX.nope(); return; }
    save.coins -= cost; save.up[k] = l + 1; persist(); SFX.buy(); renderBase();
  }
  function closeBase() {
    if (baseFrom === 'result') { setOv(elRes); }
    else if (baseFrom === 'game') { startLevel(level.n); }
    else showMenu();
  }
  $('levels').addEventListener('click', function (e) { var b = e.target.closest('.lv'); if (!b || b.disabled) return; menuLevel = +b.dataset.n; SFX.click(); renderMenu(); });
  $('start').addEventListener('click', function () { SFX.click(); startLevel(menuLevel); });
  $('mode').addEventListener('change', function (e) { save.mode = e.target.value; persist(); SFX.click(); });
  $('menuBase').addEventListener('click', function () { ensureAudio(); SFX.click(); openBase('menu'); });
  $('baseBack').addEventListener('click', function () { SFX.click(); closeBase(); });
  $('ups').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && !b.disabled) buy(b.dataset.k); });
  $('btnNext').addEventListener('click', function () {
    SFX.click(); var a = this.dataset.act;
    if (a === 'next') startLevel(level.n + 1); else if (a === 'again') startLevel(level.n); else showMenu();
  });
  $('btnAgain').addEventListener('click', function () { SFX.click(); startLevel(level.n); });
  $('resBase').addEventListener('click', function () { SFX.click(); openBase('result'); });
  $('resMenu').addEventListener('click', function () { SFX.click(); showMenu(); });
  $('btnMenu').addEventListener('click', function () { SFX.click(); showMenu(); });
  $('btnRestart').addEventListener('click', function () { SFX.click(); loadLevel(level.n); });
  $('btnBase').addEventListener('click', function () { if (state === 'run') { toast('Wacht tot de aanval klaar is', 1800); return; } SFX.click(); openBase('game'); });
  elMute.addEventListener('click', function () { save.muted = !save.muted; persist(); updateChips(); ensureAudio(); SFX.click(); });
  // ensure that "Opnieuw proberen" result button always sits above the link row
  $('btnAgain').classList.add('hidden');

  /* ---------- start ---------- */
  CF.getLevel(save.level, save.mode); // controleer en cache
  loadLevel(save.level); resize(); showMenu();
  requestAnimationFrame(function (t) { lastT = t; frame(t); });
  if (BOT) window.__cf = {
    CF: CF, save: save, get state() { return state; }, get run() { return run; }, get level() { return level; }, get path() { return path; }, get view() { return { S: S, OX: OX, OY: OY, W: W, H: H }; },
    play: function (n, mode) { if (mode) save.mode = mode; startLevel(n); },
    step: function (secs) { var n = Math.round(secs * 60); for (var i = 0; i < n; i++) update(1 / 60); },
    drawRoute: function (pts) { onDown({ x: BASE.x, y: BASE.y }); for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], d = CF.dist(a.x, a.y, b.x, b.y), k = Math.max(1, Math.ceil(d / 6)); for (var j = 1; j <= k; j++) onMove({ x: a.x + (b.x - a.x) * j / k, y: a.y + (b.y - a.y) * j / k }); } onUp(); }
  };
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !(save.musicOff); }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('commander');
    } catch (e) {}
  }
})();
