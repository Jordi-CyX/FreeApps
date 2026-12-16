/* Mine Grid – interface, invoer, geluid, muziek en opslag. De regels staan in logic.js (zonder DOM). */
(function () {
  'use strict';
  var GAME_NAME = 'Mine Grid';           /* weergavenaam: hier aanpassen om de game te hernoemen (definitieve naam: Mine Grid) */
  var MS = window.MSLogic, KEY = 'freeapps.minesweeper.v1';
  var BOT = /[?&]bot=1/.test(location.search);
  function $(id) { return document.getElementById(id); }
  document.title = GAME_NAME + ' – CyX Arcade'; $('title').textContent = GAME_NAME;
  var mt = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (mt) mt.content = GAME_NAME;

  /* ---------- opslag ---------- */
  var save = { v: 1, diff: 'easy', noGuess: true, muted: false, music: true, flagMode: false, best: { easy: 0, normal: 0, hard: 0 }, wins: { easy: 0, normal: 0, hard: 0 } };
  function posInt(x, max) { x = typeof x === 'number' ? x : NaN; return isFinite(x) && x > 0 ? Math.min(max, Math.floor(x)) : 0; }
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o || typeof o !== 'object') return;
      if (MS.DIFFS[o.diff]) save.diff = o.diff;
      if (typeof o.noGuess === 'boolean') save.noGuess = o.noGuess;
      save.muted = o.muted === true; if (typeof o.music === 'boolean') save.music = o.music;
      save.flagMode = o.flagMode === true;
      ['easy', 'normal', 'hard'].forEach(function (d) {
        if (o.best && typeof o.best === 'object') save.best[d] = posInt(o.best[d], 36000);
        if (o.wins && typeof o.wins === 'object') save.wins[d] = posInt(o.wins[d], 1e6);
      });
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function fmt(s) { s = Math.max(0, Math.floor(s)); var m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }

  /* ---------- geluid (WebAudio, gegenereerd) ---------- */
  var ac = null, noiseBuf = null, master = null;
  function ensureAudio() {
    try {
      if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) { ac = new C(); master = ac.createGain(); master.gain.value = 1; master.connect(ac.destination); } }
      if (ac && ac.state === 'suspended' && !document.hidden) ac.resume();
    } catch (e) {}
    startMusic();
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, vol, freq) {
    if (save.muted || !ac) return;
    try {
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.8, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      var t0 = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 800, t0); f.frequency.exponentialRampToValueAtTime(80, t0 + dur);
      g.gain.setValueAtTime(vol || 0.25, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0 + dur);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(660, 0.05, 'sine', 0.08); },
    dig: function (n) { tone(380 + Math.min(n, 12) * 12, 0.07, 'triangle', 0.11, 1.3); },
    flag: function () { tone(740, 0.07, 'sine', 0.12, 1.2); tone(980, 0.08, 'sine', 0.09, 0, 0.05); },
    unflag: function () { tone(600, 0.08, 'sine', 0.1, 0.7); },
    boom: function () { noise(0.6, 0.35, 900); tone(120, 0.5, 'sawtooth', 0.12, 0.4); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.16, 0, i * 0.11); }); }
  };

  /* ---------- muziek: eigen, procedureel (lichte tuindeun in C-pentatoniek, melodietje + bas) ---------- */
  var MUS = {
    on: false, timer: null, next: 0, step: 0, gain: null,
    /* 32 achtsten melodie (MIDI, 0 = rust) en 8 kwartnoten bas, per 4 maten */
    mel: [76, 0, 79, 81, 79, 0, 76, 74, 72, 0, 74, 76, 74, 0, 0, 0, 79, 0, 81, 84, 81, 79, 76, 0, 74, 76, 74, 72, 69, 0, 72, 0],
    bass: [48, 48, 45, 43, 48, 52, 43, 48],
    midi: function (m) { return 440 * Math.pow(2, (m - 69) / 12); },
    note: function (m, t, dur, type, vol) {
      var o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = this.midi(m);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.gain); o.start(t); o.stop(t + dur + 0.05);
    },
    tick: function () {
      if (!ac || !MUS.on) return;
      var eighth = 60 / 104 / 2;
      if (MUS.next < ac.currentTime) MUS.next = ac.currentTime + 0.05;
      while (MUS.next < ac.currentTime + 0.25) {
        var s = MUS.step % 32, m = MUS.mel[s];
        if (m) MUS.note(m, MUS.next, eighth * 1.6, 'triangle', 0.055);
        if (s % 2 === 0) MUS.note(MUS.bass[(s / 2) % 8], MUS.next, eighth * 1.8, 'sine', 0.07);
        MUS.next += eighth; MUS.step++;
      }
    }
  };
  function startMusic() {
    if (!ac || !save.music || document.hidden || MUS.on) return;
    if (!MUS.gain) { MUS.gain = ac.createGain(); MUS.gain.gain.value = 0.8; MUS.gain.connect(master); }
    MUS.on = true; MUS.next = ac.currentTime + 0.1; MUS.tick(); MUS.timer = setInterval(MUS.tick, 90);
  }
  function stopMusic() { MUS.on = false; if (MUS.timer) { clearInterval(MUS.timer); MUS.timer = null; } }

  /* ---------- spel ---------- */
  var g = null, cells = [], tStart = 0, elapsed = 0, timerId = null, ended = false;
  var board = $('board'), wrap = $('boardWrap'), elMenu = $('menu'), elRes = $('result');
  var menuDiff = save.diff;

  function setOverlay(el, on) { el.classList.toggle('hidden', !on); document.body.classList.toggle('ov', !elMenu.classList.contains('hidden') || !elRes.classList.contains('hidden')); }

  function newGame() {
    var d = MS.DIFFS[save.diff];
    g = MS.newGame(save.diff, d.noGuess && save.noGuess);
    ended = false; elapsed = 0; stopTimer();
    $('diffLbl').textContent = d.name;
    buildBoard(); render(); updateStats();
    setOverlay(elRes, false); setOverlay(elMenu, false);
  }
  function buildBoard() {
    board.innerHTML = ''; cells = [];
    board.style.gridTemplateColumns = 'repeat(' + g.w + ', var(--cs))';
    for (var i = 0; i < g.w * g.h; i++) {
      var b = document.createElement('button'); b.className = 'cell'; b.dataset.i = i; b.setAttribute('role', 'gridcell');
      var x = i % g.w, y = (i - x) / g.w; if ((x + y) % 2) b.dataset.alt = 1;
      board.appendChild(b); cells.push(b);
    }
    layout();
  }
  function layout() {
    if (!g) return;
    var aw = wrap.clientWidth - 12 - 12, ah = wrap.clientHeight - 8 - 12;
    var fit = Math.floor(Math.min((aw - 2 * (g.w - 1)) / g.w, (ah - 2 * (g.h - 1)) / g.h));
    var cs = Math.max(28, fit);
    board.style.setProperty('--cs', cs + 'px');
    document.body.classList.toggle('scroll', cs * g.h + 2 * (g.h - 1) > ah);
  }
  function render() {
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i], cls = 'cell';
      if (g.open[i]) {
        cls += ' o' + (c.dataset.alt ? ' alt' : '');
        if (g.mine[i]) cls += ' m' + (i === g.boom ? ' boom' : '');
        else if (g.num[i]) { cls += ' n' + g.num[i]; c.textContent = g.num[i]; }
      } else if (g.over && !g.won && g.mine[i] && !g.flag[i]) cls += ' o m';
      else if (g.flag[i]) { cls += ' f'; if (g.over && !g.won && !g.mine[i]) cls += ' wrong'; }
      if (c.className !== cls) c.className = cls;
      if (!(g.open[i] && !g.mine[i] && g.num[i])) c.textContent = '';
    }
  }
  function updateStats() {
    $('minesLeft').querySelector('b').textContent = g.mines - MS.flagsPlaced(g);
    $('timer').querySelector('b').textContent = fmt(elapsed);
    var fb = $('btnFlag'); fb.setAttribute('aria-pressed', save.flagMode ? 'true' : 'false'); fb.querySelector('u').textContent = save.flagMode ? 'aan' : 'uit';
    $('mute').textContent = save.muted ? '🔇' : '🔊';
    $('music').setAttribute('aria-pressed', save.music ? 'true' : 'false');
  }
  function startTimer() { if (timerId) return; tStart = Date.now() - elapsed * 1000; timerId = setInterval(function () { elapsed = Math.min(5999, Math.floor((Date.now() - tStart) / 1000)); $('timer').querySelector('b').textContent = fmt(elapsed); }, 250); }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  function afterMove(r) {
    if (r.type === 'none') return;
    if (g.started) startTimer();
    if (r.type === 'boom') { stopTimer(); ended = true; SFX.boom(); render(); updateStats(); setTimeout(function () { showResult(false); }, 900); return; }
    if (r.type === 'win') {
      stopTimer(); ended = true; SFX.win();
      var d = g.diff, t = Math.max(1, elapsed), best = !save.best[d] || t < save.best[d];
      if (best) save.best[d] = t; save.wins[d]++; persist();
      render(); updateStats(); setTimeout(function () { showResult(true, best); }, 500); return;
    }
    SFX.dig(r.cells.length); render(); updateStats();
  }
  function doTap(i) {
    if (!g || ended || g.over) return;
    if (g.open[i]) { afterMove(MS.chord(g, i)); return; }
    if (save.flagMode) { doFlag(i); return; }
    afterMove(MS.reveal(g, i));
  }
  function doFlag(i) {
    if (!g || ended || g.over || g.open[i]) return;
    if (MS.toggleFlag(g, i)) { if (g.flag[i]) SFX.flag(); else SFX.unflag(); render(); updateStats(); }
  }

  function showResult(won, best) {
    if (!elRes.classList.contains('hidden')) return;
    $('resTitle').textContent = won ? 'Tuin opgeruimd!' : 'Oeps, een molshoop!';
    $('resIcon').textContent = won ? '🌼' : '🐹';
    var d = g.diff;
    $('resSub').innerHTML = won
      ? MS.DIFFS[d].name + ' · tijd ' + fmt(Math.max(1, elapsed)) + (best ? ' · <b>nieuw record!</b>' : ' · beste ' + fmt(save.best[d]))
      : 'Probeer het nog eens. Beste tijd (' + MS.DIFFS[d].name + '): ' + (save.best[d] ? fmt(save.best[d]) : '–');
    setOverlay(elRes, true);
  }

  /* ---------- menu ---------- */
  function renderMenu() {
    var box = $('diffs'); box.innerHTML = '';
    MS.ORDER.forEach(function (id) {
      var d = MS.DIFFS[id], b = document.createElement('button'); b.className = 'df' + (id === menuDiff ? ' on' : ''); b.dataset.d = id;
      b.innerHTML = '<span><b>' + d.name + '</b><small>' + d.w + '×' + d.h + ' · ' + d.mines + ' molshopen</small></span><span class="bt">🏆 ' + (save.best[id] ? fmt(save.best[id]) : '–') + '</span>';
      box.appendChild(b);
    });
    var ng = $('menuNG'), avail = MS.DIFFS[menuDiff].noGuess;
    ng.disabled = !avail; ng.setAttribute('aria-pressed', avail && save.noGuess ? 'true' : 'false');
    ng.innerHTML = avail ? '🧠 Zonder gokken: <b>' + (save.noGuess ? 'aan' : 'uit') + '</b>' : '🧠 Zonder gokken: <b>alleen Makkelijk en Normaal</b>';
    $('menuMusic').setAttribute('aria-pressed', save.music ? 'true' : 'false');
    $('menuMusic').innerHTML = '🎵 Muziek: <b>' + (save.music ? 'aan' : 'uit') + '</b>';
  }
  function showMenu() { menuDiff = save.diff; renderMenu(); setOverlay(elRes, false); setOverlay(elMenu, true); }

  $('diffs').addEventListener('click', function (e) { var b = e.target.closest('.df'); if (!b) return; menuDiff = b.dataset.d; ensureAudio(); SFX.click(); renderMenu(); });
  $('menuNG').addEventListener('click', function () { save.noGuess = !save.noGuess; persist(); ensureAudio(); SFX.click(); renderMenu(); });
  function toggleMusic() { save.music = !save.music; persist(); ensureAudio(); SFX.click(); if (save.music) startMusic(); else stopMusic(); updateStats(); renderMenu(); }
  $('menuMusic').addEventListener('click', toggleMusic);
  $('music').addEventListener('click', toggleMusic);
  $('start').addEventListener('click', function () { ensureAudio(); SFX.click(); save.diff = menuDiff; persist(); newGame(); });
  $('btnMenu').addEventListener('click', function () { ensureAudio(); SFX.click(); showMenu(); });
  $('resMenu').addEventListener('click', function () { ensureAudio(); SFX.click(); showMenu(); });
  $('btnRestart').addEventListener('click', function () { ensureAudio(); SFX.click(); newGame(); });
  $('btnAgain').addEventListener('click', function () { ensureAudio(); SFX.click(); newGame(); });
  $('btnFlag').addEventListener('click', function () { save.flagMode = !save.flagMode; persist(); ensureAudio(); SFX.click(); updateStats(); });
  $('mute').addEventListener('click', function () { save.muted = !save.muted; persist(); ensureAudio(); updateStats(); SFX.click(); });

  /* ---------- invoer: tik = openen, lang indrukken = vlag ---------- */
  var press = null;
  board.addEventListener('pointerdown', function (e) {
    ensureAudio();
    var c = e.target.closest('.cell'); if (!c) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var i = +c.dataset.i;
    press = { i: i, x: e.clientX, y: e.clientY, c: c, moved: false, long: false, t: setTimeout(function () {
      if (!press || press.moved) return; press.long = true; press.c.classList.remove('press');
      doFlag(press.i); if (navigator.vibrate) try { navigator.vibrate(20); } catch (x) {}
    }, 380) };
    c.classList.add('press');
  });
  board.addEventListener('pointermove', function (e) {
    if (!press || press.moved) return;
    if (Math.abs(e.clientX - press.x) > 10 || Math.abs(e.clientY - press.y) > 10) { press.moved = true; clearTimeout(press.t); press.c.classList.remove('press'); }
  });
  function endPress(e, cancel) {
    if (!press) return; var p = press; press = null; clearTimeout(p.t); p.c.classList.remove('press');
    if (cancel || p.moved || p.long) return;
    doTap(p.i);
  }
  board.addEventListener('pointerup', function (e) { endPress(e, false); });
  board.addEventListener('pointercancel', function (e) { endPress(e, true); });
  board.addEventListener('contextmenu', function (e) { e.preventDefault(); var c = e.target.closest('.cell'); if (c && e.pointerType !== 'touch') doFlag(+c.dataset.i); });

  window.addEventListener('resize', layout);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopMusic(); if (ac && ac.state === 'running') ac.suspend(); }
    else if (ac) { ac.resume().then(startMusic, function () {}); }
  });

  if (BOT) window.__ms = {
    state: function () { return { diff: g.diff, w: g.w, h: g.h, mines: g.mines, started: g.started, over: g.over, won: g.won, opened: g.opened, flags: MS.flagsPlaced(g), elapsed: elapsed, noGuessOk: g.noGuessOk, flagMode: save.flagMode, music: save.music, musicPlaying: MUS.on, muted: save.muted, name: GAME_NAME }; },
    board: function () { return { mine: g.mine.slice(), num: g.num.slice(), open: g.open.slice(), flag: g.flag.slice() }; },
    pos: function (i) { var r = cells[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width, vis: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; },
    cellSize: function () { return cells[0].getBoundingClientRect().width; },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    newGame: function (d) { if (d) save.diff = d; newGame(); }
  };

  newGame(); showMenu(); updateStats();
})();
