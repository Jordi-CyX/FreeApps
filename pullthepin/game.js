/* Pin Fall – CyX Arcade. Trek de pinnen in de goede volgorde. Vanilla JS + Canvas 2D, geen externe bestanden. */
(function () {
  'use strict';
  var PT = window.PTLogic, LV = window.PTLevels || [], KEY = 'freeapps.pullthepin.v1', NL = LV.length, WW = PT.W, WH = PT.H;
  var BOT = /[?&]bot=1/.test(location.search), HINT_COST = 25, FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  var $ = function (id) { return document.getElementById(id); };
  var TIPS = {
    first: 'Tik op een pin om hem uit te trekken. Laat de munt bij de held vallen!',
    order: 'De volgorde telt: bedenk eerst welke pin je het eerst trekt.',
    gray: 'Een grijze bal wordt goud als hij een gouden munt raakt. Haal ze allemaal binnen!',
    lava: '🔥 Lava is dodelijk. Laat het nooit bij de held komen!',
    water: '💧 Water maakt van lava harde steen. Gebruik het slim!',
    bomb: '💣 Een bom ontploft bij een harde klap of in lava. Hou hem bij de held weg!',
    enemy: '👾 Versla de vijanden: met lava, een bom of een harde klap. Raken ze de held, dan verlies je.'
  };

  /* ---------- opslag ---------- */
  var save = { v: 1, unlocked: 1, stars: {}, coins: 30, muted: false, level: 1, tips: {}, hints: 0 };
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o) return;
      save.unlocked = Math.max(1, Math.min(NL, o.unlocked | 0 || 1));
      save.stars = o.stars && typeof o.stars === 'object' ? o.stars : {};
      save.coins = o.coins === undefined ? 30 : Math.max(0, o.coins | 0);
      save.muted = !!o.muted; save.musicOff = !!o.musicOff; save.level = Math.max(1, Math.min(save.unlocked, o.level | 0 || save.unlocked));
      save.tips = o.tips && typeof o.tips === 'object' ? o.tips : {}; save.hints = o.hints | 0;
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }

  /* ---------- geluid (WebAudio) ---------- */
  var ac = null, noiseBuf = null, lastSfx = {};
  function ensureAudio() { try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended') ac.resume(); } catch (e) {} }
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
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      var t0 = ac.currentTime + (delay || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 1000, t0); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, (freq || 1000) * sweep), t0 + dur);
      g.gain.setValueAtTime(vol || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + dur);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(660, 0.05, 'sine', 0.08); },
    pull: function () { noise(0.28, 0.1, 0, 3000, 0.2); tone(300, 0.2, 'triangle', 0.07, 0.5); },
    coin: function () { tone(1180, 0.09, 'square', 0.06, 0, 0, 3200); tone(1760, 0.18, 'square', 0.05, 0, 0.07, 3200); },
    gild: function () { tone(880, 0.1, 'triangle', 0.1); tone(1320, 0.18, 'triangle', 0.09, 0, 0.06); },
    stone: function () { noise(0.4, 0.12, 0, 5000, 0.3); tone(220, 0.25, 'sawtooth', 0.04, 0.6, 0, 900); },
    boom: function () { noise(0.9, 0.5, 0, 900, 0.1); tone(70, 0.6, 'sine', 0.3, 0.4); tone(48, 0.8, 'triangle', 0.2, 0.5, 0.05); },
    kill: function () { tone(400, 0.2, 'square', 0.07, 0.4, 0, 1500); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.17, 0, i * 0.11); }); tone(1568, 0.5, 'sine', 0.12, 0, 0.6); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.16, 0.9, i * 0.17); }); },
    hint: function () { [660, 880, 1100].forEach(function (f, i) { tone(f, 0.12, 'triangle', 0.14, 0, i * 0.07); }); },
    nope: function () { tone(180, 0.18, 'square', 0.08, 0.7, 0, 900); }
  };
  function sfx(k) { var now = Date.now(); if (lastSfx[k] && now - lastSfx[k] < 70) return; lastSfx[k] = now; try { SFX[k](); } catch (e) {} }

  /* ---------- DOM + schaal ---------- */
  var cv = $('c'), ctx = cv.getContext('2d');
  var elMenu = $('menu'), elRes = $('result'), elLvl = $('lvl'), elCoin = $('coinChip'), elMute = $('mute'), elToast = $('toast');
  var elGold = $('gGold'), elEnemy = $('gEnemy'), elWait = $('gWait'), elHint = $('btnHint');
  var W = 390, H = 844, DPR = 1, S = 1, OX = 0, OY = 0, staticCv = null, staticKey = '';
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var top = $('goal').getBoundingClientRect().bottom + 6, bot = $('bar').getBoundingClientRect().top - 4;
    var availH = Math.max(220, bot - top), M = 14;
    S = Math.min((W - 8) / (WW + M), availH / (WH + M)); OX = (W - WW * S) / 2; OY = top + (availH - WH * S) / 2;
    staticKey = '';
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  /* ---------- toestand ---------- */
  var state = 'menu', cur = 1, level = null, st = null, queue = [], acc = 0, endT = 0, endShown = false, time = 0, menuLevel = save.level, hintPin = -1, hintT = 0, fx = [], shake = 0, toastT = 0, runCoins = 0;
  function levelTypes(lv) { var o = {}; lv.items.forEach(function (i) { o[i.t] = 1; }); (lv.liquids || []).forEach(function (q) { o[q.t] = 1; }); return o; }
  var firstOf = {}; (function () { var seen = {}; LV.forEach(function (lv, i) { var ty = levelTypes(lv); Object.keys(ty).forEach(function (t) { if (!seen[t]) { seen[t] = 1; firstOf[i + 1] = (firstOf[i + 1] || []).concat(t); } }); }); })();

  function loadLevel(n) {
    cur = Math.max(1, Math.min(NL, n | 0)); level = LV[cur - 1]; st = PT.create(level); PT.settle(st); st.ev = []; // eerst laten we alles tot rust komen, zodat je meteen kunt spelen
    queue = []; acc = 0; endT = 0; endShown = false; fx = []; hintPin = -1; hintT = 0; shake = 0; runCoins = 0; staticKey = '';
    elLvl.textContent = 'Level ' + cur; save.level = cur; persist(); updateHud();
    var tip = null, t = firstOf[cur];
    if (cur === 1 && !save.tips.first) { tip = TIPS.first; save.tips.first = 1; }
    else if (cur === 2 && !save.tips.order) { tip = TIPS.order; save.tips.order = 1; }
    else if (t) t.forEach(function (k) { if (!tip && TIPS[k] && !save.tips[k]) { tip = TIPS[k]; save.tips[k] = 1; } });
    if (tip) { persist(); toast(tip, 5200); }
  }
  function updateHud() {
    elCoin.textContent = '🪙 ' + save.coins; elMute.textContent = save.muted ? '🔇' : '🔊';
    if (st) {
      elGold.textContent = '🪙 ' + st.collected + '/' + st.need; elGold.className = st.collected >= st.need ? 'ok' : '';
      var ne = 0; level.items.forEach(function (i) { if (i.t === 'enemy') ne++; });
      elEnemy.classList.toggle('hidden', !ne); elEnemy.textContent = '👾 ' + (ne - st.enemies) + '/' + ne; elEnemy.className = ne && !st.enemies ? 'ok' : '';
    }
    elHint.innerHTML = '💡 Hint <small>' + HINT_COST + '</small>';
  }
  function toast(s, ms) { elToast.textContent = s; elToast.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { elToast.classList.add('hidden'); }, ms || 2400); }

  /* ---------- invoer ---------- */
  function toWorld(e) { return { x: (e.clientX - OX) / S, y: (e.clientY - OY) / S }; }
  function pinAt(p) {
    var best = -1, bd = Math.max(16, 30 / S);
    st.pins.forEach(function (pn, i) {
      if (pn.state !== 0 || queue.indexOf(i) >= 0) return;
      var dx = pn.x2 - pn.x1, dy = pn.y2 - pn.y1, l2 = dx * dx + dy * dy, t = l2 ? ((p.x - pn.x1) * dx + (p.y - pn.y1) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
      var d = Math.hypot(p.x - (pn.x1 + t * dx), p.y - (pn.y1 + t * dy)), dk = Math.hypot(p.x - pn.x2, p.y - pn.y2) - 6; d = Math.min(d, Math.max(0, dk));
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function tapPin(i) {
    if (i < 0 || !st || st.status !== 'play' || state !== 'play') return false;
    ensureAudio(); if (queue.indexOf(i) < 0 && st.pins[i].state === 0) { queue.push(i); hintPin = hintPin === i ? -1 : hintPin; }
    return true;
  }
  cv.addEventListener('pointerdown', function (e) { e.preventDefault(); ensureAudio(); if (state !== 'play') return; var i = pinAt(toWorld(e)); if (i >= 0) tapPin(i); });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- knoppen ---------- */
  function setOverlay(on) { document.body.classList.toggle('ov', on); }
  function showMenu() {
    state = 'menu'; elRes.classList.add('hidden'); elMenu.classList.remove('hidden'); setOverlay(true); buildLevels(); updateMenu();
  }
  function buildLevels() {
    var g = $('levels'); g.innerHTML = '';
    for (var n = 1; n <= NL; n++) {
      var b = document.createElement('button'), lock = n > save.unlocked, s = save.stars[n] | 0;
      b.className = 'lv' + (lock ? ' lock' : '') + (s ? ' done' : '') + (n === menuLevel ? ' on' : ''); b.type = 'button'; b.dataset.n = n; b.setAttribute('role', 'option');
      b.setAttribute('aria-label', 'Level ' + n + (lock ? ' vergrendeld' : s ? ', ' + s + ' sterren' : ''));
      b.innerHTML = '<b>' + (lock ? '🔒' : n) + '</b><i>' + (s ? '★★★'.slice(0, s) : '') + '</i>'; g.appendChild(b);
    }
    $('lvlCount').textContent = Math.min(save.unlocked - (save.stars[save.unlocked] ? 0 : 1), Object.keys(save.stars).length) + ' / ' + NL + ' gehaald';
  }
  function updateMenu() {
    $('menuCoins').textContent = '🪙 ' + save.coins + ' munten'; $('start').textContent = 'Speel level ' + menuLevel; $('menuSound').textContent = 'Geluid: ' + (save.muted ? 'uit' : 'aan');
    var on = $('levels').querySelector('.on'); if (on && on.scrollIntoView) { var g = $('levels'); g.scrollTop = Math.max(0, on.offsetTop - g.offsetTop - 60); }
  }
  $('levels').addEventListener('click', function (e) {
    var b = e.target.closest('.lv'); if (!b) return; var n = +b.dataset.n;
    if (n > save.unlocked) { sfx('nope'); toast('Haal eerst level ' + save.unlocked + ' om dit level te openen', 2000); return; }
    ensureAudio(); sfx('click'); menuLevel = n; buildLevels(); updateMenu();
  });
  function startPlay(n) { ensureAudio(); elMenu.classList.add('hidden'); elRes.classList.add('hidden'); setOverlay(false); loadLevel(n); state = 'play'; resize(); }
  $('start').addEventListener('click', function () { ensureAudio(); sfx('click'); startPlay(menuLevel); });
  $('menuSound').addEventListener('click', function () { toggleMute(); updateMenu(); });
  function toggleMute() { save.muted = !save.muted; persist(); ensureAudio(); sfx('click'); updateHud(); }
  elMute.addEventListener('click', toggleMute);
  $('btnMenu').addEventListener('click', function () { ensureAudio(); sfx('click'); menuLevel = cur; showMenu(); });
  $('btnRestart').addEventListener('click', function () { ensureAudio(); sfx('click'); loadLevel(cur); });
  $('resRetry').addEventListener('click', function () { ensureAudio(); sfx('click'); startPlay(cur); });
  $('resNext').addEventListener('click', function () { ensureAudio(); sfx('click'); startPlay(Math.min(NL, cur + 1)); });
  $('resMenu').addEventListener('click', function () { sfx('click'); menuLevel = Math.min(save.unlocked, cur); showMenu(); });
  elHint.addEventListener('click', function () { doHint(); });
  $('resHint').addEventListener('click', function () { startPlay(cur); setTimeout(doHint, 50); });

  function doHint() {
    ensureAudio();
    if (state !== 'play' || !st || st.status !== 'play') return;
    if (save.coins < HINT_COST) { sfx('nope'); toast('Je hebt ' + HINT_COST + ' munten nodig voor een hint. Win levels om munten te verdienen.', 2800); return; }
    if (!PT.isSettled(st) || queue.length) { sfx('nope'); toast('Wacht tot alles stilstaat', 1600); return; }
    var next = -1, pulls = st.pulls, sol = level.sol, prefix = pulls.length < sol.length;
    for (var i = 0; i < pulls.length && prefix; i++) if (pulls[i] !== sol[i]) prefix = false;
    if (prefix) next = sol[pulls.length];
    else { var r = PT.solveFrom(PT.clone(st), { deepening: true, first: true, maxNodes: 4000 }); if (r.solvable) next = r.best[0]; }
    if (next < 0) { toast('Hier is geen oplossing meer mogelijk. Tik op Opnieuw.', 3000); sfx('nope'); return; }
    save.coins -= HINT_COST; save.hints++; persist(); hintPin = next; hintT = 7; sfx('hint'); updateHud(); toast('💡 Trek de pin die knippert', 2400);
  }

  /* ---------- einde van een level ---------- */
  var WHY = { lava: 'De held is verbrand door de lava!', vijand: 'Een vijand heeft de held te pakken!', bom: 'Boem! De bom heeft de held geraakt.', vast: 'Geen pinnen meer, en nog niet alles is binnen.' };
  function showEnd() {
    endShown = true; state = 'end';
    if (st.status === 'win') {
      var n = st.pulls.length, stars = PT.stars(level.par, n), first = !save.stars[cur];
      var reward = first ? 10 + 5 * stars + st.need * 2 : 5; save.coins += reward;
      if (!save.stars[cur] || save.stars[cur] < stars) save.stars[cur] = stars;
      save.unlocked = Math.min(NL, Math.max(save.unlocked, cur + 1)); persist(); updateHud();
      $('resTitle').textContent = 'Gewonnen!'; $('resText').textContent = 'Je trok ' + n + ' ' + (n === 1 ? 'pin' : 'pinnen') + (stars === 3 ? ' – perfect!' : '. Kun je het met ' + level.par + '?');
      $('resStars').innerHTML = [1, 2, 3].map(function (k) { return '<span class="star' + (k <= stars ? ' on' : '') + '" style="animation-delay:' + (k * 0.18) + 's">★</span>'; }).join('');
      $('resCoins').textContent = '+' + reward + ' munten · totaal 🪙 ' + save.coins;
      $('resNext').classList.toggle('hidden', cur >= NL); $('resNext').textContent = 'Volgend level'; $('resHint').classList.add('hidden');
      if (cur >= NL) $('resText').textContent += ' Je hebt alle levels gehaald!';
    } else {
      $('resTitle').textContent = 'Mislukt'; $('resText').textContent = WHY[st.why] || 'Probeer een andere volgorde.';
      $('resStars').innerHTML = ''; $('resCoins').textContent = '🪙 ' + save.coins + ' munten'; $('resNext').classList.add('hidden'); $('resHint').classList.remove('hidden');
      $('resHint').textContent = '💡 Hint (' + HINT_COST + ' munten)'; $('resHint').disabled = save.coins < HINT_COST;
    }
    elRes.classList.remove('hidden'); setOverlay(true);
  }

  /* ---------- effecten ---------- */
  function burst(x, y, col, n, sp, life, r) { for (var i = 0; i < n; i++) { var a = (i / n) * 6.283 + (i * 1.7), s = sp * (0.4 + ((i * 37) % 10) / 10); fx.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - sp * 0.3, life: life, max: life, col: col, r: r || 2.5, g: 0 }); } }
  function handleEvents() {
    var ev = st.ev; if (!ev || !ev.length) return;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.k === 'pull') sfx('pull');
      else if (e.k === 'coin') { sfx('coin'); burst(e.x, e.y, '#ffe36e', 10, 90, 0.6, 2.6); runCoins++; updateHud(); }
      else if (e.k === 'gild') { sfx('gild'); burst(e.x, e.y, '#fff2a8', 8, 60, 0.5, 2.2); }
      else if (e.k === 'stone') { sfx('stone'); burst(e.x, e.y, 'rgba(230,230,240,.8)', 3, 30, 0.7, 4); }
      else if (e.k === 'boom') { sfx('boom'); shake = 0.45; fx.push({ ring: true, x: e.x, y: e.y, life: 0.4, max: 0.4, r: PT.BLAST }); burst(e.x, e.y, '#ffb347', 22, 260, 0.6, 3.5); burst(e.x, e.y, '#555', 10, 120, 0.9, 5); }
      else if (e.k === 'kill') { sfx('kill'); burst(e.x, e.y, '#c04fff', 14, 130, 0.6, 3); }
    }
    ev.length = 0; updateHud();
  }

  /* ---------- tekenen ---------- */
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawStatic() {
    var key = W + 'x' + H + ':' + cur + ':' + S + ':' + DPR;
    if (!staticCv) staticCv = document.createElement('canvas');
    if (staticKey !== key) {
      staticKey = key; staticCv.width = cv.width; staticCv.height = cv.height; var c = staticCv.getContext('2d');
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a2268'); g.addColorStop(1, '#190d38'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(255,255,255,.04)'; for (var i = 0; i < 26; i++) { var px = ((i * 97) % 100) / 100 * W, py = ((i * 53) % 100) / 100 * H; c.beginPath(); c.arc(px, py, 14 + (i % 5) * 9, 0, 6.283); c.fill(); }
      c.setTransform(DPR * S, 0, 0, DPR * S, DPR * OX, DPR * OY);
      // grot
      var cg = c.createLinearGradient(0, 8, 0, 472); cg.addColorStop(0, '#45306f'); cg.addColorStop(1, '#2a1a4d');
      c.fillStyle = cg; c.beginPath(); c.moveTo(18, 6); c.lineTo(302, 6); c.quadraticCurveTo(314, 6, 314, 18); c.lineTo(314, 462); c.quadraticCurveTo(314, 474, 302, 474); c.lineTo(18, 474); c.quadraticCurveTo(6, 474, 6, 462); c.lineTo(6, 18); c.quadraticCurveTo(6, 6, 18, 6); c.fill();
      c.fillStyle = 'rgba(255,255,255,.035)'; for (var by = 20; by < 470; by += 34) for (var bx = (by / 34 % 2) ? 14 : 34; bx < 310; bx += 40) { c.beginPath(); c.arc(bx, by, 7, 0, 6.283); c.fill(); }
      c.lineCap = 'round'; c.lineJoin = 'round';
      level.segs.forEach(function (s, idx) {
        if (idx < 3) return;
        c.strokeStyle = '#150a30'; c.lineWidth = 12; c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke();
        c.strokeStyle = '#a894d6'; c.lineWidth = 8; c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(s[0], s[1] - 2); c.lineTo(s[2], s[3] - 2); c.stroke();
      });
      c.strokeStyle = '#150a30'; c.lineWidth = 12; c.beginPath(); c.moveTo(18, 6); c.lineTo(302, 6); c.quadraticCurveTo(314, 6, 314, 18); c.lineTo(314, 462); c.quadraticCurveTo(314, 474, 302, 474); c.lineTo(18, 474); c.quadraticCurveTo(6, 474, 6, 462); c.lineTo(6, 18); c.quadraticCurveTo(6, 6, 18, 6); c.stroke();
      c.strokeStyle = '#a894d6'; c.lineWidth = 8; c.stroke();
      if (level.bucket) { var b = level.bucket; c.fillStyle = 'rgba(255,210,63,.18)'; c.fillRect(b.x, b.y, b.w, b.h); c.strokeStyle = '#ffd23f'; c.lineWidth = 3; c.strokeRect(b.x, b.y, b.w, b.h); }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(staticCv, 0, 0);
  }
  function circ(x, y, r, c0, c1, ol) {
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = g; ctx.fill(); if (ol) { ctx.lineWidth = 1.4; ctx.strokeStyle = ol; ctx.stroke(); }
  }
  function drawHero(h, mood) {
    var x = h.x, y = h.y, r = PT.HERO_R;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + r + 1, r * 0.9, 3, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#e53b4a'; ctx.beginPath(); ctx.moveTo(x - r * 0.9, y - 2); ctx.lineTo(x + r * 0.9, y - 2); ctx.lineTo(x + r * 1.15, y + r); ctx.lineTo(x - r * 1.15, y + r); ctx.closePath(); ctx.fill();
    circ(x, y, r, '#ffd9b0', '#e8a46c', '#7a4a22');
    ctx.fillStyle = '#3c6cd8'; ctx.beginPath(); ctx.arc(x, y - 2, r + 0.5, Math.PI * 1.03, Math.PI * 1.97); ctx.lineTo(x + r * 0.6, y - r * 0.35); ctx.lineTo(x - r * 0.6, y - r * 0.35); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1b1b3a'; ctx.fillStyle = '#1b1b3a'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    if (mood === 'dead') { [-5, 5].forEach(function (dx) { ctx.beginPath(); ctx.moveTo(x + dx - 2, y - 1); ctx.lineTo(x + dx + 2, y + 3); ctx.moveTo(x + dx + 2, y - 1); ctx.lineTo(x + dx - 2, y + 3); ctx.stroke(); }); ctx.beginPath(); ctx.arc(x, y + 9, 3, Math.PI, 0); ctx.stroke(); }
    else if (mood === 'scared') { ctx.beginPath(); ctx.arc(x - 5, y + 1, 2.4, 0, 6.283); ctx.arc(x + 5, y + 1, 2.4, 0, 6.283); ctx.fill(); ctx.beginPath(); ctx.ellipse(x, y + 8, 2.6, 3.4, 0, 0, 6.283); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(x - 5, y + 1, 1.8, 0, 6.283); ctx.arc(x + 5, y + 1, 1.8, 0, 6.283); ctx.fill(); ctx.beginPath(); ctx.arc(x, y + 5, mood === 'happy' ? 5 : 3.4, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke(); }
  }
  function drawEnemy(p, t) {
    var x = p.x, y = p.y, r = p.r; circ(x, y, r, '#c46bff', '#6a1fa8', '#2c0a52');
    ctx.fillStyle = '#2c0a52'; ctx.beginPath(); ctx.moveTo(x - r * 0.7, y - r * 0.6); ctx.lineTo(x - r * 0.45, y - r * 1.25); ctx.lineTo(x - r * 0.1, y - r * 0.85); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + r * 0.7, y - r * 0.6); ctx.lineTo(x + r * 0.45, y - r * 1.25); ctx.lineTo(x + r * 0.1, y - r * 0.85); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x - 5, y - 2, 3.6, 4.4, 0, 0, 6.283); ctx.ellipse(x + 5, y - 2, 3.6, 4.4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#d00'; ctx.beginPath(); ctx.arc(x - 5, y - 1, 1.7, 0, 6.283); ctx.arc(x + 5, y - 1, 1.7, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#2c0a52'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 7, y + 7); ctx.lineTo(x - 3, y + 5); ctx.lineTo(x + 1, y + 8); ctx.lineTo(x + 4, y + 5); ctx.lineTo(x + 7, y + 7); ctx.stroke();
  }
  function drawPart(p, t) {
    var x = p.x, y = p.y, r = p.r;
    if (p.t === 'gold') { circ(x, y, r, '#fff3a0', '#e49b00', '#8a5a00'); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.16, -0.6, 0, 6.283); ctx.fill(); ctx.fillStyle = '#b87400'; ctx.font = '900 ' + Math.round(r * 1.05) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', x, y + 0.7); }
    else if (p.t === 'gray') { circ(x, y, r, '#d4d8e2', '#7d8394', '#454a58'); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.16, -0.6, 0, 6.283); ctx.fill(); }
    else if (p.t === 'bomb') { circ(x, y, r, '#5a5f70', '#14151c', '#000'); ctx.strokeStyle = '#a88b5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + r * 0.4, y - r * 0.8); ctx.quadraticCurveTo(x + r * 0.9, y - r * 1.3, x + r * 1.2, y - r * 1.1); ctx.stroke(); var fl = (Math.sin(t * 22) + 1) / 2; ctx.fillStyle = fl > 0.5 ? '#ffec6b' : '#ff7a1a'; ctx.beginPath(); ctx.arc(x + r * 1.2, y - r * 1.1, 2.6 + fl * 1.2, 0, 6.283); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.2, 0, 6.283); ctx.fill(); }
    else if (p.t === 'enemy') drawEnemy(p, t);
    else if (p.t === 'stone') circ(x, y, r + 0.6, '#b9bac4', '#5e606d', '#3a3b46');
  }
  function drawLiquids() {
    var lava = [], water = [], i, p;
    for (i = 0; i < st.parts.length; i++) { p = st.parts[i]; if (p.t === 'lava') lava.push(p); else if (p.t === 'water') water.push(p); }
    [[lava, 'rgba(255,90,0,.35)', '#ff5a14', '#ffb02e'], [water, 'rgba(60,150,255,.3)', '#2f8bff', '#8fd0ff']].forEach(function (L) {
      var a = L[0]; if (!a.length) return;
      ctx.fillStyle = L[1]; ctx.beginPath(); a.forEach(function (q) { ctx.moveTo(q.x + 8.5, q.y); ctx.arc(q.x, q.y, 8.5, 0, 6.283); }); ctx.fill();
      ctx.fillStyle = L[2]; ctx.beginPath(); a.forEach(function (q) { ctx.moveTo(q.x + 6.4, q.y); ctx.arc(q.x, q.y, 6.4, 0, 6.283); }); ctx.fill();
      ctx.fillStyle = L[3]; ctx.beginPath(); a.forEach(function (q) { ctx.moveTo(q.x + 3.2, q.y - 1.6); ctx.arc(q.x, q.y - 1.6, 3.2, 0, 6.283); }); ctx.fill();
    });
  }
  function drawPins(t) {
    var settled = PT.isSettled(st);
    st.pins.forEach(function (pn, i) {
      if (pn.state === 2) return;
      var sg = PT.pinSeg(pn), q = queue.indexOf(i) >= 0, hi = hintPin === i && hintT > 0, pulse = (Math.sin(t * 6) + 1) / 2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3a2200'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(sg[0], sg[1]); ctx.lineTo(sg[2], sg[3]); ctx.stroke();
      ctx.strokeStyle = q ? '#fff3a0' : '#f4c542'; ctx.lineWidth = 7.5; ctx.beginPath(); ctx.moveTo(sg[0], sg[1]); ctx.lineTo(sg[2], sg[3]); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sg[0], sg[1] - 1.8); ctx.lineTo(sg[2], sg[3] - 1.8); ctx.stroke();
      var hx = pn.x2, hy = pn.y2, kr = 8.5 + (hi ? pulse * 3 : 0);
      if (hi) { ctx.strokeStyle = 'rgba(255,255,255,' + (0.4 + pulse * 0.5) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hx, hy, kr + 6, 0, 6.283); ctx.stroke(); ctx.beginPath(); ctx.arc((sg[0] + sg[2]) / 2, (sg[1] + sg[3]) / 2, 20 + pulse * 6, 0, 6.283); ctx.stroke(); }
      circ(hx, hy, kr, '#ffe98a', '#d99a00', '#3a2200');
      if (pn.state === 0 && settled && !q && st.status === 'play') { ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + pulse * 0.25) + ')'; ctx.beginPath(); ctx.arc(hx, hy, 3 + pulse * 1.5, 0, 6.283); ctx.fill(); }
    });
  }
  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    drawStatic();
    var sx = shake > 0 ? Math.sin(t * 90) * shake * 10 : 0, sy = shake > 0 ? Math.cos(t * 77) * shake * 8 : 0;
    ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * (OX + sx), DPR * (OY + sy));
    var h = level.hero, mood = 'normal';
    if (st.status === 'lose' && st.why !== 'vast') mood = 'dead'; else if (st.status === 'win') mood = 'happy';
    else { for (var i = 0; i < st.parts.length; i++) { var p = st.parts[i]; if ((p.t === 'lava' || p.t === 'enemy' || p.t === 'bomb') && Math.abs(p.x - h.x) < 70 && Math.abs(p.y - h.y) < 70) { mood = 'scared'; break; } } }
    drawHero(h, mood);
    drawLiquids();
    st.parts.forEach(function (p) { if (p.t !== 'lava' && p.t !== 'water') drawPart(p, t); });
    drawPins(t);
    fx.forEach(function (f) {
      var a = Math.max(0, f.life / f.max);
      if (f.ring) { ctx.strokeStyle = 'rgba(255,200,90,' + a + ')'; ctx.lineWidth = 6 * a + 1; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - a * 0.8), 0, 6.283); ctx.stroke(); return; }
      ctx.globalAlpha = a; ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.4 + a * 0.6), 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ---------- hoofdlus ---------- */
  function stepOnce() { // één tik van 1/60 s: eerst de wachtrij (alleen als alles stilstaat), dan de simulatie
    if (st.status === 'play' && queue.length && PT.isSettled(st)) PT.pull(st, queue.shift());
    PT.tick(st);
  }
  var last = 0, started = false;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; time += dt;
    if (!level) return;
    if (state === 'play' || (state === 'end' && false)) {
      acc += dt * (queue.length && !PT.isSettled(st) ? 3 : 1); var n = 0;
      while (acc >= 1 / 60 && n < 8) { acc -= 1 / 60; n++; stepOnce(); if (st.status !== 'play') break; }
      if (acc > 0.1) acc = 0;
      handleEvents();
      var waiting = st.status === 'play' && (queue.length > 0 || !PT.isSettled(st)); elWait.classList.toggle('hidden', !waiting || st.tick < 90);
      if (st.status !== 'play' && !endShown) {
        if (!endT) { endT = time; if (st.status === 'win') sfx('win'); else { sfx('lose'); shake = 0.3; } }
        if (time - endT > (st.status === 'win' ? 0.9 : 1.1)) showEnd();
      }
    }
    if (hintT > 0) hintT -= dt;
    for (var i = fx.length - 1; i >= 0; i--) { var f = fx[i]; f.life -= dt; if (f.life <= 0) { fx.splice(i, 1); continue; } if (!f.ring) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 300 * dt; } }
    if (shake > 0) shake -= dt;
    draw(time);
  }
  document.addEventListener('visibilitychange', function () { acc = 0; });

  /* ---------- testhaak (alleen met ?bot=1) ---------- */
  if (BOT) window.__pt = { get st() { return st; }, get level() { return level; }, get state() { return state; }, get queue() { return queue; }, get save() { return save; }, loadLevel: function (n) { startPlay(n); }, tap: tapPin, hint: doHint, ff: function (n) { for (var i = 0; i < n && st.status === 'play'; i++) stepOnce(); handleEvents(); return st.status; }, showEnd: function () { if (!endShown && st.status !== 'play') showEnd(); }, pinScreen: function (i) { var p = st.pins[i]; return { x: OX + (p.x1 + p.x2) / 2 * S, y: OY + (p.y1 + p.y2) / 2 * S }; }, handleScreen: function (i) { var p = st.pins[i]; return { x: OX + p.x2 * S, y: OY + p.y2 * S }; }, view: function () { return { S: S, OX: OX, OY: OY, W: W, H: H }; } };

  loadLevel(save.level); resize(); showMenu(); requestAnimationFrame(frame);
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !save.musicOff; }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('pinfall');
    } catch (e) {}
  }
})();
