/* FarmIdle – spelregels en economie (geen DOM). Werkt in de browser (window.IF) en in Node (require). */
(function (root) {
  'use strict';
  var IF = {};
  IF.NAME = 'FarmIdle';                 // enige plek van de weergavenaam: hernoemen = alleen dit aanpassen (+ <title> in index.html)
  IF.KEY = 'freeapps.idlefarm.v1';
  IF.OFFLINE_CAP = 7200;                // max 2 uur offline-verdienste
  IF.HAND_SEC = 1.5;                    // een boerenhulp oogst een rijp perceel per 1,5 s

  IF.CROPS = [
    { id: 'wheat', name: 'Tarwe', e: '🌾', grow: 5, val: 1 },
    { id: 'carrot', name: 'Wortels', e: '🥕', grow: 10, val: 3 },
    { id: 'corn', name: 'Maïs', e: '🌽', grow: 20, val: 10 },
    { id: 'pumpkin', name: 'Pompoenen', e: '🎃', grow: 40, val: 32 },
    { id: 'strawberry', name: 'Aardbeien', e: '🍓', grow: 80, val: 110 },
    { id: 'sunflower', name: 'Zonnebloemen', e: '🌻', grow: 160, val: 450 }
  ];
  IF.ANIMALS = [
    { id: 'chicken', name: 'Kippen', e: '🐔', good: 'Eieren', ge: '🥚', time: 8, val: 2, cost: 40, g: 1.35, lvl: 1 },
    { id: 'cow', name: 'Koeien', e: '🐄', good: 'Melk', ge: '🥛', time: 15, val: 12, cost: 600, g: 1.4, lvl: 3 },
    { id: 'sheep', name: 'Schapen', e: '🐑', good: 'Wol', ge: '🧶', time: 30, val: 60, cost: 8000, g: 1.45, lvl: 4 }
  ];
  IF.LEVELS = [
    { name: 'Kleine boerderij', cap: 3, cost: 0, info: 'tarwe, kippen, 3 percelen' },
    { name: 'Dorpsboerderij', cap: 5, cost: 1200, info: 'wortels, 5 percelen' },
    { name: 'Weiland', cap: 7, cost: 15000, info: 'maïs, koeien, 7 percelen' },
    { name: 'Landerijen', cap: 9, cost: 250000, info: 'pompoenen, schapen, 9 percelen' },
    { name: 'Landgoed', cap: 11, cost: 4000000, info: 'aardbeien, 11 percelen' },
    { name: 'Koninklijk landgoed', cap: 12, cost: 80000000, info: 'zonnebloemen, 12 percelen' }
  ];
  IF.UPS = [
    { name: 'Snellere groei', e: '⏱️', base: 60, g: 1.9, max: 20, per: 0.15, what: 'groeisnelheid' },
    { name: 'Rijkere oogst', e: '🧺', base: 100, g: 2.1, max: 20, per: 0.2, what: 'opbrengst (gewassen en dieren)' },
    { name: 'Betere prijzen', e: '🏷️', base: 150, g: 2.3, max: 20, per: 0.12, what: 'verkoopprijs' }
  ];
  IF.MAX_HANDS = 10;
  IF.ITEMS = IF.CROPS.map(function (c) { return { name: c.name, e: c.e, val: c.val }; })
    .concat(IF.ANIMALS.map(function (a) { return { name: a.good, e: a.ge, val: a.val }; }));   // voorraad: 0-5 gewassen, 6-8 dierlijke producten

  function num(x, min, max, d) { x = Number(x); if (typeof x !== 'number' || !isFinite(x)) return d; return x < min ? min : x > max ? max : x; }
  function ci(x, min, max, d) { return Math.floor(num(x, min, max, d)); }

  /* ---------- opslag ---------- */
  IF.newState = function (now) {
    return { v: 1, level: 1, coins: 0, earned: 0, sel: 0, plots: [{ c: 0, p: 0 }], inv: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      an: [0, 0, 0], up: [0, 0, 0], hands: 0, hT: 0, mute: false, music: true, last: now || Date.now() };
  };
  IF.maxAnimals = function (s) { return 4 + 2 * (s.level - 1); };
  IF.cap = function (s) { return IF.LEVELS[s.level - 1].cap; };
  IF.sanitize = function (raw, now) {
    now = now || Date.now();
    var d = IF.newState(now);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
    d.level = ci(raw.level, 1, IF.LEVELS.length, 1);
    d.coins = num(raw.coins, 0, 1e300, 0); d.earned = num(raw.earned, 0, 1e300, 0);
    d.sel = ci(raw.sel, 0, d.level - 1, 0);
    var pl = Array.isArray(raw.plots) ? raw.plots.slice(0, IF.cap(d)) : [];
    d.plots = pl.map(function (p) { return { c: ci(p && p.c, 0, d.level - 1, 0), p: num(p && p.p, 0, 1, 0) }; });
    if (!d.plots.length) d.plots = [{ c: d.sel, p: 0 }];
    var inv = Array.isArray(raw.inv) ? raw.inv : [];
    d.inv = d.inv.map(function (_, i) { return num(inv[i], 0, 1e300, 0); });
    var an = Array.isArray(raw.an) ? raw.an : [];
    d.an = d.an.map(function (_, i) { return d.level >= IF.ANIMALS[i].lvl ? ci(an[i], 0, IF.maxAnimals(d), 0) : 0; });
    var up = Array.isArray(raw.up) ? raw.up : [];
    d.up = d.up.map(function (_, i) { return ci(up[i], 0, IF.UPS[i].max, 0); });
    d.hands = ci(raw.hands, 0, IF.MAX_HANDS, 0); d.hT = num(raw.hT, 0, 100, 0);
    d.mute = raw.mute === true; d.music = raw.music !== false;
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
  IF.fmt = function (x) { return parts(x, 'floor').str; };          // munten, voorraad
  IF.fmtCost = function (x) { return parts(x, 'ceil').str; };       // prijzen
  IF.dispValue = function (x, mode) { return parts(x, mode).v; };   // de exacte waarde die op het scherm staat (voor tests)
  IF.fmt2 = function (x) { return (Math.round(x * 100) / 100).toString().replace('.', ','); };
  IF.fmtTime = function (sec) {
    sec = Math.max(0, Math.ceil(sec - 1e-9));
    if (sec < 60) return sec + 's';
    if (sec < 3600) return Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
    return Math.floor(sec / 3600) + 'u ' + Math.floor((sec % 3600) / 60) + 'm';
  };

  /* ---------- economie ---------- */
  IF.growMult = function (s) { return 1 + IF.UPS[0].per * s.up[0]; };
  IF.yieldMult = function (s) { return 1 + IF.UPS[1].per * s.up[1]; };
  IF.priceMult = function (s) { return 1 + IF.UPS[2].per * s.up[2]; };
  IF.growTime = function (s, c) { return IF.CROPS[c].grow / IF.growMult(s); };

  // Alle prijzen zijn gehele getallen; 'price' geeft Infinity als iets niet te koop is (max, vergrendeld, vol).
  IF.price = function (s, key) {
    var k = key.split(':'), i = +k[1];
    switch (k[0]) {
      case 'plot': return s.plots.length >= IF.cap(s) ? Infinity : Math.ceil(12 * Math.pow(2.2, s.plots.length - 1));
      case 'hand': return s.hands >= IF.MAX_HANDS ? Infinity : Math.ceil(120 * Math.pow(2.2, s.hands));
      case 'up': return s.up[i] >= IF.UPS[i].max ? Infinity : Math.ceil(IF.UPS[i].base * Math.pow(IF.UPS[i].g, s.up[i]));
      case 'an': var a = IF.ANIMALS[i]; return s.level < a.lvl || s.an[i] >= IF.maxAnimals(s) ? Infinity : Math.ceil(a.cost * Math.pow(a.g, s.an[i]));
      case 'lvl': return s.level >= IF.LEVELS.length ? Infinity : IF.LEVELS[s.level].cost;
    }
    return Infinity;
  };
  IF.can = function (s, key) { var p = IF.price(s, key); return isFinite(p) && s.coins >= p; };   // exacte vergelijking
  IF.buy = function (s, key) {
    if (!IF.can(s, key)) return false;
    var k = key.split(':'), i = +k[1];
    s.coins -= IF.price(s, key);
    if (s.coins < 0) s.coins = 0;
    switch (k[0]) {
      case 'plot': s.plots.push({ c: s.sel, p: 0 }); break;
      case 'hand': s.hands++; break;
      case 'up': s.up[i]++; break;
      case 'an': s.an[i]++; break;
      case 'lvl': s.level++; break;
    }
    return true;
  };
  IF.setSel = function (s, i) { if (i >= 0 && i < s.level) { s.sel = i; return true; } return false; };

  IF.harvest = function (s, i) {
    var pl = s.plots[i];
    if (!pl || pl.p < 1) return false;
    s.inv[pl.c] += IF.yieldMult(s);
    pl.c = s.sel < s.level ? s.sel : 0; pl.p = 0;
    return true;
  };
  IF.harvestAll = function (s) { var n = 0; for (var i = 0; i < s.plots.length; i++) if (IF.harvest(s, i)) n++; return n; };
  IF.sellValue = function (s) {
    var t = 0; for (var i = 0; i < 9; i++) t += s.inv[i] * IF.ITEMS[i].val;
    return t * IF.priceMult(s);
  };
  IF.sellAll = function (s) {
    var g = IF.sellValue(s);
    if (!(g > 0)) return 0;
    s.coins += g; s.earned += g;
    for (var i = 0; i < 9; i++) s.inv[i] = 0;
    return g;
  };
  // dt in seconden; geeft het aantal automatische oogsten terug
  IF.tick = function (s, dt) {
    if (!(dt > 0)) return 0;
    var i, ym = IF.yieldMult(s), n = 0;
    for (i = 0; i < s.plots.length; i++) { var pl = s.plots[i]; if (pl.p < 1) pl.p = Math.min(1, pl.p + dt / IF.growTime(s, pl.c)); }
    for (i = 0; i < 3; i++) if (s.an[i]) s.inv[6 + i] += dt * s.an[i] / IF.ANIMALS[i].time * ym;
    if (s.hands > 0) {
      s.hT += dt * s.hands;
      while (s.hT >= IF.HAND_SEC && n < 60) {
        var r = -1; for (i = 0; i < s.plots.length; i++) if (s.plots[i].p >= 1) { r = i; break; }
        if (r < 0) { s.hT = IF.HAND_SEC; break; }
        IF.harvest(s, r); s.hT -= IF.HAND_SEC; n++;
      }
    } else s.hT = 0;
    return n;
  };
  // Verdienste terwijl je weg was (max 2 uur): dieren produceren, boerenhulpen oogsten, de markt verkoopt alles. Zonder boerenhulp groeit alles alleen.
  IF.offline = function (s, secs) {
    secs = num(secs, 0, IF.OFFLINE_CAP, 0);
    if (secs <= 0) return 0;
    var i, ym = IF.yieldMult(s), budget = s.hands * secs / IF.HAND_SEC;
    for (i = 0; i < 3; i++) if (s.an[i]) s.inv[6 + i] += secs * s.an[i] / IF.ANIMALS[i].time * ym;
    s.plots.forEach(function (pl) {
      var raw = pl.p + secs / IF.growTime(s, pl.c);
      if (s.hands <= 0) { pl.p = Math.min(1, raw); return; }
      var full = Math.floor(raw), n = Math.min(full, Math.floor(budget));
      budget -= n; s.inv[pl.c] += n * ym;
      pl.p = n < full ? 1 : raw - full;
    });
    s.hT = 0;
    return s.hands > 0 || s.an[0] + s.an[1] + s.an[2] > 0 ? IF.sellAll(s) : 0;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = IF; else root.IF = IF;
})(typeof window !== 'undefined' ? window : globalThis);
