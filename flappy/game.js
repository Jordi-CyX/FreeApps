// Birdy Flap – weergave, invoer, geluid, muziek en opslag.
(function () {
  'use strict';
  var GAME_NAME = 'Birdy Flap';            // weergavenaam: hier aanpassen bij een nieuwe naam
  var KEY = 'freeapps.flappy.v1';
  var BOT = /[?&]bot=1/.test(location.search);
  var L = window.FlappyLogic;
  var $ = function (id) { return document.getElementById(id); };

  document.title = GAME_NAME + ' – CyX Arcade';
  $('title').textContent = GAME_NAME;
  var am = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (am) am.content = GAME_NAME;

  // ---------- opslag ----------
  var save = { best: 0, unlocked: 1, bird: 0, mute: false, music: true };
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (o && typeof o === 'object') {
        if (isFinite(o.best) && o.best >= 0) save.best = Math.floor(o.best);
        if (isFinite(o.unlocked)) save.unlocked = Math.max(1, Math.min(3, Math.floor(o.unlocked)));
        save.unlocked = Math.max(save.unlocked, L.unlockedFor(save.best));
        if (isFinite(o.bird)) save.bird = Math.max(0, Math.min(save.unlocked - 1, Math.floor(o.bird)));
        save.mute = o.mute === true;
        save.music = o.music !== false;
      }
    } catch (e) { /* beschadigde opslag: standaardwaarden */ }
  }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  load();

  // ---------- geluid ----------
  var AC = null, master = null;
  function audio() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination); } catch (e) { AC = null; } }
    if (AC && AC.state === 'suspended') AC.resume();
    return AC;
  }
  function tone(f0, f1, dur, type, vol, delay) {
    if (save.mute || !audio()) return;
    var t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  var sfx = {
    flap: function () { tone(520, 760, 0.09, 'triangle', 0.25); },
    score: function () { tone(880, 880, 0.08, 'sine', 0.25); tone(1320, 1320, 0.1, 'sine', 0.2, 0.07); },
    hit: function () { tone(220, 60, 0.35, 'sawtooth', 0.25); },
    unlock: function () { [660, 830, 990, 1320].forEach(function (f, i) { tone(f, f, 0.14, 'triangle', 0.25, i * 0.1); }); }
  };

  // ---------- muziek (procedureel, eigen melodietje) ----------
  var musicGain = null, musicTimer = null, musicStep = 0, nextNote = 0, musicStarted = false;
  var BPM = 104, BEAT = 60 / BPM;
  // noten in MIDI; 0 = rust. 32 achtsten melodie + bas per 2 tellen
  var MEL = [72, 0, 76, 79, 76, 0, 74, 0, 72, 0, 69, 0, 71, 74, 0, 0,
             72, 0, 76, 79, 81, 79, 76, 0, 74, 76, 74, 71, 72, 0, 0, 0];
  var BASS = [48, 0, 0, 0, 55, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0,
              48, 0, 0, 0, 52, 0, 0, 0, 53, 0, 0, 0, 43, 0, 55, 0];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function note(m, t, dur, type, vol) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = hz(m);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.05);
  }
  function schedule() {
    if (!AC || !musicGain) return;
    while (nextNote < AC.currentTime + 0.25) {
      var i = musicStep % 32, t = Math.max(nextNote, AC.currentTime);
      if (MEL[i]) note(MEL[i], t, BEAT * 0.45, 'triangle', 0.16);
      if (BASS[i]) note(BASS[i], t, BEAT * 0.9, 'sine', 0.22);
      musicStep++; nextNote += BEAT / 2;
    }
  }
  function musicOn() {
    if (!save.music || !musicStarted || document.hidden || !audio()) return;
    if (!musicGain) { musicGain = AC.createGain(); musicGain.gain.value = 0.35; musicGain.connect(AC.destination); }
    musicGain.gain.cancelScheduledValues(AC.currentTime); musicGain.gain.setTargetAtTime(0.35, AC.currentTime, 0.2);
    if (nextNote < AC.currentTime) nextNote = AC.currentTime + 0.05;
    if (!musicTimer) musicTimer = setInterval(schedule, 80);
    schedule();
  }
  function musicOff() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (musicGain && AC) { musicGain.gain.cancelScheduledValues(AC.currentTime); musicGain.gain.setTargetAtTime(0.0001, AC.currentTime, 0.08); }
  }
  function firstTap() { if (!musicStarted) { musicStarted = true; musicOn(); } }
  document.addEventListener('visibilitychange', function () { if (document.hidden) musicOff(); else musicOn(); });

  // ---------- canvas en wereld ----------
  var cv = $('c'), ctx = cv.getContext('2d'), W = 360, H = 640, scale = 1, worldW = 360, DPR = 1;
  var S = L.create(360, 1);
  var phase = 'menu';          // menu | ready | play | dying | over
  var dieT = 0, flash = 0, anim = 0, newBest = false, unlockedNow = 0;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    scale = H / L.WORLD_H;
    worldW = W / scale;
    if (worldW > 760) { scale = W / 760; worldW = 760; }   // brede schermen: wereld niet te breed
    S.w = worldW;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- tekenen ----------
  var BIRDS = [
    { name: 'Munt', body: '#3cc7c0', belly: '#d8fff8', wing: '#249a96', crest: '#ff7a59' },
    { name: 'Koraal', body: '#ff7f9f', belly: '#ffe3ec', wing: '#d9537a', crest: '#ffd23f' },
    { name: 'Lavendel', body: '#a98bff', belly: '#efe8ff', wing: '#7a5ad6', crest: '#7cf0c0' }
  ];
  var MEDAL_NAMES = ['', 'Brons', 'Zilver', 'Goud', 'Platina'];

  // originele vogel: rond lijfje met kuifje, wangetje en waaierstaart
  function drawBird(c, x, y, r, rot, skin, flap) {
    var k = BIRDS[skin] || BIRDS[0];
    c.save(); c.translate(x, y); c.rotate(rot);
    // staart
    c.fillStyle = k.wing; c.beginPath(); c.moveTo(-r * 0.7, 0); c.lineTo(-r * 1.6, -r * 0.55); c.lineTo(-r * 1.35, 0); c.lineTo(-r * 1.6, r * 0.5); c.closePath(); c.fill();
    // kuif
    c.fillStyle = k.crest; c.beginPath(); c.moveTo(-r * 0.2, -r * 0.85); c.quadraticCurveTo(-r * 0.1, -r * 1.6, r * 0.35, -r * 1.35); c.quadraticCurveTo(r * 0.05, -r * 1.15, r * 0.25, -r * 0.9); c.closePath(); c.fill();
    // lijf
    c.fillStyle = k.body; c.beginPath(); c.ellipse(0, 0, r * 1.05, r * 0.95, 0, 0, Math.PI * 2); c.fill();
    c.lineWidth = r * 0.12; c.strokeStyle = 'rgba(20,30,60,.55)'; c.stroke();
    c.fillStyle = k.belly; c.beginPath(); c.ellipse(r * 0.1, r * 0.35, r * 0.62, r * 0.45, 0, 0, Math.PI * 2); c.fill();
    // vleugel
    c.save(); c.translate(-r * 0.2, r * 0.05); c.rotate(flap);
    c.fillStyle = k.wing; c.beginPath(); c.ellipse(-r * 0.15, 0, r * 0.55, r * 0.32, -0.2, 0, Math.PI * 2); c.fill(); c.restore();
    // oog
    c.fillStyle = '#fff'; c.beginPath(); c.arc(r * 0.45, -r * 0.3, r * 0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1b1b2f'; c.beginPath(); c.arc(r * 0.53, -r * 0.28, r * 0.15, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,120,120,.45)'; c.beginPath(); c.arc(r * 0.42, r * 0.08, r * 0.16, 0, Math.PI * 2); c.fill();
    // snaveltje
    c.fillStyle = '#ffb13b'; c.beginPath(); c.moveTo(r * 0.9, -r * 0.08); c.lineTo(r * 1.45, r * 0.08); c.lineTo(r * 0.9, r * 0.26); c.closePath(); c.fill();
    c.restore();
  }

  function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, Math.abs(h) / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  // obstakels: afgeronde stenen torens met een band, geen buizen
  function drawTower(c, x, y0, y1, top) {
    var w = L.PIPE_W;
    c.fillStyle = '#8d7bb8'; rr(c, x, y0, w, y1 - y0, 10); c.fill();
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 8, y0, 8, y1 - y0);
    c.fillStyle = 'rgba(30,20,60,.18)'; c.fillRect(x + w - 14, y0, 8, y1 - y0);
    c.strokeStyle = 'rgba(40,25,80,.45)'; c.lineWidth = 2;
    for (var yy = Math.ceil(y0 / 34) * 34; yy < y1; yy += 34) { c.beginPath(); c.moveTo(x + 1, yy); c.lineTo(x + w - 1, yy); c.stroke(); }
    var capH = 22, cy = top ? y1 - capH : y0;
    c.fillStyle = '#6a5896'; rr(c, x - 6, cy, w + 12, capH, 8); c.fill();
    c.fillStyle = '#7fd08a'; rr(c, x - 6, top ? cy + capH - 7 : cy, w + 12, 7, 3); c.fill();
  }

  function drawWorld() {
    var ox = (W - worldW * scale) / 2;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#6cc0ee'); sky.addColorStop(1, '#d6f3ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(ox, 0); ctx.scale(scale, scale);
    var ww = worldW, g = S.ground;
    // zon en wolken
    ctx.fillStyle = 'rgba(255,240,170,.85)'; ctx.beginPath(); ctx.arc(ww * 0.8, 90, 38, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (var i = 0; i < 4; i++) {
      var cx = ((i * 190 - S.scroll * 0.2) % (ww + 160) + ww + 160) % (ww + 160) - 80, cy = 110 + (i % 3) * 55;
      ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.arc(cx + 24, cy - 8, 28, 0, Math.PI * 2); ctx.arc(cx + 52, cy, 20, 0, Math.PI * 2); ctx.fill();
    }
    // heuvels
    ctx.fillStyle = '#9fd9a6'; ctx.beginPath(); ctx.moveTo(0, g);
    for (var hx = 0; hx <= ww + 20; hx += 20) ctx.lineTo(hx, g - 60 - 28 * Math.sin((hx + S.scroll * 0.4) / 70));
    ctx.lineTo(ww, g); ctx.fill();
    // torens
    for (var j = 0; j < S.pipes.length; j++) {
      var p = S.pipes[j], top = p.gy - p.gap / 2, bot = p.gy + p.gap / 2;
      drawTower(ctx, p.x, -20, top, true);
      drawTower(ctx, p.x, bot, g, false);
    }
    // grond
    ctx.fillStyle = '#e8c98a'; ctx.fillRect(-ox / scale, g, ww + 2 * ox / scale + 2, L.WORLD_H - g + 400);
    ctx.fillStyle = '#7cc46a'; ctx.fillRect(-ox / scale, g, ww + 2 * ox / scale + 2, 14);
    ctx.fillStyle = 'rgba(120,90,40,.25)';
    var off = S.scroll % 28;
    for (var gx = -off - 28; gx < ww + 28; gx += 28) ctx.fillRect(gx, g + 30, 12, 4);
    // vogel
    var b = S.bird, bx = ww * L.BIRD_X;
    var bob = (phase === 'menu' || phase === 'ready') ? Math.sin(anim * 3) * 7 : 0;
    var flapA = Math.sin(anim * (phase === 'play' ? 22 : 8)) * 0.5;
    drawBird(ctx, bx, b.y + bob, L.BIRD_R, phase === 'menu' ? 0 : b.rot, save.bird, flapA);
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + flash.toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- schermen ----------
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function overlayOn() { document.body.classList.toggle('ov', phase === 'menu' || phase === 'over'); }
  function medalText() { var m = L.medal(save.best); return m ? 'Medaille: ' + MEDAL_NAMES[m] : 'Medaille vanaf 10'; }
  function refreshHud() {
    $('best').textContent = 'Beste ' + save.best;
    $('score').textContent = S.score;
    $('mute').textContent = save.mute ? '\uD83D\uDD07' : '\uD83D\uDD0A';
    $('mute').classList.toggle('off', save.mute);
    $('music').classList.toggle('off', !save.music);
    $('music').setAttribute('aria-pressed', String(save.music));
  }
  function renderBirds() {
    var box = $('birds'); box.innerHTML = '';
    for (var i = 0; i < 3; i++) (function (i) {
      var locked = i >= save.unlocked;
      var btn = document.createElement('button');
      btn.className = 'bird' + (i === save.bird ? ' on' : '') + (locked ? ' lock' : '');
      btn.setAttribute('role', 'option'); btn.setAttribute('aria-selected', String(i === save.bird));
      btn.setAttribute('aria-label', BIRDS[i].name + (locked ? ', nog op slot, beste score ' + L.UNLOCK[i] : ''));
      var c = document.createElement('canvas'); c.width = 104; c.height = 88;
      var cc = c.getContext('2d'); drawBird(cc, 46, 46, 22, 0, i, 0);
      if (locked) { cc.fillStyle = 'rgba(20,30,60,.55)'; cc.font = 'bold 30px sans-serif'; cc.textAlign = 'center'; cc.fillText('\uD83D\uDD12', 52, 58); }
      btn.appendChild(c);
      var sm = document.createElement('small'); sm.textContent = locked ? 'Beste ' + L.UNLOCK[i] : BIRDS[i].name;
      btn.appendChild(sm);
      btn.addEventListener('click', function () { if (locked) { toast('Haal een beste score van ' + L.UNLOCK[i] + ' om deze vogel vrij te spelen'); return; } save.bird = i; store(); renderBirds(); });
      box.appendChild(btn);
    })(i);
    $('birdInfo').textContent = save.unlocked + '/3 vrij';
  }
  var toastT = null;
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.add('hidden'); }, 2200); }

  function toMenu() {
    phase = 'menu'; L.reset(S, 1); S.pipes = [];
    $('menuBest').textContent = 'Beste: ' + save.best; $('menuMedal').textContent = medalText();
    renderBirds(); show('menu', true); show('result', false); show('ready', false); overlayOn(); refreshHud();
  }
  function toReady() {
    phase = 'ready'; L.reset(S, (Math.random() * 1e9) | 0 || 1); S.pipes = []; newBest = false; unlockedNow = 0;
    show('menu', false); show('result', false); show('ready', true); overlayOn(); refreshHud();
  }
  function gameOver() {
    phase = 'over';
    var before = save.unlocked;
    if (S.score > save.best) { save.best = S.score; newBest = true; }
    save.unlocked = Math.max(save.unlocked, L.unlockedFor(save.best));
    unlockedNow = save.unlocked - before;
    store();
    var m = L.medal(S.score), md = $('resMedal');
    md.className = 'medal' + (m ? ' m' + m : ''); md.textContent = m ? MEDAL_NAMES[m] : '–';
    $('resScore').textContent = S.score; $('resBest').textContent = save.best;
    var sub = newBest ? 'Nieuw record!' : '';
    if (unlockedNow > 0) sub += (sub ? ' ' : '') + 'Nieuwe vogel vrijgespeeld: ' + BIRDS[save.unlocked - 1].name + '!';
    else if (!m) sub += (sub ? ' ' : '') + 'Haal 10 voor een medaille.';
    $('resSub').textContent = sub;
    if (unlockedNow > 0) sfx.unlock();
    show('result', true); overlayOn(); refreshHud();
  }

  // ---------- invoer ----------
  function action() {
    firstTap();
    if (phase === 'ready') { phase = 'play'; show('ready', false); L.start(S); sfx.flap(); }
    else if (phase === 'play') { L.flap(S); sfx.flap(); }
  }
  cv.addEventListener('pointerdown', function (e) { e.preventDefault(); action(); });
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault(); if (e.repeat) return;
      if (phase === 'menu') { firstTap(); toReady(); }
      else if (phase === 'over') { firstTap(); toReady(); }
      else action();
    } else if (e.key === 'Enter' && phase === 'menu') { firstTap(); toReady(); }
  });
  // klik op desktop werkt ook buiten het canvas (menu-knoppen uitgezonderd via hun eigen handlers)
  $('start').addEventListener('click', function () { firstTap(); toReady(); });
  $('btnAgain').addEventListener('click', function () { firstTap(); toReady(); });
  $('resMenu').addEventListener('click', function () { firstTap(); toMenu(); });
  $('mute').addEventListener('click', function () { firstTap(); save.mute = !save.mute; store(); refreshHud(); });
  $('music').addEventListener('click', function () { firstTap(); save.music = !save.music; store(); refreshHud(); if (save.music) musicOn(); else musicOff(); });

  // ---------- lus ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    anim += dt;
    if (phase === 'play') {
      var evs = L.advance(S, dt);
      for (var i = 0; i < evs.length; i++) {
        if (evs[i] === 'score') { sfx.score(); $('score').textContent = S.score; }
        if (evs[i] === 'hit') { sfx.hit(); flash = 0.7; phase = 'dying'; dieT = 0; }
      }
    } else if (phase === 'dying') {
      dieT += dt; flash = Math.max(0, flash - dt * 3);
      var b = S.bird; b.vy = Math.min(800, b.vy + L.G * dt); b.y += b.vy * dt; b.rot = Math.min(1.6, b.rot + dt * 4);
      if (b.y + L.BIRD_R >= S.ground) b.y = S.ground - L.BIRD_R;
      if (dieT > 0.9) gameOver();
    } else if (phase === 'menu' || phase === 'ready') {
      S.scroll += dt * 30;
    }
    flash = phase === 'dying' ? flash : Math.max(0, flash - dt * 3);
    drawWorld();
    requestAnimationFrame(frame);
  }
  toMenu();
  requestAnimationFrame(frame);

  if (BOT) {
    window.__fl = {
      state: function () { return { phase: phase, score: S.score, birdY: S.bird.y, vy: S.bird.vy, pipes: S.pipes.map(function (p) { return { x: p.x, gy: p.gy, gap: p.gap, passed: p.passed }; }), w: S.w, bx: S.w * L.BIRD_X, ground: S.ground, save: JSON.parse(JSON.stringify(save)), musicRunning: !!musicTimer, name: GAME_NAME }; },
      action: action, ready: toReady, autoplay: false,
      pilot: function (on) { window.__fl.autoplay = on; }
    };
    // eenvoudige autopiloot voor de test
    setInterval(function () {
      if (!window.__fl.autoplay || phase !== 'play') return;
      var t = null;
      for (var i = 0; i < S.pipes.length; i++) { var p = S.pipes[i]; if (p.x + L.PIPE_W > S.w * L.BIRD_X - L.BIRD_R) { t = p; break; } }
      var ty = t ? t.gy + 10 : S.ground - 80;
      if (S.bird.y > ty && S.bird.vy > 0) action();
    }, 16);
  }
})();
