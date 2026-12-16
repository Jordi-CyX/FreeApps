// Helix Drop – weergave, invoer, geluid, muziek en opslag.
(function () {
  'use strict';
  var GAME_NAME = 'Helix Drop';             // weergavenaam: hier aanpassen bij een nieuwe naam
  var KEY = 'freeapps.helixdrop.v1';
  var BOT = /[?&]bot=1/.test(location.search);
  var L = window.HelixDropLogic;
  var $ = function (id) { return document.getElementById(id); };
  var TAU = L.TAU;

  document.title = GAME_NAME + ' – CyX Arcade';
  $('title').textContent = GAME_NAME;
  var am = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (am) am.content = GAME_NAME;

  // ---------- opslag ----------
  var save = { best: 0, level: 1, mute: false, musicOff: false };
  function posInt(v, min) { return typeof v === 'number' && isFinite(v) && v >= min ? Math.floor(v) : null; }
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (o && typeof o === 'object') {
        var b = posInt(o.best, 0), l = posInt(o.level, 1);
        if (b != null) save.best = b;
        if (l != null) save.level = l;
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
    bounce: function () { tone(330, 220, 0.07, 'sine', 0.16); },
    pass: function (combo) { var f = 520 * Math.pow(1.12, Math.min(6, combo)); tone(f, f * 1.3, 0.08, 'triangle', 0.16); },
    fire: function () { [520, 700, 900, 1200].forEach(function (f, i) { tone(f, f * 1.1, 0.1, 'sawtooth', 0.1, i * 0.05); }); },
    smash: function () { tone(180, 50, 0.22, 'square', 0.2); tone(900, 300, 0.12, 'sawtooth', 0.08); },
    danger: function () { tone(240, 50, 0.55, 'sawtooth', 0.24); },
    clear: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, f, 0.16, 'triangle', 0.24, i * 0.09); }); }
  };

  // ---------- canvas en wereld ----------
  var cv = $('c'), ctx = cv.getContext('2d'), W = 360, H = 640, scale = 1, worldW = 360, DPR = 1, bannerH = 0;
  var S = L.create();
  var phase = 'menu';          // menu | ready | play | dying | over | clearwait | clear
  var waitT = 0, cam = 0, flash = 0, flashCol = '255,255,255', shake = 0, anim = 0, newBest = false, pops = [], parts = [], trail = [];
  var keys = { left: false, right: false }, rotVel = 0, squash = 0;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    bannerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fa-banner-h')) || 0;
    scale = H / L.WORLD_H;
    worldW = W / scale;
    if (worldW > 620) { scale = W / 620; worldW = 620; }   // brede schermen: wereld niet te breed
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- kleuren ----------
  function hsl(h, s, l) { return 'hsl(' + (((h % 360) + 360) % 360).toFixed(0) + ',' + s + '%,' + l + '%)'; }
  function hueAt(level) { return 190 + (level - 1) * 37; }
  var RED = '#f2384f', RED_SIDE = '#a81d33', RED_DARK = '#c4273d';

  // ---------- tekenen ----------
  // Projectie: toren-as in het midden, kijkhoek van iets boven. Hoek a: 0 = voorkant (onder in beeld).
  var geo = { cx: 180, R: 120, FY: 0.40, pole: 34, TH: 26 };
  function setGeo() {
    geo.R = Math.min(worldW * 0.40, 150);
    geo.cx = worldW / 2;
    geo.pole = geo.R * 0.27;
  }
  function px(r, a) { return geo.cx + r * Math.sin(a); }
  function py(sy, r, a) { return sy + r * geo.FY * Math.cos(a); }

  function sectorPath(sy, a0, a1, rIn, rOut) {
    var n = Math.max(2, Math.ceil((a1 - a0) / 0.12)), i, a;
    ctx.beginPath();
    for (i = 0; i <= n; i++) { a = a0 + (a1 - a0) * i / n; if (i === 0) ctx.moveTo(px(rOut, a), py(sy, rOut, a)); else ctx.lineTo(px(rOut, a), py(sy, rOut, a)); }
    for (i = n; i >= 0; i--) { a = a0 + (a1 - a0) * i / n; ctx.lineTo(px(rIn, a), py(sy, rIn, a)); }
    ctx.closePath();
  }
  // buitenwand van een boog, alleen het naar voren gerichte deel
  function wallPath(sy, a0, a1, rOut, th) {
    var s0 = a0, s1 = a1;
    // beperk tot [-pi/2, pi/2] rond voorkant (rekening houdend met wikkeling)
    var m = (a0 + a1) / 2, shift = Math.round(m / TAU) * TAU; s0 -= shift; s1 -= shift;
    s0 = Math.max(s0, -Math.PI / 2); s1 = Math.min(s1, Math.PI / 2);
    if (s1 <= s0) return false;
    var n = Math.max(2, Math.ceil((s1 - s0) / 0.12)), i, a;
    ctx.beginPath();
    for (i = 0; i <= n; i++) { a = s0 + (s1 - s0) * i / n; if (i === 0) ctx.moveTo(px(rOut, a), py(sy, rOut, a)); else ctx.lineTo(px(rOut, a), py(sy, rOut, a)); }
    for (i = n; i >= 0; i--) { a = s0 + (s1 - s0) * i / n; ctx.lineTo(px(rOut, a), py(sy, rOut, a) + th); }
    ctx.closePath();
    return true;
  }
  function drawRing(sy, ring, level, full) {
    var R = geo.R, rIn = geo.pole, th = geo.TH, hue = hueAt(level) + ring.hue * 4;
    var top = hsl(hue, 70, 60), topLight = hsl(hue, 75, 68), side = hsl(hue, 62, 42);
    var list = [], k, a0, a1, v;
    if (full) { list.push({ a0: 0, a1: TAU, v: 3 }); }
    else {
      if (ring.broken) return;
      // aaneengesloten vakjes van dezelfde soort samen tekenen
      k = 0;
      while (k < L.SECTORS) {
        v = ring.sectors[k];
        var e = k; while (e + 1 < L.SECTORS && ring.sectors[e + 1] === v) e++;
        if (v !== L.GAP) list.push({ a0: k * L.SEC + S.rot, a1: (e + 1) * L.SEC + S.rot, v: v });
        k = e + 1;
      }
      // samenvoegen over de naad (sector 0 en laatste)
      if (list.length > 1 && ring.sectors[0] !== L.GAP && ring.sectors[0] === ring.sectors[L.SECTORS - 1]) {
        var f = list[0], l = list[list.length - 1];
        if (f.a0 === S.rot && Math.abs(l.a1 - (S.rot + TAU)) < 1e-9) { l.a1 = f.a1 + TAU; list.shift(); }
      }
    }
    // achterkant eerst (kleinste cos), voorkant laatst
    list.forEach(function (p) { var mid = (p.a0 + p.a1) / 2; p.d = Math.cos(mid) - (p.a1 - p.a0 > Math.PI ? 2 : 0); });
    list.sort(function (p, q) { return p.d - q.d; });
    for (var j = 0; j < list.length; j++) {
      var p = list[j], danger = p.v === L.DANGER;
      a0 = p.a0; a1 = p.a1;
      if (wallPath(sy, a0, a1, R, th)) { ctx.fillStyle = danger ? RED_SIDE : side; ctx.fill(); }
      sectorPath(sy, a0, a1, rIn, R);
      ctx.fillStyle = danger ? RED : (p.v === 3 ? '#ffd24a' : top); ctx.fill();
      // lichte binnenrand
      ctx.lineWidth = 1.5; ctx.strokeStyle = danger ? RED_DARK : (p.v === 3 ? '#e0a800' : topLight); ctx.stroke();
    }
  }
  function drawPole(yTop, yBot) {
    var r = geo.pole, x0 = geo.cx - r, x1 = geo.cx + r;
    var g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, '#2a2560'); g.addColorStop(0.35, '#5a52a8'); g.addColorStop(0.6, '#474094'); g.addColorStop(1, '#241f55');
    ctx.fillStyle = g; ctx.fillRect(x0, yTop, r * 2, yBot - yTop);
    // streepjes die meedraaien, zodat draaien goed zichtbaar is
    ctx.save(); ctx.beginPath(); ctx.rect(x0, yTop, r * 2, yBot - yTop); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    for (var k = 0; k < 8; k++) {
      var a = S.rot + k * TAU / 8, c = Math.cos(a);
      if (c <= 0) continue;
      var x = px(r, a), w = Math.max(1.5, 5 * c);
      ctx.fillRect(x - w / 2, yTop, w, yBot - yTop);
    }
    ctx.restore();
  }
  function drawBall(sx, sy, r) {
    var fire = S.fire && phase !== 'menu';
    if (fire) {
      for (var i = 0; i < trail.length; i++) {
        var t = trail[i]; ctx.globalAlpha = 0.35 * (1 - i / trail.length);
        ctx.fillStyle = i % 2 ? '#ffb02e' : '#ff6a1a'; ctx.beginPath(); ctx.arc(t.x, t.y, r * (0.9 - i * 0.06), 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.save(); ctx.shadowColor = '#ff8a1a'; ctx.shadowBlur = 26;
    }
    var qx = 1 + squash * 0.25, qy = 1 - squash * 0.25;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(qx, qy);
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
    if (fire) { g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#ffb02e'); g.addColorStop(1, '#f04a12'); }
    else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ffe45c'); g.addColorStop(1, '#f0a000'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.restore();
    if (fire) ctx.restore();
  }

  function drawWorld() {
    var ox = (W - worldW * scale) / 2, oy = (H - L.WORLD_H * scale) / 2;
    setGeo();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var hue = hueAt(S.level);
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, hsl(hue + 30, 50, 30)); bg.addColorStop(1, hsl(hue - 10, 45, 16));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 14);
    var topW = -oy / scale - 40, botW = (H - oy) / scale + 40;
    function sy(wy) { return wy - cam; }
    drawPole(topW, botW);
    var ballSy = sy(S.ball.y), ballDrawn = false;
    var first = Math.max(0, Math.floor((cam + topW) / L.SPACING) - 1), last = Math.min(L.RINGS, Math.ceil((cam + botW) / L.SPACING) + 1);
    for (var i = first; i <= last; i++) {
      var ry = sy(L.ringY(i));
      // bal zit vóór de toren: teken hem vóór de eerste ring waarvan de voorkant onder de bal ligt
      if (!ballDrawn && ry + geo.R * geo.FY * 0.2 > ballSy) { drawBall(geo.cx, ballSy, L.BALL_R); ballDrawn = true; }
      if (i === L.RINGS) drawRing(ry, { hue: 0 }, S.level, true); else drawRing(ry, S.rings[i], S.level, false);
    }
    if (!ballDrawn) drawBall(geo.cx, ballSy, L.BALL_R);
    // brokstukken en vonken
    for (var j = 0; j < S.debris.length; j++) {
      var d = S.debris[j]; ctx.save(); ctx.translate(d.x, sy(d.y)); ctx.rotate(d.rot); ctx.globalAlpha = Math.max(0, Math.min(1, d.life * 2));
      ctx.fillStyle = d.col; ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h); ctx.restore();
    }
    for (var q = 0; q < parts.length; q++) {
      var pt = parts[q]; ctx.globalAlpha = Math.max(0, pt.life / pt.max); ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(pt.x, sy(pt.y), pt.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // tekstjes
    for (var k = 0; k < pops.length; k++) {
      var p = pops[k];
      ctx.globalAlpha = Math.max(0, 1 - p.t / 1.0); ctx.fillStyle = p.col || '#fff'; ctx.font = '900 ' + (p.size || 26) + 'px sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,8,35,.55)';
      ctx.strokeText(p.text, p.x, p.y - p.t * 50); ctx.fillText(p.text, p.x, p.y - p.t * 50); ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = 'rgba(' + flashCol + ',' + flash.toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- effecten ----------
  function pop(text, col, size) { pops.length = 0; pops.push({ text: text, x: geo.cx, y: S.ball.y - cam - 40, t: 0, col: col, size: size }); }
  function burst(ring, col, n) {
    var y = L.ringY(ring);
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      S.debris.push({ x: geo.cx + Math.sin(a) * geo.R * 0.7, y: y + Math.random() * 10, vx: Math.sin(a) * (120 + Math.random() * 200), vy: -150 - Math.random() * 250,
        w: 14 + Math.random() * 18, h: 8 + Math.random() * 8, rot: Math.random() * 3, vr: (Math.random() - 0.5) * 10, life: 0.9 + Math.random() * 0.4, col: col });
    }
  }
  function sparks(col, n) {
    for (var i = 0; i < n; i++) parts.push({ x: geo.cx + (Math.random() - 0.5) * 30, y: S.ball.y + L.BALL_R, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 260,
      r: 2 + Math.random() * 3, life: 0.5, max: 0.5, col: col });
  }

  // ---------- schermen ----------
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function overlayOn() { document.body.classList.toggle('ov', phase === 'menu' || phase === 'over' || phase === 'clear'); }
  function refreshHud() {
    $('best').textContent = 'Beste ' + save.best;
    $('score').textContent = S.score;
    $('level').textContent = 'Level ' + S.level;
    $('mute').textContent = save.mute ? '\uD83D\uDD07' : '\uD83D\uDD0A';
    $('mute').classList.toggle('off', save.mute);
    $('mute').setAttribute('aria-pressed', String(save.mute));
  }
  function saveBest() { if (S.score > save.best) { save.best = S.score; newBest = true; } }
  function toMenu() {
    phase = 'menu'; L.reset(S); cam = S.ball.y - L.WORLD_H * 0.40; pops = []; parts = []; trail = []; S.debris = [];
    $('menuBest').textContent = 'Beste: ' + save.best; $('menuLevel').textContent = 'Level: ' + save.level;
    show('menu', true); show('result', false); show('clear', false); show('ready', false); overlayOn(); refreshHud();
  }
  function toReady() {
    phase = 'ready'; L.reset(S); cam = S.ball.y - L.WORLD_H * 0.40; pops = []; parts = []; trail = []; newBest = false; rotVel = 0;
    show('menu', false); show('result', false); show('clear', false); show('ready', true); overlayOn(); refreshHud();
  }
  function beginPlay() { if (phase === 'ready') { phase = 'play'; show('ready', false); } }
  function gameOver() {
    phase = 'over';
    saveBest(); store();
    $('resScore').textContent = S.score; $('resBest').textContent = save.best;
    var sub = newBest ? 'Nieuw record!' : '';
    sub += (sub ? ' ' : '') + 'Je kwam tot level ' + S.level + '. Pas op voor de rode vakjes!';
    $('resSub').textContent = sub;
    show('result', true); overlayOn(); refreshHud();
  }
  function levelClear() {
    phase = 'clear';
    saveBest();
    if (S.level + 1 > save.level) save.level = S.level + 1;
    store();
    $('clearTitle').textContent = 'Level ' + S.level + ' gehaald!';
    $('clearScore').textContent = S.score; $('clearBest').textContent = save.best;
    $('clearSub').textContent = (newBest ? 'Nieuw record! ' : '') + 'Level ' + (S.level + 1) + ' heeft ' + (S.level + 1 <= 2 ? 'meer' : 'nog meer') + ' rode vakjes en minder gaten.';
    show('clear', true); overlayOn(); refreshHud();
  }
  function nextLevel() {
    L.startLevel(S, S.level + 1); phase = 'play'; cam = S.ball.y - L.WORLD_H * 0.40; pops = []; parts = []; trail = []; rotVel = 0;
    show('clear', false); overlayOn(); refreshHud();
  }

  // ---------- gebeurtenissen uit de logica ----------
  function handleEvents() {
    var evs = L.takeEvents(S);
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'bounce') { if (phase === 'play') sfx.bounce(); squash = 1; }
      else if (e.type === 'pass') { sfx.pass(e.combo); if (e.combo === 2) pop('Combo x2', '#fff', 24); }
      else if (e.type === 'fire') { sfx.fire(); pop('Vuur! Combo x' + e.combo, '#ffb02e', 28); }
      else if (e.type === 'smash') { sfx.smash(); shake = 0.5; burst(e.ring, hsl(hueAt(S.level) + e.ring * 4, 70, 60), 9); pop('Sloop! +2', '#ffd24a', 28); }
      else if (e.type === 'danger') { sfx.danger(); flash = 0.55; flashCol = '242,56,79'; shake = 0.8; sparks(RED, 14); if (phase === 'play' || phase === 'ready') { phase = 'dying'; waitT = 0; show('ready', false); } }
      else if (e.type === 'clear') { sfx.clear(); sparks('#ffd24a', 24); phase = 'clearwait'; waitT = 0; }
    }
    if (evs.length) { $('score').textContent = S.score; }
  }

  // ---------- invoer ----------
  var ptr = null;
  var SENS = 0.011;            // radialen per pixel (op schaal 1)
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault(); audio();
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    ptr = { id: e.pointerId, x: e.clientX, moved: 0 };
    rotVel = 0;
    beginPlay();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    var dx = e.clientX - ptr.x; ptr.x = e.clientX; ptr.moved += Math.abs(dx);
    if (phase === 'ready' || phase === 'play') {
      var d = dx / scale * SENS * (worldW < 360 ? 360 / worldW : 1) * (worldW < 360 ? 1 : 1);
      L.rotate(S, d); rotVel = d;
      if (ptr.moved > 6) beginPlay();
    }
  });
  function endPtr(e) { if (ptr && e.pointerId === ptr.id) ptr = null; }
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'Left') { e.preventDefault(); keys.left = true; audio(); beginPlay(); }
    else if (k === 'ArrowRight' || k === 'Right') { e.preventDefault(); keys.right = true; audio(); beginPlay(); }
    else if (k === ' ' || k === 'Enter') {
      if (e.repeat) return;
      if (phase === 'menu' || phase === 'over') { e.preventDefault(); audio(); toReady(); }
      else if (phase === 'clear') { e.preventDefault(); audio(); nextLevel(); }
    }
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'Left') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'Right') keys.right = false;
  });
  $('start').addEventListener('click', function () { audio(); toReady(); });
  $('btnAgain').addEventListener('click', function () { audio(); toReady(); });
  $('resMenu').addEventListener('click', function () { toMenu(); });
  $('btnNext').addEventListener('click', function () { audio(); nextLevel(); });
  $('clearMenu').addEventListener('click', function () { toMenu(); });
  $('mute').addEventListener('click', function () { save.mute = !save.mute; store(); refreshHud(); });

  // ---------- lus ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    anim += dt;
    if (keys.left || keys.right) {
      var kv = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 3.2 * dt;
      if (phase === 'ready' || phase === 'play') L.rotate(S, kv);
      else if (phase === 'menu') L.rotate(S, dt * 0.6);
    } else if (phase === 'menu') L.rotate(S, dt * 0.5);
    if (phase === 'play' || phase === 'dying' || phase === 'ready' || phase === 'menu' || phase === 'clearwait' || phase === 'clear') L.advance(S, dt);
    handleEvents();
    if (phase === 'dying') { waitT += dt; if (waitT > 1.0) gameOver(); }
    if (phase === 'clearwait') { waitT += dt; if (waitT > 0.9) levelClear(); }
    flash = Math.max(0, flash - dt * 2.2);
    shake = Math.max(0, shake - dt * 2.2);
    squash = Math.max(0, squash - dt * 7);
    for (var i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > 1.0) pops.splice(i, 1); }
    for (var q = parts.length - 1; q >= 0; q--) { var p = parts[q]; p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) parts.splice(q, 1); }
    if (S.fire) { trail.unshift({ x: geo.cx, y: S.ball.y - cam }); if (trail.length > 7) trail.pop(); } else if (trail.length) trail.pop();
    // camera volgt de bal: bal blijft rond 40% van de hoogte
    var target = S.ball.y - L.WORLD_H * 0.40;
    if (phase === 'dying') target = cam;
    cam += (target - cam) * Math.min(1, dt * 9);
    for (var k = 0; k < pops.length; k++) pops[k].y = S.ball.y - cam - 42;
    drawWorld();
    requestAnimationFrame(frame);
  }
  toMenu();
  requestAnimationFrame(frame);

  // ---------- muziek (gedeelde module ../music.js) ----------
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !save.musicOff; }, set: function (on) { save.musicOff = !on; store(); } });
      window.FAMusic.start('helixdrop');
    } catch (e) {}
  }

  if (BOT) {
    window.__hd = {
      state: function () {
        return { phase: phase, score: S.score, level: S.level, state: S.state, rot: S.rot, next: S.next, combo: S.combo, fire: S.fire, ballY: S.ball.y, vy: S.ball.vy, cam: cam,
          rings: S.rings.map(function (r) { return { s: r.sectors.join(''), broken: r.broken }; }), under: S.next < L.RINGS ? L.sectorAt(S, S.next) : 1,
          save: JSON.parse(JSON.stringify(save)), music: window.FAMusic ? { current: FAMusic.current(), playing: FAMusic.isPlaying(), enabled: FAMusic.isEnabled() } : null,
          name: GAME_NAME, bannerH: bannerH, scale: scale, worldW: worldW };
      },
      // test: draai de toren zo dat vakje van soort 'kind' van de volgende ring onder de bal ligt (midden van dat vakje)
      aim: function (kind) {
        var i = Math.min(S.next, L.RINGS - 1), ring = S.rings[i], best = -1;
        for (var k = 0; k < L.SECTORS; k++) if (ring.sectors[k] === kind && !ring.broken) { best = k; if (ring.sectors[(k + 1) % L.SECTORS] === kind) break; }
        if (best < 0) return false;
        var mid = best; while (ring.sectors[(mid + 1) % L.SECTORS] === kind && mid !== best + L.SECTORS) mid++;
        var center = ((best + mid) / 2 + 0.5) * L.SEC;
        S.rot = L.norm(-center);
        return true;
      },
      setLevel: function (n) { L.startLevel(S, n); refreshHud(); },
      rotate: function (d) { L.rotate(S, d); },
      play: beginPlay, ready: toReady, next: nextLevel, menu: toMenu
    };
  }
})();
