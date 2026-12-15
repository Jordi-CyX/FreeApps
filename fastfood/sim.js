/* FastFood – spellogica (zonder DOM): economie, personages, opslaan, offline, bot. */
(function (G) {
  'use strict';
  var FF = G.FF;
  var KEY = 'freeapps.fastfood.v1';
  FF.KEY = KEY;
  var listeners = {};
  FF.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };
  function emit(ev, a, b) { (listeners[ev] || []).forEach(function (f) { try { f(a, b); } catch (e) { if (G.console) console.warn(e); } }); }
  FF.emit = emit;

  // ---------- wereld-indeling (logische eenheden, 390 x 640) ----------
  var W = 390, H = 640;
  FF.W = W; FF.H = H;
  FF.L = { wallH: 46, stationY: 74, chefY: 128, counterY: 198, dropY: 184, pickY: 232, doorX: 195, doorY: 660 };
  function stationX(i, n) { var sp = Math.min(62, (W - 30) / n); return W / 2 + (i - (n - 1) / 2) * sp; }
  FF.stationX = stationX;
  // 8 tafels: 2 kolommen x 4 rijen, elk met 2 stoelen
  var TABLES = [];
  for (var r = 0; r < 4; r++) for (var c = 0; c < 2; c++) TABLES.push({ x: c ? 288 : 102, y: 296 + r * 84 });
  FF.TABLES = TABLES;
  FF.seatPos = function (seat) { var t = TABLES[seat >> 1]; return { x: t.x + (seat & 1 ? 36 : -36), y: t.y + 2 }; };

  // ---------- staat ----------
  function freshRest(n) {
    var d = FF.restDef(n);
    return { n: n, levels: d.stations.map(function (s, i) { return i === 0 ? 1 : 0; }), chefs: 1, waiters: 1, tables: FF.START_TABLES, speed: 0, earned: 0 };
  }
  FF.newSave = function () {
    return { v: 1, coins: 0, rest: freshRest(0), restaurant: 1, stars: 0, hatsByRest: {}, totalEarned: 0, muted: false,
      boosts: { profit: 0, profitCd: 0, turbo: 0, turboCd: 0 }, rate: 0, lastSeen: Date.now(), playTime: 0, bulk: 1, helpSeen: false };
  };
  var S = null;     // opgeslagen staat
  var R = null;     // runtime (personages, bestellingen), niet opgeslagen
  FF.state = function () { return S; };
  FF.rt = function () { return R; };

  function def() { return FF.restDef(S.rest.n); }
  FF.def = def;

  function buildRuntime() {
    var d = def();
    R = { def: d, customers: [], chefs: [], waiters: [], orders: [], dishes: [], pops: [], seats: [], spawnT: 0.5,
      stations: d.stations.map(function () { return { busy: 0, cookP: [] }; }), rateAcc: 0, rateT: 0, t: 0 };
    for (var i = 0; i < FF.MAX_TABLES * 2; i++) R.seats.push(null);
    for (i = 0; i < S.rest.chefs; i++) addChef(i);
    for (i = 0; i < S.rest.waiters; i++) addWaiter(i);
  }
  function addChef(i) { R.chefs.push({ kind: 'chef', x: 60 + (i * 53) % 270, y: 150, tx: null, ty: null, st: 'idle', walk: 0, id: Math.random() }); }
  function addWaiter(i) { R.waiters.push({ kind: 'waiter', x: 300 - i * 24, y: 246, tx: null, ty: null, st: 'idle', walk: 0, id: Math.random() }); }

  // ---------- economie ----------
  function milestones(lv) { var k = 0; for (var i = 0; i < FF.MILESTONES.length; i++) if (lv >= FF.MILESTONES[i]) k++; return k; }
  FF.milestones = milestones;
  FF.nextMilestone = function (lv) { for (var i = 0; i < FF.MILESTONES.length; i++) if (lv < FF.MILESTONES[i]) return FF.MILESTONES[i]; return null; };
  FF.starMult = function () { return 1 + FF.STAR_BONUS * S.stars; };
  FF.boostMult = function () { return S.boosts.profit > 0 ? FF.BOOST.profit.mult : 1; };
  FF.turboMult = function () { return S.boosts.turbo > 0 ? FF.BOOST.turbo.mult : 1; };
  FF.itemProfit = function (i, lv) { // basis (zonder boost), met sterren
    lv = lv == null ? S.rest.levels[i] : lv; if (!lv) return 0;
    return def().stations[i].p * lv * Math.pow(2, milestones(lv)) * FF.starMult();
  };
  FF.cookTime = function (i, lv) { lv = lv == null ? S.rest.levels[i] : lv; return def().stations[i].t * Math.pow(0.88, milestones(lv)); };
  FF.capacity = function (i, lv) { lv = lv == null ? S.rest.levels[i] : lv; return 1 + (lv >= 25 ? 1 : 0) + (lv >= 75 ? 1 : 0); };
  // prijs om van level lv -> lv+k te gaan
  FF.upgradeCost = function (i, k, lv) {
    lv = lv == null ? S.rest.levels[i] : lv; k = k || 1; var g = FF.COST_GROWTH, b = def().stations[i].c;
    return b * Math.pow(g, lv - 1) * (Math.pow(g, k) - 1) / (g - 1);
  };
  // hoeveel levels kan ik kopen (bulk: 1, 10 of 'max')
  FF.bulkCount = function (i, bulk) {
    var lv = S.rest.levels[i], room = FF.MAX_LEVEL - lv; if (room <= 0) return 0;
    if (bulk === 'max') { var k = 0; while (k < room && FF.upgradeCost(i, k + 1) <= S.coins) k++; return Math.max(1, k); }
    return Math.min(room, bulk);
  };
  FF.unlockCost = function (i) { return def().stations[i].u; };
  FF.nextLocked = function () { var l = S.rest.levels; for (var i = 0; i < l.length; i++) if (!l[i]) return i; return -1; };
  FF.chefCost = function () { return S.rest.chefs >= FF.MAX_CHEFS ? Infinity : FF.CHEF_COST[S.rest.chefs] * def().scale; };
  FF.waiterCost = function () { return S.rest.waiters >= FF.MAX_WAITERS ? Infinity : FF.WAITER_COST[S.rest.waiters] * def().scale; };
  FF.tableCost = function () { return S.rest.tables >= FF.MAX_TABLES ? Infinity : FF.TABLE_COST[S.rest.tables] * def().scale; };
  FF.speedCost = function () { return S.rest.speed >= FF.MAX_SPEED ? Infinity : FF.SPEED_BASE * Math.pow(FF.SPEED_GROWTH, S.rest.speed) * def().scale; };
  FF.staffSpeed = function () { return 1 + 0.15 * S.rest.speed; };

  function spend(c) { if (!(c <= S.coins) || !isFinite(c)) { emit('nomoney'); return false; } S.coins -= c; return true; }
  FF.buyUpgrade = function (i, bulk) {
    var lv = S.rest.levels[i]; if (!lv || lv >= FF.MAX_LEVEL) return false;
    var k = FF.bulkCount(i, bulk || 1), c = FF.upgradeCost(i, k);
    if (!spend(c)) return false;
    var before = milestones(lv); S.rest.levels[i] = lv + k;
    emit('upgrade', i, milestones(lv + k) > before); checkGoals(); return true;
  };
  FF.buyUnlock = function (i) {
    if (S.rest.levels[i] || i !== FF.nextLocked()) return false;
    if (!spend(FF.unlockCost(i))) return false;
    S.rest.levels[i] = 1; emit('unlock', i); checkGoals(); return true;
  };
  FF.hireChef = function () { if (!spend(FF.chefCost())) return false; S.rest.chefs++; addChef(R.chefs.length); emit('hire', 'chef'); checkGoals(); return true; };
  FF.hireWaiter = function () { if (!spend(FF.waiterCost())) return false; S.rest.waiters++; addWaiter(R.waiters.length); emit('hire', 'waiter'); checkGoals(); return true; };
  FF.buyTable = function () { if (!spend(FF.tableCost())) return false; S.rest.tables++; emit('hire', 'table'); checkGoals(); return true; };
  FF.buySpeed = function () { if (!spend(FF.speedCost())) return false; S.rest.speed++; emit('hire', 'speed'); checkGoals(); return true; };

  // ---------- doelen ----------
  FF.goals = function () { return FF.goalsFor(S.rest.n); };
  FF.goalDone = function (g) {
    var r = S.rest;
    switch (g.type) {
      case 'lv': return r.levels[g.s] >= g.v;
      case 'unlock': return r.levels[g.s] > 0;
      case 'chefs': return r.chefs >= g.v;
      case 'waiters': return r.waiters >= g.v;
      case 'tables': return r.tables >= g.v;
      case 'speed': return r.speed >= g.v;
    }
    return false;
  };
  FF.goalText = function (g) {
    var st = def().stations;
    switch (g.type) {
      case 'lv': return st[g.s].e + ' ' + st[g.s].n + ' naar level ' + g.v;
      case 'unlock': return st[g.s].e + ' Ontgrendel ' + st[g.s].n;
      case 'chefs': return '👨‍🍳 ' + g.v + ' koks in dienst';
      case 'waiters': return '🤵 ' + g.v + ' obers in dienst';
      case 'tables': return '🪑 ' + g.v + ' tafels';
      case 'speed': return '👟 Personeel snelheid ' + g.v;
    }
    return '';
  };
  FF.goalProgress = function () { var gs = FF.goals(), d = 0; gs.forEach(function (g) { if (FF.goalDone(g)) d++; }); return { done: d, total: gs.length }; };
  FF.canAdvance = function () { var p = FF.goalProgress(); return p.done >= p.total; };
  var lastDone = -1;
  function checkGoals() { var p = FF.goalProgress(); if (lastDone >= 0 && p.done > lastDone) emit('goal', p); lastDone = p.done; }
  FF.advance = function () {
    if (!FF.canAdvance()) return false;
    var n = S.rest.n, got = FF.starsFor(n);
    S.stars += got; S.hatsByRest[n + 1] = got;
    S.rest = freshRest(n + 1); S.coins = 0;
    S.restaurant = Math.max(S.restaurant, n + 2);
    S.rate = 0; lastDone = -1;
    buildRuntime(); checkGoals(); save();
    emit('advance', n + 1, got); return true;
  };

  // ---------- boosts (gratis, met afkoeltijd) ----------
  FF.startBoost = function (k) {
    var b = S.boosts, cfg = FF.BOOST[k];
    if (b[k] > 0 || b[k + 'Cd'] > 0) return false;
    b[k] = cfg.dur; b[k + 'Cd'] = cfg.dur + cfg.cd; emit('boost', k); return true;
  };
  function tickBoosts(dt) {
    var b = S.boosts;
    ['profit', 'turbo'].forEach(function (k) { b[k] = Math.max(0, b[k] - dt); b[k + 'Cd'] = Math.max(0, b[k + 'Cd'] - dt); });
  }

  // ---------- personages ----------
  function moveTo(a, dt, spd) {
    if (a.tx == null) return true;
    var dx = a.tx - a.x, dy = a.ty - a.y, d = Math.sqrt(dx * dx + dy * dy), step = spd * dt;
    if (d <= step) { a.x = a.tx; a.y = a.ty; a.tx = null; a.walk = 0; return true; }
    a.x += dx / d * step; a.y += dy / d * step; a.walk += dt; a.face = dx < -1 ? -1 : dx > 1 ? 1 : a.face || 1; return false;
  }
  function target(a, x, y) { a.tx = x; a.ty = y; }

  function freeSeat() {
    var n = S.rest.tables * 2, opts = [];
    for (var i = 0; i < n; i++) if (!R.seats[i]) opts.push(i);
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : -1;
  }
  function pickItem() {
    var l = S.rest.levels, u = [];
    for (var i = 0; i < l.length; i++) if (l[i]) u.push(i);
    // nieuwere gerechten iets vaker
    var w = u.map(function (i, k) { return 1 + k * 0.25; }), tot = w.reduce(function (a, b) { return a + b; }, 0), x = Math.random() * tot;
    for (var j = 0; j < u.length; j++) { x -= w[j]; if (x <= 0) return u[j]; }
    return u[u.length - 1];
  }
  var SHIRTS = ['#e76f51', '#2a9d8f', '#457b9d', '#f4a261', '#8338ec', '#ff006e', '#06d6a0', '#118ab2', '#ffd166', '#6a4c93'];
  var SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
  var HAIR = ['#2b1d0e', '#6b3e1f', '#e6c35c', '#111', '#a33', '#555'];
  function spawnCustomer() {
    var seat = freeSeat(); if (seat < 0) return false;
    var p = FF.seatPos(seat), L = FF.L;
    var c = { kind: 'cust', x: L.doorX + (Math.random() - 0.5) * 30, y: L.doorY, st: 'in', seat: seat, walk: 0, wait: 0,
      shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], skin: SKINS[Math.floor(Math.random() * SKINS.length)], hair: HAIR[Math.floor(Math.random() * HAIR.length)] };
    R.seats[seat] = c; target(c, p.x, p.y); R.customers.push(c); return true;
  }

  var BASE_CHEF = 95, BASE_WAITER = 110, BASE_CUST = 85;
  function stepCustomers(dt, tm) {
    for (var i = R.customers.length - 1; i >= 0; i--) {
      var c = R.customers[i];
      if (c.st === 'in') { if (moveTo(c, dt, BASE_CUST * tm)) { c.st = 'wait'; var o = { cust: c, s: pickItem(), chef: null }; c.order = o; R.orders.push(o); } }
      else if (c.st === 'wait') c.wait += dt;
      else if (c.st === 'eat') { c.t -= dt; if (c.t <= 0) { c.st = 'out'; R.seats[c.seat] = null; target(c, FF.L.doorX + (Math.random() - 0.5) * 30, FF.L.doorY + 10); } }
      else if (c.st === 'out') { if (moveTo(c, dt, BASE_CUST * tm)) R.customers.splice(i, 1); }
    }
  }
  function stepChefs(dt, tm) {
    var spd = BASE_CHEF * FF.staffSpeed() * tm, L = FF.L, n = R.def.stations.length;
    R.chefs.forEach(function (ch) {
      if (ch.st === 'idle') {
        // eerste bestelling waarvan het station nog plek heeft
        for (var k = 0; k < R.orders.length; k++) {
          var o = R.orders[k];
          if (!o.chef && R.stations[o.s].busy < FF.capacity(o.s)) {
            o.chef = ch; ch.order = o; R.stations[o.s].busy++;
            var spot = R.stations[o.s].busy - 1; ch.spot = spot;
            ch.st = 'toSt'; target(ch, stationX(o.s, n) + (spot - (FF.capacity(o.s) - 1) / 2) * 16, L.chefY); break;
          }
        }
        if (ch.st === 'idle') moveTo(ch, dt, spd * 0.6);
      } else if (ch.st === 'toSt') {
        if (moveTo(ch, dt, spd)) { ch.st = 'cook'; ch.t = 0; ch.dur = FF.cookTime(ch.order.s); }
      } else if (ch.st === 'cook') {
        ch.t += dt * tm * FF.staffSpeed();
        if (ch.t >= ch.dur) {
          R.stations[ch.order.s].busy--; ch.st = 'toCtr'; ch.carry = R.def.stations[ch.order.s].e;
          target(ch, Math.max(30, Math.min(W - 30, stationX(ch.order.s, n) + (Math.random() - 0.5) * 30)), L.dropY);
        }
      } else if (ch.st === 'toCtr') {
        if (moveTo(ch, dt, spd)) {
          R.dishes.push({ o: ch.order, x: ch.x, e: ch.carry, w: null }); ch.carry = null; ch.order = null; ch.st = 'idle';
          target(ch, 50 + Math.random() * 290, 140 + Math.random() * 25);
        }
      }
    });
  }
  function stepWaiters(dt, tm) {
    var spd = BASE_WAITER * FF.staffSpeed() * tm, L = FF.L;
    R.waiters.forEach(function (w, wi) {
      if (w.st === 'idle') {
        var best = null, bd = 1e9;
        R.dishes.forEach(function (d) { if (!d.w) { var dd = Math.abs(d.x - w.x); if (dd < bd) { bd = dd; best = d; } } });
        if (best) { best.w = w; w.dish = best; w.st = 'toPick'; target(w, best.x, L.pickY); }
        else moveTo(w, dt, spd * 0.6);
      } else if (w.st === 'toPick') {
        if (moveTo(w, dt, spd)) {
          var d = w.dish; R.dishes.splice(R.dishes.indexOf(d), 1); w.carry = d.e; w.order = d.o; w.dish = null;
          var p = FF.seatPos(d.o.cust.seat); w.st = 'toCust'; target(w, p.x + (d.o.cust.seat & 1 ? -14 : 14), p.y - 22);
        }
      } else if (w.st === 'toCust') {
        if (moveTo(w, dt, spd)) {
          var o = w.order, c = o.cust, base = FF.itemProfit(o.s), val = base * FF.boostMult();
          S.coins += val; S.rest.earned += val; S.totalEarned += val; R.rateAcc += base;
          R.pops.push({ x: c.x, y: c.y - 30, t: 0, txt: '+' + FF.fmt(val) });
          emit('pay', val, o.s);
          c.st = 'eat'; c.t = 1.4; c.order = null; c.dish = R.def.stations[o.s].e; R.orders.splice(R.orders.indexOf(o), 1);
          w.carry = null; w.order = null; w.st = 'idle'; target(w, 240 + (wi % 3) * 40 - (wi > 2 ? 20 : 0), 250 + (wi > 2 ? 18 : 0));
        }
      }
    });
  }

  // één simulatiestap
  function step(dt) {
    var tm = FF.turboMult();
    R.t += dt; S.playTime += dt;
    tickBoosts(dt);
    R.spawnT -= dt * tm;
    if (R.spawnT <= 0) { if (spawnCustomer()) R.spawnT = 1.1 + Math.random() * 0.9; else R.spawnT = 0.3; }
    stepCustomers(dt, tm); stepChefs(dt, tm); stepWaiters(dt, tm);
    for (var i = R.pops.length - 1; i >= 0; i--) { R.pops[i].t += dt; if (R.pops[i].t > 1.1) R.pops.splice(i, 1); }
    // inkomen per seconde (zonder boost) meten
    R.rateT += dt;
    if (R.rateT >= 5) { var cur = R.rateAcc / R.rateT; S.rate = S.rate ? S.rate * 0.7 + cur * 0.3 : cur; R.rateAcc = 0; R.rateT = 0; }
  }
  FF.update = function (dt) { // dt in seconden, in kleine stapjes
    while (dt > 0) { var d = Math.min(dt, 0.05); step(d); dt -= d; }
  };
  // snel vooruitspoelen (tests / bot): seconden simulatie, optioneel met bot
  FF.sim = function (sec, bot) { var t = 0; while (t < sec) { step(0.05); t += 0.05; if (bot && Math.round(t * 20) % 10 === 0) FF.botStep(); } };

  // ---------- opslaan / laden ----------
  function save() {
    if (!S) return; S.lastSeen = Date.now();
    try { G.localStorage && G.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }
  FF.save = save;
  FF.load = function () {
    var raw = null; try { raw = G.localStorage && G.localStorage.getItem(KEY); } catch (e) {}
    var s = null; try { s = raw ? JSON.parse(raw) : null; } catch (e) { s = null; }
    var base = FF.newSave();
    if (s && s.v === 1 && s.rest && Array.isArray(s.rest.levels)) {
      for (var k in base) if (s[k] === undefined) s[k] = base[k];
      var n = FF.restDef(s.rest.n).stations.length;
      while (s.rest.levels.length < n) s.rest.levels.push(0);
      s.rest.levels = s.rest.levels.slice(0, n).map(function (x) { return Math.max(0, Math.min(FF.MAX_LEVEL, x | 0)); });
      if (!s.rest.levels[0]) s.rest.levels[0] = 1;
      ['chefs', 'waiters'].forEach(function (f) { s.rest[f] = Math.max(1, s.rest[f] | 0); });
      s.rest.chefs = Math.min(FF.MAX_CHEFS, s.rest.chefs); s.rest.waiters = Math.min(FF.MAX_WAITERS, s.rest.waiters);
      s.rest.tables = Math.max(FF.START_TABLES, Math.min(FF.MAX_TABLES, s.rest.tables | 0));
      s.rest.speed = Math.max(0, Math.min(FF.MAX_SPEED, s.rest.speed | 0));
      if (!(s.coins >= 0)) s.coins = 0;
      s.boosts = Object.assign(base.boosts, s.boosts || {});
      S = s;
    } else S = base;
    lastDone = -1; buildRuntime(); checkGoals();
    return S;
  };
  // offline: verdiensten sinds lastSeen (max 3 uur). Geeft {sec, amount} of null.
  FF.offlineEarnings = function (now) {
    now = now || Date.now();
    var sec = Math.min(FF.OFFLINE_CAP, Math.max(0, (now - (S.lastSeen || now)) / 1000));
    if (sec < 60) return null;
    tickBoosts(sec);
    var amount = S.rate * sec;
    return amount > 0 ? { sec: sec, amount: amount, capped: (now - S.lastSeen) / 1000 > FF.OFFLINE_CAP } : null;
  };
  FF.collect = function (amount) { S.coins += amount; S.rest.earned += amount; S.totalEarned += amount; emit('collect', amount); save(); };
  FF.reset = function () { try { G.localStorage && G.localStorage.removeItem(KEY); } catch (e) {} S = FF.newSave(); lastDone = -1; buildRuntime(); checkGoals(); save(); emit('reset'); };

  // ---------- bot (?bot=1 en tests) ----------
  // Speelt als een redelijke speler: koopt wat nodig is voor doelen, plus goedkope extra upgrades.
  function goalAction(g) {
    var r = S.rest;
    switch (g.type) {
      case 'lv': if (!r.levels[g.s]) return null; return { c: FF.upgradeCost(g.s, 1), f: function () { FF.buyUpgrade(g.s, 1); } };
      case 'unlock': if (g.s !== FF.nextLocked()) return null; return { c: FF.unlockCost(g.s), f: function () { FF.buyUnlock(g.s); } };
      case 'chefs': return { c: FF.chefCost(), f: FF.hireChef };
      case 'waiters': return { c: FF.waiterCost(), f: FF.hireWaiter };
      case 'tables': return { c: FF.tableCost(), f: FF.buyTable };
      case 'speed': return { c: FF.speedCost(), f: FF.buySpeed };
    }
    return null;
  }
  FF.botStep = function () {
    if (FF.canAdvance()) { FF.advance(); return 'advance'; }
    for (var b in FF.BOOST) if (!S.boosts[b] && !S.boosts[b + 'Cd'] && FF.botBoosts) FF.startBoost(b);
    var acts = [];
    FF.goals().forEach(function (g) { if (!FF.goalDone(g)) { var a = goalAction(g); if (a) acts.push(a); } });
    acts.sort(function (a, b) { return a.c - b.c; });
    var target = acts.length ? acts[0].c : Infinity;
    if (acts.length && acts[0].c <= S.coins) { acts[0].f(); return 'goal'; }
    // extra: goedkope upgrades (< 20% van het volgende doel)
    var best = null, bc = Infinity;
    S.rest.levels.forEach(function (lv, i) { if (lv && lv < FF.MAX_LEVEL) { var c = FF.upgradeCost(i, 1); if (c < bc) { bc = c; best = function () { FF.buyUpgrade(i, 1); }; } } });
    [[FF.chefCost(), FF.hireChef], [FF.waiterCost(), FF.hireWaiter], [FF.tableCost(), FF.buyTable], [FF.speedCost(), FF.buySpeed]].forEach(function (o) { if (o[0] < bc) { bc = o[0]; best = o[1]; } });
    if (best && bc <= S.coins && bc <= target * 0.2) { best(); return 'extra'; }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
