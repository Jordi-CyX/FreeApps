/* Solitaire (Klondike) – spelregels, delen, oplosser en hints. Geen DOM, werkt ook in Node.
   Kaart = getal 0..51: kleur = c % 4 (0 harten, 1 ruiten, 2 klaveren, 3 schoppen), rang = (c >> 2) + 1 (1 = aas, 13 = heer).
   Staat: { draw, stock:[c] (bovenste = laatste), waste:[c] (bovenste = laatste), f:[[c]x4] (per kleur), t:[[{c,up}]x7] } */
(function (root) {
  'use strict';
  var NAME = 'Patience';
  function suit(c) { return c & 3; }
  function rank(c) { return (c >> 2) + 1; }
  function red(c) { return (c & 3) < 2; }
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function deal(seed, draw) {
    var d = [], i, j, k; for (i = 0; i < 52; i++) d.push(i);
    var r = rng((seed >>> 0) || 1);
    for (i = 51; i > 0; i--) { j = Math.floor(r() * (i + 1)); k = d[i]; d[i] = d[j]; d[j] = k; }
    var s = { draw: draw === 3 ? 3 : 1, stock: [], waste: [], f: [[], [], [], []], t: [[], [], [], [], [], [], []] }, p = 0;
    for (i = 0; i < 7; i++) for (j = 0; j <= i; j++) s.t[i].push({ c: d[p++], up: j === i });
    for (; p < 52; p++) s.stock.push(d[p]);
    return s;
  }
  function clone(s) {
    return { draw: s.draw, stock: s.stock.slice(), waste: s.waste.slice(), f: s.f.map(function (x) { return x.slice(); }),
      t: s.t.map(function (col) { return col.map(function (o) { return { c: o.c, up: o.up }; }); }) };
  }
  function top(a) { return a.length ? a[a.length - 1] : null; }
  function isWon(s) { return s.f[0].length + s.f[1].length + s.f[2].length + s.f[3].length === 52; }
  function allFaceUp(s) { if (s.stock.length) return false; for (var i = 0; i < 7; i++) for (var j = 0; j < s.t[i].length; j++) if (!s.t[i][j].up) return false; return true; }

  /* Mag kaart c op deze tableau-kolom? */
  function canOnTableau(c, col) {
    if (!col.length) return rank(c) === 13;
    var o = col[col.length - 1]; return o.up && rank(o.c) === rank(c) + 1 && red(o.c) !== red(c);
  }
  function canOnFoundation(c, s) { var f = s.f[suit(c)]; return f.length ? rank(top(f)) === rank(c) - 1 : rank(c) === 1; }
  /* Is de reeks vanaf index i in kolom p een geldige, open reeks? */
  function validRun(col, i) {
    if (i < 0 || i >= col.length || !col[i].up) return false;
    for (var j = i + 1; j < col.length; j++) { if (!col[j].up || rank(col[j].c) !== rank(col[j - 1].c) - 1 || red(col[j].c) === red(col[j - 1].c)) return false; }
    return true;
  }
  /* Bron: {p:'w'} | {p:'f',i} | {p:'t',i,k} (k = index in kolom). Geeft de kaart(en) of null als niet oppakbaar. */
  function pick(s, src) {
    if (src.p === 'w') return s.waste.length ? [top(s.waste)] : null;
    if (src.p === 'f') { var f = s.f[src.i]; return f && f.length ? [top(f)] : null; }
    if (src.p === 't') { var col = s.t[src.i]; if (!col || !validRun(col, src.k)) return null; return col.slice(src.k).map(function (o) { return o.c; }); }
    return null;
  }
  /* Doel: {p:'f',i} | {p:'t',i} */
  function canMove(s, src, dst) {
    var cards = pick(s, src); if (!cards) return false;
    if (src.p === dst.p && (src.p === 'w' || src.i === dst.i)) return false;
    if (dst.p === 'f') return cards.length === 1 && suit(cards[0]) === dst.i && canOnFoundation(cards[0], s);
    if (dst.p === 't') {
      return canOnTableau(cards[0], s.t[dst.i]);
    }
    return false;
  }
  function flipTop(col) { if (col.length && !col[col.length - 1].up) { col[col.length - 1].up = true; return true; } return false; }
  /* Voert een zet uit op een kopie en geeft de nieuwe staat, of null als de zet niet mag. */
  function move(s, src, dst) {
    if (!canMove(s, src, dst)) return null;
    var n = clone(s), cards = pick(n, src);
    if (src.p === 'w') n.waste.pop(); else if (src.p === 'f') n.f[src.i].pop(); else { n.t[src.i].length = src.k; flipTop(n.t[src.i]); }
    if (dst.p === 'f') n.f[dst.i].push(cards[0]); else n.t[dst.i] = n.t[dst.i].concat(cards.map(function (c) { return { c: c, up: true }; }));
    return n;
  }
  /* Tik op de stapel: trek 1 of 3 kaarten, of leg de aflegstapel terug als de stapel leeg is. */
  function canDraw(s) { return s.stock.length > 0 || s.waste.length > 0; }
  function drawStock(s) {
    if (!canDraw(s)) return null;
    var n = clone(s);
    if (!n.stock.length) { while (n.waste.length) n.stock.push(n.waste.pop()); return n; }
    var k = Math.min(n.draw, n.stock.length); for (var i = 0; i < k; i++) n.waste.push(n.stock.pop());
    return n;
  }

  /* Beste plek bij tikken op een kaart: eerst de fundering (alleen bovenste kaarten), dan tableau (liefst niet op een lege kolom). */
  function autoTarget(s, src) {
    var cards = pick(s, src); if (!cards) return null;
    if (cards.length === 1) { var fi = suit(cards[0]); if (canMove(s, src, { p: 'f', i: fi })) return { p: 'f', i: fi }; }
    var empty = -1, i;
    for (i = 0; i < 7; i++) {
      if (src.p === 't' && src.i === i) continue;
      if (!canMove(s, src, { p: 't', i: i })) continue;
      if (s.t[i].length) return { p: 't', i: i };
      if (empty < 0) empty = i;
    }
    if (empty >= 0 && !(src.p === 't' && src.k === 0)) return { p: 't', i: empty };
    return null;
  }
  function autoMove(s, src) { var d = autoTarget(s, src); return d ? { state: move(s, src, d), dst: d } : null; }

  /* Alle zetten (voor hint/oplosser). */
  function legalMoves(s) {
    var out = [], srcs = [], i, k;
    if (s.waste.length) srcs.push({ p: 'w' });
    for (i = 0; i < 4; i++) if (s.f[i].length) srcs.push({ p: 'f', i: i });
    for (i = 0; i < 7; i++) for (k = 0; k < s.t[i].length; k++) if (s.t[i][k].up) srcs.push({ p: 't', i: i, k: k });
    srcs.forEach(function (src) {
      var cards = pick(s, src);
      if (cards.length === 1 && canMove(s, src, { p: 'f', i: suit(cards[0]) })) out.push({ src: src, dst: { p: 'f', i: suit(cards[0]) } });
      for (var j = 0; j < 7; j++) if (canMove(s, src, { p: 't', i: j })) out.push({ src: src, dst: { p: 't', i: j } });
    });
    if (canDraw(s)) out.push({ draw: true });
    return out;
  }

  /* Hint: beste nuttige zet. Geeft {src,dst} of {draw:true} of null. */
  function hint(s) {
    var ms = legalMoves(s), best = null, bs = -1e9;
    ms.forEach(function (m) {
      var sc = score(s, m); if (sc > bs) { bs = sc; best = m; }
    });
    return bs <= -500 ? null : best;
  }
  function reveals(s, src) { return src.p === 't' && src.k > 0 && !s.t[src.i][src.k - 1].up; }
  function score(s, m) {
    if (m.draw) {
      if (!s.stock.length) return 1; /* terugleggen alleen als er niets meer te halen is */
      return 2;
    }
    var src = m.src, dst = m.dst, cards = pick(s, src), c = cards[0];
    if (dst.p === 'f') {
      if (src.p === 'f') return -999;
      var sc = 60 + (reveals(s, src) ? 20 : 0) + (src.p === 'w' ? 10 : 0);
      if (rank(c) > 2 && !safeToFoundation(s, c)) sc -= 15;
      return sc;
    }
    if (src.p === 'f') return -60;
    if (reveals(s, src)) return 50;
    if (src.p === 'w') return 30;
    if (!s.t[dst.i].length) return 20; /* heer (met reeks) naar lege kolom */
    /* verplaatsen van een reeks die zelf al goed ligt: alleen nuttig als eronder een dichte kaart of niets zit */
    if (src.k === 0) return -700;
    var below = s.t[src.i][src.k - 1].c;
    if (rank(below) === rank(c) + 1 && red(below) !== red(c)) return -20;
    return 10;
  }
  function safeToFoundation(s, c) { /* veilig als de kaarten die erop zouden kunnen liggen al op de fundering liggen */
    var r = rank(c) - 1, opp = red(c) ? [2, 3] : [0, 1];
    return s.f[opp[0]].length >= r && s.f[opp[1]].length >= r;
  }
  
  /* Automatisch afmaken: volgende stap als alles open ligt. */
  function autoStep(s) {
    var i, src, d;
    var srcs = []; if (s.waste.length) srcs.push({ p: 'w' });
    for (i = 0; i < 7; i++) if (s.t[i].length) srcs.push({ p: 't', i: i, k: s.t[i].length - 1 });
    for (i = 0; i < srcs.length; i++) { src = srcs[i]; var c = pick(s, src)[0]; if (canMove(s, src, { p: 'f', i: suit(c) })) return { src: src, dst: { p: 'f', i: suit(c) } }; }
    if (canDraw(s)) return { draw: true };
    return null;
  }

  /* ---------- oplosser: willekeurige gewogen uitspelingen (rollouts); geeft een lijst zetten of null ---------- */
  function key(s) {
    var cols = s.t.map(function (col) { return col.map(function (o) { return o.c + (o.up ? '' : 'x'); }).join(','); });
    cols.sort(); return s.stock.join(',') + '|' + s.waste.join(',') + '|' + s.f.map(function (f) { return f.length; }).join('') + '|' + cols.join('|');
  }
  function solve(s0, rollouts, rnd) {
    rollouts = rollouts || 300; rnd = rnd || Math.random;
    for (var r = 0; r < rollouts; r++) { var p = rollout(s0, rnd); if (p) return p; }
    return null;
  }
  function rollout(st, rnd) {
    var s = clone(st), seen = {}, steps = 0, drawsSince = 0, path = [];
    function val(m) {
      if (m.dst.p === 'f') return 3 + rnd() * 2;
      var rev = m.src.p === 't' && m.src.k > 0 && !s.t[m.src.i][m.src.k - 1].up;
      if (rev) return 4 + rnd() * 3;
      if (m.src.p === 'w') return 2 + rnd() * 3;
      if (m.src.p === 't' && m.src.k === 0) return -3 + rnd();
      return rnd() * 3;
    }
    while (steps++ < 700) {
      if (isWon(s)) return path;
      var cand = [];
      legalMoves(s).forEach(function (m) {
        if (m.draw || m.src.p === 'f') return;
        var n = move(s, m.src, m.dst); if (!n || seen[key(n)]) return;
        cand.push({ m: m, n: n, v: val(m) });
      });
      var pick;
      if (cand.length) { cand.sort(function (a, b) { return b.v - a.v; }); pick = cand[0]; drawsSince = 0; }
      else {
        if (!canDraw(s) || drawsSince++ > (s.stock.length + s.waste.length) * 3 + 3) return null;
        var d = drawStock(s); if (!d) return null; pick = { m: { draw: true }, n: d };
      }
      seen[key(s)] = 1; path.push(pick.m); s = pick.n;
    }
    return isWon(s) ? path : null;
  }
  /* Winbare delen: seeds waarvoor de oplosser een winnende reeks vond (vooraf berekend, zie tools/test-solitaire.mjs). */
  var WINNABLE = { 1: [812177518, 940339200, 1198252032, 2267975680, 854047744, 4273060864, 16071680, 2293414968, 1958962176, 1512342528, 2579784704, 2803287040, 1894974464, 984671232, 986268672, 1713996800, 3623003136, 2145510400, 2661696512, 3447923712, 1305379840, 623272960, 3687891968, 4114416640, 4045096448, 3404491264, 1794462208, 3044022784, 2225553920, 2102610432, 4177703424, 2221013504, 2157042176, 3397779968, 2874927616, 4084126208, 3593181696, 1335112192, 3042277888, 2626757120, 774351360, 951030272, 1888190976, 4177693184, 2283860480, 734214656, 395462656, 1262016576], 3: [178913280, 3239891712, 865077248, 1775042048, 2357156352, 1000702464, 900481024, 3587665920, 4075335680, 996982784, 4023250944, 2760048640, 3027668992, 1185607680, 3359395840, 2181971968, 932278272, 1941733376, 1844367424, 3819068160, 1824616448, 1319927872, 1690297856, 2110125568, 3052442112, 2951371264, 410120704, 1452834048, 800482304, 147596352, 997662592, 2052168064, 2977582080, 2078100544, 1799604992, 1438097152, 1310986240, 2721775616, 3357500416, 3618422784, 911645696, 1242733568, 3715406848] };
  function winnableSeed(draw, rnd) { var list = WINNABLE[draw === 3 ? 3 : 1]; return list[Math.floor((rnd || Math.random)() * list.length)]; }

  /* Speel een lijst zetten na; geeft eindstaat of null bij een ongeldige zet. */
  function replay(s, moves) {
    var cur = clone(s);
    for (var i = 0; i < moves.length; i++) { var m = moves[i]; cur = m.draw ? drawStock(cur) : move(cur, m.src, m.dst); if (!cur) return null; }
    return cur;
  }
  var api = { NAME: NAME, suit: suit, rank: rank, red: red, deal: deal, clone: clone, isWon: isWon, allFaceUp: allFaceUp, canOnTableau: canOnTableau, canOnFoundation: canOnFoundation,
    validRun: validRun, pick: pick, canMove: canMove, move: move, canDraw: canDraw, drawStock: drawStock, autoTarget: autoTarget, autoMove: autoMove, legalMoves: legalMoves,
    hint: hint, autoStep: autoStep, solve: solve, replay: replay, WINNABLE: WINNABLE, winnableSeed: winnableSeed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SolitaireLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
