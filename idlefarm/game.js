/* FarmIdle – interface, geluid en muziek. De spelregels staan in logic.js. */
(function () {
  'use strict';
  var IF = window.IF, C = IF.CROPS, A = IF.ANIMALS;
  function $(q, r) { return (r || document).querySelector(q); }
  function $$(q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); }
  var view = $('#view'), s, tab = 0, sigNow = '', lastFrame = Date.now(), lastSave = 0, armReset = 0, toastT = 0;

  document.title = IF.NAME + ' – CyX Arcade';
  function load() { var raw = null; try { raw = JSON.parse(localStorage.getItem(IF.KEY)); } catch (e) {} return IF.sanitize(raw, Date.now()); }
  function save() { try { s.last = Date.now(); localStorage.setItem(IF.KEY, JSON.stringify(s)); } catch (e) {} }

  /* ---------- geluid + muziek (WebAudio, alles zelf gegenereerd) ---------- */
  var AC = null, out, mus, noise, gestured = false, timer = 0, nextT = 0, step = 0;
  var STEP = 60 / 104 / 2;                                   // achtsten bij 104 bpm
  var ROOTS = [48, 53, 48, 55, 48, 53, 55, 48];              // C F C G C F G C
  var MEL = [[4, , 7, 9, 7, , 4, ], [9, , 12, 9, 7, , 9, ], [7, , 4, 7, 9, , 7, ], [2, , 7, 9, 7, , 2, ],
             [4, 4, 7, , 9, 12, 9, ], [12, , 9, , 7, 9, 12, ], [14, , 12, 9, 7, , 9, ], [7, , 4, 2, 0, , , ]];   // C-majeur pentatoon, eigen melodie
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function ensure() {
    if (!gestured) return null;
    if (!AC) {
      var Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return null;
      AC = new Ctx(); out = AC.createGain(); out.gain.value = 0.8; out.connect(AC.destination);
      var lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; mus = AC.createGain(); mus.gain.value = 0.5; mus.connect(lp); lp.connect(out);
      noise = AC.createBuffer(1, Math.floor(AC.sampleRate * 0.06), AC.sampleRate);
      var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    }
    if (AC.state === 'suspended' && !document.hidden) AC.resume();
    return AC;
  }
  function tone(f, t, dur, type, vol, dest) {
    var o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function sfx(n) {
    if (s.mute || !ensure()) return;
    var t = AC.currentTime, seq = { pick: [[660, 0], [880, .06]], buy: [[523, 0], [659, .07], [784, .14]], sell: [[988, 0], [1319, .09], [1568, .18]],
      no: [[170, 0]], hand: [[760, 0]], up: [[392, 0], [523, .07], [659, .14], [784, .21]] }[n] || [];
    seq.forEach(function (q) { tone(q[0], t + q[1], n === 'no' ? 0.14 : 0.13, n === 'no' ? 'sawtooth' : 'triangle', n === 'hand' ? 0.07 : 0.22, out); });
  }
  function playStep(i, t) {
    var bar = i >> 3, b = i & 7, r = ROOTS[bar];
    if (b % 2 === 0) tone(mtof(b % 4 === 0 ? r : r + 7), t, STEP * 1.8, 'triangle', 0.3, mus);                 // boem-tsjak-bas
    if (b === 2 || b === 6) {
      [r + 16, r + 19].forEach(function (m) { tone(mtof(m + 12), t, 0.12, 'triangle', 0.07, mus); });             // tsjak (akkoord)
      var ns = AC.createBufferSource(), g = AC.createGain(), hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000; g.gain.value = 0.18;
      ns.buffer = noise; ns.connect(hp); hp.connect(g); g.connect(mus); ns.start(t);
    }
    var m = MEL[bar][b];
    if (m != null) { tone(mtof(60 + m), t, STEP * 1.7, 'triangle', 0.2, mus); tone(mtof(60 + m), t, STEP * 0.9, 'sawtooth', 0.05, mus); }
  }
  function sched() {
    if (!AC) return;
    if (nextT < AC.currentTime - 0.2) nextT = AC.currentTime + 0.05;
    while (nextT < AC.currentTime + 0.35) { playStep(step, nextT); step = (step + 1) % 64; nextT += STEP; }
  }
  function startMusic() { if (timer || !s.music || document.hidden || !ensure()) return; nextT = AC.currentTime + 0.08; timer = setInterval(sched, 100); }
  function stopMusic() { clearInterval(timer); timer = 0; }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopMusic(); if (AC && AC.state === 'running') AC.suspend(); save(); }
    else { lastFrame = Date.now(); if (AC) AC.resume(); startMusic(); frame(); }
  });
  function firstTap() { if (gestured) return; gestured = true; ensure(); startMusic(); }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, firstTap, { passive: true }); });

  function showToast(t) { var e = $('#toast'); e.textContent = t; e.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.add('hidden'); }, 1800); }

  /* ---------- schermen ---------- */
  function buy(key, label) { return '<button class="buy" data-buy="' + key + '"><span>' + label + '</span><small class="pc"></small></button>'; }
  function T(key) { return '<span data-t="' + key + '"></span>'; }

  var VIEWS = [
    { sig: function () { return [s.level, s.plots.length, s.sel].join(); }, html: function () {
      var h = '<div class="sec">Zaaien</div><div class="chips">';
      for (var i = 0; i < s.level; i++) h += '<button class="chip2' + (i === s.sel ? ' on' : '') + '" data-act="sel" data-i="' + i + '">' + C[i].e + ' ' + C[i].name + '</button>';
      h += '</div><div class="sec">Percelen</div><div class="grid">';
      for (i = 0; i < s.plots.length; i++) h += '<button class="plot" data-act="harvest" data-i="' + i + '"><span class="pe"></span><span class="pn"></span><i class="bar"><u></u></i><span class="pt"></span></button>';
      return h + '</div><button class="big" data-act="all">🧺 Oogst alles</button><div class="two">' + buy('plot', '＋ Perceel') + buy('hand', '👨‍🌾 Boerenhulp') + '</div><p class="note">' + T('handinfo') + '</p>';
    } },
    { sig: function () { return s.level + ':' + s.an.join(); }, html: function () {
      var h = '<p class="note">Dieren werken vanzelf. Hun producten gaan naar de voorraad op de markt.</p>';
      A.forEach(function (a, i) {
        h += '<div class="card2' + (s.level < a.lvl ? ' lock' : '') + '"><div class="ci">' + a.e + '</div><div class="cb"><h3>' + a.name + ' ' + T('anc:' + i) + '</h3><p>' + T('ani:' + i) + '</p></div>' + buy('an:' + i, 'Koop') + '</div>';
      });
      return h;
    } },
    { sig: function () { return s.level + ':' + s.an.map(function (n) { return n > 0 ? 1 : 0; }).join(''); }, html: function () {
      var h = '<div class="mk">';
      IF.ITEMS.forEach(function (it, i) {
        if (i < 6 ? i < s.level : s.an[i - 6] > 0) h += '<div class="row"><span>' + it.e + ' ' + it.name + '</span><span><b>' + T('inv:' + i) + '</b> × 🪙 ' + T('val:' + i) + '</span></div>';
      });
      return h + '<p class="tot">Waarde: 🪙 ' + T('sellv') + '</p></div><button class="big" data-act="sell" data-sell="1">🏪 Verkoop alles</button><p class="note">Totaal verdiend: 🪙 ' + T('earned') + '</p>';
    } },
    { sig: function () { return 'u'; }, html: function () {
      var h = '<p class="note">Upgrades werken meteen op je hele boerderij.</p>';
      IF.UPS.forEach(function (u, i) { h += '<div class="card2"><div class="ci">' + u.e + '</div><div class="cb"><h3>' + u.name + ' ' + T('upl:' + i) + '</h3><p>' + T('upi:' + i) + '</p></div>' + buy('up:' + i, 'Upgrade') + '</div>'; });
      return h;
    } },
    { sig: function () { return s.level + ':' + armReset; }, html: function () {
      var h = '<div class="card2"><div class="ci">🏡</div><div class="cb"><h3>' + T('lvlname') + '</h3><p>' + T('plots') + '</p></div></div>';
      IF.LEVELS.forEach(function (L, i) {
        h += '<div class="card2' + (i + 1 === s.level ? ' cur' : i + 1 > s.level ? ' lock' : '') + '"><div class="ci">' + (i + 1 <= s.level ? '✅' : '🔒') + '</div><div class="cb"><h3>' + (i + 1) + '. ' + L.name + '</h3><p>' + L.info + '</p></div></div>';
      });
      return h + '<div class="two" style="grid-template-columns:1fr">' + buy('lvl', '🏗️ Uitbreiden') + '</div><button class="link" data-act="reset">' + T('reset') + '</button>';
    } }
  ];

  function txt(k) {
    var p = k.split(':'), i = +p[1], n;
    switch (p[0]) {
      case 'handinfo': return s.hands ? 'Boerenhulpen: ' + s.hands + '. Samen oogsten ze ' + IF.fmt2(s.hands / IF.HAND_SEC) + ' rijpe percelen per seconde.' : 'Een boerenhulp oogst rijpe percelen automatisch, ook als je weg bent.';
      case 'anc': return s.an[i] + '/' + IF.maxAnimals(s);
      case 'ani': return s.level < A[i].lvl ? 'Komt bij boerderij-level ' + A[i].lvl + '.' : A[i].good + ' ' + A[i].ge + ' per ' + A[i].time + ' s per dier. Nu: ' + IF.fmt2(s.an[i] / A[i].time * IF.yieldMult(s)) + ' per s.';
      case 'inv': return IF.fmt(s.inv[i]);
      case 'val': return IF.fmt2(IF.ITEMS[i].val * IF.priceMult(s));
      case 'sellv': return IF.fmt(IF.sellValue(s));
      case 'earned': return IF.fmt(s.earned);
      case 'upl': return s.up[i] + '/' + IF.UPS[i].max;
      case 'upi': n = IF.UPS[i].per * 100; return '+' + Math.round(n) + '% ' + IF.UPS[i].what + ' per level. Nu: +' + Math.round(n * s.up[i]) + '%.';
      case 'lvlname': return 'Level ' + s.level + ': ' + IF.LEVELS[s.level - 1].name;
      case 'plots': return 'Percelen: ' + s.plots.length + '/' + IF.cap(s) + ' · Dieren max ' + IF.maxAnimals(s) + ' per soort';
      case 'reset': return armReset ? 'Zeker weten? Tik nogmaals om alles te wissen' : 'Opnieuw beginnen';
    }
    return '';
  }
  function setText(el, t) { if (el.textContent !== t) el.textContent = t; }
  function buyLabel(key) {
    var c = IF.price(s, key);
    if (isFinite(c)) return '🪙 ' + IF.fmtCost(c);
    if (key.indexOf('an:') === 0 && s.level < A[+key.split(':')[1]].lvl) return '🔒 Level ' + A[+key.split(':')[1]].lvl;
    return key === 'plot' && s.level < IF.LEVELS.length ? 'Vol: breid uit' : 'Max';
  }
  function updateView() {
    $$('[data-t]', view).forEach(function (el) { setText(el, txt(el.dataset.t)); });
    $$('[data-buy]', view).forEach(function (b) {
      var key = b.dataset.buy, can = IF.can(s, key);        // exacte vergelijking, elke tik opnieuw
      if (b.disabled === can) b.disabled = !can;
      setText($('.pc', b), buyLabel(key));
      if (key === 'hand') setText($('span', b), '👨‍🌾 Boerenhulp (' + s.hands + ')');
      if (key === 'lvl') setText($('span', b), s.level >= IF.LEVELS.length ? '🏗️ Alles uitgebreid' : '🏗️ Uitbreiden: ' + IF.LEVELS[s.level].name);
    });
    var sell = $('[data-sell]', view); if (sell) sell.disabled = !(IF.sellValue(s) > 0);
    if (tab === 0) $$('.plot', view).forEach(function (el, i) {
      var pl = s.plots[i]; if (!pl) return;
      var ripe = pl.p >= 1;
      el.classList.toggle('ripe', ripe);
      setText($('.pe', el), ripe ? C[pl.c].e : pl.p < 0.34 ? '🌱' : '🌿');
      setText($('.pn', el), C[pl.c].name);
      setText($('.pt', el), ripe ? 'Oogsten!' : IF.fmtTime((1 - pl.p) * IF.growTime(s, pl.c)));
      var w = Math.round(pl.p * 100) + '%'; var u = $('u', el); if (u.style.width !== w) u.style.width = w;
    });
  }
  function refresh(force) {
    var sig = tab + '|' + VIEWS[tab].sig();
    if (force || sig !== sigNow) { view.innerHTML = VIEWS[tab].html(); sigNow = sig; }
    setText($('#coinN'), IF.fmt(s.coins));
    updateView();
    $('#btnSound').classList.toggle('off', s.mute); $('#btnSound').setAttribute('aria-pressed', String(!s.mute)); $('#btnSound').textContent = s.mute ? '🔇' : '🔊';
    $('#btnMusic').classList.toggle('off', !s.music); $('#btnMusic').setAttribute('aria-pressed', String(s.music));
  }

  /* ---------- invoer ---------- */
  function pop(el, t) { var p = document.createElement('span'); p.className = 'pop'; p.textContent = t; el.appendChild(p); setTimeout(function () { p.remove(); }, 750); }
  view.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act],[data-buy]'); if (!b || b.disabled) return;
    if (b.dataset.buy) {
      var key = b.dataset.buy, ok = IF.buy(s, key);
      sfx(ok ? (key.indexOf('up:') === 0 || key === 'lvl' ? 'up' : 'buy') : 'no');
      if (ok && key === 'lvl') showToast('Nieuw level: ' + IF.LEVELS[s.level - 1].name + '!');
    } else {
      var a = b.dataset.act, i = +b.dataset.i;
      if (a === 'harvest') { if (IF.harvest(s, i)) { sfx('pick'); pop(b, '+' + IF.fmt2(IF.yieldMult(s)) + ' ' + C[s.plots[i].c].e); } }
      else if (a === 'all') { var n = IF.harvestAll(s); sfx(n ? 'pick' : 'no'); }
      else if (a === 'sel') { IF.setSel(s, i); sfx('pick'); }
      else if (a === 'sell') { var g = IF.sellAll(s); if (g > 0) { sfx('sell'); showToast('Verkocht voor 🪙 ' + IF.fmt(g)); } }
      else if (a === 'reset') {
        if (!armReset) { armReset = 1; setTimeout(function () { armReset = 0; refresh(false); }, 4000); }
        else { var keep = { mute: s.mute, music: s.music }; s = IF.newState(Date.now()); s.mute = keep.mute; s.music = keep.music; armReset = 0; }
      }
    }
    save(); refresh(false);
  });
  $('#tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (!b) return;
    tab = +b.dataset.tab; $$('#tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
    view.scrollTop = 0; sfx('pick'); refresh(true);
  });
  $('#btnSound').addEventListener('click', function () { s.mute = !s.mute; save(); refresh(false); sfx('pick'); });
  $('#btnMusic').addEventListener('click', function () { s.music = !s.music; save(); if (s.music) startMusic(); else stopMusic(); refresh(false); });
  $('#offOk').addEventListener('click', function () { $('#offline').classList.add('hidden'); });

  /* ---------- tijd ---------- */
  function showOffline(secs, gain) {
    var t = Math.min(secs, IF.OFFLINE_CAP);
    $('#offText').textContent = 'Je was ' + IF.fmtTime(secs) + ' weg. ' + (gain > 0 ? 'Je dieren en boerenhulpen werkten door en de markt verkocht alles: +🪙 ' + IF.fmt(gain) + '.' : 'Je gewassen zijn gegroeid. Tik om te oogsten, of neem een boerenhulp aan die het voor je doet.') + (secs > IF.OFFLINE_CAP ? ' (Offline verdienen kan tot ' + IF.fmtTime(IF.OFFLINE_CAP) + '.)' : '');
    $('#offline').classList.remove('hidden');
  }
  function frame() {
    var now = Date.now(), dt = Math.max(0, (now - lastFrame) / 1000); lastFrame = now;
    if (dt > 5) { var g = IF.offline(s, dt); if (dt >= 60) showOffline(dt, g); }
    else if (IF.tick(s, dt) > 0 && Math.random() < 0.5) sfx('hand');
    refresh(false);
    if (now - lastSave > 5000) { lastSave = now; save(); }
  }

  s = load();
  var away = (Date.now() - s.last) / 1000, g0 = 0;
  if (away > 5) { g0 = IF.offline(s, away); if (away >= 60) showOffline(away, g0); }
  refresh(true); save();
  setInterval(frame, 250);
  window.addEventListener('pagehide', save);
  window.addEventListener('beforeunload', save);
  if (/[?&]bot=1/.test(location.search)) window.__if = { state: function () { return s; }, refresh: function () { refresh(false); }, audio: function () { return { ctx: AC ? AC.state : null, music: !!timer }; } };
})();
