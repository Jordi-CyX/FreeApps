/* Pull the Pin – pure spellogica (geen DOM), ook testbaar in Node.
   Wereld: 320 x 480 eenheden. Een level is een bak met kamers; pinnen houden de inhoud tegen.
   Alles is een cirkeltje (munten, bommen, vijanden, lava- en waterkorrels) dat met vaste stapjes valt:
   1 tik = 1/60 s = 3 substappen. De simulatie is deterministisch, dus de oplosser (solve) en het spel doen exact hetzelfde.
   Regels: een pin wordt pas uitgetrokken als alles stilstaat ("settled"); tikt de speler eerder, dan wacht de pin in de rij. */
(function (root) {
  'use strict';
  var W = 320, H = 480, G = 1000, SUB = 3, DT = 1 / 180, VMAX = 900, WALL_R = 4, PIN_FRAMES = 18;
  var SLOP = 0.5, HERO_R = 15, HERO_HIT = 10, BOMB_V = 330, KILL_V = 360, BLAST = 64, CALM_D2 = 3 * 3, CALM_TICKS = 20, MAX_WAIT = 480;
  var RAD = { gold: 9, gray: 9, bomb: 10, enemy: 15, lava: 5, water: 5, stone: 5 };
  var IM = { gold: 1, gray: 1, bomb: 1, enemy: 0.45, lava: 2.5, water: 2.5, stone: 1.2 };
  var REST = { gold: 0.25, gray: 0.25, bomb: 0.1, enemy: 0.1, lava: 0, water: 0, stone: 0.05 };
  var FRIC = { gold: 0.996, gray: 0.996, bomb: 0.996, enemy: 0.99, lava: 0.996, water: 0.997, stone: 0.992 };
  var LIQ = { lava: 1, water: 1 };
  var CELL = 32, GC = Math.ceil(W / CELL) + 2, GR = Math.ceil(H / CELL) + 2;

  /* ---------- opbouw ---------- */
  function mkPart(t, x, y, id) { return { id: id, t: t, x: x, y: y, vx: 0, vy: 0, r: RAD[t], im: IM[t], dead: false, boom: false }; }
  function create(lv) {
    var st = { lv: lv, parts: [], pins: [], tick: 0, since: 0, calm: 0, collected: 0, need: 0, enemies: 0, status: 'play', why: '', pulls: [], ev: null, nid: 0, hit: 0 };
    lv.items.forEach(function (it) { st.parts.push(mkPart(it.t, it.x, it.y, st.nid++)); });
    (lv.liquids || []).forEach(function (q) { // vloeistof: korrels op een raster
      var dx = 9.6, dy = 8.6, row = 0;
      for (var y = q.y + q.h; y > q.y - 0.01; y -= dy, row++) for (var x = q.x + (row % 2 ? dx / 2 : 0); x < q.x + q.w + 0.01; x += dx) st.parts.push(mkPart(q.t, x, y, st.nid++));
    });
    st.parts.forEach(function (p) { if (p.t === 'gold' || p.t === 'gray') st.need++; if (p.t === 'enemy') st.enemies++; });
    lv.pins.forEach(function (p) { st.pins.push({ x1: p[0], y1: p[1], x2: p[2], y2: p[3], len: Math.sqrt((p[2] - p[0]) * (p[2] - p[0]) + (p[3] - p[1]) * (p[3] - p[1])), s: 0, state: 0 }); });
    st.sg = new Float64Array(4 * (lv.segs.length + lv.pins.length) + 4); st.nsg = 0;
    st.head = new Int32Array(GC * GR); st.next = new Int32Array(Math.max(64, st.parts.length + 8));
    buildSegs(st);
    return st;
  }
  function clone(st) {
    var c = { lv: st.lv, parts: new Array(st.parts.length), pins: new Array(st.pins.length), tick: st.tick, since: st.since, calm: st.calm, collected: st.collected, need: st.need, enemies: st.enemies, status: st.status, why: st.why, pulls: st.pulls.slice(), ev: null, nid: st.nid, hit: st.hit };
    for (var i = 0; i < st.parts.length; i++) { var p = st.parts[i]; c.parts[i] = { id: p.id, t: p.t, x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: p.r, im: p.im, dead: false, boom: false, rx: p.rx, ry: p.ry }; }
    for (var j = 0; j < st.pins.length; j++) { var q = st.pins[j]; c.pins[j] = { x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2, len: q.len, s: q.s, state: q.state }; }
    c.sg = new Float64Array(st.sg.length); c.nsg = 0; c.head = new Int32Array(GC * GR); c.next = new Int32Array(Math.max(64, st.parts.length + 8));
    buildSegs(c); return c;
  }
  function pinSeg(p) { var f = p.len ? p.s / p.len : 0; return [p.x1 + (p.x2 - p.x1) * f, p.y1 + (p.y2 - p.y1) * f, p.x2, p.y2]; }
  function buildSegs(st) { // statische wanden + pinnen die er nog zijn
    var sg = st.sg, n = 0, i, s = st.lv.segs;
    for (i = 0; i < s.length; i++) { sg[n++] = s[i][0]; sg[n++] = s[i][1]; sg[n++] = s[i][2]; sg[n++] = s[i][3]; }
    for (i = 0; i < st.pins.length; i++) if (st.pins[i].state < 2) { var q = pinSeg(st.pins[i]); sg[n++] = q[0]; sg[n++] = q[1]; sg[n++] = q[2]; sg[n++] = q[3]; }
    st.nsg = n / 4;
  }
  function pull(st, i) { var p = st.pins[i]; if (!p || p.state !== 0 || st.status !== 'play') return false; p.state = 1; st.pulls.push(i); st.since = 0; st.calm = 0; if (st.ev) st.ev.push({ k: 'pull', i: i }); return true; }
  function pinsLeft(st) { var o = []; for (var i = 0; i < st.pins.length; i++) if (st.pins[i].state === 0) o.push(i); return o; }
  function pinsMoving(st) { for (var i = 0; i < st.pins.length; i++) if (st.pins[i].state === 1) return true; return false; }
  function isSettled(st) { return !pinsMoving(st) && (st.calm >= CALM_TICKS || st.since >= MAX_WAIT); }

  /* ---------- reacties ---------- */
  function explode(st, b) {
    if (b.dead) return; b.dead = true;
    if (st.ev) st.ev.push({ k: 'boom', x: b.x, y: b.y });
    var h = st.lv.hero, dx = h.x - b.x, dy = h.y - b.y;
    if (st.status === 'play' && Math.sqrt(dx * dx + dy * dy) < BLAST + HERO_R) { st.status = 'lose'; st.why = 'bom'; }
    for (var i = 0; i < st.parts.length; i++) {
      var q = st.parts[i]; if (q.dead || q === b) continue;
      var ex = q.x - b.x, ey = q.y - b.y, d = Math.sqrt(ex * ex + ey * ey);
      if (d < BLAST + q.r) {
        if (q.t === 'enemy') { q.dead = true; if (st.ev) st.ev.push({ k: 'kill', x: q.x, y: q.y }); }
        else if (q.t === 'bomb') q.boom = true;
        var f = 1 - d / (BLAST + q.r), nx = d > 1e-6 ? ex / d : 0, ny = d > 1e-6 ? ey / d : -1, m = Math.min(1.6, q.im);
        q.vx += nx * 520 * f * m; q.vy += ny * 520 * f * m - 60 * f;
      }
    }
  }
  function killEnemy(st, e) { if (!e.dead) { e.dead = true; if (st.ev) st.ev.push({ k: 'kill', x: e.x, y: e.y }); } }
  function react(st, a, b, closing) { // a en b raken elkaar met sluitsnelheid 'closing'
    var ta = a.t, tb = b.t, tmp;
    if (ta > tb) { tmp = a; a = b; b = tmp; ta = a.t; tb = b.t; } // vaste volgorde (alfabetisch)
    // alfabetisch: bomb < enemy < gold < gray < lava < stone < water
    if (ta === 'gold' && tb === 'gray') { b.t = 'gold'; if (st.ev) st.ev.push({ k: 'gild', x: b.x, y: b.y }); return; }
    if (ta === 'lava' && tb === 'water') { a.t = 'stone'; b.t = 'stone'; a.im = b.im = IM.stone; if (st.ev) st.ev.push({ k: 'stone', x: a.x, y: a.y }); return; }
    if (ta === 'bomb' || tb === 'bomb') {
      var bm = ta === 'bomb' ? a : b, o = bm === a ? b : a;
      if (o.t === 'lava') { bm.boom = true; return; }
      if (!LIQ[o.t] && closing > BOMB_V) { bm.boom = true; if (o.t === 'bomb') o.boom = true; if (o.t === 'enemy') killEnemy(st, o); }
      return;
    }
    if (ta === 'enemy' || tb === 'enemy') {
      var en = ta === 'enemy' ? a : b, ot = en === a ? b : a;
      if (ot.t === 'lava') killEnemy(st, en);
      else if (!LIQ[ot.t] && ot.t !== 'enemy' && closing > KILL_V) killEnemy(st, en);
    }
  }

  /* ---------- één substap ---------- */
  function step(st) {
    var parts = st.parts, n = parts.length, i, j, p, q, iter, sg = st.sg, ns = st.nsg, head = st.head, next = st.next, h = st.lv.hero;
    for (i = 0; i < n; i++) {
      p = parts[i]; if (p.dead) continue;
      p.vy += G * DT; var sp2 = p.vx * p.vx + p.vy * p.vy;
      if (sp2 > VMAX * VMAX) { var k = VMAX / Math.sqrt(sp2); p.vx *= k; p.vy *= k; }
      p.x += p.vx * DT; p.y += p.vy * DT;
    }
    for (iter = 0; iter < 2; iter++) {
      // raster
      head.fill(-1);
      for (i = 0; i < n; i++) { p = parts[i]; if (p.dead) continue; var cx = ((p.x / CELL) | 0) + 1, cy = ((p.y / CELL) | 0) + 1; if (cx < 0) cx = 0; else if (cx >= GC) cx = GC - 1; if (cy < 0) cy = 0; else if (cy >= GR) cy = GR - 1; var c = cy * GC + cx; next[i] = head[c]; head[c] = i; p.cell = c; }
      for (i = 0; i < n; i++) {
        p = parts[i]; if (p.dead) continue; var pc = p.cell;
        for (var oy = -GC; oy <= GC; oy += GC) for (var ox = -1; ox <= 1; ox++) {
          var cc = pc + oy + ox; if (cc < 0 || cc >= GC * GR) continue;
          for (j = head[cc]; j >= 0; j = next[j]) {
            if (j <= i) continue; q = parts[j]; if (q.dead) continue;
            var dx = q.x - p.x, dy = q.y - p.y, rr = p.r + q.r, d2 = dx * dx + dy * dy;
            if (d2 >= rr * rr) continue;
            var d = Math.sqrt(d2), nx, ny; if (d < 1e-6) { nx = 0; ny = -1; d = 0; } else { nx = dx / d; ny = dy / d; }
            var w = p.im + q.im, pen = Math.max(0, rr - d - SLOP) * 0.8;
            p.x -= nx * pen * p.im / w; p.y -= ny * pen * p.im / w; q.x += nx * pen * q.im / w; q.y += ny * pen * q.im / w;
            var vn = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
            if (vn < 0) {
              if (iter === 0) react(st, p, q, -vn);
              var e = -vn > 45 ? Math.min(REST[p.t], REST[q.t]) : 0, jm = -(1 + e) * vn / w;
              p.vx -= jm * p.im * nx; p.vy -= jm * p.im * ny; q.vx += jm * q.im * nx; q.vy += jm * q.im * ny;
            } else if (iter === 0) react(st, p, q, 0);
          }
        }
      }
      // statische wanden en pinnen + held
      for (i = 0; i < n; i++) {
        p = parts[i]; if (p.dead) continue; var rr2 = p.r + WALL_R;
        for (var s = 0; s < ns; s++) {
          var o = s * 4, ax = sg[o], ay = sg[o + 1], bx = sg[o + 2], by = sg[o + 3];
          if ((p.x < ax - rr2 && p.x < bx - rr2) || (p.x > ax + rr2 && p.x > bx + rr2) || (p.y < ay - rr2 && p.y < by - rr2) || (p.y > ay + rr2 && p.y > by + rr2)) continue;
          var sx = bx - ax, sy = by - ay, l2 = sx * sx + sy * sy, t = l2 > 0 ? ((p.x - ax) * sx + (p.y - ay) * sy) / l2 : 0; if (t < 0) t = 0; else if (t > 1) t = 1;
          var ddx = p.x - (ax + t * sx), ddy = p.y - (ay + t * sy), dd2 = ddx * ddx + ddy * ddy;
          if (dd2 >= rr2 * rr2) continue;
          var dd = Math.sqrt(dd2), mx, my; if (dd < 1e-6) { mx = 0; my = -1; dd = 0; } else { mx = ddx / dd; my = ddy / dd; }
          p.x += mx * (rr2 - dd); p.y += my * (rr2 - dd);
          var vn2 = p.vx * mx + p.vy * my;
          if (vn2 < 0) {
            if (p.t === 'bomb' && -vn2 > BOMB_V && iter === 0) p.boom = true;
            var e2 = -vn2 > 45 ? REST[p.t] : 0, tx = p.vx - vn2 * mx, ty = p.vy - vn2 * my, f = FRIC[p.t];
            p.vx = tx * f - e2 * vn2 * mx; p.vy = ty * f - e2 * vn2 * my;
          }
        }
        if (p.t !== 'gold' && p.t !== 'lava' && p.t !== 'enemy') { // held als vaste cirkel
          var hx = p.x - h.x, hy = p.y - h.y, hr = HERO_R + p.r, hd2 = hx * hx + hy * hy;
          if (hd2 < hr * hr) {
            var hd = Math.sqrt(hd2) || 0.001, hnx = hx / hd, hny = hy / hd; p.x += hnx * (hr - hd); p.y += hny * (hr - hd);
            var hv = p.vx * hnx + p.vy * hny; if (hv < 0) { if (p.t === 'bomb' && iter === 0) p.boom = true; p.vx -= 1.1 * hv * hnx; p.vy -= 1.1 * hv * hny; }
          }
        }
      }
    }
    // bommen laten ontploffen (ketting)
    for (var again = 0; again < 6; again++) {
      var any = false;
      for (i = 0; i < n; i++) { p = parts[i]; if (p.boom && !p.dead) { explode(st, p); any = true; } }
      if (!any) break;
    }
  }

  /* ---------- één tik (1/60 s) ---------- */
  function tick(st) {
    if (st.status !== 'play' || isSettled(st)) return; // alles staat stil: de wereld bevriest tot de volgende pin
    st.tick++; st.since++;
    var pn = st.pins, i, p;
    for (i = 0; i < pn.length; i++) if (pn[i].state === 1) { pn[i].s += pn[i].len / PIN_FRAMES; if (pn[i].s >= pn[i].len - 1e-9) { pn[i].state = 2; pn[i].s = pn[i].len; } }
    buildSegs(st);
    for (var s = 0; s < SUB; s++) step(st);
    var parts = st.parts, h = st.lv.hero, bk = st.lv.bucket, vmax2 = 0, live = 0;
    for (i = 0; i < parts.length; i++) {
      p = parts[i]; if (p.dead) continue;
      var dx = p.x - h.x, dy = p.y - h.y, d = Math.sqrt(dx * dx + dy * dy);
      if (st.status === 'play') {
        if (p.t === 'lava' && d < HERO_R + p.r + 1) { st.status = 'lose'; st.why = 'lava'; }
        else if (p.t === 'enemy' && d < HERO_R + p.r + 1) { st.status = 'lose'; st.why = 'vijand'; }
      }
      if (p.t === 'gold' && (d < HERO_R + HERO_HIT || (bk && p.x > bk.x && p.x < bk.x + bk.w && p.y > bk.y && p.y < bk.y + bk.h))) { p.dead = true; st.collected++; if (st.ev) st.ev.push({ k: 'coin', x: p.x, y: p.y }); continue; }
      if (p.rx === undefined) { p.rx = p.x; p.ry = p.y; } var mx = p.x - p.rx, my = p.y - p.ry, v2 = mx * mx + my * my; if (v2 > vmax2) vmax2 = v2;
    }
    var alive = [], en = 0;
    for (i = 0; i < parts.length; i++) { p = parts[i]; if (!p.dead) { alive.push(p); if (p.t === 'enemy') en++; } }
    if (alive.length !== parts.length) { st.parts = alive; }
    st.enemies = en;
    if (vmax2 < CALM_D2) st.calm++; else { st.calm = 0; for (i = 0; i < parts.length; i++) { parts[i].rx = parts[i].x; parts[i].ry = parts[i].y; } }
    if (st.status === 'play' && st.collected >= st.need && en === 0) { st.status = 'win'; st.why = ''; }
    else if (st.status === 'play' && isSettled(st) && pinsLeft(st).length === 0) { st.status = 'lose'; st.why = 'vast'; }
  }
  function settle(st, maxTicks) { var n = 0, lim = maxTicks || 2000; while (st.status === 'play' && !isSettled(st) && n++ < lim) tick(st); return st; }

  /* ---------- oplosser ---------- */
  // Zoekt alle pin-volgordes (alles komt tot rust tussen twee pinnen). opts.first: stop na de eerste oplossing; opts.maxLen: maximale diepte.
  function solveFrom(st0, opts) {
    opts = opts || {};
    var res = { solvable: false, best: null, wins: 0, ends: 0, nodes: 0, solutions: [] }, cap = opts.maxNodes || 1e9, stop = false;
    function rec(st, seq, maxLen) {
      var avail = pinsLeft(st); if (!avail.length) { res.ends++; return; }
      for (var k = 0; k < avail.length && !stop; k++) {
        if (res.nodes >= cap) { stop = true; res.capped = true; return; }
        var c = clone(st); pull(c, avail[k]); settle(c); res.nodes++;
        var sq = seq.concat([avail[k]]);
        if (c.status === 'win') { res.wins++; res.ends++; res.solvable = true; if (!res.best || sq.length < res.best.length) res.best = sq; if (opts.keep) res.solutions.push(sq); if (opts.first) stop = true; }
        else if (c.status === 'lose') res.ends++;
        else if (sq.length < maxLen) rec(c, sq, maxLen); else res.ends++;
      }
    }
    var np = pinsLeft(st0).length;
    if (opts.deepening) { for (var L = 1; L <= np && !res.solvable && !res.capped; L++) { stop = false; res.nodes = 0; rec(st0, [], L); } }
    else rec(st0, [], opts.maxLen || np);
    return res;
  }
  function solve(lv, opts) { var st = create(lv); settle(st); if (st.status !== 'play') return { solvable: st.status === 'win', best: [], wins: 0, ends: 0, nodes: 0, solutions: [], startStatus: st.status }; return solveFrom(st, opts); }
  function replay(lv, seq) { var st = create(lv); settle(st); for (var i = 0; i < seq.length && st.status === 'play'; i++) { pull(st, seq[i]); settle(st); } return st; }
  function stars(par, pulls) { return pulls <= par ? 3 : pulls <= par + 1 ? 2 : 1; }

  var API = { W: W, H: H, RAD: RAD, HERO_R: HERO_R, BLAST: BLAST, WALL_R: WALL_R, PIN_FRAMES: PIN_FRAMES, create: create, clone: clone, tick: tick, pull: pull, settle: settle, isSettled: isSettled, pinsLeft: pinsLeft, pinsMoving: pinsMoving,
    pinSeg: pinSeg, solve: solve, solveFrom: solveFrom, replay: replay, stars: stars, mkPart: mkPart };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PTLogic = API;
})(typeof window !== 'undefined' ? window : globalThis);
