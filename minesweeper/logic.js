/* Mine Grid – pure spellogica (geen DOM), ook testbaar in Node.
   Bord: w kolommen x h rijen. Mijnen worden pas bij de eerste tik gelegd: het getikte vakje en zijn buren blijven vrij,
   zodat de eerste tik altijd veilig is en een gebied opent. Optioneel "zonder gokken": het bord wordt met een logische
   oplosser (enkele vakjes + deelverzamelingen) gecontroleerd en alleen gebruikt als het zonder raden uit te spelen is. */
(function (root) {
  'use strict';
  var DIFFS = {
    easy:   { id: 'easy',   name: 'Makkelijk', w: 9,  h: 9,  mines: 10, noGuess: true },
    normal: { id: 'normal', name: 'Normaal',   w: 12, h: 16, mines: 30, noGuess: true },
    hard:   { id: 'hard',   name: 'Moeilijk',  w: 16, h: 20, mines: 60, noGuess: false }
  };
  var ORDER = ['easy', 'normal', 'hard'];

  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function neighbors(w, h, i) {
    var x = i % w, y = (i - x) / w, out = [];
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; var nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
    }
    return out;
  }
  function nbTable(w, h) { var t = new Array(w * h); for (var i = 0; i < w * h; i++) t[i] = neighbors(w, h, i); return t; }

  function newGame(diff, noGuess) {
    var d = DIFFS[diff] || DIFFS.easy, n = d.w * d.h;
    return { diff: d.id, w: d.w, h: d.h, mines: d.mines, noGuess: noGuess === undefined ? d.noGuess : !!noGuess,
      mine: new Array(n).fill(0), num: new Array(n).fill(0), open: new Array(n).fill(0), flag: new Array(n).fill(0),
      started: false, over: false, won: false, boom: -1, opened: 0, nb: nbTable(d.w, d.h) };
  }

  function computeNums(g) { for (var i = 0; i < g.mine.length; i++) { var c = 0, nb = g.nb[i]; for (var k = 0; k < nb.length; k++) c += g.mine[nb[k]]; g.num[i] = c; } }

  /* mijnen leggen, buiten het 3x3-gebied rond first */
  function placeMines(g, first, rand) {
    rand = rand || Math.random;
    var n = g.w * g.h, safe = {}, i;
    safe[first] = 1; g.nb[first].forEach(function (j) { safe[j] = 1; });
    var pool = []; for (i = 0; i < n; i++) if (!safe[i]) pool.push(i);
    var mines = Math.min(g.mines, pool.length);
    for (i = pool.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    g.mine.fill(0); for (i = 0; i < mines; i++) g.mine[pool[i]] = 1;
    g.mines = mines; computeNums(g);
  }

  /* gebied openen vanaf i (alleen als i zelf geen mijn/vlag is) */
  function flood(g, i, out) {
    var stack = [i];
    while (stack.length) {
      var c = stack.pop();
      if (g.open[c] || g.flag[c]) continue;
      g.open[c] = 1; g.opened++; out.push(c);
      if (g.num[c] === 0 && !g.mine[c]) { var nb = g.nb[c]; for (var k = 0; k < nb.length; k++) if (!g.open[nb[k]] && !g.flag[nb[k]]) stack.push(nb[k]); }
    }
  }
  function checkWin(g) {
    if (g.opened === g.w * g.h - g.mines) { g.won = true; g.over = true; for (var i = 0; i < g.mine.length; i++) if (g.mine[i]) g.flag[i] = 1; return true; }
    return false;
  }

  /* vakje openen. resultaat: { type:'none'|'open'|'boom'|'win', cells:[...] } */
  function reveal(g, i, rand, seed) {
    if (g.over || i < 0 || i >= g.mine.length || g.open[i] || g.flag[i]) return { type: 'none', cells: [] };
    if (!g.started) { startBoard(g, i, rand, seed); }
    var out = [];
    if (g.mine[i]) { g.open[i] = 1; g.boom = i; g.over = true; return { type: 'boom', cells: [i] }; }
    flood(g, i, out);
    return { type: checkWin(g) ? 'win' : 'open', cells: out };
  }

  function toggleFlag(g, i) {
    if (g.over || i < 0 || i >= g.mine.length || g.open[i]) return false;
    g.flag[i] = g.flag[i] ? 0 : 1; return true;
  }

  /* akkoord: tik op geopend getal met evenveel vlaggen eromheen -> andere buren openen */
  function chord(g, i) {
    if (g.over || !g.open[i] || g.num[i] === 0) return { type: 'none', cells: [] };
    var nb = g.nb[i], f = 0, k;
    for (k = 0; k < nb.length; k++) f += g.flag[nb[k]];
    if (f !== g.num[i]) return { type: 'none', cells: [] };
    var out = [], boom = false;
    for (k = 0; k < nb.length; k++) {
      var j = nb[k]; if (g.open[j] || g.flag[j]) continue;
      if (g.mine[j]) { g.open[j] = 1; if (!boom) g.boom = j; boom = true; out.push(j); }
      else flood(g, j, out);
    }
    if (boom) { g.over = true; return { type: 'boom', cells: out }; }
    if (!out.length) return { type: 'none', cells: [] };
    return { type: checkWin(g) ? 'win' : 'open', cells: out };
  }

  function flagsPlaced(g) { var c = 0; for (var i = 0; i < g.flag.length; i++) c += g.flag[i]; return c; }

  /* ---------- logische oplosser (zonder gokken) ---------- */
  /* Speelt vanaf de eerste opening met alleen zekere zetten. Geeft true als alle veilige vakjes zo te openen zijn. */
  function solvableNoGuess(g, first) {
    var n = g.w * g.h, open = new Array(n).fill(0), flag = new Array(n).fill(0), opened = 0, i, k;
    function fl(i) { var st = [i]; while (st.length) { var c = st.pop(); if (open[c] || flag[c]) continue; open[c] = 1; opened++; if (g.num[c] === 0) for (var q = 0; q < g.nb[c].length; q++) st.push(g.nb[c][q]); } }
    fl(first);
    var total = n - g.mines, guard = 0;
    while (opened < total && guard++ < n * 4) {
      var progress = false, cons = [];
      for (i = 0; i < n; i++) {
        if (!open[i] || !g.num[i]) continue;
        var unk = [], f = 0, nb = g.nb[i];
        for (k = 0; k < nb.length; k++) { var j = nb[k]; if (flag[j]) f++; else if (!open[j]) unk.push(j); }
        if (!unk.length) continue;
        var rem = g.num[i] - f;
        if (rem === 0) { for (k = 0; k < unk.length; k++) if (!open[unk[k]]) { fl(unk[k]); progress = true; } }
        else if (rem === unk.length) { for (k = 0; k < unk.length; k++) if (!flag[unk[k]]) { flag[unk[k]] = 1; progress = true; } }
        else cons.push({ s: unk, r: rem });
      }
      if (progress) continue;
      /* deelverzamelingen: A subset B -> B-A heeft rB-rA mijnen */
      outer: for (var a = 0; a < cons.length; a++) for (var b = 0; b < cons.length; b++) {
        if (a === b) continue; var A = cons[a], B = cons[b]; if (A.s.length >= B.s.length) continue;
        var sub = A.s.every(function (x) { return B.s.indexOf(x) >= 0; }); if (!sub) continue;
        var D = B.s.filter(function (x) { return A.s.indexOf(x) < 0; }), dr = B.r - A.r;
        if (dr === 0) { D.forEach(function (x) { if (!open[x]) { fl(x); progress = true; } }); }
        else if (dr === D.length) { D.forEach(function (x) { if (!flag[x]) { flag[x] = 1; progress = true; } }); }
        if (progress) break outer;
      }
      if (!progress) {
        /* globale telling: alle overige mijnen gevonden -> rest veilig; of evenveel onbekend als mijnen over -> alles mijn */
        var fl2 = 0, unkAll = [];
        for (i = 0; i < n; i++) { if (flag[i]) fl2++; else if (!open[i]) unkAll.push(i); }
        var left = g.mines - fl2;
        if (unkAll.length && left === 0) { unkAll.forEach(function (x) { fl(x); }); progress = true; }
        else if (unkAll.length && left === unkAll.length) { unkAll.forEach(function (x) { flag[x] = 1; }); }
      }
      if (!progress) return false;
    }
    return opened >= total;
  }

  /* eerste tik: bord maken (eventueel meerdere pogingen voor "zonder gokken") */
  function startBoard(g, first, rand, seed) {
    g.started = true;
    var tries = g.noGuess ? 60 : 1, best = null, s = seed === undefined ? Math.floor(Math.random() * 1e9) : seed;
    for (var t = 0; t < tries; t++) {
      placeMines(g, first, rand && t === 0 && seed === undefined ? rand : rng(s + t * 7919));
      if (!g.noGuess) return;
      if (solvableNoGuess(g, first)) { g.noGuessOk = true; return; }
      if (!best) best = g.mine.slice();
    }
    g.mine = best; computeNums(g); g.noGuessOk = false;
  }

  var API = { DIFFS: DIFFS, ORDER: ORDER, rng: rng, neighbors: neighbors, newGame: newGame, placeMines: placeMines,
    reveal: reveal, toggleFlag: toggleFlag, chord: chord, flagsPlaced: flagsPlaced, solvableNoGuess: solvableNoGuess, computeNums: computeNums };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MSLogic = API;
})(typeof self !== 'undefined' ? self : this);
