/* MergeBlox – 2048-achtige mergepuzzel voor CyX Arcade. Geen advertenties, geen paywalls. */
(function () {
  'use strict';
  var L = window.MBLogic;
  var KEY = 'freeapps.mergeblox.v1';
  var MODES = {
    normaal: { label: 'Normaal', n: 4, desc: 'Het klassieke 4×4-bord.', icon: '4×4' },
    groot: { label: 'Groot', n: 5, desc: '5×5: meer ruimte, grotere getallen.', icon: '5×5' },
    reuze: { label: 'Reuze', n: 6, desc: '6×6: een enorm bord, maar er komen twee blokjes per zet.', icon: '6×6' },
    tijd: { label: 'Tijdrace', n: 4, desc: '4×4 in 2 minuten. Haal de hoogste score!', icon: '2:00' }
  };
  var ORDER = ['normaal', 'groot', 'reuze', 'tijd'];
  var TIME_TOTAL = 120, SLIDE = 110, START_UNDO = 5, MAX_UNDO = 9, WIN = 2048;

  var $ = function (id) { return document.getElementById(id); };
  var elBoard = $('board'), elShake = $('shake'), elStage = $('stage'), elScore = $('score'), elBest = $('best'), elTime = $('time'), elTimeStat = $('timeStat'),
    elUndo = $('undo'), elUndoN = $('undoN'), elMute = $('mute'), elFx = $('fx'), elModeLine = $('modeLine'), elToast = $('toast');

  /* ---------- opslag ---------- */
  function loadSave() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!s || typeof s !== 'object') s = {};
    if (!MODES[s.mode]) s.mode = 'normaal';
    if (!s.best || typeof s.best !== 'object') s.best = {};
    if (!s.games || typeof s.games !== 'object') s.games = {};
    s.bestTile = +s.bestTile || 0; s.muted = !!s.muted; s.musicOff = !!s.musicOff;
    return s;
  }
  var save = loadSave();
  function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function serialize() {
    return { c: L.toValues(S.cells), score: S.score, undos: S.undos, stack: S.stack, won: S.won, over: S.over, timeUp: S.timeUp,
      timeLeft: Math.round(S.timeLeft * 10) / 10, started: S.started, moves: S.moves, rec: S.rec };
  }
  function persist() { if (!S) return; save.mode = S.mode; save.games[S.mode] = serialize(); writeSave(); }

  /* ---------- spelstatus ---------- */
  var S = null, tiles = {}, busy = false, pending = null, modal = false, streak = 0;
  var geom = { W: 300, gap: 10, cell: 60 };

  function startCount(n) { return n >= 6 ? 4 : n === 5 ? 3 : 2; }
  function spawnCount(n) { return n >= 6 ? 2 : 1; }

  function blank(mode) {
    var n = MODES[mode].n;
    return { mode: mode, n: n, cells: L.emptyBoard(n), score: 0, undos: START_UNDO, stack: [], won: false, over: false, timeUp: false,
      timeLeft: TIME_TOTAL, started: false, moves: 0, rec: false, maxTile: 0 };
  }
  function newGame(mode) {
    S = blank(mode); streak = 0; busy = false; pending = null;
    for (var i = 0; i < startCount(S.n); i++) L.spawn(S.cells);
    S.maxTile = L.maxTile(S.cells);
    persist(); renderAll(); updateHud();
  }
  function restore(mode) {
    var o = save.games[mode], n = MODES[mode].n;
    if (!o || !L.validValues(o.c, n)) return false;
    S = blank(mode);
    S.cells = L.fromValues(o.c); S.score = Math.max(0, +o.score || 0);
    S.undos = Math.min(MAX_UNDO, Math.max(0, o.undos == null ? START_UNDO : +o.undos));
    S.stack = (Array.isArray(o.stack) ? o.stack : []).filter(function (e) { return e && L.validValues(e.c, n); }).slice(-MAX_UNDO);
    S.won = !!o.won; S.over = !!o.over; S.timeUp = !!o.timeUp; S.started = !!o.started; S.moves = +o.moves || 0; S.rec = !!o.rec;
    S.timeLeft = o.timeLeft > 0 ? Math.min(TIME_TOTAL, +o.timeLeft) : (S.timeUp ? 0 : TIME_TOTAL);
    S.maxTile = L.maxTile(S.cells);
    if (!S.timeUp && !S.over && !L.canMove(S.cells, S.n)) S.over = true;
    streak = 0; busy = false; pending = null;
    return true;
  }
  function loadMode(mode) { if (!restore(mode)) newGame(mode); else { renderAll(); updateHud(); } }

  /* ---------- geluid ---------- */
  var ac = null, noiseBuf = null;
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
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function noise(dur, vol, delay, cutoff) {
    if (save.muted || !ac) return;
    try {
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
        var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      var t0 = ac.currentTime + (delay || 0), s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = cutoff || 1200;
      g.gain.setValueAtTime(vol || 0.1, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function mergeNote(step) { return 261.63 * Math.pow(2, PENTA[Math.min(PENTA.length - 1, Math.max(0, step))] / 12); }
  var SFX = {
    swipe: function () { noise(0.09, 0.05, 0, 900); },
    merge: function (i, v) {
      var f = mergeNote(i + Math.min(streak - 1, 4) + (v >= 128 ? 1 : 0)), d = i * 0.07;
      tone(f, 0.22, 'triangle', 0.2, null, d); tone(f * 2, 0.16, 'sine', 0.07, null, d);
    },
    spawn: function () { tone(520, 0.05, 'sine', 0.03); },
    nope: function () { tone(150, 0.1, 'square', 0.05, 0.7); },
    big: function () { tone(110, 0.3, 'sine', 0.3, 0.5); noise(0.2, 0.12, 0, 600); },
    undo: function () { tone(500, 0.18, 'triangle', 0.14, 0.5); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.18, null, i * 0.1); }); },
    over: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.35, 'sawtooth', 0.1, 0.9, i * 0.16); }); },
    tick: function () { tone(900, 0.05, 'square', 0.05); },
    tap: function () { tone(660, 0.06, 'sine', 0.1); }
  };

  /* ---------- afmetingen en tekenen ---------- */
  var PALETTE = {
    2: ['#ffe08a', '#ffc233', '#7a4300'], 4: ['#ffc46b', '#ff9a2e', '#6d3000'], 8: ['#ff9d78', '#ff6a3d', '#fff'], 16: ['#ff7a8c', '#ff3d5a', '#fff'],
    32: ['#ff5fb1', '#f0208f', '#fff'], 64: ['#d56bff', '#a22bd6', '#fff'], 128: ['#9a85ff', '#6247f0', '#fff'], 256: ['#6fa8ff', '#2f6cf0', '#fff'],
    512: ['#5ce1ff', '#12b6e6', '#06384a'], 1024: ['#6af2c0', '#12c98c', '#04382a'], 2048: ['#fff08a', '#ffc400', '#5a3a00'],
    4096: ['#ff8fe0', '#e320b5', '#fff'], 8192: ['#9bff7a', '#3bd62a', '#0c3a05']
  };
  function colors(v) { return PALETTE[v] || ['#444', '#111', '#fff']; }
  function fontFor(v, cell) {
    var len = String(v).length, k = [0, 0.56, 0.5, 0.42, 0.34, 0.28, 0.24, 0.2][Math.min(len, 7)];
    return Math.round(cell * k);
  }
  function styleTile(el, v) {
    var inn = el.firstChild, c = colors(v);
    inn.textContent = v; inn.style.background = 'linear-gradient(' + c[0] + ',' + c[1] + ')'; inn.style.color = c[2];
    inn.style.fontSize = fontFor(v, geom.cell) + 'px'; el.setAttribute('data-v', v);
  }
  function posXY(idx) {
    var c = idx % S.n, r = (idx / S.n) | 0;
    return { x: geom.gap + c * (geom.cell + geom.gap), y: geom.gap + r * (geom.cell + geom.gap) };
  }
  function setPos(el, idx) { var p = posXY(idx); el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'; }
  function mkTile(t, idx, cls) {
    var el = document.createElement('div'), inn = document.createElement('div');
    el.className = 'tile'; inn.className = 'in' + (cls ? ' ' + cls : ''); el.appendChild(inn);
    el.style.width = el.style.height = geom.cell + 'px';
    el.style.transition = 'none'; styleTile(el, t.v); setPos(el, idx);
    elBoard.appendChild(el); void el.offsetWidth; el.style.transition = '';
    tiles[t.id] = el; return el;
  }
  function layout() {
    if (!S) return;
    var w = elStage.clientWidth, h = elStage.clientHeight, W = Math.floor(Math.min(w, h, 480));
    if (W < 120) W = 120;
    var gap = Math.max(5, Math.round(W / (S.n * 7))), cell = (W - gap * (S.n + 1)) / S.n;
    geom = { W: W, gap: gap, cell: cell };
    elBoard.style.width = elBoard.style.height = W + 'px';
    var slots = elBoard.querySelectorAll('.slot');
    if (slots.length !== S.n * S.n) {
      for (var k = 0; k < slots.length; k++) slots[k].remove();
      for (var i = 0; i < S.n * S.n; i++) { var d = document.createElement('div'); d.className = 'slot'; elBoard.insertBefore(d, elBoard.firstChild); }
      slots = elBoard.querySelectorAll('.slot');
    }
    for (var j = 0; j < slots.length; j++) {
      var p = posXY(j); slots[j].style.width = slots[j].style.height = cell + 'px'; slots[j].style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
    }
    elBoard.style.borderRadius = Math.round(cell * 0.3) + 'px';
    for (var id in tiles) {
      var el = tiles[id]; el.style.transition = 'none'; el.style.width = el.style.height = cell + 'px';
      styleTile(el, +el.getAttribute('data-v')); el.firstChild.style.borderRadius = Math.round(cell * 0.2) + 'px';
    }
    // posities opnieuw: zoek tegel per index
    S.cells.forEach(function (t, idx) { if (t && tiles[t.id]) setPos(tiles[t.id], idx); });
    for (var q in tiles) { void tiles[q].offsetWidth; tiles[q].style.transition = ''; }
    elFx.width = innerWidth * dpr(); elFx.height = innerHeight * dpr();
  }
  function dpr() { return Math.min(2, window.devicePixelRatio || 1); }
  function clearTiles() { for (var id in tiles) tiles[id].remove(); tiles = {}; }
  function renderAll() {
    clearTiles();
    var old = elBoard.querySelectorAll('.slot'); for (var k = 0; k < old.length; k++) old[k].remove();
    layout();
    S.cells.forEach(function (t, i) { if (t) mkTile(t, i); });
    layout();
  }

  function fmt(n) { return String(n); }
  function updateHud() {
    var best = save.best[S.mode] || 0;
    elScore.textContent = fmt(S.score); elBest.textContent = fmt(Math.max(best, S.score));
    elUndoN.textContent = S.undos; elUndo.disabled = !(S.undos > 0 && S.stack.length > 0) || busy || S.timeUp;
    elMute.textContent = save.muted ? '🔇' : '🔊'; elMute.setAttribute('aria-pressed', save.muted ? 'true' : 'false');
    var timed = S.mode === 'tijd'; elTimeStat.classList.toggle('hidden', !timed); updateTime();
    elModeLine.textContent = MODES[S.mode].label + ' · ' + MODES[S.mode].n + '×' + MODES[S.mode].n + (timed ? ' · veeg om te starten' : ' · veeg om te spelen');
    if (timed && S.started) elModeLine.textContent = MODES[S.mode].label + ' · 4×4';
  }
  function updateTime() {
    var t = Math.max(0, Math.ceil(S.timeLeft)), m = (t / 60) | 0, s = t % 60;
    elTime.textContent = m + ':' + (s < 10 ? '0' : '') + s;
    elTimeStat.classList.toggle('low', S.mode === 'tijd' && S.started && !S.timeUp && t <= 10);
  }
  function bumpStat(id) { var e = $(id).parentNode; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

  /* ---------- effecten ---------- */
  var parts = [], rafOn = false, ctx = elFx.getContext('2d');
  function boardOrigin() { var r = elBoard.getBoundingClientRect(); return { x: r.left, y: r.top }; }
  function tileCenter(idx) { var o = boardOrigin(), p = posXY(idx); return { x: o.x + p.x + geom.cell / 2, y: o.y + p.y + geom.cell / 2 }; }
  function burst(idx, v, count) {
    var c = tileCenter(idx), col = colors(v), i;
    for (i = 0; i < count; i++) {
      var a = Math.random() * 6.283, sp = 120 + Math.random() * 320;
      parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: 0, max: 0.5 + Math.random() * 0.5, size: 4 + Math.random() * 7,
        color: Math.random() < 0.7 ? col[1] : col[0], sq: Math.random() < 0.5, rot: Math.random() * 6 });
    }
    if (v >= 256) parts.push({ x: c.x, y: c.y, ring: true, life: 0, max: 0.45, size: geom.cell * 0.5, color: col[0] });
    startFx();
  }
  function confetti() {
    var cols = ['#ffd23f', '#ff3d5a', '#5ce1ff', '#6af2c0', '#d56bff', '#ff9a2e'], i;
    for (i = 0; i < 160; i++) {
      parts.push({ x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.3, vx: (Math.random() - 0.5) * 700, vy: -300 - Math.random() * 500, life: 0, max: 1.4 + Math.random(),
        size: 5 + Math.random() * 7, color: cols[i % cols.length], sq: true, rot: Math.random() * 6 });
    }
    startFx();
  }
  function startFx() { if (!rafOn) { rafOn = true; last = performance.now(); requestAnimationFrame(fxLoop); } }
  var last = 0;
  function fxLoop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    var k = dpr(); ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(function (p) { return (p.life += dt) < p.max; });
    parts.forEach(function (p) {
      var f = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, f); ctx.fillStyle = ctx.strokeStyle = p.color;
      if (p.ring) { ctx.lineWidth = 5 * f + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + (1 - f) * 2.2), 0, 6.283); ctx.stroke(); return; }
      p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 6;
      if (p.sq) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, 6.283); ctx.fill(); }
    });
    ctx.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(fxLoop); else { rafOn = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  function shake(level) {
    var c = level >= 3 ? 's3' : level === 2 ? 's2' : 's1';
    elShake.classList.remove('s1', 's2', 's3'); void elShake.offsetWidth; elShake.classList.add(c);
  }
  function floatText(idx, text, cls, color) {
    var p = posXY(idx), d = document.createElement('div');
    d.className = 'float ' + (cls || ''); d.textContent = text;
    d.style.left = (p.x + geom.cell / 2) + 'px'; d.style.top = (p.y + geom.cell / 2) + 'px';
    d.style.fontSize = (cls === 'combo' ? Math.max(24, geom.cell * 0.5) : Math.max(16, geom.cell * 0.3)) + 'px'; d.style.color = color || '#fff';
    elBoard.appendChild(d); setTimeout(function () { d.remove(); }, 950);
  }
  function toast(msg) {
    elToast.textContent = msg; elToast.classList.remove('hidden'); elToast.style.animation = 'none'; void elToast.offsetWidth; elToast.style.animation = '';
    clearTimeout(toast.t); toast.t = setTimeout(function () { elToast.classList.add('hidden'); }, 1300);
  }
  var PRAISE = { 128: 'Mooi!', 256: 'Super!', 512: 'Geweldig!', 1024: 'Fantastisch!', 2048: 'MEGA!' };

  /* ---------- zetten ---------- */
  function setBusy(b) { busy = b; elUndo.disabled = !(S.undos > 0 && S.stack.length > 0) || busy || S.timeUp; }
  function doMove(dir) {
    if (!S || modal) return;
    if (busy) { pending = dir; return; }
    if (S.over || S.timeUp) return;
    ensureAudio();
    var res = L.move(S.cells, S.n, dir);
    if (!res.moved) { SFX.nope(); elBoard.classList.remove('nudge'); void elBoard.offsetWidth; elBoard.classList.add('nudge'); return; }
    S.stack.push({ c: L.toValues(S.cells), s: S.score }); if (S.stack.length > MAX_UNDO) S.stack.shift();
    if (S.mode === 'tijd' && !S.started) { S.started = true; lastTick = performance.now(); }
    setBusy(true); SFX.swipe();
    S.cells = res.cells; S.moves++;
    res.moves.forEach(function (m) { var el = tiles[m.id]; if (!el) return; if (m.removed) el.classList.add('gone'); setPos(el, m.to); });
    setTimeout(function () { finishMove(res); }, SLIDE);
  }
  function finishMove(res) {
    var prevBest = save.best[S.mode] || 0, bigMerge = 0, i, bestIdx = -1, bestV = 0;
    if (res.merges.length) streak++; else streak = 0;
    res.merges.forEach(function (m, k) {
      var rem = tiles[m.removedId]; if (rem) { rem.remove(); delete tiles[m.removedId]; }
      var el = tiles[m.id];
      if (el) {
        styleTile(el, m.v); var inn = el.firstChild; inn.classList.remove('pop', 'big', 'spawn'); void inn.offsetWidth; inn.classList.add(m.v >= 128 ? 'big' : 'pop');
      }
      SFX.merge(k, m.v);
      burst(m.to, m.v, m.v >= 512 ? 36 : m.v >= 128 ? 22 : m.v >= 32 ? 12 : 7);
      if (m.v > bigMerge) bigMerge = m.v;
      if (m.v > bestV) { bestV = m.v; bestIdx = m.to; }
      if (m.v > S.maxTile) {
        S.maxTile = m.v;
        if (m.v >= 128) {
          if (S.undos < MAX_UNDO) { S.undos++; toast('+1 terug voor je ' + m.v + '!'); }
          if (m.v > save.bestTile) { save.bestTile = m.v; }
          if (PRAISE[m.v]) floatText(m.to, PRAISE[m.v], 'combo', '#ffe066');
        }
      }
    });
    S.score += res.score;
    if (res.score) { floatText(bestIdx >= 0 ? bestIdx : 0, '+' + res.score, '', '#fff'); bumpStat('score'); }
    if (res.merges.length >= 2 || streak >= 4) {
      if (res.merges.length >= 2) floatText(res.merges[0].to, 'Combo ×' + res.merges.length, 'combo', '#ffe066');
    }
    if (bigMerge >= 1024) { shake(3); SFX.big(); } else if (bigMerge >= 256) { shake(2); SFX.big(); } else if (bigMerge >= 64 || res.merges.length >= 3) shake(1);
    if (S.score > prevBest) { if (!S.rec && prevBest > 0) toast('Nieuw record!'); S.rec = true; save.best[S.mode] = S.score; }
    // nieuwe blokjes
    for (i = 0; i < spawnCount(S.n); i++) {
      var sp = L.spawn(S.cells); if (!sp) break;
      mkTile(sp.tile, sp.index, 'spawn');
    }
    if (res.merges.length === 0) SFX.spawn();
    updateHud();
    var over = !L.canMove(S.cells, S.n);
    if (S.mode !== 'tijd' && !S.won && S.maxTile >= WIN) {
      S.won = true; if (over) S.over = true; persist(); setBusy(false); winDialog(); return;
    }
    if (over) { S.over = true; persist(); setBusy(false); updateHud(); setTimeout(showOver, 450); return; }
    persist(); setBusy(false);
    if (pending != null) { var d = pending; pending = null; doMove(d); }
  }

  function undo() {
    if (!S || busy || modal || S.timeUp || !(S.undos > 0 && S.stack.length)) return;
    ensureAudio();
    var e = S.stack.pop(); S.undos--; S.cells = L.fromValues(e.c); S.score = e.s; S.over = false; streak = 0; pending = null;
    SFX.undo(); renderAll(); persist(); updateHud();
  }

  /* ---------- dialogen en menu ---------- */
  function showDlg(title, text, buttons) {
    $('dlgTitle').textContent = title; $('dlgText').textContent = text;
    var box = $('dlgBtns'); box.innerHTML = '';
    buttons.forEach(function (b) {
      var x = document.createElement('button'); x.className = 'big ' + (b.cls || ''); x.textContent = b.label;
      x.addEventListener('click', function () { ensureAudio(); SFX.tap(); closeDlg(); b.fn && b.fn(); }); box.appendChild(x);
    });
    $('dlg').classList.remove('hidden'); modal = true;
  }
  function closeDlg() { $('dlg').classList.add('hidden'); modal = $('menu').classList.contains('hidden') ? false : true; }
  function winDialog() {
    SFX.win(); confetti(); persist();
    setTimeout(function () {
      showDlg('2048 bereikt! 🎉', 'Geweldig gedaan! Je score: ' + S.score + '.\nWil je doorgaan voor een nog hoger getal?', [
        { label: 'Doorgaan', fn: function () { if (S.over) showOver(); } },
        { label: 'Nieuw spel', cls: 'alt', fn: function () { newGame(S.mode); } }
      ]);
    }, 500);
  }
  function showOver() {
    if (!S.over && !S.timeUp) return;
    SFX.over();
    var timeUp = S.timeUp, best = save.best[S.mode] || 0, rec = S.rec && S.score >= best && S.score > 0;
    var txt = 'Score: ' + S.score + (rec ? ' – nieuw record! 🏆' : '') + '\nBeste: ' + Math.max(best, S.score) + '\nHoogste blokje: ' + S.maxTile;
    var btns = [];
    if (!timeUp && S.undos > 0 && S.stack.length) btns.push({ label: 'Zet terug (' + S.undos + ')', cls: 'ghost', fn: function () { undo(); } });
    btns.unshift({ label: 'Opnieuw', fn: function () { newGame(S.mode); } });
    btns.push({ label: 'Andere stand', cls: 'ghost', fn: function () { openMenu(); } });
    showDlg(timeUp ? 'Tijd is om!' : 'Geen zetten meer', txt, btns);
  }
  function askNew() {
    if (!S || modal) return;
    if (S.over || S.timeUp || S.moves === 0) { newGame(S.mode); return; }
    showDlg('Nieuw spel?', 'Je huidige spel gaat verloren.', [
      { label: 'Ja, nieuw spel', cls: 'alt', fn: function () { newGame(S.mode); } },
      { label: 'Nee, verder spelen', cls: 'ghost' }
    ]);
  }
  function openMenu() {
    persist();
    var box = $('modes'); box.innerHTML = '';
    ORDER.forEach(function (m) {
      var g = save.games[m], going = g && L.validValues(g.c, MODES[m].n) && g.moves > 0 && !g.over && !g.timeUp;
      var b = document.createElement('button'); b.className = 'mode' + (m === S.mode ? ' sel' : ''); b.setAttribute('role', 'listitem'); b.setAttribute('data-mode', m);
      b.innerHTML = '<span class="ms"></span><span><b></b><small></small><div class="sc"></div></span>';
      b.querySelector('.ms').textContent = MODES[m].icon; b.querySelector('b').textContent = MODES[m].label; b.querySelector('small').textContent = MODES[m].desc;
      b.querySelector('.sc').textContent = 'Beste: ' + (save.best[m] || 0) + (going ? ' · spel bezig' : '');
      b.addEventListener('click', function () { ensureAudio(); SFX.tap(); closeMenu(); if (m !== S.mode) { persist(); loadMode(m); if (S.over || S.timeUp) setTimeout(showOver, 300); } });
      box.appendChild(b);
    });
    $('menu').classList.remove('hidden'); modal = true;
  }
  function closeMenu() { $('menu').classList.add('hidden'); modal = !$('dlg').classList.contains('hidden'); }

  /* ---------- timer ---------- */
  var lastTick = 0;
  setInterval(function () {
    var now = performance.now(), dt = Math.min(1, (now - lastTick) / 1000); lastTick = now;
    if (!S || S.mode !== 'tijd' || !S.started || S.timeUp || S.over || modal || document.hidden) return;
    var before = Math.ceil(S.timeLeft);
    S.timeLeft = Math.max(0, S.timeLeft - dt); updateTime();
    if (Math.ceil(S.timeLeft) !== before && S.timeLeft > 0 && S.timeLeft <= 10) SFX.tick();
    if (S.timeLeft <= 0) { S.timeUp = true; S.over = false; pending = null; persist(); updateHud(); setTimeout(showOver, busy ? 300 : 100); }
  }, 100);

  /* ---------- invoer ---------- */
  var start = null;
  function inUi(t) { return t && t.closest && t.closest('button,a,.overlay'); }
  window.addEventListener('pointerdown', function (e) {
    if (modal || inUi(e.target)) { start = null; return; }
    start = { x: e.clientX, y: e.clientY, id: e.pointerId }; ensureAudio();
  });
  window.addEventListener('pointermove', function (e) {
    if (!start || e.pointerId !== start.id) return;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    start = null; doMove(dir);
  });
  window.addEventListener('pointerup', function () { start = null; });
  window.addEventListener('pointercancel', function () { start = null; });
  ['touchmove', 'gesturestart', 'dblclick'].forEach(function (n) { document.addEventListener(n, function (e) { if (!e.target.closest || !e.target.closest('.overlay')) e.preventDefault(); }, { passive: false }); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  var KEYS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3 };
  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.altKey) return;
    if ((e.ctrlKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); return; }
    if (e.ctrlKey) return;
    if (e.key in KEYS) { e.preventDefault(); doMove(KEYS[e.key]); }
    else if (e.key === 'u' || e.key === 'U') undo();
    else if (e.key === 'n' || e.key === 'N') askNew();
  });
  elUndo.addEventListener('click', undo);
  $('newBtn').addEventListener('click', function () { ensureAudio(); askNew(); });
  $('menuBtn').addEventListener('click', function () { ensureAudio(); if (!modal) { SFX.tap(); openMenu(); } });
  $('menuClose').addEventListener('click', function () { SFX.tap(); closeMenu(); });
  elMute.addEventListener('click', function () { ensureAudio(); save.muted = !save.muted; writeSave(); updateHud(); if (!save.muted) SFX.tap(); });
  window.addEventListener('resize', function () { if (S) { layout(); } });
  window.addEventListener('orientationchange', function () { setTimeout(layout, 200); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) persist(); else lastTick = performance.now(); });
  window.addEventListener('pagehide', persist);

  /* ---------- test-haken (handig voor tests) ---------- */
  window.MergeBlox = {
    get state() { return S; }, get save() { return save; }, get busy() { return busy; }, get modal() { return modal; },
    move: doMove, undo: undo, newGame: newGame, loadMode: loadMode, openMenu: openMenu, closeMenu: closeMenu,
    values: function () { return L.toValues(S.cells); },
    setBoard: function (vals, score) {
      S.cells = L.fromValues(vals); S.score = score || 0; S.maxTile = L.maxTile(S.cells); S.over = false; S.stack = []; renderAll(); persist(); updateHud();
    }
  };

  // service worker + update-melding: zie update-banner.js
  lastTick = performance.now();
  loadMode(save.mode);
  if (S.over || S.timeUp) setTimeout(showOver, 400);
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !(save.musicOff); }, set: function (on) { save.musicOff = !on; writeSave(); } });
      window.FAMusic.start('mergeblox');
    } catch (e) {}
  }
})();
