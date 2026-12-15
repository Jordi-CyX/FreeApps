/* Water Sort – pure spellogica (geen DOM), ook testbaar in Node.
   Een toestand is een lijst buisjes; elk buisje is een lijst kleur-nummers van onder naar boven (max CAP = 4 lagen).
   Gieten: de bovenste kleur (met alle gelijke lagen eronder) gaat naar een leeg buisje of naar een buisje met dezelfde
   bovenste kleur en ruimte. Opgelost: elk buisje is leeg of helemaal vol met één kleur.
   Bevat ook de oplosser (best-first) en de levelgenerator (deterministisch, geverifieerd door de oplosser). */
(function (root) {
  'use strict';
  var CAP = 4, NLEVELS = 60, MAXCOL = 12, UNDOS = 5;

  function copy(st) { var o = new Array(st.length); for (var i = 0; i < st.length; i++) o[i] = st[i].slice(); return o; }
  function topRun(t) { if (!t.length) return 0; var c = t[t.length - 1], n = 0; for (var i = t.length - 1; i >= 0 && t[i] === c; i--) n++; return n; }
  function isUniform(t) { for (var i = 1; i < t.length; i++) if (t[i] !== t[0]) return false; return true; }
  function isDone(t) { return t.length === CAP && isUniform(t); }
  function canPour(st, a, b) {
    if (a === b || a < 0 || b < 0 || a >= st.length || b >= st.length) return false;
    var A = st[a], B = st[b];
    if (!A.length || B.length >= CAP) return false;
    return !B.length || B[B.length - 1] === A[A.length - 1];
  }
  /* aantal lagen dat echt verplaatst wordt */
  function pourCount(st, a, b) { return canPour(st, a, b) ? Math.min(topRun(st[a]), CAP - st[b].length) : 0; }
  function pour(st, a, b) {
    var n = pourCount(st, a, b); if (!n) return null;
    var ns = copy(st), c = ns[a][ns[a].length - 1];
    for (var i = 0; i < n; i++) { ns[a].pop(); ns[b].push(c); }
    return { state: ns, n: n, color: c };
  }
  function isSolved(st) { for (var i = 0; i < st.length; i++) if (st[i].length && !isDone(st[i])) return false; return true; }
  function legalMoves(st) {
    var m = [];
    for (var a = 0; a < st.length; a++) for (var b = 0; b < st.length; b++) if (canPour(st, a, b)) m.push([a, b]);
    return m;
  }
  function hasMoves(st) { return legalMoves(st).length > 0; }

  /* ---------- oplosser ---------- */
  function key(st) { var k = new Array(st.length); for (var i = 0; i < st.length; i++) k[i] = String.fromCharCode.apply(null, st[i].map(function (c) { return 65 + c; })); k.sort(); return k.join('|'); }
  function heur(st) {
    var h = 0;
    for (var i = 0; i < st.length; i++) {
      var t = st[i]; if (!t.length) continue;
      var j = 1; while (j < t.length && t[j] === t[0]) j++;
      h += t.length - j;                         /* lagen boven de onderste kleurstreep */
      if (t.length < CAP && j === t.length) h += 0.5;  /* niet-volle zuivere buisjes moeten nog aangevuld */
    }
    return h;
  }
  function Heap() { this.a = []; }
  Heap.prototype.push = function (n) { var a = this.a, i = a.length; a.push(n); while (i > 0) { var p = (i - 1) >> 1; if (a[p].f <= n.f) break; a[i] = a[p]; i = p; } a[i] = n; };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop(); if (a.length) { var i = 0, n = a.length; for (;;) { var l = 2 * i + 1, r = l + 1, m = i, mf = last.f; if (l < n && a[l].f < mf) { m = l; mf = a[l].f; } if (r < n && a[r].f < mf) m = r; if (m === i) break; a[i] = a[m]; i = m; } a[i] = last; }
    return top;
  };
  /* geeft lijst zetten [[van,naar],...] of null (budget op / onoplosbaar) */
  function solve(start, maxNodes) {
    maxNodes = maxNodes || 200000;
    if (isSolved(start)) return [];
    var seen = {}, heap = new Heap(), nodes = 0;
    seen[key(start)] = 1; heap.push({ st: start, g: 0, f: heur(start), mv: null, parent: null });
    while (heap.a.length && nodes < maxNodes) {
      var cur = heap.pop(); nodes++;
      var st = cur.st;
      for (var a = 0; a < st.length; a++) {
        var A = st[a]; if (!A.length) continue;
        var uni = isUniform(A);
        if (uni && A.length === CAP) continue;           /* klaar buisje: nooit nuttig om te gieten */
        for (var b = 0; b < st.length; b++) {
          if (!canPour(st, a, b)) continue;
          if (uni && !st[b].length) continue;            /* zuiver buisje naar leeg: zinloos */
          var r = pour(st, a, b), k = key(r.state);
          if (seen[k]) continue; seen[k] = 1;
          var nn = { st: r.state, g: cur.g + 1, f: 0, mv: [a, b], parent: cur };
          if (isSolved(r.state)) { var out = []; for (var c = nn; c.parent; c = c.parent) out.push(c.mv); return out.reverse(); }
          nn.f = heur(r.state) * 2 + nn.g * 0.35; heap.push(nn);
        }
      }
    }
    return null;
  }
  function replay(st, moves) { var s = st; for (var i = 0; i < moves.length; i++) { var r = pour(s, moves[i][0], moves[i][1]); if (!r) return null; s = r.state; } return s; }

  /* ---------- levels ---------- */
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(arr, rnd) { for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = arr[i]; arr[i] = arr[j]; arr[j] = x; } return arr; }
  /* moeilijkheid: kleuren 3 -> 12 over 60 levels; vanaf level 41 maar 1 leeg buisje (de extra-buisje-knop helpt) */
  function spec(n) {
    var colors = Math.min(MAXCOL, 3 + Math.floor((n - 1) * 9 / (NLEVELS - 1)));
    return { colors: colors, empty: n > 40 ? 1 : 2 };
  }
  function par(len) { return len; }
  /* levels worden vooraf gemaakt (tools/make-watersort-levels.mjs -> levels.js); generate(n, attempt) is deterministisch */
  function generate(n, attempt) {
    var sp = spec(n), rnd = rng(n * 7919 + (attempt | 0) * 104729 + 17);
    var pal = shuffle(Array.apply(null, Array(MAXCOL)).map(function (_, i) { return i; }), rnd).slice(0, sp.colors);
    var layers = []; pal.forEach(function (c) { for (var i = 0; i < CAP; i++) layers.push(c); });
    shuffle(layers, rnd);
    var tubes = []; for (var t = 0; t < sp.colors; t++) tubes.push(layers.slice(t * CAP, (t + 1) * CAP));
    for (var e = 0; e < sp.empty; e++) tubes.push([]);
    return tubes;
  }
  function validStart(st) {
    for (var i = 0; i < st.length; i++) { if (isDone(st[i])) return false; if (st[i].length === CAP && st[i][0] === st[i][1] && st[i][1] === st[i][2]) return false; }
    return true;
  }
  /* zoekt voor level n de eerste poging die geldig en oplosbaar is */
  function build(n, maxNodes) {
    for (var attempt = 0; attempt < 40000; attempt++) {
      var st = generate(n, attempt); if (!validStart(st)) continue;
      var sol = solve(st, maxNodes || 300000);
      if (sol) return { n: n, tubes: st, par: par(sol.length), attempt: attempt };
    }
    return null;
  }
  function starsFor(moves, p) { return moves <= Math.ceil(p * 1.4) + 1 ? 3 : moves <= Math.ceil(p * 2.2) + 2 ? 2 : 1; }

  var API = { CAP: CAP, NLEVELS: NLEVELS, MAXCOL: MAXCOL, UNDOS: UNDOS, copy: copy, topRun: topRun, isUniform: isUniform, isDone: isDone, canPour: canPour, pourCount: pourCount, pour: pour,
    isSolved: isSolved, legalMoves: legalMoves, hasMoves: hasMoves, solve: solve, replay: replay, key: key, spec: spec, generate: generate, build: build, validStart: validStart, starsFor: starsFor, rng: rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WSLogic = API;
})(typeof window !== 'undefined' ? window : globalThis);
