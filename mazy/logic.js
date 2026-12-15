/* Mazy – pure spellogica (geen DOM), ook testbaar in Node.
   Doolhoven worden per level uit een vaste seed gegenereerd (recursive backtracker: een "perfect" doolhof, dus altijd oplosbaar).
   Muren per cel als bitmasker: 1 = noord, 2 = oost, 4 = zuid, 8 = west. */
(function (root) {
  'use strict';
  var NLEVELS = 40, NCOINS = 3;
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], BIT = [1, 2, 4, 8];

  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* afmetingen: groeien van 5x7 (level 1) naar 13x21 (level 40) */
  function sizeFor(n) {
    n = Math.max(1, Math.min(NLEVELS, n | 0));
    var t = (n - 1) / (NLEVELS - 1);
    return { w: 5 + Math.round(t * 8), h: 7 + Math.round(t * 14) };
  }

  function generate(n) {
    n = Math.max(1, Math.min(NLEVELS, n | 0));
    var s = sizeFor(n), w = s.w, h = s.h, N = w * h, rnd = rng((Math.imul(n, 0x9E3779B1) ^ 0x4D415A59) >>> 0);
    var walls = new Uint8Array(N), seen = new Uint8Array(N), i;
    for (i = 0; i < N; i++) walls[i] = 15;
    var start = (h - 1) * w;                                  /* linksonder */
    var stack = [start]; seen[start] = 1;
    while (stack.length) {
      var c = stack[stack.length - 1], cx = c % w, cy = (c - cx) / w, opts = [];
      for (var d = 0; d < 4; d++) {
        var nx = cx + DX[d], ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (!seen[ny * w + nx]) opts.push(d);
      }
      if (!opts.length) { stack.pop(); continue; }
      var dd = opts[Math.floor(rnd() * opts.length)], tx = cx + DX[dd], ty = cy + DY[dd], t = ty * w + tx;
      walls[c] &= ~BIT[dd]; walls[t] &= ~BIT[(dd + 2) % 4];
      seen[t] = 1; stack.push(t);
    }
    /* latere levels: een paar extra doorgangen (lussen) voor meer keuzes */
    var loops = n > 10 ? Math.floor((n - 10) / 6) + 1 : 0;
    for (i = 0; i < loops * 3 && loops; i++) {
      var lc = Math.floor(rnd() * N), lx = lc % w, ly = (lc - lx) / w, ld = Math.floor(rnd() * 4);
      var ax = lx + DX[ld], ay = ly + DY[ld];
      if (ax < 0 || ay < 0 || ax >= w || ay >= h) continue;
      var la = ay * w + ax;
      if (walls[lc] & BIT[ld]) { walls[lc] &= ~BIT[ld]; walls[la] &= ~BIT[(ld + 2) % 4]; }
    }
    /* uitgang = verste cel vanaf de start */
    var dist = bfsDist({ w: w, h: h, walls: walls }, start), exit = start, best = -1;
    for (i = 0; i < N; i++) if (dist[i] > best && i !== start) { best = dist[i]; exit = i; }
    /* muntjes: bij voorkeur in doodlopende gangetjes, niet op start of uitgang */
    var dead = [], other = [];
    for (i = 0; i < N; i++) {
      if (i === start || i === exit) continue;
      var open = 0; for (d = 0; d < 4; d++) if (!(walls[i] & BIT[d])) open++;
      (open === 1 ? dead : other).push(i);
    }
    function shuffle(a) { for (var j = a.length - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)), tmp = a[j]; a[j] = a[k]; a[k] = tmp; } return a; }
    shuffle(dead); shuffle(other);
    var coins = dead.concat(other).slice(0, Math.min(NCOINS, N - 2)).sort(function (a, b) { return a - b; });
    var m = { level: n, w: w, h: h, walls: walls, start: start, exit: exit, coins: coins, par: best };
    m.t3 = Math.ceil(best * 0.75 + 4);
    m.t2 = Math.ceil(best * 1.6 + 10);
    return m;
  }

  function neighbors(m, c) {
    var x = c % m.w, y = (c - x) / m.w, out = [];
    for (var d = 0; d < 4; d++) {
      if (m.walls[c] & BIT[d]) continue;
      var nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      out.push(ny * m.w + nx);
    }
    return out;
  }
  function bfsDist(m, from) {
    var dist = new Int32Array(m.w * m.h).fill(-1), q = [from], qi = 0; dist[from] = 0;
    while (qi < q.length) { var c = q[qi++], nb = neighbors(m, c); for (var k = 0; k < nb.length; k++) if (dist[nb[k]] < 0) { dist[nb[k]] = dist[c] + 1; q.push(nb[k]); } }
    return dist;
  }
  function bfsPath(m, from, to) {
    var prev = new Int32Array(m.w * m.h).fill(-2), q = [from], qi = 0; prev[from] = -1;
    while (qi < q.length) { var c = q[qi++]; if (c === to) break; var nb = neighbors(m, c); for (var k = 0; k < nb.length; k++) if (prev[nb[k]] === -2) { prev[nb[k]] = c; q.push(nb[k]); } }
    if (prev[to] === -2) return null;
    var p = []; for (var x = to; x !== -1; x = prev[x]) p.push(x); return p.reverse();
  }
  /* richting van cel a naar aangrenzende cel b, of -1 */
  function dirBetween(m, a, b) {
    var ax = a % m.w, ay = (a - ax) / m.w, bx = b % m.w, by = (b - bx) / m.w;
    for (var d = 0; d < 4; d++) if (ax + DX[d] === bx && ay + DY[d] === by) return d;
    return -1;
  }
  function canStep(m, c, d) {
    if (d < 0 || d > 3 || (m.walls[c] & BIT[d])) return false;
    var x = c % m.w + DX[d], y = (c - c % m.w) / m.w + DY[d];
    return x >= 0 && y >= 0 && x < m.w && y < m.h;
  }

  function newRun(m) { return { pos: m.start, coins: m.coins.map(function () { return false; }), steps: 0, won: false }; }
  /* één stap in richting d; geeft { moved, coin, won } */
  function step(m, r, d) {
    if (r.won || !canStep(m, r.pos, d)) return { moved: false, coin: false, won: false };
    var x = r.pos % m.w;
    r.pos = (Math.floor(x === x ? (r.pos - x) / m.w : 0) + DY[d]) * m.w + (x + DX[d]);
    r.steps++;
    var ci = m.coins.indexOf(r.pos), coin = false;
    if (ci >= 0 && !r.coins[ci]) { r.coins[ci] = true; coin = true; }
    if (r.pos === m.exit) r.won = true;
    return { moved: true, coin: coin, won: r.won };
  }

  function starsFor(time, m) { return time <= m.t3 ? 3 : time <= m.t2 ? 2 : 1; }

  var API = { NLEVELS: NLEVELS, NCOINS: NCOINS, DX: DX, DY: DY, BIT: BIT, rng: rng, sizeFor: sizeFor, generate: generate, neighbors: neighbors,
    bfsDist: bfsDist, bfsPath: bfsPath, dirBetween: dirBetween, canStep: canStep, newRun: newRun, step: step, starsFor: starsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MZLogic = API;
})(typeof window !== 'undefined' ? window : globalThis);
