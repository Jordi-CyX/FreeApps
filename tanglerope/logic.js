/* Tangled – pure spellogica (geen DOM), ook testbaar in Node.
   Bord: een raster van gaten (cols x rows). Pinnetjes staan op gaten; elk touw verbindt twee pinnetjes en loopt recht.
   Toestand: pos[p] = gat-index van pinnetje p. Een zet verplaatst een pinnetje naar een leeg gat.
   Kruising: twee touwen zonder gedeeld pinnetje die elkaar echt snijden, of een pinnetje dat op een touw ligt waar het niet bij hoort.
   Gewonnen: geen kruisingen meer.
   Levels worden gemaakt vanuit een opgeloste stand (pinnetjes op een bolle veelhoek, touwen zonder kruisingen) en daarna door
   willekeurige zetten door elkaar gehaald. De omgekeerde zetten zijn dus altijd een oplossing (geverifieerd). */
(function (root) {
  'use strict';
  var NAME = 'Tangled';          /* weergavenaam: hier aanpassen om de game te hernoemen */
  var NLEVELS = 36;

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(arr, rnd) { for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = arr[i]; arr[i] = arr[j]; arr[j] = x; } return arr; }

  function xy(lv, h) { return [h % lv.cols, Math.floor(h / lv.cols)]; }
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  /* ligt c op het lijnstuk a-b (c ongelijk a en b)? */
  function onSeg(a, b, c) { if (cross(a, b, c) !== 0) return false; return Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]) && !(c[0] === a[0] && c[1] === a[1]) && !(c[0] === b[0] && c[1] === b[1]); }
  function segCross(a, b, c, d) {
    var d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
    return onSeg(c, d, a) || onSeg(c, d, b) || onSeg(a, b, c) || onSeg(a, b, d);
  }
  /* lijst kruisingen: [touw i, touw j, -1] of [touw i, -1, pinnetje p] */
  function crossings(lv, pos) {
    var out = [], R = lv.ropes, n = R.length, P = pos.length, i, j, p;
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      var a = R[i][0], b = R[i][1], c = R[j][0], d = R[j][1];
      if (a === c || a === d || b === c || b === d) continue;
      if (segCross(xy(lv, pos[a]), xy(lv, pos[b]), xy(lv, pos[c]), xy(lv, pos[d]))) out.push([i, j, -1]);
    }
    for (p = 0; p < P; p++) for (i = 0; i < n; i++) {
      if (R[i][0] === p || R[i][1] === p) continue;
      if (onSeg(xy(lv, pos[R[i][0]]), xy(lv, pos[R[i][1]]), xy(lv, pos[p]))) out.push([i, -1, p]);
    }
    return out;
  }
  function countCross(lv, pos) { return crossings(lv, pos).length; }
  function isSolved(lv, pos) { return countCross(lv, pos) === 0; }
  function occupied(lv, pos) { var o = new Array(lv.cols * lv.rows).fill(-1); for (var p = 0; p < pos.length; p++) o[pos[p]] = p; return o; }
  function pegAt(lv, pos, h) { for (var p = 0; p < pos.length; p++) if (pos[p] === h) return p; return -1; }
  function canMove(lv, pos, p, h) { return p >= 0 && p < pos.length && h >= 0 && h < lv.cols * lv.rows && pos[p] !== h && pegAt(lv, pos, h) < 0; }
  function move(lv, pos, p, h) { if (!canMove(lv, pos, p, h)) return null; var np = pos.slice(); np[p] = h; return np; }

  /* ---------- levels ---------- */
  function spec(n) {
    var cols = n <= 8 ? 4 : n <= 22 ? 5 : 6, rows = cols + (n > 14 ? 1 : 0);
    var pegs = Math.min(4 + Math.floor((n - 1) / 4), 12);
    var extra = n <= 4 ? 0 : Math.min(Math.floor((n - 1) / 7), pegs - 3);
    var scramble = 2 + Math.floor(n / 4) + Math.floor(n / 9);
    return { cols: cols, rows: rows, pegs: pegs, extra: extra, scramble: scramble };
  }
  /* gaten op de rand van het raster, met de klok mee */
  function border(cols, rows) {
    var b = [], x, y;
    for (x = 0; x < cols; x++) b.push(x);
    for (y = 1; y < rows; y++) b.push(y * cols + cols - 1);
    for (x = cols - 2; x >= 0; x--) b.push((rows - 1) * cols + x);
    for (y = rows - 2; y >= 1; y--) b.push(y * cols);
    return b;
  }
  function build(n) {
    var sp = spec(n), cols = sp.cols, rows = sp.rows, total = cols * rows;
    for (var attempt = 0; attempt < 500; attempt++) {
      var rnd = rng(n * 7919 + attempt * 104729 + 31), B = border(cols, rows), k = sp.pegs, start = Math.floor(rnd() * B.length);
      var sol = [];
      for (var i = 0; i < k; i++) sol.push(B[(start + Math.round(i * B.length / k)) % B.length]);
      if (new Set(sol).size !== k) continue;
      var ropes = []; for (i = 0; i < k; i++) ropes.push([i, (i + 1) % k]);
      var cand = []; for (i = 2; i <= k - 2; i++) cand.push([0, i]); shuffle(cand, rnd);
      for (i = 0; i < sp.extra && i < cand.length; i++) ropes.push(cand[i]);
      var lv = { n: n, cols: cols, rows: rows, ropes: ropes, start: null, par: 0, solution: [] };
      if (countCross(lv, sol) !== 0) continue;
      /* door elkaar halen: zetten van een pinnetje naar een leeg gat, liefst met meer kruisingen */
      var pos = sol.slice(), hist = [], want = Math.min(2 + Math.floor(n / 5), ropes.length + 1);
      for (var s = 0; s < sp.scramble; s++) {
        var occ = occupied(lv, pos), empty = []; for (var h = 0; h < total; h++) if (occ[h] < 0) empty.push(h);
        var best = null, bc = countCross(lv, pos);
        for (var t = 0; t < 14; t++) {
          var p = Math.floor(rnd() * k), hh = empty[Math.floor(rnd() * empty.length)], np = move(lv, pos, p, hh);
          if (!np) continue; var c = countCross(lv, np);
          if (!best || c > bc || (c === bc && rnd() < 0.3)) { if (c >= bc || !best) { best = [p, pos[p], hh]; bc = Math.max(bc, c); } }
        }
        if (!best) break;
        hist.push(best); pos = move(lv, pos, best[0], best[2]);
      }
      /* nutteloze zetten aan het eind die niets veranderen weglaten */
      var c0 = countCross(lv, pos);
      if (c0 < want) continue;
      lv.start = pos; lv.par = hist.length;
      lv.solution = hist.map(function (m) { return [m[0], m[1]]; }).reverse();
      lv.cross = c0;
      return lv;
    }
    return null;
  }
  function allLevels() { var a = []; for (var n = 1; n <= NLEVELS; n++) a.push(build(n)); return a; }
  /* oplossing naspelen; geeft true als de eindstand geen kruisingen heeft */
  function verify(lv) {
    var pos = lv.start.slice();
    for (var i = 0; i < lv.solution.length; i++) { pos = move(lv, pos, lv.solution[i][0], lv.solution[i][1]); if (!pos) return false; }
    return isSolved(lv, pos);
  }
  function starsFor(moves, par) { return moves <= par + 1 ? 3 : moves <= Math.ceil(par * 1.8) + 2 ? 2 : 1; }

  var API = { NAME: NAME, NLEVELS: NLEVELS, rng: rng, spec: spec, border: border, crossings: crossings, countCross: countCross, isSolved: isSolved,
    occupied: occupied, pegAt: pegAt, canMove: canMove, move: move, build: build, allLevels: allLevels, verify: verify, starsFor: starsFor, segCross: segCross };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TRLogic = API;
})(typeof window !== 'undefined' ? window : globalThis);

