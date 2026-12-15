/* Commander Force – pure spellogica (geen DOM), ook testbaar in Node.
   Wereld: 360 x 640 eenheden, je kazerne onderaan (y=588), de vijandelijke vesting bovenaan (y=76).
   Je tekent een route; je leger loopt die route langs poortjes, kisten, TNT, munten en rode legers en
   stormt aan het eind recht op de vesting af. Alles is deterministisch (vaste tikken van 1/60 s). */
(function (root) {
  'use strict';
  var WW = 360, WH = 640, BASE = { x: 180, y: 588 }, HQP = { x: 180, y: 80 };
  var LANES = [70, 180, 290];
  var NLEVELS = 45, MAXLV = 10, SPEED = 190, TICK = 1 / 60, FIGHT_T = 0.55, BLAST_R = 80;
  var MODES = { makkelijk: { name: 'Makkelijk', scale: 0.8 }, normaal: { name: 'Normaal', scale: 1 }, moeilijk: { name: 'Moeilijk', scale: 1.15 } };

  /* ---------- upgrades (kazerne) ---------- */
  function startTroops(l) { return 12 + 3 * l; }
  function power(l) { return Math.round((1 + 0.08 * l) * 100) / 100; }
  function coinMult(l) { return Math.round((1 + 0.12 * l) * 100) / 100; }
  function upCost(l) { return 5 * Math.round(50 * Math.pow(1.45, l) / 5); }
  function expectedUp(n) { // wat een gemiddelde speler rond level n aan upgrades heeft
    var k = Math.floor((n - 1) * 0.25), a = Math.ceil(k * 0.4), c = Math.floor(k * 0.2), b = k - a - c;
    return { start: Math.min(a, MAXLV), power: Math.min(b, MAXLV), coin: Math.min(c, MAXLV) };
  }
  function strength(up) { return startTroops(up.start) * power(up.power); }
  function levelReward(n) { return 15 + 3 * n; }

  /* ---------- hulpjes ---------- */
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function nice(v) { if (v < 10) return Math.max(1, Math.round(v)); if (v < 50) return Math.round(v / 2) * 2; if (v < 200) return Math.round(v / 5) * 5; return Math.round(v / 10) * 10; }
  function armyR(n) { return Math.min(40, 9 + 2.4 * Math.sqrt(Math.max(0, Math.min(n, 400)))); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function segCircle(ax, ay, bx, by, cx, cy, r) { // snijdt het lijnstuk a-b de cirkel?
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? ((cx - ax) * dx + (cy - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t)); return dist(ax + dx * t, ay + dy * t, cx, cy) < r;
  }
  function pathLen(pts) { var s = 0; for (var i = 1; i < pts.length; i++) s += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y); return s; }
  function fmt(n) { n = Math.round(n); if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M'; if (n >= 10000) return Math.round(n / 1000) + 'k'; if (n >= 1000) return (n / 1000).toFixed(1).replace('.0', '') + 'k'; return String(n); }

  /* ---------- simulatie ---------- */
  function enemyPos(o, t) { return o.patrol ? { x: o.x + o.patrol.ax * Math.sin(o.patrol.sp * t + o.patrol.ph), y: o.y } : { x: o.x, y: o.y }; }

  function createRun(level, up, pts, fast) {
    var objs = level.objs.map(function (o) { var c = {}; for (var k in o) c[k] = o[k]; c.alive = true; return c; });
    var hq = { t: 'hq', x: level.hq.x, y: level.hq.y, count: level.hq.count, boss: level.hq.boss, alive: true };
    var path = pts.map(function (p) { return { x: p.x, y: p.y }; });
    var last = path[path.length - 1]; if (dist(last.x, last.y, hq.x, hq.y) > 4) path.push({ x: hq.x, y: hq.y + 6 });
    var cum = [0]; for (var i = 1; i < path.length; i++) cum.push(cum[i - 1] + dist(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y));
    var tr = startTroops(up.start);
    return { level: level, up: up, p: power(up.power), cm: coinMult(up.coin), troops: tr, startTroops: tr, coinsRaw: 0, objs: objs, hq: hq, path: path, cum: cum, total: cum[cum.length - 1],
      d: 0, x: path[0].x, y: path[0].y, t: 0, fight: 0, status: 'run', events: [], kills: 0, pathEnd: pts.length ? cum[pts.length - 1] : 0 };
  }
  function posAt(st, d) {
    var i = 1; while (i < st.cum.length - 1 && st.cum[i] < d) i++;
    var a = st.path[i - 1], b = st.path[i], seg = st.cum[i] - st.cum[i - 1] || 1, f = Math.max(0, Math.min(1, (d - st.cum[i - 1]) / seg));
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }
  function ev(st, e) { st.events.push(e); }
  function lose(st) { st.troops = 0; st.status = 'lose'; ev(st, { type: 'lose', x: st.x, y: st.y }); }
  function clash(st, o, isHq) {
    var before = st.troops, eb = o.count, eff = st.troops * st.p, ep = enemyPos(o, st.t), x = ep.x, y = ep.y;
    st.fight = FIGHT_T;
    if (eff > o.count) {
      st.troops = Math.max(1, st.troops - Math.ceil(o.count / st.p)); o.alive = false; st.kills++;
      ev(st, { type: isHq ? 'hqdown' : 'clash', x: x, y: y, before: before, after: st.troops, enemy: eb, won: true, big: isHq || eb > 40 });
      if (isHq) { st.status = 'win'; ev(st, { type: 'win', x: x, y: y }); }
    } else {
      o.count = Math.max(1, Math.floor(o.count - eff)); st.troops = 0;
      ev(st, { type: 'clash', x: x, y: y, before: before, after: 0, enemy: eb, enemyAfter: o.count, won: false, big: true }); lose(st);
    }
  }
  function tick(st) { // één tik van 1/60 s
    if (st.status !== 'run') return;
    st.t += TICK;
    if (st.fight > 0) { st.fight -= TICK; return; }
    st.d = Math.min(st.total, st.d + SPEED * TICK);
    var p = posAt(st, st.d); st.x = p.x; st.y = p.y;
    var rb = armyR(st.troops) * 0.7, objs = st.objs, i, o, e, dd;
    for (i = 0; i < objs.length && st.status === 'run'; i++) {
      o = objs[i]; if (!o.alive) continue;
      if (o.t === 'gate') {
        if (Math.abs(st.x - o.x) <= o.w / 2 + 4 && Math.abs(st.y - o.y) <= 9) {
          o.alive = false; var b = st.troops, a = b;
          if (o.op === '+') a = b + o.v; else if (o.op === 'x') a = b * o.v; else if (o.op === '-') a = b - o.v; else a = Math.ceil(b / o.v);
          a = Math.min(99999, Math.floor(a)); st.troops = a;
          ev(st, { type: 'gate', x: o.x, y: o.y, op: o.op, v: o.v, before: b, after: a, good: a >= b });
          if (a <= 0) lose(st);
        }
      } else if (o.t === 'crate') {
        if (dist(st.x, st.y, o.x, o.y) < rb + 14) { o.alive = false; ev(st, { type: 'crate', x: o.x, y: o.y, v: o.v, before: st.troops, after: st.troops + o.v }); st.troops += o.v; }
      } else if (o.t === 'coin') {
        if (dist(st.x, st.y, o.x, o.y) < rb + 14) { o.alive = false; st.coinsRaw += o.v; ev(st, { type: 'coin', x: o.x, y: o.y, v: Math.round(o.v * st.cm) }); }
      } else if (o.t === 'tnt') {
        if (dist(st.x, st.y, o.x, o.y) < rb + 16) {
          o.alive = false; var hit = [];
          for (var j = 0; j < objs.length; j++) { e = objs[j]; if (e.t !== 'enemy' || !e.alive) continue; var ep = enemyPos(e, st.t); if (dist(ep.x, ep.y, o.x, o.y) < BLAST_R) { var eb = e.count; e.count -= Math.ceil(e.count * 0.65 + 4); if (e.count <= 0) { e.alive = false; st.kills++; } hit.push({ x: ep.x, y: ep.y, before: eb, after: Math.max(0, e.count) }); } }
          ev(st, { type: 'tnt', x: o.x, y: o.y, hit: hit });
        }
      } else if (o.t === 'enemy') {
        e = enemyPos(o, st.t); dd = dist(st.x, st.y, e.x, e.y);
        if (dd < rb + armyR(o.count) * 0.7 + 4) clash(st, o, false);
      }
    }
    if (st.status === 'run' && st.hq.alive) { dd = dist(st.x, st.y, st.hq.x, st.hq.y); if (dd < rb + 40 * (st.hq.boss ? 1.1 : 1) * 0.8 + 6) clash(st, st.hq, true); }
    if (st.status === 'run' && st.d >= st.total && st.fight <= 0) { st.status = 'lose'; ev(st, { type: 'lose', x: st.x, y: st.y }); st.troops = Math.max(0, st.troops); }
  }
  function runAll(st) { var n = 0; while (st.status === 'run' && n++ < 20000) tick(st); return st; }
  function result(st, level) { // sterren en munten
    var win = st.status === 'win', stars = 0;
    if (win) { var T = level.target || 1; stars = st.troops >= T * 0.6 ? 3 : st.troops >= T * 0.25 ? 2 : 1; }
    var coins = Math.round(((win ? levelReward(level.n) : levelReward(level.n) * 0.25) + st.coinsRaw) * st.cm * (win ? 1 : 0.5));
    return { win: win, stars: stars, coins: coins, troops: st.troops };
  }

  /* ---------- level-generator ---------- */
  var ROW_Y0 = 495;
  // vaste "eerste verschijning" van een nieuw onderdeel (voor de tips in het spel)
  var FORCE = { 2: 'fight', 4: 'tnt', 5: 'guarded', 7: 'rocks', 10: 'tntrocks' };
  function rowsFor(n) { return n <= 2 ? 2 : n <= 5 ? 3 : n <= 10 ? 4 : n <= 22 ? 5 : 6; }
  function pickArch(n, r, nRows, rnd) {
    if (r === nRows - 1) return n <= 3 || rnd() < 0.5 ? 'gates' : 'guarded';
    if (FORCE[n] && r === Math.min(1, nRows - 2) && FORCE[n] !== 'tntrocks') return FORCE[n];
    if (FORCE[n] === 'tntrocks' && r === 1) return 'tntrocks';
    var pool = ['gates', 'gates'];
    if (n >= 2) pool.push('fight');
    if (n >= 3) pool.push('bonus');
    if (n >= 4) pool.push('tnt', 'tnt');
    if (n >= 5) pool.push('guarded', 'guarded');
    if (n >= 7) pool.push('rocks');
    if (n >= 10) pool.push('tntrocks');
    if (r === 0 && n <= 3) return 'gates';
    return pool[Math.floor(rnd() * pool.length)];
  }
  function gate(op, v, x, y) { return { t: 'gate', op: op, v: v, x: x, y: y, w: 84 }; }
  function layoutLevel(n, attempt) {
    var rnd = rng(n * 7919 + attempt * 104729 + 17), nRows = rowsFor(n), gap = Math.min(76, (ROW_Y0 - 160) / Math.max(1, nRows - 1));
    var rows = [], patrolOK = n >= 15, r, l;
    var pat = function () { return patrolOK && rnd() < 0.45 ? { ax: 16 + rnd() * 14, sp: 1.1 + rnd() * 0.8, ph: rnd() * 6.28 } : null; };
    var coinV = Math.round(6 + 0.8 * n);
    for (r = 0; r < nRows; r++) {
      var y = ROW_Y0 - r * gap, arch = pickArch(n, r, nRows, rnd), lanes = [[], [], []], order = [0, 1, 2], tmp;
      for (l = 2; l > 0; l--) { var k = Math.floor(rnd() * (l + 1)); tmp = order[l]; order[l] = order[k]; order[k] = tmp; }
      var A = order[0], B = order[1], C = order[2], xa = LANES[A], xb = LANES[B], xc = LANES[C];
      var good = function () { var q = rnd(); return n >= 8 && q < 0.25 ? gate('x', 3, 0, y) : q < 0.6 ? gate('x', 2, 0, y) : gate('+', 0.45 + rnd() * 0.5, 0, y); };
      var plus = function (f) { var g = gate('+', 0, 0, y); g.f = f; return g; };
      var at = function (o, x, yy) { o.x = x; if (yy != null) o.y = yy; return o; };
      if (arch === 'gates') {
        var g1 = good(), g2 = rnd() < 0.5 ? gate('x', 2, 0, y) : plus(0.3 + rnd() * 0.3), g3;
        if (g1.op === '+' && !g1.f) g1.f = g1.v, g1.v = 0;
        if (g2.op === '+' && !g2.f) g2.f = g2.v, g2.v = 0;
        g3 = n >= 3 && rnd() < 0.55 ? (rnd() < 0.5 ? gate('-', 0, 0, y) : gate('/', 2, 0, y)) : plus(0.15 + rnd() * 0.2);
        if (g3.op === '-') g3.f = 0.25 + rnd() * 0.3;
        lanes[A].push(at(g1, xa)); lanes[B].push(at(g2, xb)); lanes[C].push(at(g3, xc));
      } else if (arch === 'guarded') {
        var gg = rnd() < 0.55 ? gate('x', n >= 8 && rnd() < 0.3 ? 3 : 2, xa, y - 14) : at(plus(0.8 + rnd() * 0.6), xa, y - 14);
        lanes[A].push(gg, { t: 'enemy', f: 0.3 + rnd() * 0.3, x: xa, y: y + 20, patrol: pat() });
        lanes[B].push(at(plus(0.2 + rnd() * 0.2), xb, y));
        if (n >= 6 && rnd() < 0.6) lanes[C].push({ t: 'rock', r: 22, x: xc - 22, y: y }, { t: 'rock', r: 22, x: xc + 22, y: y }); else lanes[C].push({ t: 'crate', f: 0.2 + rnd() * 0.15, x: xc, y: y });
      } else if (arch === 'fight') {
        lanes[A].push({ t: 'enemy', f: 0.25 + rnd() * 0.15, x: xa, y: y + 6, patrol: pat() }, { t: 'crate', f: 0.35 + rnd() * 0.2, x: xa, y: y - 22 });
        lanes[B].push({ t: 'enemy', f: 0.45 + rnd() * 0.3, x: xb, y: y, patrol: pat() });
        lanes[C].push({ t: 'enemy', f: 0.3 + rnd() * 0.25, x: xc, y: y, patrol: pat() }, { t: 'coin', v: coinV, x: xc, y: y - 24 });
      } else if (arch === 'tnt' || arch === 'tntrocks') {
        var ef = 0.45 + rnd() * 0.3;
        lanes[A].push({ t: 'enemy', f: ef, x: xa - 24, y: y }, { t: 'enemy', f: ef, x: xa + 24, y: y }, { t: 'tnt', x: xa, y: y + 34 });
        lanes[B].push({ t: 'enemy', f: 0.5 + rnd() * 0.3, x: xb, y: y, patrol: pat() });
        if (arch === 'tntrocks') lanes[C].push({ t: 'rock', r: 20, x: xc - 40, y: y }, { t: 'rock', r: 20, x: xc + 40, y: y }, at(plus(0.7 + rnd() * 0.5), xc, y - 18));
        else lanes[C].push(at(plus(0.2 + rnd() * 0.15), xc, y), { t: 'coin', v: coinV, x: xc, y: y - 24 });
      } else if (arch === 'rocks') {
        lanes[A].push({ t: 'rock', r: 18, x: xa - 41, y: y }, { t: 'rock', r: 18, x: xa + 41, y: y }, rnd() < 0.5 ? gate('x', 2, xa, y - 18) : at(plus(0.8 + rnd() * 0.5), xa, y - 18));
        lanes[B].push({ t: 'rock', r: 22, x: xb - 22, y: y }, { t: 'rock', r: 22, x: xb + 22, y: y });
        lanes[C].push({ t: 'enemy', f: 0.3 + rnd() * 0.25, x: xc, y: y, patrol: pat() }, { t: 'crate', f: 0.4, x: xc, y: y - 24 });
      } else { // bonus
        lanes[A].push({ t: 'crate', f: 0.3 + rnd() * 0.2, x: xa, y: y }, { t: 'coin', v: coinV, x: xa, y: y - 22 });
        lanes[B].push({ t: 'coin', v: coinV, x: xb, y: y }, { t: 'coin', v: coinV, x: xb, y: y - 22 });
        lanes[C].push({ t: 'rock', r: 22, x: xc - 22, y: y }, { t: 'rock', r: 22, x: xc + 22, y: y });
      }
      rows.push({ y: y, arch: arch, lanes: lanes });
    }
    // sneeuw-decor (geen botsing)
    var decor = [], dr = rng(n * 31 + 5), i;
    for (i = 0; i < 26; i++) decor.push({ k: dr() < 0.7 ? 'pine' : 'mound', x: dr() < 0.5 ? 6 + dr() * 22 : 332 + dr() * 22, y: 130 + dr() * 460, s: 0.8 + dr() * 0.6 });
    for (i = 0; i < 14; i++) decor.push({ k: 'patch', x: dr() * WW, y: dr() * WH, s: 8 + dr() * 20 });
    return { n: n, rows: rows, decor: decor, world: Math.floor((n - 1) / 9), hqF: 1.3 + n * 0.015 + (n % 10 === 0 ? 0.5 : 0), boss: n % 10 === 0 || n === NLEVELS };
  }
  function instantiate(lay, s, R, modeScale) {
    var objs = [], rocks = [];
    lay.rows.forEach(function (row) {
      row.lanes.forEach(function (lane) {
        lane.forEach(function (d) {
          var o = {}, k; for (k in d) o[k] = d[k];
          if (o.t === 'enemy') { o.count = Math.max(1, Math.round(R * o.f * s * modeScale)); delete o.f; }
          else if (o.t === 'crate') { o.v = nice(R * o.f); delete o.f; }
          else if (o.t === 'gate' && (o.op === '+' || o.op === '-')) { o.v = nice(R * (o.f != null ? o.f : o.v)); delete o.f; }
          if (o.t === 'rock') rocks.push(o);
          objs.push(o);
        });
      });
    });
    var hq = { x: HQP.x, y: HQP.y, count: Math.max(2, Math.round(Math.max(R * lay.hqF * s, R * 1.7) * modeScale)) /* minstens 1,7x je verwachte kracht: alleen langs de rand glippen wint niet */, boss: lay.boss };
    return { objs: objs, rocks: rocks, hq: hq };
  }
  function routeFor(lay, choice) {
    var pts = [{ x: BASE.x, y: BASE.y }];
    lay.rows.forEach(function (row, i) { var x = LANES[choice[i]]; pts.push({ x: x, y: row.y + 30 }, { x: x, y: row.y - 30 }); });
    return pts;
  }
  function pathOk(pts, rocks) {
    for (var i = 1; i < pts.length; i++) for (var j = 0; j < rocks.length; j++) if (segCircle(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, rocks[j].x, rocks[j].y, rocks[j].r + 4)) return false;
    return true;
  }
  function evalRoute(lay, inst, up, choice) {
    var pts = routeFor(lay, choice); if (!pathOk(pts, inst.rocks)) return null;
    var lvl = { n: lay.n, objs: inst.objs, hq: inst.hq }, st = runAll(createRun(lvl, up, pts));
    return { st: st, pts: pts, final: st.status === 'win' ? st.troops : -1 };
  }
  function allChoices(nRows) { var out = [[]], r, k; for (r = 0; r < nRows; r++) { var nx = []; out.forEach(function (c) { for (k = 0; k < 3; k++) nx.push(c.concat(k)); }); out = nx; } return out; }
  function bestChoice(lay, inst, up) {
    var best = null, bf = -2; allChoices(lay.rows.length).forEach(function (c) { var r = evalRoute(lay, inst, up, c); if (r && r.final > bf) { bf = r.final; best = c; } });
    return best ? { choice: best, final: bf } : null;
  }
  // Hoeveel van de (geldige) routes mogen winnen: veel op de eerste levels, minder later.
  function winShare(n) { return 0.34 - 0.2 * (n - 1) / (NLEVELS - 1); }
  var cache = {};
  function validChoices(lay, inst) { return allChoices(lay.rows.length).filter(function (c) { return pathOk(routeFor(lay, c), inst.rocks); }); }
  function finals(lay, inst, up, choices) {
    return choices.map(function (c) { var pts = routeFor(lay, c), st = runAll(createRun({ n: lay.n, objs: inst.objs, hq: inst.hq }, up, pts)); return st.status === 'win' ? st.troops : -1; });
  }
  function solve(n, attempt) { // zoekt de vijand-schaal s waarbij ongeveer winShare(n) van de routes wint
    var up = expectedUp(n), R = strength(up), lay = layoutLevel(n, attempt), base = instantiate(lay, 1, R, 1), ch = validChoices(lay, base);
    if (ch.length < 2) return null;
    var K = Math.max(2, Math.ceil(winShare(n) * ch.length)), lo = 0.03, hi = 40, i, mid, f;
    function kth(s) { f = finals(lay, instantiate(lay, s, R, 1), up, ch); var srt = f.slice().sort(function (a, b) { return b - a; }); return srt[Math.min(K, srt.length) - 1]; }
    if (kth(lo) < 0) return null;
    for (i = 0; i < 16; i++) { mid = Math.sqrt(lo * hi); if (kth(mid) >= 0) lo = mid; else hi = mid; }
    var s = Math.round(lo * 1000) / 1000; f = finals(lay, instantiate(lay, s, R, 1), up, ch);
    var bi = 0; f.forEach(function (v, j) { if (v > f[bi]) bi = j; });
    return { attempt: attempt, s: s, c: ch[bi], best: f[bi], wins: f.filter(function (v) { return v >= 0; }).length, valid: ch.length };
  }
  function generate(n) { for (var a = 0; a < 20; a++) { var r = solve(n, a); if (r && r.best >= Math.max(1, 0.3 * strength(expectedUp(n)))) return r; } throw new Error('Geen level te maken voor ' + n); }
  function build(n) {
    if (cache[n]) return cache[n];
    var T = root.CF_TABLE && root.CF_TABLE[n], t = T ? { attempt: T.a, s: T.s, c: T.c, best: T.b } : generate(n);
    var up = expectedUp(n), R = strength(up), lay = layoutLevel(n, t.attempt);
    cache[n] = { lay: lay, s: t.s, choice: t.c, R: R, target: t.best, attempt: t.attempt, info: t }; return cache[n];
  }
  function getLevel(n, mode) {
    n = Math.max(1, Math.min(NLEVELS, n | 0)); var b = build(n), m = MODES[mode] || MODES.normaal;
    var inst = instantiate(b.lay, b.s, b.R, m.scale), ref = routeFor(b.lay, b.choice);
    return { n: n, objs: inst.objs, rocks: inst.rocks, hq: inst.hq, decor: b.lay.decor, world: b.lay.world, ref: ref, ink: Math.round(pathLen(ref) * 1.3 + 70), target: Math.max(1, b.target), R: b.R, mode: mode || 'normaal', rows: b.lay.rows.map(function (r) { return r.arch; }), base: BASE };
  }

  var API = { WW: WW, WH: WH, BASE: BASE, HQP: HQP, LANES: LANES, NLEVELS: NLEVELS, MAXLV: MAXLV, SPEED: SPEED, TICK: TICK, MODES: MODES, BLAST_R: BLAST_R,
    startTroops: startTroops, power: power, coinMult: coinMult, upCost: upCost, expectedUp: expectedUp, strength: strength, levelReward: levelReward,
    getLevel: getLevel, createRun: createRun, tick: tick, runAll: runAll, result: result, armyR: armyR, enemyPos: enemyPos, pathLen: pathLen, segCircle: segCircle, dist: dist, fmt: fmt,
    generate: generate, validChoices: validChoices, finals: finals, allChoices: allChoices, routeFor: routeFor, evalRoute: evalRoute, build: build, instantiate: instantiate, layoutLevel: layoutLevel };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CFLogic = API;
})(typeof window !== 'undefined' ? window : globalThis);
