/* Army Grow – level generator (seeded, deterministic). Works in browser and Node. */
(function (root) {
  'use strict';
  var TOTAL = 12, START = 10;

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

  function gen(n) {
    n = Math.max(1, Math.floor(n));
    var d = Math.min(1, (n - 1) / (TOTAL - 1));
    var r = rng(n * 7919 + 104729);
    var rowsN = 6 + Math.round(d * 8);
    var N = START, rows = [], coins = [];

    function good(N, avoid) {
      var wantX = r() < (N < 150 ? 0.2 : 0.03);
      if (avoid && avoid.op === "x" && N < 150) wantX = false;
      if (avoid && avoid.op === '+') wantX = N < 150;
      if (wantX) return { t: 'gate', op: 'x', v: (d > 0.5 && r() < 0.25) ? 3 : 2 };
      return { t: 'gate', op: '+', v: nice(N * (0.12 + 0.28 * r()) + 4) };
    }
    function bad(N) {
      if (d > 0.15 && r() < 0.3) return { t: 'gate', op: '/', v: 2 };
      return { t: 'gate', op: '-', v: nice(N * (0.1 + 0.25 * r()) + 2) };
    }

    for (var i = 0; i < rowsN; i++) {
      var z = 14 + i * 11, L, R;
      var enemyRoll = i > 0 && r() < 0.1 + 0.38 * d;
      if (!enemyRoll) {
        var isBad = i > 0 && r() < 0.22 + 0.33 * d;
        var g1 = good(N), g2 = isBad ? bad(N) : good(N, g1);
        if (r() < 0.5) { L = g1; R = g2; } else { L = g2; R = g1; }
      } else {
        var e = { t: 'enemy', n: Math.max(2, Math.round(N * (0.12 + 0.28 * d) * (0.75 + 0.5 * r()))) };
        var k = r(), other;
        if (k < 0.45 - 0.25 * d) other = { t: 'empty' };
        else if (k < 0.8) other = good(N);
        else other = { t: 'enemy', n: Math.max(2, Math.round(e.n * (0.6 + 0.9 * r()))) };
        if (r() < 0.5) { L = e; R = other; } else { L = other; R = e; }
      }
      rows.push({ z: z, cells: [L, R] });
      var best = Math.max(cellResult(N, L), cellResult(N, R));
      if (best <= 0) { rows.pop(); break; }
      N = best;
      // coin line between rows, in a random lane
      var cx = (r() * 1.3 - 0.65), cnt = 5;
      for (var c = 0; c < cnt; c++) coins.push({ z: z + 4 + c * 0.8, x: cx });
    }
    var factor = 0.35 + 0.45 * d + (r() - 0.5) * 0.06;
    var zEnd = rows[rows.length - 1].z + 14;
    return {
      n: n,
      rows: rows,
      coins: coins,
      start: START,
      best: N,                                  // best possible crowd at the boss
      bossHP: Math.max(5, Math.round(N * factor)),
      bossType: n % 3 === 0 ? 'tower' : 'brute',
      theme: (n - 1) % 5,
      zEnd: zEnd,
      speed: 5.2 + 0.2 * n
    };
  }

  var api = { TOTAL: TOTAL, START: START, gen: gen, applyGate: applyGate, cellResult: cellResult, rng: rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArmyLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
