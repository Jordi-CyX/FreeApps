/* FastFood – speldata: restaurants, stations, doelen en getalnotatie. */
(function (G) {
  'use strict';
  var FF = G.FF = G.FF || {};

  // Elke restaurant: thema (kleuren), stations (emoji, naam, winst, kooktijd, ontgrendelprijs, upgradeprijs)
  var THEMES = [
    { id: 'snackbar', name: 'Snackbar', city: 'Amsterdam', icon: '🍔',
      floorA: '#f6e7c8', floorB: '#efd9ad', wall: '#e94f37', wall2: '#c73a24', kitchen: '#d9dde3', kitchen2: '#c9ced6', counter: '#8a5a3b', table: '#b8794f', accent: '#ffb703',
      stations: [
        { e: '🍔', n: 'Hamburger', p: 3, t: 2.4, u: 0, c: 4 },
        { e: '🍟', n: 'Friet', p: 14, t: 3.0, u: 150, c: 40 },
        { e: '🥤', n: 'Frisdrank', p: 55, t: 2.2, u: 2500, c: 500 },
        { e: '🌭', n: 'Hotdog', p: 260, t: 3.8, u: 40000, c: 6000 },
        { e: '🍦', n: 'IJsje', p: 1300, t: 3.2, u: 350000, c: 70000 }
      ] },
    { id: 'pizzeria', name: 'Pizzeria', city: 'Rome', icon: '🍕',
      floorA: '#fbeee6', floorB: '#e8d3c6', wall: '#2a9d5c', wall2: '#1d7a46', kitchen: '#e7dfd5', kitchen2: '#d6ccbf', counter: '#7a4b2c', table: '#c0392b', accent: '#2a9d5c',
      stations: [
        { e: '🍕', n: 'Pizza', p: 3, t: 2.6, u: 0, c: 4 },
        { e: '🍝', n: 'Pasta', p: 14, t: 3.0, u: 150, c: 40 },
        { e: '🥗', n: 'Salade', p: 55, t: 2.4, u: 2500, c: 500 },
        { e: '🥖', n: 'Knoflookbrood', p: 260, t: 3.6, u: 40000, c: 6000 },
        { e: '🍋', n: 'Limonade', p: 1300, t: 2.8, u: 350000, c: 70000 },
        { e: '🍰', n: 'Tiramisu', p: 7000, t: 4.0, u: 5e6, c: 8e5 }
      ] },
    { id: 'sushi', name: 'Sushibar', city: 'Tokio', icon: '🍣',
      floorA: '#f3efe6', floorB: '#e2dccd', wall: '#2b2d42', wall2: '#1b1c2b', kitchen: '#e9e4dc', kitchen2: '#d8d1c6', counter: '#a06a3a', table: '#5a3a26', accent: '#ef476f',
      stations: [
        { e: '🍣', n: 'Sushi', p: 3, t: 2.6, u: 0, c: 4 },
        { e: '🍙', n: 'Onigiri', p: 14, t: 3.0, u: 150, c: 40 },
        { e: '🍜', n: 'Ramen', p: 55, t: 2.6, u: 2500, c: 500 },
        { e: '🥟', n: 'Gyoza', p: 260, t: 3.4, u: 40000, c: 6000 },
        { e: '🍵', n: 'Groene thee', p: 1300, t: 2.4, u: 350000, c: 70000 },
        { e: '🍡', n: 'Mochi', p: 7000, t: 4.0, u: 5e6, c: 8e5 }
      ] },
    { id: 'taco', name: 'Tacotruck', city: 'Mexico-Stad', icon: '🌮',
      floorA: '#fff1d6', floorB: '#f7dca8', wall: '#f77f00', wall2: '#d35400', kitchen: '#f0e3cf', kitchen2: '#e1d0b5', counter: '#6d4c41', table: '#00a6a6', accent: '#f77f00',
      stations: [
        { e: '🌮', n: 'Taco', p: 3, t: 2.4, u: 0, c: 4 },
        { e: '🌯', n: 'Burrito', p: 14, t: 3.0, u: 150, c: 40 },
        { e: '🧀', n: 'Nachos', p: 55, t: 2.4, u: 2500, c: 500 },
        { e: '🥑', n: 'Guacamole', p: 260, t: 3.4, u: 40000, c: 6000 },
        { e: '🌶️', n: 'Chili', p: 1300, t: 3.0, u: 350000, c: 70000 },
        { e: '🍹', n: 'Fruitdrank', p: 7000, t: 3.6, u: 5e6, c: 8e5 }
      ] },
    { id: 'diner', name: 'Diner', city: 'New York', icon: '🥞',
      floorA: '#ffffff', floorB: '#e9e9ef', wall: '#3a86ff', wall2: '#2667d1', kitchen: '#e3e6ec', kitchen2: '#d0d4dd', counter: '#c1121f', table: '#e63946', accent: '#3a86ff',
      stations: [
        { e: '🥞', n: 'Pannenkoeken', p: 3, t: 2.6, u: 0, c: 4 },
        { e: '🍳', n: 'Ei met spek', p: 14, t: 3.0, u: 150, c: 40 },
        { e: '🥪', n: 'Clubsandwich', p: 55, t: 2.6, u: 2500, c: 500 },
        { e: '🍗', n: 'Kippenpoot', p: 260, t: 3.6, u: 40000, c: 6000 },
        { e: '☕', n: 'Koffie', p: 1300, t: 2.4, u: 350000, c: 70000 },
        { e: '🥧', n: 'Appeltaart', p: 7000, t: 4.0, u: 5e6, c: 8e5 }
      ] },
    { id: 'bakery', name: 'Bakkerij', city: 'Parijs', icon: '🥐',
      floorA: '#fdf0f5', floorB: '#f3dbe5', wall: '#9b5de5', wall2: '#7b3fc4', kitchen: '#efe6ef', kitchen2: '#ded1de', counter: '#b07d62', table: '#f15bb5', accent: '#9b5de5',
      stations: [
        { e: '🥐', n: 'Croissant', p: 3, t: 2.4, u: 0, c: 4 },
        { e: '🥖', n: 'Stokbrood', p: 14, t: 3.0, u: 150, c: 40 },
        { e: '🧁', n: 'Cupcake', p: 55, t: 2.6, u: 2500, c: 500 },
        { e: '🍩', n: 'Donut', p: 260, t: 3.4, u: 40000, c: 6000 },
        { e: '🍫', n: 'Chocolade', p: 1300, t: 3.0, u: 350000, c: 70000 },
        { e: '🎂', n: 'Taart', p: 7000, t: 4.2, u: 5e6, c: 8e5 }
      ] }
  ];
  FF.THEMES = THEMES;
  FF.MAX_LEVEL = 100;
  FF.MILESTONES = [10, 25, 50, 75, 100];
  FF.COST_GROWTH = 1.11;
  FF.SCALE_PER_REST = 30;      // winst groeit per restaurant
  FF.COST_SCALE_PER_REST = 45; // prijzen groeien iets harder (sterren maken het weer goed)
  FF.STAR_BONUS = 0.10;        // +10% winst per ster
  FF.OFFLINE_CAP = 3 * 3600;   // max 3 uur offline-verdiensten
  FF.MAX_CHEFS = 6; FF.MAX_WAITERS = 5; FF.MAX_TABLES = 8; FF.START_TABLES = 3; FF.MAX_SPEED = 10;
  // prijzen (x schaal van het restaurant)
  FF.CHEF_COST = [0, 60, 1800, 35000, 700000, 1.4e7];
  FF.WAITER_COST = [0, 900, 25000, 500000, 1e7];
  FF.TABLE_COST = [0, 0, 0, 40, 1200, 25000, 450000, 8e6];
  FF.SPEED_BASE = 150; FF.SPEED_GROWTH = 4.2;
  // boosts (gratis!)
  FF.BOOST = {
    profit: { name: '2× winst', mult: 2, dur: 300, cd: 300 },
    turbo: { name: 'Turbo', mult: 1.5, dur: 120, cd: 300 }
  };

  // Restaurant n (0-based). Na de 6e begint een nieuwe "wereldtour" met grotere getallen.
  FF.restDef = function (n) {
    var th = THEMES[n % THEMES.length], tour = Math.floor(n / THEMES.length);
    var scale = Math.pow(FF.SCALE_PER_REST, n), cs = Math.pow(FF.COST_SCALE_PER_REST, n);
    return { n: n, theme: th, tour: tour, scale: cs, name: th.name + (tour ? ' ' + (tour + 1) : ''), city: th.city, icon: th.icon,
      stations: th.stations.map(function (s) { return { e: s.e, n: s.n, p: s.p * scale, t: s.t, u: s.u * cs, c: s.c * cs }; }) };
  };
  // Sterren voor het voltooien van restaurant n
  FF.starsFor = function (n) { return 5 + 5 * n; };

  // Doelen per restaurant. type: lv (station s level >= v), unlock (station s), chefs, waiters, tables, speed
  FF.goalsFor = function (n) {
    var ns = FF.restDef(n).stations.length, g = [];
    function lv(s, v) { g.push({ type: 'lv', s: s, v: v }); }
    lv(0, 10); g.push({ type: 'unlock', s: 1 }); g.push({ type: 'chefs', v: 2 }); lv(1, 10);
    g.push({ type: 'tables', v: 4 }); g.push({ type: 'unlock', s: 2 }); lv(0, 25); g.push({ type: 'waiters', v: 2 });
    lv(2, 10); g.push({ type: 'chefs', v: 3 }); g.push({ type: 'unlock', s: 3 }); lv(1, 25); g.push({ type: 'speed', v: 3 });
    lv(3, 10); g.push({ type: 'tables', v: 6 }); g.push({ type: 'unlock', s: 4 }); lv(2, 25); lv(4, 10);
    if (ns > 5) { g.push({ type: 'chefs', v: 4 }); g.push({ type: 'unlock', s: 5 }); lv(5, 10); }
    if (n >= 1) { lv(0, 50); lv(3, 25); }
    if (n >= 3) { g.push({ type: 'waiters', v: 3 }); lv(4, 25); }
    return g;
  };

  // Grote getallen: 1.2K, 3.4M, 5.6B, 7.8T, daarna aa, ab, ...
  var SUF = ['', 'K', 'M', 'B', 'T'];
  // mode: 'floor' (standaard, voor munten: nooit meer tonen dan je hebt) of 'ceil' (voor prijzen: nooit minder tonen dan het kost),
  // zodat 'genoeg munten op het scherm' ook echt 'genoeg munten' betekent.
  function fmtNum(x, rnd) {
    var v = x, e = 0;
    if (x >= 1000) { e = Math.floor(Math.log10(x) / 3); v = x / Math.pow(1000, e); }
    var d = x < 1000 ? (x < 10 ? 1 : 0) : v >= 100 ? 0 : v >= 10 ? 1 : 2, f = Math.pow(10, d);
    var r = rnd(v * f + (rnd === Math.ceil ? -1e-9 : 1e-9)) / f;
    if (r >= 1000) { r /= 1000; e++; d = 2; }          // 999,9K omhoog afgerond wordt 1M (en 999,9 wordt 1K)
    var str = d ? r.toFixed(d).replace(/0+$/, '').replace(/\.$/, '') : String(Math.round(r));
    var s;
    if (e < SUF.length) s = SUF[e];
    else { var k = e - SUF.length; s = String.fromCharCode(97 + Math.floor(k / 26) % 26) + String.fromCharCode(97 + k % 26); }
    return str.replace('.', ',') + s;
  }
  FF.fmt = function (x, mode) {
    if (!isFinite(x)) return '∞';
    if (x < 0) return '-' + FF.fmt(-x, mode);
    return fmtNum(x, mode === 'ceil' ? Math.ceil : Math.floor);
  };
  FF.fmtCost = function (x) { return FF.fmt(x, 'ceil'); };
  FF.fmtTime = function (sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    if (h) return h + ' u' + (m ? ' ' + m + ' min' : '');
    if (m) return m + ':' + (s < 10 ? '0' : '') + s;
    return s + ' s';
  };
})(typeof window !== 'undefined' ? window : globalThis);
