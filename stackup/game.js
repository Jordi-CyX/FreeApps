// Stack Up – weergave, invoer, geluid, muziek en opslag.
(function () {
  'use strict';
  var GAME_NAME = 'Stack Up';               // weergavenaam: hier aanpassen bij een nieuwe naam
  var KEY = 'freeapps.stackup.v1';
  var BOT = /[?&]bot=1/.test(location.search);
  var L = window.StackUpLogic;
  var $ = function (id) { return document.getElementById(id); };
  var MEDAL_NAMES = ['', 'Brons', 'Zilver', 'Goud', 'Platina'];

  document.title = GAME_NAME + ' – CyX Arcade';
  $('title').textContent = GAME_NAME;
  var am = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (am) am.content = GAME_NAME;

  // ---------- opslag ----------
  var save = { best: 0, mute: false, musicOff: false };
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (o && typeof o === 'object') {
        if (typeof o.best === 'number' && isFinite(o.best) && o.best >= 0) save.best = Math.floor(o.best);
        save.mute = o.mute === true;
        save.musicOff = o.musicOff === true;
      }
    } catch (e) { /* beschadigde opslag: standaardwaarden */ }
  }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  load();

  // ---------- geluid ----------
  var AC = null, master = null;
  function audio() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination); } catch (e) { AC = null; } }
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function tone(f0, f1, dur, type, vol, delay) {
    if (save.mute || !audio()) return;
    try {
      var t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  var sfx = {
    tap: function () { tone(300, 180, 0.06, 'triangle', 0.18); },
    place: function () { tone(420, 300, 0.09, 'square', 0.12); },
    perfect: function (combo) { var f = 660 * Math.pow(1.06, Math.min(8, combo)); tone(f, f, 0.1, 'sine', 0.25); tone(f * 1.5, f * 1.5, 0.14, 'sine', 0.2, 0.07); },
    grow: function () { [660, 830, 990, 1240].forEach(function (f, i) { tone(f, f, 0.12, 'triangle', 0.22, i * 0.07); }); },
    miss: function () { tone(260, 60, 0.5, 'sawtooth', 0.22); },
    medal: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, f, 0.16, 'triangle', 0.25, i * 0.11); }); }
  };

  // ---------- canvas en wereld ----------
  var cv = $('c'), ctx = cv.getContext('2d'), W = 360, H = 640, scale = 1, worldW = 360, DPR = 1, bannerH = 0;
  var S = L.create(360);
  var phase = 'menu';          // menu | ready | play | dying | over
  var dieT = 0, cam = 0, flash = 0, anim = 0, newBest = false, pops = [];
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    bannerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fa-banner-h')) || 0;
    scale = H / L.WORLD_H;
    worldW = W / scale;
    if (worldW > 620) { scale = W / 620; worldW = 620; }   // brede schermen: wereld niet te breed
    S.w = worldW;
    for (var i = 0; i < S.blocks.length; i++) { var b = S.blocks[i]; if (b.x + b.w > worldW) b.x = Math.max(0, worldW - b.w); }
    if (S.mover && S.mover.x + S.mover.w > worldW) S.mover.x = Math.max(0, worldW - S.mover.w);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- tekenen ----------
  function hsl(h, s, l) { return 'hsl(' + (((h % 360) + 360) % 360).toFixed(0) + ',' + s + '%,' + l + '%)'; }
  function hueAt(level) { return 205 + level * 9; }
  function drawBlock(x, y, w, h, level, alpha) {
    if (w <= 0) return;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = hsl(hueAt(level), 68, 58); ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x, y, w, Math.min(6, h * 0.22));
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, y + h - Math.min(6, h * 0.2), w, Math.min(6, h * 0.2));
    ctx.globalAlpha = 1;
  }
  function drawWorld() {
    var ox = (W - worldW * scale) / 2, BH = L.BLOCK_H;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var hue = hueAt(S.blocks.length);
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, hsl(hue + 20, 55, 32)); bg.addColorStop(1, hsl(hue - 20, 50, 18));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(ox, 0); ctx.scale(scale, scale);
    var base = L.WORLD_H - 40;                       // onderkant van het basisblok
    function topY(level) { return base - (level + 1) * BH + cam; }   // bovenkant van blok 'level'
    // sokkel
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-ox / scale, base + cam, worldW + 2 * ox / scale + 2, 4000);
    var first = Math.max(0, Math.floor((cam - 2 * BH) / BH) - 1);
    for (var i = first; i < S.blocks.length; i++) { var b = S.blocks[i]; if (topY(i) > L.WORLD_H + 50) continue; drawBlock(b.x, topY(i), b.w, BH, i); }
    // vallende stukken
    for (var j = 0; j < S.debris.length; j++) {
      var d = S.debris[j];
      ctx.save(); var cy = topY(d.lvl) + d.y + BH / 2; ctx.translate(d.x + d.w / 2, cy); ctx.rotate(d.rot || 0);
      drawBlock(-d.w / 2, -BH / 2, d.w, BH, d.lvl, 0.95); ctx.restore();
    }
    // schuivend blok
    if (S.mover && phase !== 'over') {
      var m = S.mover, my = topY(S.blocks.length) + (phase === 'menu' ? Math.sin(anim * 2) * 4 : 0);
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8;
      drawBlock(m.x, my, m.w, BH, S.blocks.length); ctx.restore();
    }
    // perfect-tekstjes
    for (var k = 0; k < pops.length; k++) {
      var p = pops[k];
      ctx.globalAlpha = Math.max(0, 1 - p.t / 0.9); ctx.fillStyle = '#fff'; ctx.font = '900 26px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y - p.t * 50); ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + flash.toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- schermen ----------
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function overlayOn() { document.body.classList.toggle('ov', phase === 'menu' || phase === 'over'); }
  function medalText(best) { var m = L.medal(best); return m ? 'Medaille: ' + MEDAL_NAMES[m] : 'Medaille vanaf 10'; }
  function refreshHud() {
    $('best').textContent = 'Beste ' + save.best;
    $('score').textContent = S.score;
    $('mute').textContent = save.mute ? '\uD83D\uDD07' : '\uD83D\uDD0A';
    $('mute').classList.toggle('off', save.mute);
    $('mute').setAttribute('aria-pressed', String(save.mute));
  }
  function toMenu() {
    phase = 'menu'; L.reset(S); cam = 0; pops = [];
    $('menuBest').textContent = 'Beste: ' + save.best; $('menuMedal').textContent = medalText(save.best);
    show('menu', true); show('result', false); show('ready', false); overlayOn(); refreshHud();
  }
  function toReady() {
    phase = 'ready'; L.reset(S); cam = 0; pops = []; newBest = false;
    show('menu', false); show('result', false); show('ready', true); overlayOn(); refreshHud();
  }
  function gameOver() {
    phase = 'over';
    var prevMedal = L.medal(save.best);
    if (S.score > save.best) { save.best = S.score; newBest = true; }
    store();
    var m = L.medal(S.score), md = $('resMedal');
    md.className = 'medal' + (m ? ' m' + m : ''); md.textContent = m ? MEDAL_NAMES[m] : '–';
    $('resScore').textContent = S.score; $('resBest').textContent = save.best;
    var sub = newBest ? 'Nieuw record!' : '';
    if (!m) sub += (sub ? ' ' : '') + 'Haal 10 voor een medaille.';
    else if (m < 4) sub += (sub ? ' ' : '') + 'Volgende medaille bij ' + L.MEDALS[m] + '.';
    else sub += (sub ? ' ' : '') + 'Platina, knap gedaan!';
    if (S.perfects) sub += ' Perfect: ' + S.perfects + '.';
    $('resSub').textContent = sub;
    if (m > prevMedal && newBest) sfx.medal();
    show('result', true); overlayOn(); refreshHud();
  }

  // ---------- invoer ----------
  function dropNow() {
    var ev = L.drop(S);
    if (!ev) return;
    $('score').textContent = S.score;
    var top = S.blocks[S.blocks.length - 1];
    if (ev === 'miss') { sfx.miss(); flash = 0.6; phase = 'dying'; dieT = 0; return; }
    if (ev === 'cut') sfx.place();
    else if (ev === 'grow') { sfx.grow(); pops.length = 0; pops.push({ text: 'Perfect! Breder', x: top.x + top.w / 2, y: 0, t: 0, lvl: S.blocks.length - 1 }); }
    else { sfx.perfect(S.combo); pops.length = 0; pops.push({ text: S.combo >= 2 ? 'Perfect x' + S.combo : 'Perfect!', x: top.x + top.w / 2, y: 0, t: 0, lvl: S.blocks.length - 1 }); }
  }
  function action() {
    audio();
    if (phase === 'ready') { phase = 'play'; show('ready', false); dropNow(); }
    else if (phase === 'play') dropNow();
  }
  cv.addEventListener('pointerdown', function (e) { e.preventDefault(); action(); });
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault(); if (e.repeat) return;
      if (phase === 'menu' || phase === 'over') { audio(); toReady(); }
      else action();
    } else if (e.key === 'Enter') {
      if (e.repeat) return;
      if (phase === 'menu' || phase === 'over') { e.preventDefault(); audio(); toReady(); }
    }
  });
  $('start').addEventListener('click', function () { audio(); toReady(); });
  $('btnAgain').addEventListener('click', function () { audio(); toReady(); });
  $('resMenu').addEventListener('click', function () { toMenu(); });
  $('mute').addEventListener('click', function () { save.mute = !save.mute; store(); refreshHud(); });

  // ---------- lus ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    anim += dt;
    if (phase === 'play' || phase === 'dying' || phase === 'ready' || phase === 'menu') L.advance(S, dt);
    if (phase === 'dying') { dieT += dt; if (dieT > 1.0) gameOver(); }
    flash = Math.max(0, flash - dt * 2.5);
    for (var i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > 0.9) pops.splice(i, 1); }
    // camera volgt de toren: bovenkant blijft rond 58% van de hoogte
    var target = Math.max(0, S.blocks.length * L.BLOCK_H - L.WORLD_H * 0.30);
    cam += (target - cam) * Math.min(1, dt * 5);
    // tekstjes: y bepalen t.o.v. camera
    var base = L.WORLD_H - 40;
    for (var k = 0; k < pops.length; k++) pops[k].y = base - (pops[k].lvl + 1) * L.BLOCK_H + cam - L.BLOCK_H * 1.3;
    drawWorld();
    requestAnimationFrame(frame);
  }
  toMenu();
  requestAnimationFrame(frame);

  // ---------- muziek (gedeelde module ../music.js) ----------
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !save.musicOff; }, set: function (on) { save.musicOff = !on; store(); } });
      window.FAMusic.start('stackup');
    } catch (e) {}
  }

  if (BOT) {
    window.__su = {
      state: function () {
        return { phase: phase, score: S.score, blocks: S.blocks.map(function (b) { return { x: b.x, w: b.w }; }), mover: S.mover ? { x: S.mover.x, w: S.mover.w, dir: S.mover.dir } : null,
          combo: S.combo, perfects: S.perfects, debris: S.debris.length, cam: cam, w: S.w, save: JSON.parse(JSON.stringify(save)),
          music: window.FAMusic ? { current: FAMusic.current(), playing: FAMusic.isPlaying(), enabled: FAMusic.isEnabled() } : null, name: GAME_NAME, bannerH: bannerH };
      },
      // test: zet het schuivende blok op een vaste plek en laat het vallen
      place: function (x) { if (S.mover) S.mover.x = x; action(); return S.last; },
      perfectDrop: function () { var top = S.blocks[S.blocks.length - 1]; if (S.mover) S.mover.x = top.x; action(); return S.last; },
      missDrop: function () { var top = S.blocks[S.blocks.length - 1]; if (S.mover) S.mover.x = top.x - S.mover.w >= -S.mover.w && top.x >= 2 ? top.x - S.mover.w - 2 : top.x + top.w + 2; action(); return S.last; },
      action: action, ready: toReady
    };
  }
})();
