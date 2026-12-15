/* Army Grow – level generator (seeded, deterministic, 50 levels x 3 modes). Works in browser and Node. */
(function (root) {
  'use strict';
  var TOTAL = 50, START = 10;
  /* speed: multiplier on run speed. boss: multiplier on boss HP (margin versus the best possible crowd). */
  var MODES = {
    easy:   { key: 'easy',   name: 'Makkelijk', speed: 0.8, boss: 0.8 },
    normal: { key: 'normal', name: 'Normaal',   speed: 1.0, boss: 1.0 },
    hard:   { key: 'hard',   name: 'Moeilijk',  speed: 1.4, boss: 1.12 }
  };
  var BOSSES = ['brute', 'tower', 'cyclops', 'slime'];

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function nice(v) {
    v = Math.max(1, Math.round(v));
    if (v >= 100) return Math.round(v / 10) * 10;
    if (v >= 20) return Math.round(v / 5) * 5;
    return v;
  }
  function applyGate(n, g) {
    switch (g.op) {
      case '+': return n + g.v;
      case '-': return n - g.v;
      case 'x': return n * g.v;
      case '/': return Math.max(1, Math.floor(n / g.v));
    }
    return n;
  }
  /* Result of crossing one cell with n units. 0 = everybody dead. */
  function cellResult(n, c) {
    var r = n;
    if (!c || c.t === 'empty') r = n;
    else if (c.t === 'gate') r = applyGate(n, c);
    else if (c.t === 'enemy') r = n - c.n;
    return Math.max(0, Math.floor(r));
  }

  /* gen(level 1..50, mode). The row layout is the same for every mode (same seed); mode only changes speed and boss HP. */
  function gen(n, modeKey) {
    n = Math.max(1, Math.min(TOTAL, Math.floor(n)));
    var mode = MODES[modeKey] || MODES.normal;
    var d = (n - 1) / (TOTAL - 1);                 // 0..1 smooth difficulty curve
    var r = rng(n * 7919 + 104729);
    var rowsN = 6 + Math.round(d * 12);
    var N = START, rows = [], coins = [], lastBarrier = -9;

    function good(N, avoid) {
      var wantX = r() < (N < 150 ? 0.2 : 0.03);
      if (avoid && avoid.op === 'x' && N < 150) wantX = false;
      if (avoid && avoid.op === '+') wantX = N < 150;
      if (wantX) return { t: 'gate', op: 'x', v: (n >= 10 && r() < 0.15 + 0.2 * d) ? 3 : 2 };
      return { t: 'gate', op: '+', v: nice(N * (0.12 + 0.28 * r()) + 4) };
    }
    function bad(N) {
      var q = r();
      if (n >= 6 && q < 0.15 + 0.2 * d) return { t: 'gate', op: '/', v: (n >= 30 && r() < 0.3) ? 3 : 2 };
      return { t: 'gate', op: '-', v: nice(N * (0.1 + 0.25 * r()) + 2) };
    }
    function swing(minAmp, maxAmp) {
      return { amp: +(minAmp + (maxAmp - minAmp) * r()).toFixed(2), freq: +(0.22 + 0.2 * r()).toFixed(2), ph: +(r() * 6.28).toFixed(2) };
    }

    for (var i = 0; i < rowsN; i++) {
      var z = 14 + i * 11, L, R, row;
      // moving barrier (later levels): a striped wall sliding left-right; stay clear of it or lose 30%
      if (i > 0 && n >= 14 && i - lastBarrier > 1 && r() < 0.06 + 0.14 * d) {
        lastBarrier = i;
        row = { z: z, kind: 'barrier', cells: [{ t: 'empty' }, { t: 'empty' }], move: swing(0.15, 0.3) };
        rows.push(row);
        for (var cb = 0; cb < 5; cb++) coins.push({ z: z + 4 + cb * 0.8, x: (r() < 0.5 ? -1 : 1) * (0.55 + 0.15 * r()) });
        continue;
      }
      var enemyRoll = i > 0 && n >= 2 && r() < 0.08 + 0.4 * d;
      var mv = null;
      if (!enemyRoll) {
        var isBad = i > 0 && r() < 0.2 + 0.35 * d;
        var g1 = good(N), g2;
        if (isBad && n >= 20 && r() < 0.15 + 0.15 * d) { g1 = bad(N); g2 = bad(N); }   // lesser evil
        else g2 = isBad ? bad(N) : good(N, g1);
        if (r() < 0.5) { L = g1; R = g2; } else { L = g2; R = g1; }
        if (n >= 8 && r() < 0.1 + 0.3 * d) mv = swing(0.2, 0.45);                       // moving divider between the gates
      } else {
        var e = { t: 'enemy', n: Math.max(2, Math.round(N * (0.12 + 0.28 * d) * (0.75 + 0.5 * r()))) };
        var k = r(), other;
        if (k < 0.45 - 0.25 * d) other = { t: 'empty' };
        else if (k < 0.8) other = good(N);
        else other = { t: 'enemy', n: Math.max(2, Math.round(e.n * (0.6 + 0.9 * r()))) };
        if (r() < 0.5) { L = e; R = other; } else { L = other; R = e; }
      }
      row = { z: z, cells: [L, R] };
      if (mv) row.move = mv;
      var best = Math.max(cellResult(N, L), cellResult(N, R));
      if (best <= 0) break;
      rows.push(row);
      N = best;
      var cx = (r() * 1.3 - 0.65);
      for (var c = 0; c < 5; c++) coins.push({ z: z + 4 + c * 0.8, x: cx });
    }
    var factor = 0.30 + 0.50 * d + (r() - 0.5) * 0.06;
    var zEnd = rows[rows.length - 1].z + 14;
    var hp = Math.max(5, Math.round(N * Math.min(0.92, factor * mode.boss)));
    var sp = 5.0 + 3.5 * Math.pow(d, 0.85);
    return {
      n: n, mode: mode.key,
      rows: rows, coins: coins, start: START,
      best: N,                                   // best possible crowd at the boss
      bossHP: hp,
      bossType: BOSSES[n % 4],
      theme: (n - 1) % 7,
      zEnd: zEnd,
      speed: +(sp * mode.speed).toFixed(2)
    };
  }

  var api = { TOTAL: TOTAL, START: START, MODES: MODES, gen: gen, applyGate: applyGate, cellResult: cellResult, rng: rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArmyLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
