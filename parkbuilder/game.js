/* Park Builder – interface en geluidseffecten. De spelregels staan in logic.js, de muziek in ../music.js. */
(function () {
  'use strict';
  var PB = window.PB, T = PB.TYPES;
  function $(q, r) { return (r || document).querySelector(q); }
  function $$(q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); }
  var view = $('#view'), s, tab = 0, sigNow = '', lastFrame = Date.now(), lastSave = 0, armReset = 0, toastT = 0;
  var PEEP = ['🚶', '🧒', '👩', '🧑', '👴', '👧', '🧔', '👱‍♀️'];

  document.title = PB.NAME + ' – CyX Arcade';
  function load() { var raw = null; try { raw = JSON.parse(localStorage.getItem(PB.KEY)); } catch (e) {} return PB.sanitize(raw, Date.now()); }
  function save() { try { s.last = Date.now(); localStorage.setItem(PB.KEY, JSON.stringify(s)); } catch (e) {} }

  /* ---------- geluidseffecten (WebAudio, zelf gegenereerd) ---------- */
  var AC = null, out, gestured = false;
  function ensure() {
    if (!gestured) return null;
    if (!AC) {
      var Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return null;
      try { AC = new Ctx(); out = AC.createGain(); out.gain.value = 0.7; out.connect(AC.destination); } catch (e) { AC = null; return null; }
    }
    if (AC.state === 'suspended' && !document.hidden) { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function tone(f, t, dur, type, vol) {
    var o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function sfx(n) {
    if (s.mute || !ensure()) return;
    var t = AC.currentTime, seq = { tap: [[660, 0]], coin: [[988, 0], [1319, .07], [1568, .14]], buy: [[523, 0], [659, .07], [784, .14]],
      no: [[170, 0]], fix: [[300, 0], [420, .08]], up: [[392, 0], [523, .07], [659, .14], [784, .21]] }[n] || [];
    seq.forEach(function (q) { tone(q[0], t + q[1], n === 'no' ? 0.14 : 0.13, n === 'no' || n === 'fix' ? 'sawtooth' : 'triangle', n === 'tap' ? 0.1 : 0.2); });
  }
  function firstTap() { if (gestured) return; gestured = true; ensure(); }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, firstTap, { passive: true }); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (AC && AC.state === 'running') { try { AC.suspend(); } catch (e) {} } save(); }
    else { lastFrame = Date.now(); if (AC) { try { AC.resume(); } catch (e) {} } frame(); }
  });

  /* ---------- muziek (gedeelde module) ---------- */

  function showToast(t) { var e = $('#toast'); e.textContent = t; e.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.add('hidden'); }, 1800); }

  /* ---------- schermen ---------- */
  function buy(key, label, cls) { return '<button class="buy' + (cls ? ' ' + cls : '') + '" data-buy="' + key + '"><span>' + label + '</span><small class="pc"></small></button>'; }
  function D(key) { return '<span data-t="' + key + '"></span>'; }
  function typeCards(withBuild) {
    var h = '';
    T.forEach(function (t, i) {
      var locked = t.lvl > s.level;
      h += '<div class="card2' + (locked ? ' lock' : '') + (i === s.build && !locked ? ' sel' : '') + '"><div class="ci">' + t.e + '</div><div class="cb"><h3>' + t.name + (PB.count(s, i) ? ' ×' + PB.count(s, i) : '') + '</h3><p>' +
        (locked ? 'Komt bij park-level ' + t.lvl + '.' : D('ti:' + i)) + '</p></div>' +
        (locked ? '<button class="buy" disabled><span>🔒</span><small>Level ' + t.lvl + '</small></button>' : withBuild ? buy('build:' + i, 'Bouw') : '<button class="buy" data-act="pick" data-i="' + i + '"><span>Kies</span><small class="pc2" data-t="bp:' + i + '"></small></button>') + '</div>';
    });
    return h;
  }
  var VIEWS = [
    { sig: function () { return [s.level, s.cells.map(function (c) { return c ? c.t : '-'; }).join(''), s.sel].join('|'); }, html: function () {
      var h = '<div class="stats"><span>⭐ ' + D('lvlshort') + '</span><span>👥 ' + D('vis') + '/s</span><span>🪙 ' + D('rate') + '/s</span></div>';
      h += '<button class="gate" data-act="gate"><span>🎟️ Ingang · entree 🪙 ' + D('fee') + '</span><span class="gv">Kassa: 🪙 ' + D('gate') + '</span></button>';
      h += '<div class="pgrid">';
      for (var i = 0; i < PB.CELLS; i++) h += '<button class="cell" data-act="cell" data-i="' + i + '"><span class="cw"></span><span class="ce"></span><span class="cn"></span><span class="ct"></span><i><u></u></i></button>';
      h += '</div><div class="walk" aria-hidden="true">' + D('walk') + '</div>';
      var c = s.sel >= 0 ? s.cells[s.sel] : null;
      if (s.sel >= 0 && !c) {
        h += '<div class="panel"><h3>Lege plek: bouw hier</h3><p>Gekozen: ' + T[s.build].e + ' ' + T[s.build].name + '. Andere attracties kies je op het tabblad Bouwen.</p></div><div class="two" style="grid-template-columns:1fr">' + buy('build:' + s.build, T[s.build].e + ' Bouw ' + T[s.build].name) + '</div>';
      } else if (c) {
        h += '<div class="panel"><h3>' + T[c.t].e + ' ' + T[c.t].name + '</h3><p>' + D('selinfo') + '</p></div><div class="two">' + buy('up:' + s.sel, '⬆️ Upgrade') + '<button class="buy rep" data-act="repair" data-i="' + s.sel + '"><span>🔧 Repareren</span><small>gratis</small></button></div>';
      } else h += '<p class="note">Tik op een lege plek om te bouwen. Tik op een attractie of de ingang om de kassa te innen.</p>';
      return h + '<div class="two"><button class="big" data-act="all">🪙 Alles innen</button><button class="big" data-act="fixall">🔧 Alles repareren</button></div>';
    } },
    { sig: function () { return s.level + ':' + s.sel + ':' + s.build + ':' + T.map(function (_, i) { return PB.count(s, i); }).join(); }, html: function () {
      var e = PB.firstEmpty(s);
      return '<p class="note">' + (s.sel >= 0 && !s.cells[s.sel] ? 'Bouwen op de gekozen lege plek.' : e >= 0 ? 'Bouwen op de eerste lege plek. Of kies eerst een lege plek in het park.' : 'Geen lege plekken meer. Breid je park uit op het tabblad Level.') + '</p>' + typeCards(true);
    } },
    { sig: function () { return 'p'; }, html: function () {
      var h = '<p class="note">Personeel werkt vanzelf, ook als je weg bent.</p>';
      PB.STAFF.forEach(function (p, i) { h += '<div class="card2"><div class="ci">' + p.e + '</div><div class="cb"><h3>' + p.name + ' ' + D('st:' + i) + '</h3><p>' + p.what.charAt(0).toUpperCase() + p.what.slice(1) + '.</p></div>' + buy('staff:' + i, 'Neem aan') + '</div>'; });
      return h + '<div class="two"><button class="big" data-act="all">🪙 Alles innen</button><button class="big" data-act="fixall">🔧 Alles repareren</button></div>';
    } },
    { sig: function () { return 'e'; }, html: function () {
      return '<div class="card2"><div class="ci">🎟️</div><div class="cb"><h3>Entreeprijs ' + D('entl') + '</h3><p>' + D('enti') + '</p></div>' + buy('ent', 'Upgrade') + '</div>' +
        '<div class="panel"><h3>Bezoekers</h3><p>Nu: 👥 ' + D('vis') + ' per seconde</p><p>Ingang: 🪙 ' + D('gin') + ' per seconde</p><p>Attracties en kraampjes: 🪙 ' + D('ain') + ' per seconde</p><p>Totaal: 🪙 ' + D('rate') + ' per seconde</p></div>' +
        '<p class="note">Een hogere entree levert meer op per bezoeker, maar houdt een paar bezoekers tegen. Totaal verdiend: 🪙 ' + D('earned') + '</p>';
    } },
    { sig: function () { return s.level + ':' + armReset; }, html: function () {
      var h = '<div class="card2"><div class="ci">🎡</div><div class="cb"><h3>' + D('lvlname') + '</h3><p>' + D('slots') + '</p></div></div>';
      PB.LEVELS.forEach(function (L, i) {
        h += '<div class="card2' + (i + 1 === s.level ? ' cur' : i + 1 > s.level ? ' lock' : '') + '"><div class="ci">' + (i + 1 <= s.level ? '✅' : '🔒') + '</div><div class="cb"><h3>' + (i + 1) + '. ' + L.name + '</h3><p>' + L.info + '</p></div></div>';
      });
      return h + '<div class="two" style="grid-template-columns:1fr">' + buy('lvl', '🏗️ Uitbreiden') + '</div><button class="link" data-act="reset">' + D('reset') + '</button>';
    } }
  ];

  function txt(k) {
    var p = k.split(':'), i = +p[1], c, inc;
    switch (p[0]) {
      case 'lvlshort': return 'Level ' + s.level;
      case 'vis': return PB.fmt2(PB.visitors(s));
      case 'rate': return PB.fmt(PB.rate(s));
      case 'fee': return PB.fmt(PB.entrance(s));
      case 'gate': return PB.fmt(s.gate);
      case 'walk': var n = Math.min(14, Math.round(PB.visitors(s) * 6)), w = ''; for (var j = 0; j < n; j++) w += '<span>' + PEEP[j % PEEP.length] + '</span>'; return w || '';
      case 'ti': return 'Rit 🪙 ' + PB.fmt2(T[i].pay) + ' · kost 🪙 ' + PB.fmtCost(PB.buildCost(s, i)) + (PB.count(s, i) ? ' (volgende)' : '');
      case 'bp': return '🪙 ' + PB.fmtCost(PB.buildCost(s, i));
      case 'selinfo': c = s.cells[s.sel]; if (!c) return ''; return 'Upgrade ' + c.u + '/' + PB.MAX_UP + ' · rit 🪙 ' + PB.fmt2(PB.ridePrice(c)) + ' · conditie ' + Math.round(c.cond * 100) + '%' + (c.cond < PB.BREAK_AT ? ' · ⚠️ storing!' : '') + ' · kassa 🪙 ' + PB.fmt(c.till);
      case 'st': return s.staff[i] + '/' + PB.MAX_STAFF[i];
      case 'entl': return s.ent + '/' + PB.MAX_ENT;
      case 'enti': return 'Nu 🪙 ' + PB.entrance(s) + ' per bezoeker. Volgende: 🪙 ' + (PB.entrance(s) + 1) + '.';
      case 'gin': inc = PB.income(s); return PB.fmt(inc[0]);
      case 'ain': inc = PB.income(s); return PB.fmt(PB.rate(s) - inc[0]);
      case 'earned': return PB.fmt(s.earned);
      case 'lvlname': return 'Level ' + s.level + ': ' + PB.LEVELS[s.level - 1].name;
      case 'slots': return 'Plekken: ' + PB.built(s) + '/' + PB.slots(s) + ' bebouwd';
      case 'reset': return armReset ? 'Zeker weten? Tik nogmaals om alles te wissen' : 'Opnieuw beginnen';
    }
    return '';
  }
  function setText(el, t) { if (el.dataset.t === 'walk') { if (el.innerHTML !== t) el.innerHTML = t; return; } if (el.textContent !== t) el.textContent = t; }   // walk bevat alleen eigen <span>-emoji's
  function buyLabel(key) {
    var c = PB.price(s, key);
    if (isFinite(c)) return '🪙 ' + PB.fmtCost(c);
    var k = key.split(':');
    if (k[0] === 'build') {
      if (T[+k[1]].lvl > s.level) return '🔒 Level ' + T[+k[1]].lvl;
      return PB.firstEmpty(s) < 0 ? (s.level < PB.LEVELS.length ? 'Vol: breid uit' : 'Park vol') : 'Kies lege plek';
    }
    return 'Max';
  }
  function updateView() {
    $$('[data-t]', view).forEach(function (el) { setText(el, txt(el.dataset.t)); });
    $$('[data-buy]', view).forEach(function (b) {
      var key = b.dataset.buy, can = PB.can(s, key);        // exacte vergelijking, elke tik opnieuw
      if (b.disabled === can) b.disabled = !can;
      setText($('.pc', b), buyLabel(key));
    });
    if (tab === 0) {
      $$('.cell', view).forEach(function (el, i) {
        var c = s.cells[i], locked = i >= PB.slots(s);
        el.classList.toggle('locked', locked); el.classList.toggle('empty', !locked && !c);
        el.classList.toggle('sel', i === s.sel && !locked);
        el.classList.toggle('money', !!c && c.till >= 1); el.classList.toggle('worn', !!c && c.cond < PB.BREAK_AT);
        setText($('.cw', el), c && c.cond < PB.BREAK_AT ? '⚠️' : c && c.u ? '★' + c.u : '');
        setText($('.ce', el), locked ? '🔒' : c ? T[c.t].e : '＋');
        setText($('.cn', el), locked ? 'Level ' + lockLevel(i) : c ? T[c.t].name : 'Bouwen');
        setText($('.ct', el), c ? (c.till >= 1 ? '🪙 ' + PB.fmt(c.till) : '') : '');
        var bar = $('i', el); bar.style.visibility = c ? 'visible' : 'hidden';
        if (c) { var w = Math.round(c.cond * 100) + '%', u = $('u', el); if (u.style.width !== w) u.style.width = w; u.style.background = c.cond < PB.BREAK_AT ? '#d63031' : c.cond < 0.6 ? '#f0a000' : '#3cb44a'; }
      });
      var rb = $('[data-act=repair]', view); if (rb) rb.disabled = !(s.cells[s.sel] && s.cells[s.sel].cond < 0.999);
    }
    var all = $('[data-act=all]', view); if (all) all.disabled = !(PB.pending(s) >= 1);
    var fa = $('[data-act=fixall]', view); if (fa) fa.disabled = !s.cells.some(function (c) { return c && c.cond < 0.999; });
  }
  function lockLevel(i) { for (var l = 0; l < PB.LEVELS.length; l++) if (i < PB.LEVELS[l].slots) return l + 1; return PB.LEVELS.length; }
  function refresh(force) {
    var sig = tab + '|' + VIEWS[tab].sig();
    if (force || sig !== sigNow) { view.innerHTML = VIEWS[tab].html(); sigNow = sig; }
    setText($('#coinN'), PB.fmt(s.coins));
    updateView();
    $('#btnSound').classList.toggle('off', s.mute); $('#btnSound').setAttribute('aria-pressed', String(!s.mute)); $('#btnSound').textContent = s.mute ? '🔇' : '🔊';
  }

  /* ---------- invoer ---------- */
  function pop(el, t) { var p = document.createElement('span'); p.className = 'pop'; p.textContent = t; el.appendChild(p); setTimeout(function () { p.remove(); }, 750); }
  function buildTarget() { if (s.sel >= 0 && s.sel < PB.slots(s) && !s.cells[s.sel]) return s.sel; return PB.firstEmpty(s); }
  view.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act],[data-buy]'); if (!b || b.disabled) return;
    if (b.dataset.buy) {
      var key = b.dataset.buy, k = key.split(':');
      var ok = PB.buy(s, key);
      sfx(ok ? (k[0] === 'up' || k[0] === 'lvl' || k[0] === 'ent' ? 'up' : 'buy') : 'no');
      if (ok && k[0] === 'lvl') showToast('Nieuw level: ' + PB.LEVELS[s.level - 1].name + '!');
      if (ok && k[0] === 'build') { s.sel = -1; showToast(T[+k[1]].name + ' gebouwd!'); tab = 0; $$('#tabs button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === '0'); }); }
    } else {
      var a = b.dataset.act, i = +b.dataset.i;
      if (a === 'cell') {
        if (i >= PB.slots(s)) { showToast('🔒 Deze plek komt bij park-level ' + lockLevel(i) + '.'); sfx('no'); }
        else if (s.cells[i]) {
          var g = PB.collectCell(s, i);
          if (g > 0) { sfx('coin'); if (g >= 1) pop(b, '+🪙 ' + PB.fmt(g)); }
          PB.select(s, i); if (!(g > 0)) sfx('tap');
        } else { PB.select(s, s.sel === i ? -1 : i); sfx('tap'); }
      }
      else if (a === 'gate') { var gg = PB.collectGate(s); if (gg > 0) { sfx('coin'); if (gg >= 1) pop(b, '+🪙 ' + PB.fmt(gg)); } else sfx('tap'); }
      else if (a === 'all') { var ga = PB.collectAll(s); sfx(ga >= 1 ? 'coin' : 'no'); if (ga >= 1) showToast('Geïnd: 🪙 ' + PB.fmt(ga)); }
      else if (a === 'repair') { sfx(PB.repair(s, i) ? 'fix' : 'no'); }
      else if (a === 'fixall') { sfx(PB.repairAll(s) ? 'fix' : 'no'); }
      else if (a === 'pick') { if (PB.setBuild(s, i)) { sfx('tap'); tab = 0; $$('#tabs button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === '0'); }); if (s.sel < 0 || s.cells[s.sel]) s.sel = PB.firstEmpty(s); } }
      else if (a === 'reset') {
        if (!armReset) { armReset = 1; setTimeout(function () { armReset = 0; refresh(false); }, 4000); }
        else { var keep = { mute: s.mute, musicOff: s.musicOff }; s = PB.newState(Date.now()); s.mute = keep.mute; s.musicOff = keep.musicOff; armReset = 0; }
      }
    }
    save(); refresh(false);
  });
  $('#tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (!b) return;
    tab = +b.dataset.tab; $$('#tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
    view.scrollTop = 0; sfx('tap'); refresh(true);
  });
  $('#btnSound').addEventListener('click', function () { s.mute = !s.mute; save(); refresh(false); sfx('tap'); });
  $('#offOk').addEventListener('click', function () { $('#offline').classList.add('hidden'); });

  /* ---------- tijd ---------- */
  function showOffline(secs, gain) {
    var t = Math.min(secs, PB.OFFLINE_CAP), pend = PB.pending(s);
    $('#offText').textContent = 'Je was ' + PB.fmtTime(secs) + ' weg. ' + (gain > 0 ? 'Je personeel werkte door: +🪙 ' + PB.fmt(gain) + '.' : '') +
      (pend >= 1 ? ' Er ligt 🪙 ' + PB.fmt(pend) + ' in de kassa\'s. Tik om te innen.' : gain > 0 ? '' : ' Je park heeft op je gewacht.') +
      (secs > PB.OFFLINE_CAP ? ' (Offline verdienen kan tot ' + PB.fmtTime(PB.OFFLINE_CAP) + '.)' : '');
    $('#offline').classList.remove('hidden');
  }
  function frame() {
    var now = Date.now(), dt = Math.max(0, (now - lastFrame) / 1000); lastFrame = now;
    if (dt > 5) { var g = PB.offline(s, dt); if (dt >= 60) showOffline(dt, g); }
    else PB.tick(s, dt);
    refresh(false);
    if (now - lastSave > 5000) { lastSave = now; save(); }
  }

  s = load();
  var M = window.FAMusic;                       // pas na het laden: de knop leest meteen de opgeslagen voorkeur
  if (M) {
    M.attachButton($('#btnMusic'), {
      get: function () { return !s.musicOff; },
      set: function (on) { s.musicOff = !on; save(); }
    });
    M.start('parkbuilder');
  }
  var away = (Date.now() - s.last) / 1000, g0 = 0;
  if (away > 5) { g0 = PB.offline(s, away); if (away >= 60) showOffline(away, g0); }
  refresh(true); save();
  setInterval(frame, 250);
  window.addEventListener('pagehide', save);
  window.addEventListener('beforeunload', save);
  if (/[?&]bot=1/.test(location.search)) window.__pb = { state: function () { return s; }, refresh: function () { refresh(false); }, tab: function () { return tab; }, music: function () { var M = window.FAMusic; return M ? { playing: M.isPlaying(), theme: M.current(), on: M.isEnabled() } : null; } };
})();
