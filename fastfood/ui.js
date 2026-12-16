/* FastFood – interface, geluid, invoer en hoofdlus. */
(function () {
  'use strict';
  var FF = window.FF;
  window.FastFood = FF; // voor tests en nieuwsgierige spelers
  var $ = function (id) { return document.getElementById(id); };
  var Q = new URLSearchParams(location.search);
  var TIME_SCALE = Math.max(1, Math.min(200, +Q.get('fast') || 1));
  var BOT = Q.get('bot') === '1';
  if (BOT) FF.botBoosts = true;
  var fmt = FF.fmt;

  // ---------- geluid (WebAudio, gegenereerd) ----------
  var ac = null, lastCoin = 0, gestured = false;
  function audio() {
    if (FF.state().muted || !gestured) return null;
    try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; }
    return ac;
  }
  function tone(f, dur, type, vol, when, slide) {
    var a = audio(); if (!a) return;
    var t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  var SND = {
    coin: function () { var n = performance.now(); if (n - lastCoin < 110) return; lastCoin = n; tone(1320, 0.08, 'square', 0.035); tone(1760, 0.12, 'square', 0.03, 0.05); },
    up: function () { tone(660, 0.08, 'triangle', 0.12); tone(990, 0.12, 'triangle', 0.1, 0.06); },
    big: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.12, i * 0.08); }); },
    err: function () { tone(180, 0.15, 'sawtooth', 0.06, 0, 120); },
    boost: function () { tone(300, 0.35, 'sawtooth', 0.06, 0, 1200); tone(600, 0.3, 'triangle', 0.08, 0.1, 1600); },
    tap: function () { tone(880, 0.04, 'sine', 0.05); }
  };
  function unlockAudio() { gestured = true; audio(); }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('touchend', unlockAudio, { passive: true });

  // ---------- canvas en weergave ----------
  var cv = $('c'), ctx = cv.getContext('2d'), view = { s: 1, x0: 0, y0: 0, dpr: 1, cw: 0, ch: 0 };
  function layout() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5), cw = window.innerWidth, ch = window.innerHeight;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    var top = $('goalbar').getBoundingClientRect().bottom + 4, bot = $('bar').getBoundingClientRect().top + 6;
    var avail = Math.max(200, bot - top + FF.L.wallH * 0.5);
    var s = Math.min(cw / FF.W, avail / (FF.H - 10));
    view = { s: s, dpr: dpr, cw: cw, ch: ch, x0: (cw - FF.W * s) / 2, y0: top - FF.L.wallH * 0.5 * s };
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 200); });

  // ---------- invoer op het restaurant ----------
  cv.addEventListener('click', function (ev) {
    if (!$('sheet').classList.contains('hidden') || !$('modal').classList.contains('hidden')) return;
    var x = (ev.clientX - view.x0) / view.s, y = (ev.clientY - view.y0) / view.s, L = FF.L, n = FF.def().stations.length;
    var sp = Math.min(62, (FF.W - 30) / n);
    if (y > L.stationY - 40 && y < L.stationY + 40) {
      for (var i = 0; i < n; i++) if (Math.abs(x - FF.stationX(i, n)) < sp / 2) { SND.tap(); openStation(i); return; }
    }
    // volgende (lege) tafel of personeel aangetikt
    var S = FF.state();
    if (S.rest.tables < FF.MAX_TABLES) { var t = FF.TABLES[S.rest.tables]; if (Math.abs(x - t.x) < 32 && Math.abs(y - t.y) < 24) { SND.tap(); openStaff(); return; } }
    var R = FF.rt(), hit = R.chefs.concat(R.waiters).some(function (a) { return Math.abs(a.x - x) < 14 && y < a.y + 4 && y > a.y - 44; });
    if (hit) { SND.tap(); openStaff(); }
  });

  // ---------- sheets ----------
  var sheet = { kind: null, arg: null, key: '' };
  function openSheet(kind, arg) { sheet.opened = performance.now(); sheet.kind = kind; sheet.arg = arg; sheet.key = ''; $('sheet').classList.remove('hidden'); $('shade').classList.remove('hidden'); $('sheet').scrollTop = 0; refreshSheet(true); }
  function closeSheet() { sheet.kind = null; $('sheet').classList.add('hidden'); $('shade').classList.add('hidden'); }
  $('sheetClose').onclick = closeSheet; $('shade').onclick = function () { if (performance.now() - sheet.opened > 350) closeSheet(); };
  function openStation(i) { openSheet('station', i); }
  function openStaff() { openSheet('staff'); }
  function btn(act, label, cost, extra) {
    var can = cost <= FF.state().coins && isFinite(cost);
    return '<button class="buy" data-act="' + act + '"' + (can ? '' : ' disabled') + '>' + label + (isFinite(cost) ? '<small>🪙 ' + FF.fmtCost(cost) + '</small>' : '<small>Max</small>') + '</button>' + (extra || '');
  }
  function sheetHTML() {
    var S = FF.state(), d = FF.def(), k = sheet.kind, h = '';
    if (k === 'station') {
      var i = sheet.arg, st = d.stations[i], lv = S.rest.levels[i];
      if (!lv) {
        var next = FF.nextLocked() === i, uc = FF.unlockCost(i);
        h += '<div class="sh"><div class="big">' + st.e + '</div><div><h2>' + st.n + '</h2><p>Nog niet ontgrendeld</p></div></div>';
        h += '<div class="stats"><div class="stat"><small>Winst</small><b>' + fmt(st.p * FF.starMult()) + '</b></div><div class="stat"><small>Kooktijd</small><b>' + st.t.toFixed(1).replace('.', ',') + ' s</b></div><div class="stat"><small>Plekken</small><b>1</b></div></div>';
        h += next ? btn('unlock', 'Ontgrendel', uc) : '<button class="buy" disabled>Ontgrendel eerst ' + d.stations[FF.nextLocked()].n + '</button>';
        return { key: k + i + '|' + next + (uc <= S.coins), html: h };
      }
      var bulk = S.bulk || 1, cnt = lv < FF.MAX_LEVEL ? FF.bulkCount(i, bulk) : 0, cost = cnt ? FF.upgradeCost(i, cnt) : Infinity;
      var nm = FF.nextMilestone(lv), prevM = 0; FF.MILESTONES.forEach(function (m) { if (m <= lv) prevM = m; });
      var p0 = FF.itemProfit(i), p1 = cnt ? FF.itemProfit(i, lv + cnt) : p0;
      var ct = FF.cookTime(i), ct1 = cnt ? FF.cookTime(i, lv + cnt) : ct, cap = FF.capacity(i), cap1 = cnt ? FF.capacity(i, lv + cnt) : cap;
      h += '<div class="sh"><div class="big">' + st.e + '</div><div><h2>' + st.n + '</h2><p>Level ' + lv + ' / ' + FF.MAX_LEVEL + '</p></div></div>';
      h += '<div class="lvbar"><i style="width:' + (nm ? Math.round((lv - prevM) / (nm - prevM) * 100) : 100) + '%"></i></div>';
      h += '<p class="ms">' + (nm ? 'Mijlpaal level ' + nm + ': <b>×2 winst</b>, sneller koken' + (nm === 25 || nm === 75 ? ', <b>extra kookplek</b>' : '') : 'Maximaal level bereikt! 🏆') + '</p>';
      h += '<div class="stats"><div class="stat"><small>Winst/gerecht</small><b>' + fmt(p0) + '</b>' + (p1 > p0 ? '<span class="up">▲ ' + fmt(p1) + '</span>' : '') + '</div>' +
        '<div class="stat"><small>Kooktijd</small><b>' + ct.toFixed(1).replace('.', ',') + ' s</b>' + (ct1 < ct ? '<span class="up">▼ ' + ct1.toFixed(1).replace('.', ',') + ' s</span>' : '') + '</div>' +
        '<div class="stat"><small>Kookplekken</small><b>' + cap + '</b>' + (cap1 > cap ? '<span class="up">▲ ' + cap1 + '</span>' : '') + '</div></div>';
      if (lv < FF.MAX_LEVEL) {
        h += '<div class="seg" role="radiogroup">' + [[1, '×1'], [10, '×10'], ['max', 'Max']].map(function (b) { return '<button data-bulk="' + b[0] + '" class="' + (String(bulk) === String(b[0]) ? 'on' : '') + '">' + b[1] + '</button>'; }).join('') + '</div>';
        h += btn('upgrade', 'Upgraden' + (cnt > 1 ? ' +' + cnt : ''), cost);
      }
      return { key: k + i + '|' + lv + '|' + bulk + '|' + cnt + '|' + (cost <= S.coins), html: h };
    }
    if (k === 'staff') {
      var r = S.rest, rows = [
        ['chef', '👨‍🍳', 'Kok inhuren', r.chefs + ' / ' + FF.MAX_CHEFS + ' koks · koken de bestellingen', FF.chefCost(), r.chefs >= FF.MAX_CHEFS],
        ['waiter', '🤵', 'Ober inhuren', r.waiters + ' / ' + FF.MAX_WAITERS + ' obers · brengen het eten rond', FF.waiterCost(), r.waiters >= FF.MAX_WAITERS],
        ['table', '🪑', 'Tafel bijzetten', r.tables + ' / ' + FF.MAX_TABLES + ' tafels · meer klanten tegelijk', FF.tableCost(), r.tables >= FF.MAX_TABLES],
        ['speed', '👟', 'Sneller personeel', 'Level ' + r.speed + ' / ' + FF.MAX_SPEED + ' · +15% loop- en kooksnelheid', FF.speedCost(), r.speed >= FF.MAX_SPEED]
      ];
      h += '<div class="sh"><div class="big">👨‍🍳</div><div><h2>Personeel</h2><p>Meer handen = meer klanten per minuut</p></div></div>';
      var key = k;
      rows.forEach(function (o) {
        var can = o[4] <= S.coins; key += '|' + o[3] + can;
        h += '<div class="row"><div class="ri">' + o[1] + '</div><div class="rb"><b>' + o[2] + '</b><small>' + o[3] + '</small></div>' +
          (o[5] ? '<button class="buy" disabled>Max</button>' : '<button class="buy" data-act="' + o[0] + '"' + (can ? '' : ' disabled') + '>' + (o[0] === 'chef' || o[0] === 'waiter' ? 'Inhuren' : o[0] === 'table' ? 'Kopen' : 'Upgraden') + '<small>🪙 ' + FF.fmtCost(o[4]) + '</small></button>') + '</div>';
      });
      return { key: key, html: h };
    }
    if (k === 'boost') {
      var b = S.boosts; h += '<div class="sh"><div class="big">⚡</div><div><h2>Gratis boosts</h2><p>Geen reclame kijken. Gewoon gratis.</p></div></div>';
      var kk = k;
      [['profit', '💰', '2× winst', 'Alle verkopen leveren dubbel op, 5 minuten'], ['turbo', '🚀', 'Turbo', 'Klanten en personeel 1,5× sneller, 2 minuten']].forEach(function (o) {
        var act = b[o[0]] > 0, cd = b[o[0] + 'Cd'] > 0, lbl = act ? 'Actief<small>' + FF.fmtTime(b[o[0]]) + '</small>' : cd ? 'Even wachten<small>' + FF.fmtTime(b[o[0] + 'Cd']) + '</small>' : 'Start<small>gratis</small>';
        kk += '|' + lbl;
        h += '<div class="row"><div class="ri">' + o[1] + '</div><div class="rb"><b>' + o[2] + '</b><small>' + o[3] + '</small></div><button class="buy" data-act="boost-' + o[0] + '"' + (act || cd ? ' disabled' : '') + '>' + lbl + '</button></div>';
      });
      h += '<p class="note">Na afloop is een boost na een korte pauze weer gratis te gebruiken. Offline-verdiensten krijgen altijd ×2.</p>';
      return { key: kk, html: h };
    }
    if (k === 'goals') {
      var gs = FF.goals(), pr = FF.goalProgress(), firstOpen = -1;
      h += '<div class="sh"><div class="big">' + d.icon + '</div><div><h2>' + d.name + ' · ' + d.city + '</h2><p>Doelen ' + pr.done + ' / ' + pr.total + ' · ⭐ ' + S.stars + ' sterren (+' + Math.round(S.stars * FF.STAR_BONUS * 100) + '% winst)</p></div></div>';
      h += '<div class="rests">';
      for (var j = 0; j < Math.max(FF.THEMES.length, S.rest.n + 2); j++) { var rd = FF.restDef(j); h += '<span class="' + (j === S.rest.n ? 'cur' : j > S.rest.n ? 'lock' : '') + '"><b>' + (j > S.rest.n ? '🔒' : rd.icon) + '</b>' + rd.name + '</span>'; }
      h += '</div>';
      var gk = k + pr.done;
      if (pr.done >= pr.total) {
        var nd = FF.restDef(S.rest.n + 1);
        h += btn('advance', 'Volgend restaurant: ' + nd.icon + ' ' + nd.name, 0) + '<p class="note">Je krijgt +' + FF.starsFor(S.rest.n) + ' ⭐ (elke ster = +10% winst, voor altijd). Munten en upgrades beginnen opnieuw.</p>';
      }
      h += '<h3>Doelen</h3>';
      gs.forEach(function (g, gi) { var dn = FF.goalDone(g); if (!dn && firstOpen < 0) firstOpen = gi; h += '<div class="goal' + (dn ? ' done' : firstOpen === gi ? ' next' : '') + '"><span class="ck">' + (dn ? '✓' : '') + '</span>' + FF.goalText(g) + '</div>'; });
      if (pr.done < pr.total) h += '<p class="note">Haal alle doelen om naar ' + FF.restDef(S.rest.n + 1).icon + ' ' + FF.restDef(S.rest.n + 1).name + ' in ' + FF.restDef(S.rest.n + 1).city + ' te verhuizen.</p>';
      return { key: gk, html: h };
    }
    if (k === 'settings') {
      h += '<div class="sh"><div class="big">⚙️</div><div><h2>Instellingen</h2><p>FastFood · CyX Arcade</p></div></div>';
      h += '<div class="row"><div class="ri">' + (S.muted ? '🔇' : '🔊') + '</div><div class="rb"><b>Geluid</b><small>' + (S.muted ? 'Uit' : 'Aan') + '</small></div><button class="buy alt" style="margin:0" data-act="mute">' + (S.muted ? 'Aanzetten' : 'Uitzetten') + '</button></div>';
      h += '<div class="stats"><div class="stat"><small>Totaal verdiend</small><b>' + fmt(S.totalEarned) + '</b></div><div class="stat"><small>Sterren</small><b>⭐ ' + S.stars + '</b></div><div class="stat"><small>Speeltijd</small><b>' + FF.fmtTime(S.playTime) + '</b></div></div>';
      h += '<button class="buy red" data-act="reset">Opnieuw beginnen</button>';
      h += '<p class="note">Voortgang wordt automatisch op dit toestel bewaard.<br>CyX Arcade – geen advertenties, geen paywalls.</p>';
      return { key: k + S.muted + Math.floor(S.playTime / 10), html: h };
    }
    return { key: '', html: '' };
  }
  function refreshSheet(force) {
    if (!sheet.kind) return;
    var o = sheetHTML();
    if (force || o.key !== sheet.key) { sheet.key = o.key; $('sheetBody').innerHTML = o.html; }
  }
  $('sheetBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || b.disabled) return;
    var S = FF.state();
    if (b.dataset.bulk) { S.bulk = b.dataset.bulk === 'max' ? 'max' : +b.dataset.bulk; SND.tap(); refreshSheet(true); return; }
    var a = b.dataset.act, ok = false;
    if (a === 'upgrade') ok = FF.buyUpgrade(sheet.arg, S.bulk || 1);
    else if (a === 'unlock') ok = FF.buyUnlock(sheet.arg);
    else if (a === 'chef') ok = FF.hireChef();
    else if (a === 'waiter') ok = FF.hireWaiter();
    else if (a === 'table') ok = FF.buyTable();
    else if (a === 'speed') ok = FF.buySpeed();
    else if (a === 'boost-profit' || a === 'boost-turbo') ok = FF.startBoost(a.slice(6));
    else if (a === 'advance') { closeSheet(); confirmAdvance(); return; }
    else if (a === 'mute') { toggleMute(); refreshSheet(true); return; }
    else if (a === 'reset') { closeSheet(); confirmReset(); return; }
    if (ok) { FF.save(); refreshSheet(true); }
  });

  // ---------- modals ----------
  function modal(html, handlers) {
    $('modalBody').innerHTML = html; $('modal').classList.remove('hidden');
    $('modalBody').onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; var f = handlers[b.dataset.m]; $('modal').classList.add('hidden'); if (f) f(); };
  }
  FF.modalOpen = function () { return !$('modal').classList.contains('hidden'); };
  function confirmAdvance() {
    var S = FF.state(), nd = FF.restDef(S.rest.n + 1), got = FF.starsFor(S.rest.n);
    modal('<div class="em">' + nd.icon + '</div><h2>Op naar ' + nd.name + '!</h2><p>Je opent een nieuw restaurant in <b>' + nd.city + '</b>.</p><p class="amt">+' + got + ' ⭐</p><p>Daarna: ⭐ ' + (S.stars + got) + ' = <b>+' + Math.round((S.stars + got) * FF.STAR_BONUS * 100) + '% winst</b> in elk restaurant. Je munten en upgrades beginnen opnieuw.</p>' +
      '<button class="buy" data-m="go">Volgend restaurant</button><button class="buy alt" data-m="no">Nog even blijven</button>', { go: function () { FF.advance(); } });
  }
  function confirmReset() {
    modal('<div class="em">⚠️</div><h2>Opnieuw beginnen?</h2><p>Al je restaurants, munten en sterren worden gewist. Dit kan niet ongedaan worden.</p><button class="buy red" data-m="yes">Ja, alles wissen</button><button class="buy alt" data-m="no">Annuleren</button>',
      { yes: function () { FF.reset(); toast('Nieuw begin! Veel succes 🍔'); } });
  }
  function showOffline(o) {
    if (!o) return;
    var total = o.amount * 2;
    modal('<div class="em">🌙</div><h2>Welkom terug!</h2><p>Terwijl je weg was verdiende je</p><p class="amt">🪙 ' + fmt(o.amount) + '</p><p>' + FF.fmtTime(o.sec) + (o.capped ? ' (maximaal 3 uur)' : '') + ' · <b>gratis ×2 bonus</b>, zonder reclame</p>' +
      '<button class="buy" data-m="ok" id="offlineOk">Ophalen 🪙 ' + fmt(total) + '</button>', { ok: function () { FF.collect(total); SND.big(); } });
  }
  FF.showOffline = showOffline;
  var toastT = 0;
  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.add('hidden'); }, 2200); }

  // ---------- knoppen ----------
  $('btnStaff').onclick = function () { SND.tap(); openStaff(); };
  $('btnBoost').onclick = function () { SND.tap(); openSheet('boost'); };
  $('btnGoals').onclick = $('goalbar').onclick = $('restChip').onclick = function () { SND.tap(); openSheet('goals'); };
  $('settingsBtn').onclick = function () { SND.tap(); openSheet('settings'); };
  function toggleMute() { var S = FF.state(); S.muted = !S.muted; $('mute').textContent = S.muted ? '🔇' : '🔊'; FF.save(); if (!S.muted) SND.tap(); }
  $('mute').onclick = toggleMute;

  // ---------- gebeurtenissen ----------
  FF.on('pay', function () { SND.coin(); });
  FF.on('upgrade', function (i, milestone) { if (milestone) { SND.big(); toast('Mijlpaal! ' + FF.def().stations[i].n + ' verdient nu ×2'); } else SND.up(); });
  FF.on('unlock', function (i) { SND.big(); toast(FF.def().stations[i].e + ' ' + FF.def().stations[i].n + ' ontgrendeld!'); });
  FF.on('hire', function () { SND.up(); });
  FF.on('nomoney', function () { SND.err(); });
  FF.on('boost', function (k) { SND.boost(); toast(k === 'profit' ? '💰 2× winst – 5 minuten!' : '🚀 Turbo – 2 minuten!'); });
  FF.on('goal', function (p) { if (p.done >= p.total) toast('Alle doelen gehaald! Tijd voor een nieuw restaurant 🎉'); });
  FF.on('advance', function (n, got) { var d = FF.def(); SND.big(); applyTheme(); toast('Welkom in ' + d.name + ', ' + d.city + '! +' + got + ' ⭐'); layout(); });
  FF.on('reset', function () { applyTheme(); });

  function applyTheme() {
    var th = FF.def().theme; document.body.style.background = th.wall2;
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', th.wall2);
  }

  // ---------- HUD ----------
  var hudCache = {};
  function setText(id, t) { if (hudCache[id] !== t) { hudCache[id] = t; $(id).textContent = t; } }
  function setCls(id, cls, on) { var k = id + cls; if (hudCache[k] !== on) { hudCache[k] = on; $(id).classList.toggle(cls, on); } }
  function updateHUD() {
    var S = FF.state(), d = FF.def(), pr = FF.goalProgress(), b = S.boosts;
    setText('restIcon', d.icon); setText('restName', d.name); setText('restCity', d.city + (S.stars ? ' · ⭐' + S.stars : ''));
    setText('coins', fmt(S.coins)); setText('rate', fmt(S.rate * FF.boostMult()) + '/s');
    var ready = pr.done >= pr.total;
    setText('goalText', ready ? '🎉 Volgend restaurant' : '🏆 Doelen ' + pr.done + '/' + pr.total);
    var next = ''; if (!ready) { var gs = FF.goals(); for (var i = 0; i < gs.length; i++) if (!FF.goalDone(gs[i])) { next = FF.goalText(gs[i]); break; } } else next = FF.restDef(S.rest.n + 1).icon + ' ' + FF.restDef(S.rest.n + 1).name + ' ➜';
    setText('goalNext', next); setCls('goalbar', 'ready', ready);
    var w = Math.round(pr.done / pr.total * 100) + '%'; if (hudCache.fill !== w) { hudCache.fill = w; $('goalFill').style.width = w; }
    setCls('goalsDot', 'hidden', !ready);
    var act = b.profit > 0 || b.turbo > 0, avail = (!b.profit && !b.profitCd) || (!b.turbo && !b.turboCd);
    setText('boostLbl', b.profit > 0 ? '2× ' + FF.fmtTime(b.profit) : b.turbo > 0 ? 'Turbo ' + FF.fmtTime(b.turbo) : avail ? 'Gratis boost' : 'Boost ' + FF.fmtTime(Math.min(b.profitCd, b.turboCd)));
    setCls('btnBoost', 'active', act); setCls('btnBoost', 'cool', !act && !avail); setCls('boostDot', 'hidden', !avail);
    var staffCan = Math.min(FF.chefCost(), FF.waiterCost(), FF.tableCost(), FF.speedCost()) <= S.coins;
    setCls('staffDot', 'hidden', !staffCan);
  }

  // ---------- opslaan / offline ----------
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); FF.save(); }
    else if (hiddenAt) { var o = FF.offlineEarnings(Date.now()); hiddenAt = 0; if (o && !FF.modalOpen()) showOffline(o); FF.save(); }
  });
  window.addEventListener('pagehide', function () { FF.save(); });
  setInterval(function () { if (!document.hidden) FF.save(); }, 5000);

  // ---------- hoofdlus ----------
  var last = performance.now(), botT = 0, hudT = 0, time = 0, fps = 60;
  function frame(now) {
    var real = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; fps = fps * 0.95 + (real > 0 ? 1 / real : 60) * 0.05;
    var dt = real * TIME_SCALE; time += real;
    FF.update(dt);
    if (BOT) { botT += dt; while (botT > 0.5) { botT -= 0.5; if (!FF.modalOpen()) FF.botStep(); } }
    FF.render(ctx, view, time);
    hudT += real; if (hudT > 0.1) { hudT = 0; updateHUD(); refreshSheet(false); }
    requestAnimationFrame(frame);
  }
  FF.fps = function () { return fps; };
  FF.view = function () { return view; };
  FF.openSheet = openSheet;

  // ---------- start ----------
  FF.load();
  $('mute').textContent = FF.state().muted ? '🔇' : '🔊';
  applyTheme(); layout(); updateHUD();
  var off = FF.offlineEarnings(Date.now());
  FF.save();
  if (off) showOffline(off);
  else if (!FF.state().helpSeen && !BOT) {
    modal('<div class="em">🍔</div><h2>Welkom bij FastFood!</h2><p>Klanten komen binnen en bestellen. Je kok bakt, je ober serveert en jij verdient munten.</p><p><b>Tik op een station</b> om het te upgraden, huur personeel in en haal de doelen om nieuwe restaurants te openen.</p><p style="font-size:13px">Geen reclame, geen winkel, alle boosts gratis.</p><button class="buy" data-m="ok">Beginnen</button>',
      { ok: function () { FF.state().helpSeen = true; FF.save(); } });
  }
  requestAnimationFrame(function (t) { last = t; frame(t); });
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !(FF.state().musicOff); }, set: function (on) { FF.state().musicOff = !on; FF.save(); } });
      window.FAMusic.start('fastfood');
    } catch (e) {}
  }
})();
