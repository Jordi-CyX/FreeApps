/* Park Builder – spelregels en economie (geen DOM). Werkt in de browser (window.PB) en in Node (require). */
(function (root) {
  'use strict';
  var PB = {};
  PB.NAME = 'Park Builder';             // enige plek van de weergavenaam: hernoemen = alleen dit aanpassen (+ <title> in index.html)
  PB.KEY = 'freeapps.parkbuilder.v1';
  PB.COLS = 4; PB.ROWS = 6; PB.CELLS = 24;
  PB.OFFLINE_CAP = 7200;                // max 2 uur offline-verdienste
  PB.MAX_UP = 20;                       // upgrades per attractie
  PB.MAX_ENT = 25;                      // upgrades van de entreeprijs
  PB.MAX_STAFF = [6, 4];                // kassamedewerkers, monteurs
  PB.BASE_FLOW = 0.3;                   // bezoekers per seconde bij aantrekkingskracht 1
  PB.BREAK_AT = 0.3;                    // onder 30% conditie doet een attractie het minder goed
    PB.MECH_RATE = 0.02;                  // monteur: +2% conditie per seconde per monteur
  PB.START_COINS = 30;

  // rate = bezoekers per seconde, pay = prijs per rit, wear = slijtage per seconde bij draaien
  PB.TYPES = [
    { id: 'carousel', name: 'Draaimolen', e: '🎠', lvl: 1, cost: 25, g: 1.3, rate: 0.5, pay: 2, wear: 1 / 1200 },
    { id: 'snack', name: 'Snackkraam', e: '🍟', lvl: 1, cost: 60, g: 1.3, rate: 0.6, pay: 3, wear: 1 / 1500 },
    { id: 'ice', name: 'IJskraam', e: '🍦', lvl: 2, cost: 350, g: 1.3, rate: 0.7, pay: 8, wear: 1 / 1500 },
    { id: 'bumper', name: 'Botsauto\'s', e: '🚗', lvl: 2, cost: 900, g: 1.3, rate: 0.6, pay: 12, wear: 1 / 1200 },
    { id: 'wheel', name: 'Reuzenrad', e: '🎡', lvl: 3, cost: 6000, g: 1.3, rate: 0.5, pay: 60, wear: 1 / 1200 },
    { id: 'haunted', name: 'Spookhuis', e: '👻', lvl: 4, cost: 45000, g: 1.3, rate: 0.5, pay: 260, wear: 1 / 1100 },
    { id: 'log', name: 'Waterbaan', e: '🛶', lvl: 5, cost: 400000, g: 1.3, rate: 0.5, pay: 1200, wear: 1 / 1100 },
    { id: 'coaster', name: 'Achtbaan', e: '🎢', lvl: 6, cost: 4000000, g: 1.3, rate: 0.45, pay: 6000, wear: 1 / 1000 }
  ];
  PB.LEVELS = [
    { name: 'Buurtparkje', slots: 6, cost: 0, info: 'draaimolen, snackkraam, 6 plekken' },
    { name: 'Dorpspark', slots: 9, cost: 1500, info: 'ijskraam, botsauto\'s, 9 plekken' },
    { name: 'Stadspark', slots: 12, cost: 25000, info: 'reuzenrad, 12 plekken' },
    { name: 'Attractiepark', slots: 16, cost: 350000, info: 'spookhuis, 16 plekken' },
    { name: 'Pretpark', slots: 20, cost: 5000000, info: 'waterbaan, 20 plekken' },
    { name: 'Wereldpark', slots: 24, cost: 40000000, info: 'achtbaan, 24 plekken' }
  ];
  PB.STAFF = [
    { name: 'Kassamedewerker', e: '🧑‍💼', cost: 150, g: 2.4, what: 'int elke seconde alle kassa\'s automatisch, ook als je weg bent' },
    { name: 'Monteur', e: '🔧', cost: 400, g: 2.6, what: 'repareert attracties automatisch en voorkomt storingen' }
  ];

  function num(x, min, max, d) { x = Number(x); if (typeof x !== 'number' || !isFinite(x)) return d; return x < min ? min : x > max ? max : x; }
  function ci(x, min, max, d) { return Math.floor(num(x, min, max, d)); }

  /* ---------- opslag ---------- */
  PB.newState = function (now) {
    var cells = []; for (var i = 0; i < PB.CELLS; i++) cells.push(null);
    return { v: 1, level: 1, coins: PB.START_COINS, earned: 0, cells: cells, gate: 0, sel: -1, build: 0, ent: 0, staff: [0, 0],
      mute: false, musicOff: false, last: now || Date.now() };
  };
  PB.slots = function (s) { return PB.LEVELS[s.level - 1].slots; };
  PB.sanitize = function (raw, now) {
    now = now || Date.now();
    var d = PB.newState(now), i;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
    d.level = ci(raw.level, 1, PB.LEVELS.length, 1);
    d.coins = num(raw.coins, 0, 1e300, PB.START_COINS); d.earned = num(raw.earned, 0, 1e300, 0);
    var c = Array.isArray(raw.cells) ? raw.cells : [], slots = PB.slots(d);
    for (i = 0; i < PB.CELLS; i++) {
      var x = c[i];
      if (i >= slots || !x || typeof x !== 'object' || Array.isArray(x)) continue;
      var t = ci(x.t, 0, PB.TYPES.length - 1, -1);
      if (t < 0 || PB.TYPES[t].lvl > d.level) continue;
      d.cells[i] = { t: t, u: ci(x.u, 0, PB.MAX_UP, 0), till: num(x.till, 0, 1e300, 0), cond: num(x.cond, 0, 1, 1) };
    }
    d.gate = num(raw.gate, 0, 1e300, 0);
    d.sel = ci(raw.sel, -1, slots - 1, -1);
    d.build = ci(raw.build, 0, PB.TYPES.length - 1, 0); if (PB.TYPES[d.build].lvl > d.level) d.build = 0;
    d.ent = ci(raw.ent, 0, PB.MAX_ENT, 0);
    var st = Array.isArray(raw.staff) ? raw.staff : [];
    d.staff = [ci(st[0], 0, PB.MAX_STAFF[0], 0), ci(st[1], 0, PB.MAX_STAFF[1], 0)];
    d.mute = raw.mute === true; d.musicOff = raw.musicOff === true;
    d.last = num(raw.last, 0, now, now);
    return d;
  };

  /* ---------- getallen tonen ----------
     Munten ronden altijd AF (floor), prijzen altijd OP (ceil), en alles met BigInt, dus zonder afrondfouten.
     Daardoor geldt: getoonde munten < getoonde prijs zodra munten < prijs, en een koopknop staat nooit uit terwijl je genoeg munten ziet. */
  var SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function fb(n, ceil) {
    if (n < 1000n) return { str: n.toString(), v: n };
    var len = n.toString().length, e = Math.floor((len - 1) / 3), dec = 3 - (len - 3 * e);
    var unit = 10n ** BigInt(3 * e - dec), q = n / unit;
    if (ceil && q * unit < n) q += 1n;
    if (q >= 1000n) return fb(q * unit, ceil);
    var qs = q.toString();
    if (dec) { qs = qs.padStart(dec + 1, '0'); qs = (qs.slice(0, -dec) + ',' + qs.slice(-dec)).replace(/0+$/, '').replace(/,$/, ''); }
    return { str: qs + (e < SUF.length ? SUF[e] : 'e' + 3 * e), v: q * unit };
  }
  function parts(x, mode) {
    x = Number(x);
    if (x === Infinity) return { str: '∞', v: null };
    if (!(x > 0)) return { str: '0', v: 0n };
    return fb(BigInt(mode === 'ceil' ? Math.ceil(x) : Math.floor(x)), mode === 'ceil');
  }
  PB.fmt = function (x) { return parts(x, 'floor').str; };          // munten, kassa's
  PB.fmtCost = function (x) { return parts(x, 'ceil').str; };       // prijzen
  PB.dispValue = function (x, mode) { return parts(x, mode).v; };   // de exacte waarde die op het scherm staat (voor tests)
  PB.fmt2 = function (x) { return (Math.round(x * 100) / 100).toString().replace('.', ','); };
  PB.fmtTime = function (sec) {
    sec = Math.max(0, Math.ceil(sec - 1e-9));
    if (sec < 60) return sec + 's';
    if (sec < 3600) return Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
    return Math.floor(sec / 3600) + 'u ' + Math.floor((sec % 3600) / 60) + 'm';
  };

  /* ---------- economie ---------- */
  PB.count = function (s, t) { var n = 0; for (var i = 0; i < PB.CELLS; i++) if (s.cells[i] && s.cells[i].t === t) n++; return n; };
  PB.built = function (s) { var n = 0; for (var i = 0; i < PB.CELLS; i++) if (s.cells[i]) n++; return n; };
  PB.buildCost = function (s, t) { return Math.ceil(PB.TYPES[t].cost * Math.pow(PB.TYPES[t].g, PB.count(s, t))); };
  PB.upCost = function (s, i) { var c = s.cells[i]; if (!c || c.u >= PB.MAX_UP) return Infinity; return Math.ceil(PB.TYPES[c.t].cost * 0.6 * Math.pow(1.5, c.u) * Math.pow(1.1, PB.count(s, c.t) - 1)); };
  PB.ridePrice = function (c) { return PB.TYPES[c.t].pay * Math.pow(1.25, c.u); };
  PB.eff = function (c) { return c.cond >= PB.BREAK_AT ? 0.5 + 0.5 * c.cond : 0.5 * c.cond / PB.BREAK_AT; };   // storing: veel minder bezoekers
  PB.entrance = function (s) { return 1 + s.ent; };
  PB.appeal = function (s) { var a = 0; for (var i = 0; i < PB.CELLS; i++) { var c = s.cells[i]; if (c) a += (1 + 0.15 * c.u) * PB.eff(c); } return a; };
  // Bezoekers per seconde: meer attracties trekken meer volk, een hogere entreeprijs houdt er een paar tegen.
  PB.visitors = function (s) { var a = PB.appeal(s); return a > 0 ? PB.BASE_FLOW * Math.pow(a, 0.75) / (1 + 0.05 * s.ent) : 0; };
  // Omzet per seconde per bron: [ingang, ...per attractie]. Verdeelt de bezoekers over de attracties naar rato van hun aantrekkingskracht.
  PB.income = function (s) {
    var v = PB.visitors(s), a = PB.appeal(s), out = [v * PB.entrance(s)];
    for (var i = 0; i < PB.CELLS; i++) { var c = s.cells[i]; out.push(c && a > 0 ? v * (1 + 0.15 * c.u) * PB.eff(c) / a * PB.ridePrice(c) : 0); }
    return out;
  };
  PB.rate = function (s) { var r = PB.income(s), t = 0; for (var i = 0; i < r.length; i++) t += r[i]; return t; };
  PB.pending = function (s) { var t = s.gate; for (var i = 0; i < PB.CELLS; i++) if (s.cells[i]) t += s.cells[i].till; return t; };

  // Alle prijzen zijn gehele getallen; 'price' geeft Infinity als iets niet te koop is (max, vergrendeld, vol).
  PB.price = function (s, key) {
    var k = key.split(':'), i = +k[1];
    switch (k[0]) {
      case 'build': return i >= 0 && i < PB.TYPES.length && PB.TYPES[i].lvl <= s.level && PB.buildSpot(s) >= 0 ? PB.buildCost(s, i) : Infinity;
      case 'up': return PB.upCost(s, i);
      case 'staff': return i >= 0 && i < 2 && s.staff[i] < PB.MAX_STAFF[i] ? Math.ceil(PB.STAFF[i].cost * Math.pow(PB.STAFF[i].g, s.staff[i])) : Infinity;
      case 'ent': return s.ent >= PB.MAX_ENT ? Infinity : Math.ceil(40 * Math.pow(1.6, s.ent));
      case 'lvl': return s.level >= PB.LEVELS.length ? Infinity : PB.LEVELS[s.level].cost;
    }
    return Infinity;
  };
  PB.can = function (s, key) { var p = PB.price(s, key); return isFinite(p) && s.coins >= p; };   // exacte vergelijking
  PB.buy = function (s, key) {
    if (!PB.can(s, key)) return false;
    var k = key.split(':'), i = +k[1];
    s.coins -= PB.price(s, key);
    if (s.coins < 0) s.coins = 0;
    switch (k[0]) {
      case 'build': s.cells[PB.buildSpot(s)] = { t: i, u: 0, till: 0, cond: 1 }; s.build = i; break;
      case 'up': s.cells[i].u++; break;
      case 'staff': s.staff[i]++; break;
      case 'ent': s.ent++; break;
      case 'lvl': s.level++; break;
    }
    return true;
  };
  PB.select = function (s, i) { if (i >= -1 && i < PB.slots(s)) { s.sel = i; return true; } return false; };
  PB.setBuild = function (s, t) { if (t >= 0 && t < PB.TYPES.length && PB.TYPES[t].lvl <= s.level) { s.build = t; return true; } return false; };
  PB.repair = function (s, i) { var c = s.cells[i]; if (!c || c.cond >= 0.999) return false; c.cond = 1; return true; };   // handmatig onderhoud is gratis
  PB.repairAll = function (s) { var n = 0; for (var i = 0; i < PB.CELLS; i++) if (PB.repair(s, i)) n++; return n; };
  // Bouwplek: de gekozen lege plek, anders de eerste lege plek.
  PB.buildSpot = function (s) { return s.sel >= 0 && s.sel < PB.slots(s) && !s.cells[s.sel] ? s.sel : PB.firstEmpty(s); };
  PB.firstEmpty = function (s) { for (var i = 0; i < PB.slots(s); i++) if (!s.cells[i]) return i; return -1; };

  function earn(s, amount) { if (amount > 0) { s.coins += amount; s.earned += amount; } return amount; }
  PB.collectCell = function (s, i) { var c = s.cells[i]; if (!c || !(c.till > 0)) return 0; var g = c.till; c.till = 0; return earn(s, g); };
  PB.collectGate = function (s) { if (!(s.gate > 0)) return 0; var g = s.gate; s.gate = 0; return earn(s, g); };
  PB.collectAll = function (s) { var g = PB.collectGate(s); for (var i = 0; i < PB.CELLS; i++) g += PB.collectCell(s, i); return g; };

  // dt in seconden. Inkomsten gaan naar de kassa's; kassamedewerkers innen ze. Monteurs repareren. Geeft terug wat automatisch geïnd is.
  PB.tick = function (s, dt) {
    if (!(dt > 0) || !isFinite(dt)) return 0;
    var inc = PB.income(s), i, c;
    s.gate += inc[0] * dt;
    for (i = 0; i < PB.CELLS; i++) {
      c = s.cells[i]; if (!c) continue;
      c.till += inc[i + 1] * dt;
      c.cond = Math.max(0, c.cond - PB.TYPES[c.t].wear * dt);
    }
    if (s.staff[1] > 0) {
      var budget = s.staff[1] * PB.MECH_RATE * dt;
      for (var pass = 0; pass < 3 && budget > 1e-12; pass++) {
        var worn = []; for (i = 0; i < PB.CELLS; i++) if (s.cells[i] && s.cells[i].cond < 1) worn.push(s.cells[i]);
        if (!worn.length) break;
        var share = budget / worn.length; budget = 0;
        worn.forEach(function (w) { var need = 1 - w.cond, give = Math.min(need, share); w.cond += give; budget += share - give; });
      }
    }
    return s.staff[0] > 0 ? PB.collectAll(s) : 0;
  };
  // Verdienste terwijl je weg was (max 2 uur), in stappen van 10 s zodat slijtage eerlijk meetelt.
  PB.offline = function (s, secs) {
    secs = num(secs, 0, PB.OFFLINE_CAP, 0);
    var before = s.coins, t = 0;
    while (t < secs) { var d = Math.min(10, secs - t); PB.tick(s, d); t += d; }
    return s.coins - before;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PB; else root.PB = PB;
})(typeof window !== 'undefined' ? window : globalThis);
