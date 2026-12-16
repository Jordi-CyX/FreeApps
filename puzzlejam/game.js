/* PuzzleJam – CyX Arcade. Parkeerpuzzel: rijd alle auto's van de volle parkeerplaats. Vanilla JS + Canvas 2D. */
(function () {
  'use strict';
  var LEVELS = window.PJ_LEVELS || [], NL = LEVELS.length;
  var KEY = 'freeapps.puzzlejam.v1';
  var DV = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] }, OPP = { U: 'D', D: 'U', L: 'R', R: 'L' };
  var ANG = { R: 0, D: Math.PI / 2, L: Math.PI, U: -Math.PI / 2 };
  var BOT = /[?&]bot=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- opslag ---------- */
  var save = { unlocked: 1, stars: {}, muted: false, level: 1 };
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && typeof o === 'object') {
        save.unlocked = Math.max(1, Math.min(NL, o.unlocked | 0 || 1));
        save.stars = o.stars && typeof o.stars === 'object' ? o.stars : {};
        save.muted = !!o.muted;
        save.musicOff = !!o.musicOff;
        save.level = Math.max(1, Math.min(save.unlocked, o.level | 0 || save.unlocked));
      }
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, unlocked: save.unlocked, stars: save.stars, muted: save.muted, musicOff: !!save.musicOff, level: save.level })); } catch (e) {} }

  /* ---------- geluid (WebAudio, gegenereerd) ---------- */
  var ac = null, noiseBuf = null;
  function ensureAudio() {
    try {
      if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
      if (ac && ac.state === 'suspended') ac.resume();
    } catch (e) {}
  }
  function tone(f, dur, type, vol, slide, delay, lp) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain(), out = g;
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      if (lp) { var fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; g.connect(fl); out = fl; }
      out.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, vol, delay, freq) {
    if (save.muted || !ac) return;
    try {
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      var t0 = ac.currentTime + (delay || 0), s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq || 1000;
      g.gain.setValueAtTime(vol || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + dur);
    } catch (e) {}
  }
  var SFX = {
    vroom: function () { tone(70, 0.7, 'sawtooth', 0.12, 2.6, 0, 700); tone(105, 0.6, 'square', 0.04, 2.2, 0.05, 500); noise(0.25, 0.06, 0, 500); },
    honk: function () { tone(415, 0.22, 'square', 0.07, 0, 0, 1800); tone(523, 0.22, 'square', 0.06, 0, 0, 1800); tone(415, 0.16, 'square', 0.06, 0, 0.28, 1800); tone(523, 0.16, 'square', 0.05, 0, 0.28, 1800); },
    bump: function () { noise(0.18, 0.3, 0, 700); tone(120, 0.16, 'square', 0.09, 0.5, 0, 600); },
    tap: function () { tone(660, 0.05, 'sine', 0.08); },
    hint: function () { tone(880, 0.09, 'triangle', 0.1); tone(1320, 0.12, 'triangle', 0.09, 0, 0.08); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.24, 'triangle', 0.17, 0, i * 0.11); }); }
  };

  /* ---------- DOM ---------- */
  var cv = $('c'), ctx = cv.getContext('2d');
  var elMenu = $('menu'), elRes = $('result'), elLvl = $('lvl'), elBumps = $('bumps'), elMute = $('mute'), elToast = $('toast');
  var W = 0, H = 0, DPR = 1, bg = null;
  var lay = null;                     // layout van het huidige level
  var state = 'menu';                 // menu | play | win
  var level = save.level, Lv = null, cars = [], obs = [], grid = [], bumps = 0, time = 0, winT = 0;
  var puffs = [], confetti = [], hint = null, toastT = 0;
  var COLORS = ['#ff4d6d', '#4dabf7', '#ffd43b', '#51cf66', '#b197fc', '#ff922b', '#22b8cf', '#f783ac', '#94d82d', '#ff6b6b', '#5c7cfa', '#fcc419'];

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shade(hex, k) { // k<0 donkerder, k>0 lichter
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    var f = function (c) { return Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  function rr(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  /* ---------- level ---------- */
  function cellsOf(c) { var hor = c.d === 'L' || c.d === 'R', out = []; for (var k = 0; k < c.n; k++) out.push(hor ? [c.gx + k, c.gy] : [c.gx, c.gy + k]); return out; }
  // vrije cellen in richting m tot obstakel/auto; returns {free, out(bool), hit(grid-waarde)}
  function scan(c, m) {
    var cs = cellsOf(c), dx = DV[m][0], dy = DV[m][1], lead = cs[0];
    for (var i = 1; i < cs.length; i++) if (cs[i][0] * dx + cs[i][1] * dy > lead[0] * dx + lead[1] * dy) lead = cs[i];
    var x = lead[0] + dx, y = lead[1] + dy, free = 0;
    while (x >= 0 && y >= 0 && x < Lv.w && y < Lv.h) { var v = grid[y * Lv.w + x]; if (v !== 0) return { free: free, out: false, hit: v }; free++; x += dx; y += dy; }
    return { free: free, out: true, hit: 0 };
  }
  function startLevel(n) {
    level = Math.max(1, Math.min(NL, n)); Lv = LEVELS[level - 1];
    save.level = level; persist();
    var r = rng(level * 977 + 13), pal = COLORS.slice();
    for (var i = pal.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = pal[i]; pal[i] = pal[j]; pal[j] = t; }
    grid = new Array(Lv.w * Lv.h).fill(0);
    obs = Lv.o.map(function (o, k) { grid[o[1] * Lv.w + o[0]] = -(k + 1); return { x: o[0], y: o[1], t: o[2], shake: 0, rot: r() * 6.28 }; });
    cars = Lv.c.map(function (c, k) {
      var car = { gx: c[0], gy: c[1], n: c[2], d: c[3], col: pal[k % pal.length], kind: c[2] === 3 ? (k % 2 ? 'bus' : 'truck') : 'car', mode: 'park', ang: ANG[c[3]], shake: 0, off: 0, alpha: 1, idx: k };
      if (car.kind === 'bus') car.col = k % 4 === 1 ? '#ffc61a' : car.col;
      cellsOf(car).forEach(function (p) { grid[p[1] * Lv.w + p[0]] = k + 1; });
      return car;
    });
    bumps = 0; puffs = []; confetti = []; hint = null; winT = 0;
    state = 'play'; elMenu.classList.add('hidden'); elRes.classList.add('hidden'); document.body.classList.remove('ov');
    layout(); updateHud();
    var tip = TIPS[level]; if (tip) toast(tip, 4);
  }
  var TIPS = {
    1: 'Tik op een auto: hij rijdt vooruit (kant van de koplampen).',
    4: 'Veeg over een auto om te kiezen: vooruit of achteruit.',
    8: 'Pionnen blokkeren de weg!',
    11: 'Vrachtwagens en bussen zijn extra lang.',
    18: 'Bomen gaan niet opzij…',
    30: 'Hekken staan in de weg. Plan je route!',
    45: 'Grote parkeerplaats! Gebruik gerust een hint.'
  };

  /* ---------- layout ---------- */
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    layout();
  }
  function layout() {
    if (!W) return;
    var w = Lv ? Lv.w : 6, h = Lv ? Lv.h : 8;
    var top = $('hud').getBoundingClientRect().bottom + 2, bot = $('bar').getBoundingClientRect().top - 4;
    var availH = Math.max(200, bot - top), KS = 0.9;
    var cell = Math.min((W - 10) / (w + 2), availH / (h + 2 + KS), 72);
    var total = (h + 2 + KS) * cell, boardTop = top + Math.max(0, (availH - total) / 2);
    var R = cell, ox = (W - w * cell) / 2, oy = boardTop + KS * cell + R;
    lay = { cell: cell, R: R, ox: ox, oy: oy, w: w, h: h, Lx: ox - R / 2, Rx: ox + w * cell + R / 2, Ty: oy - R / 2, By: oy + h * cell + R / 2, ex: ox + w * cell / 2 };
    lay.fy = boardTop - cell * 0.4;
    drawBg();
  }
  function cellCenter(c) { var hor = c.d === 'L' || c.d === 'R', s = lay.cell; return [lay.ox + (c.gx + (hor ? c.n / 2 : 0.5)) * s, lay.oy + (c.gy + (hor ? 0.5 : c.n / 2)) * s]; }

  /* ---------- statische achtergrond ---------- */
  function drawBg() {
    if (!lay) return;
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height;
    var g = bg.getContext('2d'), s = lay.cell, R = lay.R, r = rng(4242 + (Lv ? level : 0));
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#5dbb63'); gr.addColorStop(1, '#3f9a4a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (var i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,60,0,.12)'; g.fillRect(r() * W, r() * H, 2 + r() * 3, 2 + r() * 3); }
    var L = lay.ox - R, T = lay.oy - R, RW = lay.w * s + 2 * R, RH = lay.h * s + 2 * R;
    // schaduw van de weg
    g.fillStyle = 'rgba(0,0,0,.18)'; roundRectG(g, L + 3, T + 5, RW, RH, R * 0.9); g.fill();
    // uitrit omhoog
    g.fillStyle = '#3b4150'; g.fillRect(lay.ex - R / 2, -10, R, T + R + 10);
    // ringweg
    g.fillStyle = '#3b4150'; roundRectG(g, L, T, RW, RH, R * 0.9); g.fill();
    // stoeprand + parkeerterrein
    g.fillStyle = '#c9ccd3'; roundRectG(g, lay.ox - 4, lay.oy - 4, lay.w * s + 8, lay.h * s + 8, 8); g.fill();
    var pg = g.createLinearGradient(0, lay.oy, 0, lay.oy + lay.h * s); pg.addColorStop(0, '#666c7b'); pg.addColorStop(1, '#5a606e');
    g.fillStyle = pg; roundRectG(g, lay.ox, lay.oy, lay.w * s, lay.h * s, 5); g.fill();
    for (i = 0; i < 120; i++) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(lay.ox + r() * lay.w * s, lay.oy + r() * lay.h * s, 2, 2); }
    // vakken
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.5; g.setLineDash([s * 0.18, s * 0.12]);
    for (var x = 1; x < lay.w; x++) { g.beginPath(); g.moveTo(lay.ox + x * s, lay.oy + 3); g.lineTo(lay.ox + x * s, lay.oy + lay.h * s - 3); g.stroke(); }
    for (var y = 1; y < lay.h; y++) { g.beginPath(); g.moveTo(lay.ox + 3, lay.oy + y * s); g.lineTo(lay.ox + lay.w * s - 3, lay.oy + y * s); g.stroke(); }
    // middenstreep ringweg
    g.setLineDash([s * 0.3, s * 0.3]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2;
    roundRectG(g, lay.Lx, lay.Ty, lay.Rx - lay.Lx, lay.By - lay.Ty, R * 0.45); g.stroke();
    g.beginPath(); g.moveTo(lay.ex, lay.Ty); g.lineTo(lay.ex, -10); g.stroke(); g.setLineDash([]);
    // UIT-pijl + slagboom
    var ay = T - s * 0.05;
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.moveTo(lay.ex, ay - s * 0.62); g.lineTo(lay.ex + s * 0.22, ay - s * 0.36); g.lineTo(lay.ex - s * 0.22, ay - s * 0.36); g.closePath(); g.fill();
    g.font = '900 ' + Math.round(s * 0.24) + 'px -apple-system,Segoe UI,Roboto,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffd43b';
    g.fillText('UIT', lay.ex + R * 0.95, ay - s * 0.25);
    g.fillStyle = '#e03131'; g.fillRect(lay.ex - R / 2 - 6, T - 6, 8, 8); g.fillRect(lay.ex + R / 2 - 2, T - 6, 8, 8);
    // struiken in het gras
    for (i = 0; i < 14; i++) {
      var bx = r() * W, by = r() * H;
      if (bx > L - s * 0.6 && bx < L + RW + s * 0.6 && by > T - s * 1.2 && by < T + RH + s * 0.6) continue;
      if (Math.abs(bx - lay.ex) < R) continue;
      bush(g, bx, by, s * (0.3 + r() * 0.25));
    }
  }
  function roundRectG(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function bush(g, x, y, rad) {
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(x + rad * 0.3, y + rad * 0.45, rad * 1.1, rad * 0.8, 0, 0, 7); g.fill();
    [[0, 0, 1, '#2f8f3a'], [-0.45, -0.2, 0.7, '#3aa346'], [0.4, -0.3, 0.65, '#46b552'], [0, -0.45, 0.55, '#5cc768']].forEach(function (b) {
      g.fillStyle = b[3]; g.beginPath(); g.arc(x + b[0] * rad, y + b[1] * rad, b[2] * rad, 0, 7); g.fill();
    });
  }

  /* ---------- tekenen: auto's en obstakels ---------- */
  function drawCarShadow(c, x, y) {
    var s = lay.cell, Lp = c.n * s - s * 0.16, Wp = s * 0.74;
    ctx.save(); ctx.globalAlpha = 0.3 * c.alpha; ctx.translate(x + s * 0.07, y + s * 0.12); ctx.rotate(c.ang);
    ctx.fillStyle = '#000'; rr(-Lp / 2, -Wp / 2, Lp, Wp, Wp * 0.3); ctx.fill(); ctx.restore();
  }
  function drawCar(c, x, y, glow) {
    var s = lay.cell, Lp = c.n * s - s * 0.16, Wp = s * 0.74, col = c.col;
    ctx.save(); ctx.globalAlpha = c.alpha; ctx.translate(x, y);
    // zijkant (pseudo-3D): donkere onderlaag iets lager
    ctx.save(); ctx.translate(0, s * 0.05); ctx.rotate(c.ang); ctx.fillStyle = shade(col, -0.45); rr(-Lp / 2, -Wp / 2, Lp, Wp, Wp * 0.3); ctx.fill(); ctx.restore();
    ctx.rotate(c.ang);
    if (glow) { ctx.save(); ctx.shadowColor = '#fff36b'; ctx.shadowBlur = 18; ctx.strokeStyle = 'rgba(255,240,90,' + (0.6 + 0.4 * Math.sin(time * 9)) + ')'; ctx.lineWidth = 4; rr(-Lp / 2 - 4, -Wp / 2 - 4, Lp + 8, Wp + 8, Wp * 0.4); ctx.stroke(); ctx.restore(); }
    var gr = ctx.createLinearGradient(0, -Wp / 2, 0, Wp / 2); gr.addColorStop(0, shade(col, 0.25)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.2));
    ctx.fillStyle = gr; rr(-Lp / 2, -Wp / 2, Lp, Wp, Wp * 0.3); ctx.fill();
    if (c.kind === 'car') {
      // ramen + dak
      ctx.fillStyle = '#1f2f42';
      ctx.beginPath(); ctx.moveTo(Lp * 0.27, -Wp * 0.36); ctx.lineTo(Lp * 0.12, -Wp * 0.4); ctx.lineTo(Lp * 0.12, Wp * 0.4); ctx.lineTo(Lp * 0.27, Wp * 0.36); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-Lp * 0.36, -Wp * 0.33); ctx.lineTo(-Lp * 0.25, -Wp * 0.38); ctx.lineTo(-Lp * 0.25, Wp * 0.38); ctx.lineTo(-Lp * 0.36, Wp * 0.33); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(160,210,255,.35)'; ctx.fillRect(Lp * 0.15, -Wp * 0.3, Lp * 0.05, Wp * 0.25);
      var rg = ctx.createLinearGradient(0, -Wp * 0.4, 0, Wp * 0.4); rg.addColorStop(0, shade(col, 0.4)); rg.addColorStop(1, shade(col, 0.05));
      ctx.fillStyle = rg; rr(-Lp * 0.25, -Wp * 0.38, Lp * 0.37, Wp * 0.76, Wp * 0.15); ctx.fill();
      ctx.fillStyle = shade(col, -0.3); ctx.fillRect(Lp * 0.06, -Wp * 0.56, Lp * 0.05, Wp * 0.1); ctx.fillRect(Lp * 0.06, Wp * 0.46, Lp * 0.05, Wp * 0.1);
    } else if (c.kind === 'truck') {
      var cab = s * 0.8;
      ctx.fillStyle = '#eef1f5'; rr(-Lp / 2, -Wp / 2, Lp - cab, Wp, Wp * 0.18); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.08)'; for (var k = 1; k < 5; k++) ctx.fillRect(-Lp / 2 + (Lp - cab) * k / 5, -Wp / 2 + 3, 1.5, Wp - 6);
      ctx.fillStyle = col; ctx.fillRect(-Lp / 2 + 4, -Wp * 0.1, Lp - cab - 8, Wp * 0.2);
      ctx.fillStyle = '#1f2f42'; ctx.fillRect(Lp / 2 - cab * 0.42, -Wp * 0.38, cab * 0.16, Wp * 0.76);
      ctx.fillStyle = shade(col, 0.3); rr(Lp / 2 - cab + 4, -Wp * 0.38, cab * 0.42, Wp * 0.76, 4); ctx.fill();
    } else { // bus
      ctx.fillStyle = '#1f2f42'; rr(-Lp * 0.44, -Wp * 0.4, Lp * 0.84, Wp * 0.8, Wp * 0.15); ctx.fill();
      ctx.fillStyle = shade(col, 0.15); rr(-Lp * 0.42, -Wp * 0.3, Lp * 0.76, Wp * 0.6, Wp * 0.1); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-Lp * 0.1, -Wp * 0.18, Lp * 0.2, Wp * 0.36);
      ctx.fillStyle = 'rgba(160,210,255,.35)'; ctx.fillRect(Lp * 0.36, -Wp * 0.35, Lp * 0.04, Wp * 0.3);
    }
    // lampen
    ctx.fillStyle = '#fff6c2'; ctx.fillRect(Lp / 2 - 4, -Wp * 0.4, 3, Wp * 0.18); ctx.fillRect(Lp / 2 - 4, Wp * 0.22, 3, Wp * 0.18);
    ctx.fillStyle = '#ff3b3b'; ctx.fillRect(-Lp / 2 + 1, -Wp * 0.4, 3, Wp * 0.15); ctx.fillRect(-Lp / 2 + 1, Wp * 0.25, 3, Wp * 0.15);
    ctx.restore();
  }
  function drawObstacle(o) {
    var s = lay.cell, x = lay.ox + (o.x + 0.5) * s + (o.shake > 0 ? Math.sin(time * 70) * s * 0.05 * o.shake / 0.3 : 0), y = lay.oy + (o.y + 0.5) * s;
    if (o.t === 'c') { // pion
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x + s * 0.08, y + s * 0.12, s * 0.3, s * 0.24, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8590c'; rr(x - s * 0.3, y - s * 0.3, s * 0.6, s * 0.6, s * 0.08); ctx.fill();
      ctx.fillStyle = '#ff922b'; ctx.beginPath(); ctx.arc(x, y - s * 0.03, s * 0.22, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.06; ctx.beginPath(); ctx.arc(x, y - s * 0.04, s * 0.13, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffd8a8'; ctx.beginPath(); ctx.arc(x, y - s * 0.06, s * 0.05, 0, 7); ctx.fill();
    } else if (o.t === 't') { // boom in een plantvak
      ctx.fillStyle = '#7a5a3a'; rr(x - s * 0.42, y - s * 0.42, s * 0.84, s * 0.84, s * 0.12); ctx.fill();
      ctx.fillStyle = '#8f6b45'; rr(x - s * 0.36, y - s * 0.36, s * 0.72, s * 0.72, s * 0.1); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(x + s * 0.12, y + s * 0.14, s * 0.45, 0, 7); ctx.fill();
      [[0, 0, 0.46, '#2b8a3e'], [-0.15, -0.12, 0.3, '#37b24d'], [0.16, -0.08, 0.26, '#40c057'], [0.02, -0.22, 0.2, '#69db7c']].forEach(function (b) {
        ctx.fillStyle = b[3]; ctx.beginPath(); ctx.arc(x + b[0] * s, y + b[1] * s, b[2] * s, 0, 7); ctx.fill();
      });
    } else { // hek
      ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(x - s * 0.4 + s * 0.06, y - s * 0.14 + s * 0.1, s * 0.8, s * 0.28, 4); ctx.fill();
      ctx.save(); rr(x - s * 0.42, y - s * 0.16, s * 0.84, s * 0.32, 4); ctx.clip();
      for (var k = -3; k < 6; k++) { ctx.fillStyle = k % 2 ? '#fff' : '#e03131'; ctx.beginPath(); ctx.moveTo(x - s * 0.42 + k * s * 0.16, y + s * 0.16); ctx.lineTo(x - s * 0.42 + (k + 1) * s * 0.16, y + s * 0.16); ctx.lineTo(x - s * 0.42 + (k + 2) * s * 0.16, y - s * 0.16); ctx.lineTo(x - s * 0.42 + (k + 1) * s * 0.16, y - s * 0.16); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = '#343a40'; ctx.fillRect(x - s * 0.4, y + s * 0.12, s * 0.1, s * 0.14); ctx.fillRect(x + s * 0.3, y + s * 0.12, s * 0.1, s * 0.14);
    }
  }

  /* ---------- wegrijden: route over de ringweg naar de uitrit ---------- */
  function buildPath(c, m) {
    var p0 = cellCenter(c), Lx = lay.Lx, Rx = lay.Rx, Ty = lay.Ty, By = lay.By, Wr = Rx - Lx, Hr = By - Ty, P = 2 * (Wr + Hr);
    var p1 = m === 'U' ? [p0[0], Ty] : m === 'D' ? [p0[0], By] : m === 'L' ? [Lx, p0[1]] : [Rx, p0[1]];
    var s1 = m === 'U' ? p1[0] - Lx : m === 'R' ? Wr + (p1[1] - Ty) : m === 'D' ? Wr + Hr + (Rx - p1[0]) : 2 * Wr + Hr + (By - p1[1]);
    var s2 = lay.ex - Lx, corners = [[0, Lx, Ty], [Wr, Rx, Ty], [Wr + Hr, Rx, By], [2 * Wr + Hr, Lx, By]];
    var dcw = ((s2 - s1) % P + P) % P, cw = dcw <= P - dcw, list = [];
    corners.forEach(function (k) { var d = cw ? ((k[0] - s1) % P + P) % P : ((s1 - k[0]) % P + P) % P; if (d > 0.5 && d < (cw ? dcw : P - dcw) - 0.5) list.push([d, k[1], k[2]]); });
    list.sort(function (a, b) { return a[0] - b[0]; });
    var pts = [p0, p1]; list.forEach(function (k) { pts.push([k[1], k[2]]); }); pts.push([lay.ex, Ty]); pts.push([lay.ex, lay.fy - lay.cell * 1.2]);
    var clean = [pts[0]], segs = [], tot = 0;
    for (var i = 1; i < pts.length; i++) { var a = clean[clean.length - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue; clean.push(b); segs.push({ a: a, b: b, l: l, s: tot, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }); tot += l; }
    return { segs: segs, len: tot, rev: m !== c.d };
  }
  function pathPos(p, s) {
    for (var i = 0; i < p.segs.length; i++) { var g = p.segs[i]; if (s <= g.s + g.l || i === p.segs.length - 1) { var t = Math.max(0, Math.min(1, (s - g.s) / g.l)); return { x: g.a[0] + (g.b[0] - g.a[0]) * t, y: g.a[1] + (g.b[1] - g.a[1]) * t, i: i, ang: g.ang }; } }
    return { x: 0, y: 0, i: 0, ang: 0 };
  }

  /* ---------- zet ---------- */
  function move(c, m) {
    if (state !== 'play' || !c || c.mode !== 'park') return false;
    ensureAudio();
    if (hint && hint.car === c) hint = null;
    var sc = scan(c, m);
    if (sc.out) {
      cellsOf(c).forEach(function (p) { grid[p[1] * Lv.w + p[0]] = 0; });
      c.mode = 'leave'; c.path = buildPath(c, m); c.s = 0; c.v = lay.cell * 3; c.m = m;
      SFX.vroom(); var pc = cellCenter(c); puff(pc[0] - DV[m][0] * c.n * lay.cell * 0.5, pc[1] - DV[m][1] * c.n * lay.cell * 0.5, 5);
      return true;
    }
    bumps++; updateHud();
    c.mode = 'bump'; c.m = m; c.bt = 0; c.bd = sc.free * lay.cell + lay.cell * 0.1; c.hit = sc.hit; c.hitDone = false;
    c.t1 = Math.max(0.09, c.bd / (lay.cell * 9)); SFX.tap();
    return false;
  }
  function freeMoves() {
    var out = [];
    cars.forEach(function (c) { if (c.mode !== 'park' && c.mode !== 'bump') return; if (scan(c, c.d).out) out.push([c, c.d]); else if (scan(c, OPP[c.d]).out) out.push([c, OPP[c.d]]); });
    return out;
  }
  function doHint() {
    if (state !== 'play') return;
    ensureAudio(); var f = freeMoves().filter(function (x) { return x[0].mode === 'park'; });
    if (!f.length) return;
    f.sort(function (a, b) { return (a[1] === a[0].d ? 0 : 1) - (b[1] === b[0].d ? 0 : 1); });
    hint = { car: f[0][0], m: f[0][1], t: 3.5 }; SFX.hint();
    toast(f[0][1] === f[0][0].d ? 'Deze auto kan vooruit weg!' : 'Deze auto kan achteruit weg – veeg naar achteren!', 2.5);
  }

  /* ---------- effecten ---------- */
  function puff(x, y, n) { for (var i = 0; i < n; i++) puffs.push({ x: x, y: y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, r: lay.cell * (0.08 + Math.random() * 0.1), t: 0, life: 0.6 + Math.random() * 0.4 }); }
  function burst(x, y) { for (var i = 0; i < 8; i++) { var a = i / 8 * 6.28; puffs.push({ x: x, y: y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, r: lay.cell * 0.05, t: 0, life: 0.3, spark: true }); } }
  function toast(t, sec) { elToast.textContent = t; elToast.classList.remove('hidden'); toastT = sec || 2.5; }

  /* ---------- update ---------- */
  function update(dt) {
    time += dt;
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) elToast.classList.add('hidden'); }
    if (hint) { hint.t -= dt; if (hint.t <= 0 || hint.car.mode !== 'park') hint = null; }
    obs.forEach(function (o) { if (o.shake > 0) o.shake -= dt; });
    var s = lay.cell;
    cars.forEach(function (c) {
      if (c.shake > 0) c.shake -= dt;
      if (c.mode === 'bump') {
        c.bt += dt;
        if (c.bt < c.t1) c.off = c.bd * Math.pow(c.bt / c.t1, 2);
        else {
          if (!c.hitDone) {
            c.hitDone = true; SFX.bump(); SFX.honk();
            if (c.hit > 0) cars[c.hit - 1].shake = 0.35; else if (c.hit < 0) obs[-c.hit - 1].shake = 0.3;
            var pc = cellCenter(c); burst(pc[0] + DV[c.m][0] * (c.bd + c.n * s * 0.5), pc[1] + DV[c.m][1] * (c.bd + c.n * s * 0.5));
          }
          var t = (c.bt - c.t1) / 0.28; c.off = c.bd * Math.max(0, 1 - t) * (1 - t * 0.0) ;
          if (t >= 1) { c.off = 0; c.mode = 'park'; }
        }
      } else if (c.mode === 'leave') {
        c.v = Math.min(s * 15, c.v + s * 28 * dt); c.s += c.v * dt;
        var p = c.path, pp = pathPos(p, c.s);
        var target = (pp.i === 0 && p.rev) ? ANG[c.d] : pp.ang, diff = Math.atan2(Math.sin(target - c.ang), Math.cos(target - c.ang));
        c.ang += diff * Math.min(1, dt * 14);
        if (p.len - c.s < s * 1.6) c.alpha = Math.max(0, (p.len - c.s) / (s * 1.6));
        if (c.s >= p.len) { c.mode = 'gone'; c.alpha = 0; }
        if (Math.random() < dt * 14) puff(pp.x - Math.cos(c.ang) * c.n * s * 0.5 * (p.rev && pp.i === 0 ? -1 : 1), pp.y - Math.sin(c.ang) * c.n * s * 0.5 * (p.rev && pp.i === 0 ? -1 : 1), 1);
      }
    });
    puffs = puffs.filter(function (q) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; return q.t < q.life; });
    confetti = confetti.filter(function (q) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 300 * dt; q.r += q.vr * dt; return q.y < H + 20; });
    if (state === 'play') {
      var parked = 0, moving = 0; cars.forEach(function (c) { if (c.mode === 'park' || c.mode === 'bump') parked++; else if (c.mode === 'leave') moving++; });
      if (!parked) { winT += dt; if (!moving || winT > 1.6) win(); }
    }
  }
  function win() {
    state = 'win'; hint = null; elToast.classList.add('hidden'); toastT = 0;
    var st = bumps === 0 ? 3 : bumps <= 2 ? 2 : 1;
    save.stars[level] = Math.max(save.stars[level] | 0, st);
    save.unlocked = Math.max(save.unlocked, Math.min(NL, level + 1));
    save.level = Math.min(NL, level + 1); persist(); SFX.win();
    for (var i = 0; i < 70; i++) confetti.push({ x: W / 2, y: H * 0.35, vx: (Math.random() - 0.5) * 520, vy: -200 - Math.random() * 380, r: 0, vr: (Math.random() - 0.5) * 10, c: COLORS[i % COLORS.length], t: 0 });
    setTimeout(function () {
      $('resTitle').textContent = level === NL ? 'Alle levels gehaald!' : 'Level gehaald!';
      var h = ''; for (var k = 1; k <= 3; k++) h += '<span class="star' + (k <= st ? ' on' : '') + '" style="animation-delay:' + (k * 0.15) + 's">★</span>';
      $('resStars').innerHTML = h;
      $('resSub').textContent = bumps === 0 ? 'Geen enkele botsing – perfect!' : bumps + (bumps === 1 ? ' botsing' : ' botsingen') + ' · 0 botsingen = ★★★';
      $('btnNext').textContent = level === NL ? 'Naar het menu' : 'Volgende';
      elRes.classList.remove('hidden'); document.body.classList.add('ov'); elToast.classList.add('hidden'); toastT = 0;
    }, 450);
  }

  /* ---------- render ---------- */
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (bg) ctx.drawImage(bg, 0, 0); else { ctx.fillStyle = '#4caf50'; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!Lv || !lay) return;
    var s = lay.cell, list = [];
    cars.forEach(function (c) {
      if (c.mode === 'gone') return;
      var x, y;
      if (c.mode === 'leave') { var pp = pathPos(c.path, c.s); x = pp.x; y = pp.y; }
      else {
        var p = cellCenter(c); x = p[0]; y = p[1];
        if (c.mode === 'bump') { x += DV[c.m][0] * c.off; y += DV[c.m][1] * c.off; }
        if (c.shake > 0) { var j = Math.sin(time * 75) * s * 0.06 * c.shake / 0.35, hor = c.d === 'L' || c.d === 'R'; if (hor) y += j; else x += j; }
      }
      list.push([c, x, y]);
    });
    list.sort(function (a, b) { return (a[0].mode === 'leave') - (b[0].mode === 'leave'); });
    list.forEach(function (e) { drawCarShadow(e[0], e[1], e[2]); });
    obs.forEach(drawObstacle);
    list.forEach(function (e) { drawCar(e[0], e[1], e[2], hint && hint.car === e[0]); });
    if (hint) { // pijl
      var hc = hint.car, p = cellCenter(hc), dx = DV[hint.m][0], dy = DV[hint.m][1], off = hc.n * s * 0.5 + s * (0.35 + 0.15 * Math.sin(time * 8));
      ctx.save(); ctx.translate(p[0] + dx * off, p[1] + dy * off); ctx.rotate(ANG[hint.m]);
      ctx.fillStyle = '#fff36b'; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s * 0.32, 0); ctx.lineTo(0, -s * 0.26); ctx.lineTo(0, -s * 0.1); ctx.lineTo(-s * 0.26, -s * 0.1); ctx.lineTo(-s * 0.26, s * 0.1); ctx.lineTo(0, s * 0.1); ctx.lineTo(0, s * 0.26); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    puffs.forEach(function (q) { var a = 1 - q.t / q.life; ctx.fillStyle = q.spark ? 'rgba(255,230,80,' + a + ')' : 'rgba(230,230,235,' + (a * 0.55) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (q.spark ? 1 : 1 + q.t * 2), 0, 7); ctx.fill(); });
    confetti.forEach(function (q) { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r); ctx.fillStyle = q.c; ctx.fillRect(-4, -2.5, 8, 5); ctx.restore(); });
  }

  /* ---------- invoer: tik = vooruit, veeg = kies vooruit/achteruit ---------- */
  var down = null;
  function carAt(x, y) {
    if (!lay || !Lv) return null;
    var gx = Math.floor((x - lay.ox) / lay.cell), gy = Math.floor((y - lay.oy) / lay.cell);
    if (gx < 0 || gy < 0 || gx >= Lv.w || gy >= Lv.h) return null;
    var v = grid[gy * Lv.w + gx]; return v > 0 ? cars[v - 1] : null;
  }
  cv.addEventListener('pointerdown', function (e) { ensureAudio(); down = { x: e.clientX, y: e.clientY, id: e.pointerId, c: carAt(e.clientX, e.clientY) }; });
  function release(e) {
    if (!down || down.id !== e.pointerId) return; var d = down; down = null;
    if (!d.c || state !== 'play') return;
    var dx = e.clientX - d.x, dy = e.clientY - d.y, dist = Math.hypot(dx, dy), m = d.c.d;
    if (dist > 14) { var f = DV[d.c.d], proj = dx * f[0] + dy * f[1]; if (Math.abs(proj) >= dist * 0.5) m = proj > 0 ? d.c.d : OPP[d.c.d]; }
    move(d.c, m);
  }
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', function () { down = null; });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  /* ---------- HUD + menu ---------- */
  function updateHud() {
    elLvl.textContent = 'Level ' + level; elBumps.textContent = '💥 ' + bumps;
    elMute.textContent = save.muted ? '🔇' : '🔊'; elMute.setAttribute('aria-pressed', save.muted ? 'true' : 'false');
  }
  var sel = save.level;
  function showMenu() {
    state = 'menu'; hint = null; elRes.classList.add('hidden'); elMenu.classList.remove('hidden'); elToast.classList.add('hidden');
    sel = Math.min(save.level, save.unlocked);
    var g = $('levels'), h = '', tot = 0;
    for (var i = 1; i <= NL; i++) {
      var st = save.stars[i] | 0, lock = i > save.unlocked; tot += st;
      h += '<button class="lv' + (lock ? ' lock' : '') + (st ? ' done' : '') + (i === sel ? ' on' : '') + '" data-l="' + i + '" role="option"' + (lock ? ' aria-disabled="true"' : '') + '><b>' + (lock ? '🔒' : i) + '</b><i>' + (st ? '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st) : '') + '</i></button>';
    }
    g.innerHTML = h; $('lvlCount').textContent = '★ ' + tot + '/' + NL * 3;
    $('start').textContent = 'Speel level ' + sel;
    var on = g.querySelector('.lv.on'); if (on) g.scrollTop = Math.max(0, on.offsetTop - g.offsetTop - g.clientHeight / 2 + on.offsetHeight / 2); document.body.classList.add('ov');
    if (!Lv) { Lv = LEVELS[sel - 1]; level = sel; startPreview(); }
  }
  function startPreview() { // achtergrond achter het menu: het geselecteerde level
    startLevel(sel); state = 'menu'; elMenu.classList.remove('hidden'); document.body.classList.add('ov'); elToast.classList.add('hidden'); toastT = 0;
  }
  $('levels').addEventListener('click', function (e) {
    var b = e.target.closest('.lv'); if (!b || b.classList.contains('lock')) return;
    ensureAudio(); SFX.tap(); sel = +b.dataset.l;
    [].forEach.call(this.querySelectorAll('.lv.on'), function (x) { x.classList.remove('on'); }); b.classList.add('on');
    $('start').textContent = 'Speel level ' + sel;
  });
  $('start').addEventListener('click', function () { ensureAudio(); SFX.tap(); startLevel(sel); });
  $('btnNext').addEventListener('click', function () { ensureAudio(); if (level >= NL) showMenu(); else startLevel(level + 1); });
  $('btnAgain').addEventListener('click', function () { ensureAudio(); startLevel(level); });
  $('btnMenu').addEventListener('click', function () { ensureAudio(); showMenu(); });
  $('btnLevels').addEventListener('click', function () { ensureAudio(); SFX.tap(); showMenu(); });
  $('btnRestart').addEventListener('click', function () { ensureAudio(); SFX.tap(); if (state === 'play' || state === 'win') startLevel(level); });
  $('btnHint').addEventListener('click', doHint);
  elMute.addEventListener('click', function () { ensureAudio(); save.muted = !save.muted; persist(); updateHud(); if (!save.muted) SFX.tap(); });

  /* ---------- bot (?bot=1) voor tests ---------- */
  var botT = 0;
  function bot(dt) {
    botT += dt; if (botT < 0.45) return; botT = 0;
    if (state === 'menu') { startLevel(sel); return; }
    if (state !== 'play') return;
    var f = freeMoves().filter(function (x) { return x[0].mode === 'park'; }); if (f.length) move(f[0][0], f[0][1]);
  }

  /* ---------- lus ---------- */
  var last = 0, fpsAcc = 0, fpsN = 0, fps = 60;
  function frame(ts) {
    var dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000)); last = ts;
    fpsAcc += dt; fpsN++; if (fpsAcc > 1) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    if (BOT) bot(dt);
    update(dt); render();
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });

  // test-/debughaak
  window.PuzzleJam = {
    get state() { return state; }, get level() { return level; }, get bumps() { return bumps; }, get save() { return save; }, get fps() { return fps; },
    start: startLevel, menu: showMenu,
    cars: function () { return cars.map(function (c) { return { mode: c.mode, d: c.d, n: c.n, gx: c.gx, gy: c.gy }; }); },
    free: function () { return freeMoves().map(function (x) { return [x[0].idx, x[1], x[1] === x[0].d]; }); },
    blocked: function () { return cars.filter(function (c) { return c.mode === 'park' && !scan(c, c.d).out; }).map(function (c) { return c.idx; }); },
    screen: function (i) { var p = cellCenter(cars[i]); return p; },
    move: function (i, m) { return move(cars[i], m || cars[i].d); }
  };

  // service worker + update-melding: zie update-banner.js
  resize(); updateHud(); showMenu();
  requestAnimationFrame(function (t) { last = t; requestAnimationFrame(frame); });
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !(save.musicOff); }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('puzzlejam');
    } catch (e) {}
  }
})();
