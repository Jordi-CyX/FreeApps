/* Patience (Klondike) – interface, slepen/tikken, geluid, muziek en opslag. De regels staan in logic.js (zonder DOM). */
(function () {
  'use strict';
  var L = window.SolitaireLogic, NAME = L.NAME, KEY = 'freeapps.solitaire.v1';
  var BOT = /[?&]bot=1/.test(location.search);
  function $(id) { return document.getElementById(id); }
  document.title = NAME + ' – CyX Arcade'; $('title').textContent = NAME;
  var SUITS = ['\u2665', '\u2666', '\u2663', '\u2660'], RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'V', 'H'];

  /* ---------- opslag ---------- */
  var save = { v: 1, muted: false, music: true, draw: 1, winnable: true, stats: { played: 0, won: 0, best: null }, game: null };
  function validState(s) {
    try {
      if (!s || !Array.isArray(s.stock) || !Array.isArray(s.waste) || !Array.isArray(s.f) || s.f.length !== 4 || !Array.isArray(s.t) || s.t.length !== 7) return false;
      var seen = {}, n = 0, ok = function (c) { if (!Number.isInteger(c) || c < 0 || c > 51 || seen[c]) return false; seen[c] = 1; n++; return true; };
      if (!s.stock.every(ok) || !s.waste.every(ok)) return false;
      for (var i = 0; i < 4; i++) { if (!Array.isArray(s.f[i]) || !s.f[i].every(ok)) return false; if (s.f[i].some(function (c, k) { return L.suit(c) !== i || L.rank(c) !== k + 1; })) return false; }
      for (var j = 0; j < 7; j++) { if (!Array.isArray(s.t[j]) || !s.t[j].every(function (o) { return o && ok(o.c); })) return false; }
      return n === 52;
    } catch (e) { return false; }
  }
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o || typeof o !== 'object') return;
      save.muted = !!o.muted; save.music = o.music !== false; save.draw = o.draw === 3 ? 3 : 1; save.winnable = o.winnable !== false;
      var st = o.stats || {};
      save.stats.played = Math.max(0, st.played | 0); save.stats.won = Math.max(0, Math.min(save.stats.played, st.won | 0));
      save.stats.best = (typeof st.best === 'number' && isFinite(st.best) && st.best > 0) ? Math.round(st.best) : null;
      if (o.game && validState(o.game.state)) {
        var g = o.game; g.state.draw = g.state.draw === 3 ? 3 : 1;
        g.hist = Array.isArray(g.hist) ? g.hist.filter(validState).slice(-400) : [];
        g.moves = Math.max(0, g.moves | 0); g.time = (typeof g.time === 'number' && isFinite(g.time) && g.time >= 0) ? g.time : 0;
        g.won = L.isWon(g.state); g.counted = !!g.counted;
        save.game = g;
      }
    } catch (e) {}
  })();
  function persist() {
    try {
      save.game = game ? { state: state, hist: hist.slice(-400), moves: moves, time: Math.round(elapsed), won: won, counted: counted, started: started } : null;
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch (e) {}
  }

  /* ---------- geluid (WebAudio, gegenereerd) ---------- */
  var ac = null;
  function ensureAudio() {
    try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended' && !document.hidden) ac.resume(); } catch (e) {}
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(660, 0.05, 'sine', 0.08); },
    card: function () { tone(900, 0.05, 'triangle', 0.12, 0.6); },
    flip: function () { tone(700, 0.06, 'triangle', 0.1, 1.3); },
    found: function () { tone(880, 0.1, 'triangle', 0.14); tone(1320, 0.16, 'triangle', 0.1, 0, 0.07); },
    nope: function () { tone(180, 0.16, 'square', 0.06, 0.7); },
    undo: function () { tone(520, 0.09, 'triangle', 0.12, 0.7); tone(390, 0.12, 'triangle', 0.1, 0.7, 0.07); },
    hint: function () { tone(990, 0.12, 'sine', 0.1); tone(1240, 0.16, 'sine', 0.09, 0, 0.1); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.17, 0, i * 0.11); }); tone(1568, 0.5, 'sine', 0.12, 0, 0.6); }
  };

  /* ---------- muziek: rustige, zelf gegenereerde lounge-loop (akkoorden, bas, melodietje) ---------- */
  var MUS = { on: false, timer: 0, next: 0, step: 0, gain: null };
  /* 8 maten van 8 achtsten; akkoordtonen (MIDI) en een eenvoudige melodie (0 = rust) */
  var CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [50, 53, 57, 60], [55, 59, 62, 65], [52, 55, 59, 62], [57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 64]];
  var BASS = [45, 41, 38, 43, 40, 45, 38, 43];
  var MEL = [[76, 0, 72, 0, 74, 0, 0, 71], [72, 0, 0, 69, 0, 72, 74, 0], [69, 0, 74, 0, 72, 0, 69, 0], [71, 0, 0, 74, 0, 71, 67, 0],
             [71, 0, 74, 0, 76, 0, 74, 0], [72, 0, 76, 0, 0, 74, 72, 0], [74, 0, 72, 0, 69, 0, 72, 0], [71, 0, 67, 0, 69, 0, 0, 0]];
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function mnote(m, t, dur, type, vol) {
    try {
      var o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = mtof(m);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(MUS.gain); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }
  function musicStep(step, t) {
    var bar = Math.floor(step / 8) % 8, b = step % 8, ch = CHORDS[bar];
    if (b === 0) { mnote(BASS[bar], t, 1.4, 'sine', 0.5); ch.forEach(function (m) { mnote(m, t, 2.6, 'triangle', 0.12); }); }
    if (b === 4) mnote(BASS[bar] + 7, t, 1.0, 'sine', 0.32);
    if (b === 2 || b === 6) ch.forEach(function (m) { mnote(m + 12, t, 0.5, 'sine', 0.05); });
    if (MEL[bar][b]) mnote(MEL[bar][b], t, 0.7, 'sine', 0.16);
  }
  function musicTick() {
    if (!MUS.on || !ac) return;
    var spb = 60 / 76 / 2; /* achtste bij 76 bpm */
    while (MUS.next < ac.currentTime + 0.3) { musicStep(MUS.step, Math.max(MUS.next, ac.currentTime + 0.02)); MUS.next += spb; MUS.step++; }
  }
  function musicStart() {
    if (!save.music || !ac || document.hidden || MUS.on) return;
    try {
      if (!MUS.gain) { MUS.gain = ac.createGain(); MUS.gain.connect(ac.destination); var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; MUS.gain.disconnect(); MUS.gain.connect(lp); lp.connect(ac.destination); }
      MUS.gain.gain.cancelScheduledValues(ac.currentTime); MUS.gain.gain.setValueAtTime(0.0001, ac.currentTime); MUS.gain.gain.exponentialRampToValueAtTime(0.07, ac.currentTime + 1.5);
      MUS.on = true; MUS.next = ac.currentTime + 0.1; musicTick(); MUS.timer = setInterval(musicTick, 120);
    } catch (e) {}
  }
  function musicStop() {
    MUS.on = false; clearInterval(MUS.timer);
    try { if (MUS.gain && ac) { MUS.gain.gain.cancelScheduledValues(ac.currentTime); MUS.gain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.15); } } catch (e) {}
  }

  /* ---------- toestand ---------- */
  var board = $('board'), fx = $('fx'), fxc = fx.getContext('2d');
  var state = null, game = false, hist = [], moves = 0, elapsed = 0, started = false, won = false, counted = false;
  var els = [], slots = {}, G = null, auto = null, busy = false, menuOpen = true, lastTick = 0, hintT = 0;
  for (var ci = 0; ci < 52; ci++) {
    var d = document.createElement('div'); d.className = 'pc'; d.dataset.c = ci;
    var r = L.rank(ci), s = SUITS[L.suit(ci)];
    d.innerHTML = '<span class="r">' + RANKS[r] + '</span><span class="s">' + s + '</span><span class="m">' + s + '</span>';
    if (L.red(ci)) d.classList.add('red');
    board.appendChild(d); els.push(d);
  }
  function mkSlot(cls, txt) { var e = document.createElement('div'); e.className = 'slot ' + cls; if (txt) e.dataset.s = txt; board.insertBefore(e, board.firstChild); return e; }
  slots.stock = mkSlot('recycle'); for (var fi = 0; fi < 4; fi++) slots['f' + fi] = mkSlot('fs', SUITS[fi]); for (var ti = 0; ti < 7; ti++) slots['t' + ti] = mkSlot('');

  /* ---------- indeling ---------- */
  function layout() {
    var W = window.innerWidth, H = window.innerHeight;
    var top = $('hud').getBoundingClientRect().bottom + 4, bot = $('bar').getBoundingClientRect().top - 4;
    var pad = W < 350 ? 4 : 8, gap = Math.max(3, Math.round(W * 0.012));
    var cw = Math.floor((W - 2 * pad - 6 * gap) / 7); cw = Math.min(cw, 92);
    var ch = Math.round(cw * 1.4);
    var total = 7 * cw + 6 * gap, x0 = Math.round((W - total) / 2);
    var colX = []; for (var i = 0; i < 7; i++) colX.push(x0 + i * (cw + gap));
    document.documentElement.style.setProperty('--cw', cw + 'px'); document.documentElement.style.setProperty('--ch', ch + 'px'); document.documentElement.style.setProperty('--cr', Math.max(4, Math.round(cw * 0.12)) + 'px');
    var topY = top, tabY = topY + ch + Math.round(gap * 1.6);
    G = { W: W, H: H, cw: cw, ch: ch, gap: gap, colX: colX, topY: topY, tabY: tabY, bot: bot, fanUp: Math.max(14, Math.round(ch * 0.3)), fanDn: Math.max(6, Math.round(ch * 0.13)), fanW: Math.round(cw * 0.28) };
    fx.width = W; fx.height = H;
    ['stock', 'waste'].concat([0, 1, 2, 3].map(function (i) { return 'f' + i; })).concat([0, 1, 2, 3, 4, 5, 6].map(function (i) { return 't' + i; }));
    place(slots.stock, colX[0], topY); for (var f = 0; f < 4; f++) place(slots['f' + f], colX[3 + f], topY); for (var t = 0; t < 7; t++) place(slots['t' + t], colX[t], tabY);
    render();
  }
  function place(e, x, y) { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = G.cw + 'px'; e.style.height = G.ch + 'px'; }
  window.addEventListener('resize', function () { layout(); });
  window.addEventListener('orientationchange', function () { setTimeout(layout, 200); });

  /* Positie van elke kaart berekenen */
  function positions() {
    var P = {}, z = 0, i, k;
    state.stock.forEach(function (c) { P[c] = { x: G.colX[0], y: G.topY, z: ++z, up: false, src: null }; });
    var wn = state.waste.length, show = state.draw === 3 ? Math.min(3, wn) : Math.min(1, wn);
    state.waste.forEach(function (c, idx) {
      var back = wn - 1 - idx, off = back < show ? (show - 1 - back) : 0;
      P[c] = { x: G.colX[1] + off * G.fanW, y: G.topY, z: ++z, up: true, src: idx === wn - 1 ? { p: 'w' } : null, hide: back >= show };
    });
    for (i = 0; i < 4; i++) state.f[i].forEach(function (c, k2) { P[c] = { x: G.colX[3 + i], y: G.topY, z: ++z, up: true, src: k2 === state.f[i].length - 1 ? { p: 'f', i: i } : null }; });
    for (i = 0; i < 7; i++) {
      var col = state.t[i], y = G.tabY, avail = G.bot - G.tabY - G.ch, ups = 0, dns = 0;
      for (k = 0; k < col.length - 1; k++) { if (col[k].up) ups++; else dns++; }
      var fu = G.fanUp, fd = G.fanDn, need = ups * fu + dns * fd;
      if (need > avail && need > 0) { var sc = Math.max(0.35, avail / need); fu = Math.max(12, fu * sc); fd = Math.max(4, fd * sc); if (ups * fu + dns * fd > avail) { fu = avail * fu / (ups * fu + dns * fd || 1); fd = avail * fd / (ups * fd + dns * fd || 1); } }
      for (k = 0; k < col.length; k++) {
        var o = col[k];
        P[o.c] = { x: G.colX[i], y: Math.round(y), z: ++z, up: o.up, src: o.up ? { p: 't', i: i, k: k } : null, sm: k < col.length - 1 };
        if (k < col.length - 1) y += o.up ? fu : fd;
      }
    }
    return P;
  }
  var POS = {};
  function render(skip) {
    if (!state) return;
    POS = positions();
    for (var c = 0; c < 52; c++) {
      var p = POS[c], e = els[c];
      if (skip && skip.indexOf(c) >= 0) continue;
      e.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)';
      e.style.zIndex = p.z; e.style.visibility = p.hide ? 'hidden' : '';
      e.classList.toggle('back', !p.up); e.classList.toggle('sm', !!p.sm);
    }
    slots.stock.classList.toggle('recycle', !state.stock.length && state.waste.length > 0);
    updateUI();
  }
  function fmt(t) { t = Math.floor(t); var m = Math.floor(t / 60), s = t % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function updateUI() {
    $('time').textContent = fmt(elapsed); $('moves').textContent = 'Zetten ' + moves;
    $('btnUndo').disabled = !hist.length || won || !!auto;
    $('btnHint').disabled = won || !!auto;
    var canAuto = state && !won && !auto && L.allFaceUp(state) && !menuOpen;
    $('btnAuto').classList.toggle('hidden', !canAuto); document.body.classList.toggle('autoc', !!canAuto);
    $('mute').innerHTML = save.muted ? '&#128263;' : '&#128266;';
    $('music').setAttribute('aria-pressed', String(save.music));
    $('draw1').classList.toggle('on', save.draw === 1); $('draw3').classList.toggle('on', save.draw === 3);
    $('winOnly').setAttribute('aria-pressed', String(save.winnable)); $('winOnly').querySelector('b').textContent = save.winnable ? 'aan' : 'uit';
    $('menuMusic').setAttribute('aria-pressed', String(save.music)); $('menuMusic').querySelector('b').textContent = save.music ? 'aan' : 'uit';
    $('stPlayed').textContent = save.stats.played; $('stWon').textContent = save.stats.won; $('stBest').textContent = save.stats.best ? fmt(save.stats.best) : '\u2013';
    var resumable = game && !won && moves > 0;
    $('cont').classList.toggle('hidden', !resumable); $('start').textContent = resumable ? 'Nieuw spel' : 'Spelen';
  }
  var toastT = 0;
  function toast(msg, ms) { var t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.add('hidden'); }, ms || 2200); }

  /* ---------- spelverloop ---------- */
  function newGame() {
    var draw = save.draw, seed;
    if (save.winnable) seed = L.winnableSeed(draw);
    else seed = (Math.random() * 4294967295) >>> 0 || 1;
    state = L.deal(seed, draw); game = true; hist = []; moves = 0; elapsed = 0; started = false; won = false; counted = false;
    stopAuto(); clearFx(); setOverlay($('result'), false); setOverlay($('menu'), false);
    save.stats.played++; persist(); render();
    toast(save.winnable ? 'Nieuw winbaar spel (trek ' + draw + ')' : 'Nieuw spel (trek ' + draw + ')', 1800);
  }
  function snapshot() { hist.push(L.clone(state)); if (hist.length > 400) hist.shift(); }
  function begin() { if (!started) { started = true; lastTick = performance.now(); } }
  function apply(n, sound) {
    snapshot(); state = n; moves++; begin();
    if (sound === 'found') SFX.found(); else SFX.card();
    render(); persist(); checkWin();
  }
  function doDraw() {
    if (won || auto || !L.canDraw(state)) { if (!won) SFX.nope(); return; }
    var n = L.drawStock(state); snapshot(); state = n; moves++; begin(); SFX.flip(); render(); persist();
  }
  function doMove(src, dst) {
    var n = L.move(state, src, dst); if (!n) return false;
    apply(n, dst.p === 'f' ? 'found' : null); return true;
  }
  function undo() {
    if (!hist.length || won || auto) return;
    state = hist.pop(); moves = Math.max(0, moves - 1); SFX.undo(); clearHint(); render(); persist();
  }
  function checkWin() {
    if (won || !L.isWon(state)) { maybeAuto(); return; }
    won = true; stopAuto(); save.stats.won++;
    var t = Math.round(elapsed); if (!save.stats.best || t < save.stats.best) save.stats.best = Math.max(1, t);
    persist(); SFX.win(); startWinAnim();
    setTimeout(function () { $('resSub').textContent = 'Tijd ' + fmt(elapsed) + ' · ' + moves + ' zetten' + (save.stats.best ? ' · Beste tijd ' + fmt(save.stats.best) : ''); setOverlay($('result'), true); }, 2600);
    updateUI();
  }
  function maybeAuto() { updateUI(); }

  /* automatisch afmaken */
  function stopAuto() { if (auto) { clearInterval(auto); auto = null; } updateUI(); }
  function startAuto() {
    if (auto || won || !L.allFaceUp(state)) return;
    SFX.click();
    auto = setInterval(function () {
      var m = L.autoStep(state);
      if (!m) { stopAuto(); return; }
      if (m.draw) { var n = L.drawStock(state); if (!n) { stopAuto(); return; } snapshot(); state = n; moves++; SFX.flip(); render(); }
      else { var n2 = L.move(state, m.src, m.dst); if (!n2) { stopAuto(); return; } snapshot(); state = n2; moves++; SFX.found(); render(); }
      if (L.isWon(state)) { stopAuto(); persist(); checkWin(); }
    }, 140);
    updateUI();
  }

  /* hint */
  function clearHint() { clearTimeout(hintT); els.forEach(function (e) { e.classList.remove('hint'); }); document.querySelectorAll('.hintTo').forEach(function (e) { e.classList.remove('hintTo'); }); }
  function showHint() {
    if (won || auto) return;
    clearHint(); var h = L.hint(state);
    if (!h) { toast('Geen zet gevonden. Probeer ongedaan maken of een nieuw spel.'); SFX.nope(); return; }
    SFX.hint();
    if (h.draw) { slots.stock.classList.add('hintTo'); if (state.stock.length) els[state.stock[state.stock.length - 1]].classList.add('hint'); hintT = setTimeout(function () { slots.stock.classList.remove('hintTo'); clearHint(); }, 2000); toast(state.stock.length ? 'Hint: tik op de stapel om te trekken.' : 'Hint: tik op de lege stapel om opnieuw te delen.', 2000); return; }
    var cards = L.pick(state, h.src); cards.forEach(function (c) { els[c].classList.add('hint'); });
    var tgt;
    if (h.dst.p === 'f') { var f = state.f[h.dst.i]; tgt = f.length ? els[f[f.length - 1]] : slots['f' + h.dst.i]; }
    else { var col = state.t[h.dst.i]; tgt = col.length ? els[col[col.length - 1].c] : slots['t' + h.dst.i]; }
    tgt.classList.add('hintTo');
    hintT = setTimeout(clearHint, 2000);
  }

  /* ---------- invoer: tikken en slepen ---------- */
  var drag = null;
  function srcOf(c) { return POS[c] ? POS[c].src : null; }
  function colAt(x) { var best = -1, bd = 1e9; for (var i = 0; i < 7; i++) { var d = Math.abs(x - (G.colX[i] + G.cw / 2)); if (d < bd) { bd = d; best = i; } } return bd < G.cw * 0.75 ? best : -1; }
  function dropTarget(src, x, y) {
    /* zoek doel onder het punt: eerst fundering (bovenste rij), anders tableau-kolom */
    if (y < G.tabY - 2 && y > G.topY - G.ch * 0.3) {
      for (var f = 0; f < 4; f++) { var fx0 = G.colX[3 + f]; if (x >= fx0 - G.gap / 2 && x <= fx0 + G.cw + G.gap / 2 && L.canMove(state, src, { p: 'f', i: f })) return { p: 'f', i: f }; }
    }
    var c = colAt(x);
    if (c >= 0 && L.canMove(state, src, { p: 't', i: c })) return { p: 't', i: c };
    /* ook: laat los ergens op een kaart van een kolom */
    for (var i = 0; i < 7; i++) { var col = state.t[i]; for (var k = 0; k < col.length; k++) { var p = POS[col[k].c]; if (x >= p.x && x <= p.x + G.cw && y >= p.y && y <= p.y + G.ch && L.canMove(state, src, { p: 't', i: i })) return { p: 't', i: i }; } }
    return null;
  }
  function inStock(x, y) { return x >= G.colX[0] - 4 && x <= G.colX[0] + G.cw + G.gap / 2 && y >= G.topY - 4 && y <= G.topY + G.ch + 4; }
  board.addEventListener('pointerdown', function (e) {
    if (menuOpen || won || auto || !state) return;
    ensureAudio(); musicStart(); clearHint();
    var x = e.clientX, y = e.clientY;
    if (inStock(x, y)) { drag = { stock: true, x: x, y: y }; return; }
    var el = e.target.closest ? e.target.closest('.pc') : null; if (!el) return;
    var c = +el.dataset.c, src = srcOf(c); if (!src) return;
    var cards = L.pick(state, src); if (!cards) return;
    drag = { c: c, src: src, cards: cards, x: x, y: y, moved: false, id: e.pointerId, ox: x - POS[c].x, oy: y - POS[c].y };
    try { board.setPointerCapture(e.pointerId); } catch (er) {}
  });
  board.addEventListener('pointermove', function (e) {
    if (!drag || drag.stock) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 8) return;
    drag.moved = true;
    drag.cards.forEach(function (c, i) { var p = POS[c], el = els[c]; el.classList.add('drag'); el.style.zIndex = 500 + i; el.style.transform = 'translate(' + Math.round(p.x + dx) + 'px,' + Math.round(p.y + dy) + 'px)'; });
  });
  function endDrag(e) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.stock) { if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 12) doDraw(); return; }
    if (d.moved) {
      d.cards.forEach(function (c) { els[c].classList.remove('drag'); });
      /* doel bepalen met het midden van de gesleepte kaart */
      var p = POS[d.c], cx = p.x + (e.clientX - d.x) + G.cw / 2, cy = p.y + (e.clientY - d.y) + G.ch / 3;
      var dst = dropTarget(d.src, cx, cy);
      if (dst && doMove(d.src, dst)) return;
      render(); if (dst === null && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 20) SFX.nope();
      return;
    }
    tap(d.src, d.c);
  }
  board.addEventListener('pointerup', endDrag);
  board.addEventListener('pointercancel', function (e) { if (drag && !drag.stock) { drag.cards.forEach(function (c) { els[c].classList.remove('drag'); }); } drag = null; render(); });
  function tap(src, c) {
    var r = L.autoMove(state, src);
    if (r) { apply(r.state, r.dst.p === 'f' ? 'found' : null); return; }
    SFX.nope(); var el = els[c]; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); setTimeout(function () { el.classList.remove('nope'); }, 320);
  }
  board.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  /* dubbeltik op een kaart: naar de fundering als dat kan */
  board.addEventListener('dblclick', function (e) { e.preventDefault(); });

  /* ---------- win-animatie: kaarten stuiteren van de stapels ---------- */
  var parts = [], fxRun = false, fxT = 0;
  function clearFx() { parts = []; fxRun = false; fxc.clearRect(0, 0, fx.width, fx.height); }
  function startWinAnim() {
    parts = []; fxRun = true; fxT = 0;
    var order = []; for (var r = 13; r >= 1; r--) for (var s = 0; s < 4; s++) order.push(((r - 1) << 2) | s);
    order.forEach(function (c, i) { setTimeout(function () { if (!fxRun) return; var p = POS[c]; parts.push({ c: c, x: p.x, y: p.y, vx: (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 3) * (G.cw / 44), vy: -2 - Math.random() * 3 }); els[c].style.visibility = 'hidden'; }, i * 70); });
    requestAnimationFrame(fxFrame);
    setTimeout(function () { if (won) { fxRun = false; } }, 9000);
  }
  function drawCardFace(c, x, y) {
    var w = G.cw, h = G.ch; fxc.save(); fxc.translate(x, y);
    fxc.fillStyle = '#fffdf7'; fxc.strokeStyle = 'rgba(0,0,0,.3)'; fxc.lineWidth = 1;
    fxc.beginPath(); if (fxc.roundRect) fxc.roundRect(0, 0, w, h, 5); else fxc.rect(0, 0, w, h); fxc.fill(); fxc.stroke();
    fxc.fillStyle = L.red(c) ? '#d3202f' : '#1b1b1b'; fxc.font = '900 ' + Math.round(w * 0.44) + 'px sans-serif'; fxc.textBaseline = 'top'; fxc.fillText(RANKS[L.rank(c)], w * 0.07, h * 0.04);
    fxc.font = Math.round(w * 0.6) + 'px sans-serif'; fxc.textAlign = 'center'; fxc.textBaseline = 'bottom'; fxc.fillText(SUITS[L.suit(c)], w / 2, h * 0.94);
    fxc.restore();
  }
  function fxFrame() {
    if (!fxRun && !parts.length) { fxc.clearRect(0, 0, fx.width, fx.height); return; }
    fxc.clearRect(0, 0, fx.width, fx.height);
    parts.forEach(function (p) {
      drawCardFace(p.c, p.x, p.y);
      if (!fxRun) return;
      p.x += p.vx; p.y += p.vy; p.vy += 0.35;
      if (p.y + G.ch > G.H) { p.y = G.H - G.ch; p.vy = -p.vy * 0.78; }
      if (p.x < -G.cw || p.x > G.W) { p.x = Math.random() * (G.W - G.cw); p.y = 0; }
    });
    if (fxRun) parts = parts.filter(function (p) { return true; });
    requestAnimationFrame(fxFrame);
  }

  /* ---------- overlays en knoppen ---------- */
  function setOverlay(el, on) { el.classList.toggle('hidden', !on); menuOpen = !$('menu').classList.contains('hidden'); document.body.classList.toggle('ov', menuOpen || !$('result').classList.contains('hidden')); updateUI(); }
  function showMenu() { stopAuto(); setOverlay($('result'), false); setOverlay($('menu'), true); persist(); }
  $('start').addEventListener('click', function () { ensureAudio(); musicStart(); newGame(); });
  $('cont').addEventListener('click', function () { ensureAudio(); musicStart(); SFX.click(); setOverlay($('menu'), false); lastTick = performance.now(); });
  $('btnNew').addEventListener('click', function () { ensureAudio(); musicStart(); newGame(); });
  $('btnAgain').addEventListener('click', function () { ensureAudio(); newGame(); });
  $('resMenu').addEventListener('click', function () { SFX.click(); showMenu(); });
  $('btnMenu').addEventListener('click', function () { ensureAudio(); SFX.click(); showMenu(); });
  $('btnUndo').addEventListener('click', function () { ensureAudio(); undo(); });
  $('btnHint').addEventListener('click', function () { ensureAudio(); showHint(); });
  $('btnAuto').addEventListener('click', function () { ensureAudio(); startAuto(); });
  $('btnUndo').addEventListener('pointerdown', function () {});
  function setDraw(n) { save.draw = n; persist(); SFX.click(); updateUI(); }
  $('draw1').addEventListener('click', function () { ensureAudio(); setDraw(1); });
  $('draw3').addEventListener('click', function () { ensureAudio(); setDraw(3); });
  $('winOnly').addEventListener('click', function () { ensureAudio(); save.winnable = !save.winnable; persist(); SFX.click(); updateUI(); });
  function toggleMusic() { ensureAudio(); save.music = !save.music; persist(); SFX.click(); if (save.music) musicStart(); else musicStop(); updateUI(); }
  $('music').addEventListener('click', toggleMusic);
  $('menuMusic').addEventListener('click', toggleMusic);
  $('mute').addEventListener('click', function () { ensureAudio(); save.muted = !save.muted; persist(); updateUI(); SFX.click(); });

  /* timer + verbergen */
  setInterval(function () {
    var now = performance.now();
    if (started && !won && !menuOpen && !document.hidden) elapsed += Math.min(2, (now - lastTick) / 1000);
    lastTick = now;
    if (started) $('time').textContent = fmt(elapsed);
  }, 500);
  document.addEventListener('visibilitychange', function () {
    lastTick = performance.now();
    if (document.hidden) { musicStop(); persist(); try { if (ac) ac.suspend(); } catch (e) {} }
    else { try { if (ac && ac.state === 'suspended') ac.resume(); } catch (e) {} musicStart(); }
  });
  window.addEventListener('pagehide', persist);
  /* muziek pas na de eerste tik (browserregel), en alleen als hij aan staat */
  document.addEventListener('pointerdown', function () { ensureAudio(); musicStart(); }, true);

  /* ---------- start ---------- */
  if (save.game) { var g = save.game; state = g.state; game = true; hist = g.hist; moves = g.moves; elapsed = g.time; started = !!g.started || moves > 0; won = g.won; counted = g.counted; }
  else { state = L.deal(L.winnableSeed(save.draw), save.draw); game = false; }
  layout(); setOverlay($('menu'), true);
  if (won) { $('resSub').textContent = 'Tijd ' + fmt(elapsed) + ' · ' + moves + ' zetten'; }

  if (BOT) window.__sol = {
    state: function () { return { s: L.clone(state), moves: moves, time: Math.round(elapsed), won: won, hist: hist.length, menu: menuOpen, auto: !!auto, music: save.music, musicOn: MUS.on, draw: save.draw, winnable: save.winnable, stats: JSON.parse(JSON.stringify(save.stats)), allUp: L.allFaceUp(state), game: game }; },
    cardPos: function (c) { var p = POS[c]; return p ? { x: p.x + G.cw / 2, y: p.y + (p.sm ? Math.min(8, G.fanUp / 2) : G.ch / 2), src: p.src } : null; },
    stockPos: function () { return { x: G.colX[0] + G.cw / 2, y: G.topY + G.ch / 2 }; },
    pilePos: function (dst) { if (dst.p === 'f') return { x: G.colX[3 + dst.i] + G.cw / 2, y: G.topY + G.ch / 2 }; var col = state.t[dst.i]; var y = col.length ? POS[col[col.length - 1].c].y : G.tabY; return { x: G.colX[dst.i] + G.cw / 2, y: y + G.ch / 2 }; },
    newGame: function (seed, draw) { state = L.deal(seed, draw || save.draw); game = true; hist = []; moves = 0; elapsed = 0; started = false; won = false; stopAuto(); clearFx(); setOverlay($('result'), false); setOverlay($('menu'), false); render(); },
    solve: function () { return L.solve(state, 400); },
    autoMove: function (src) { return L.autoTarget(state, src); },
    apply: function (m) { if (m.draw) { var n = L.drawStock(state); if (!n) return false; snapshot(); state = n; } else { var n2 = L.move(state, m.src, m.dst); if (!n2) return false; snapshot(); state = n2; } moves++; begin(); render(); persist(); checkWin(); return true; }
  };
})();
