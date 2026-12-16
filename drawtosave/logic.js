/* Draw to Save – CyX Arcade. DOM-vrije spelregels + zelfgemaakte 2D-physics (vaste tijdstap, deterministisch).
   Wereld: 360 x 560 eenheden, y wijst omlaag. De getekende lijn is één star lichaam (rij cirkels, straal LR) met zwaartekracht;
   terrein is statisch (polygonen), bijen zijn stuurbare agents die om de lijn en het terrein heen glijden. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DTSLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var WW = 360, WH = 560, DT = 1 / 120, GRAV = 1000, LR = 3.5, BR = 4.5, DOGR = 14, SPACING = 5, DURATION = 10, MINLEN = 24;
  var STING = DOGR + BR - 2; // afstand (bij-midden tot hond-midden) waarbij een bij steekt
  var CS = 10, COLS = Math.ceil(WW / CS), ROWS = Math.ceil(WH / CS);

  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- meetkunde ---------- */
  function makePoly(flat, kind) {
    var n = flat.length / 2, w = new Float64Array(flat), S = 0;
    for (var i = 0; i < n; i++) { var j = (i + 1) % n; S += w[2 * i] * w[2 * j + 1] - w[2 * j] * w[2 * i + 1]; }
    return bboxOf({ w: w, loc: kind === 2 ? new Float64Array(flat) : null, n: n, sgn: S >= 0 ? 1 : -1, kind: kind, vx: 0, vy: 0, bb: [0, 0, 0, 0], mv: null });
  }
  function bboxOf(p) { var w = p.w, a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (var i = 0; i < p.n; i++) { var x = w[2 * i], y = w[2 * i + 1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } p.bb = [a, b, c, d]; return p; }
  function pip(x, y, p) {
    var w = p.w, n = p.n, c = false;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = w[2 * i], yi = w[2 * i + 1], xj = w[2 * j], yj = w[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  var RNX = 0, RNY = 0, RDEP = 0, RQX = 0, RQY = 0;
  // cirkel (px,py,r) tegen polygoon; zet RNX/RNY (normaal van terrein naar cirkel) en RDEP (indringing)
  function circlePoly(px, py, r, p) {
    var b = p.bb; if (px + r < b[0] || px - r > b[2] || py + r < b[1] || py - r > b[3]) return false;
    var w = p.w, n = p.n, best = 1e18, bi = 0, bqx = 0, bqy = 0;
    for (var i = 0; i < n; i++) {
      var j = i + 1 === n ? 0 : i + 1, ax = w[2 * i], ay = w[2 * i + 1], dx = w[2 * j] - ax, dy = w[2 * j + 1] - ay, l2 = dx * dx + dy * dy;
      var t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var qx = ax + t * dx, qy = ay + t * dy, ex = px - qx, ey = py - qy, d2 = ex * ex + ey * ey;
      if (d2 < best) { best = d2; bi = i; bqx = qx; bqy = qy; }
    }
    var inside = pip(px, py, p);
    if (!inside && best >= r * r) return false;
    var j2 = bi + 1 === n ? 0 : bi + 1, ex2 = w[2 * j2] - w[2 * bi], ey2 = w[2 * j2 + 1] - w[2 * bi + 1], el = Math.sqrt(ex2 * ex2 + ey2 * ey2) || 1;
    var d = Math.sqrt(best);
    if (inside) { RNX = ey2 / el * p.sgn; RNY = -ex2 / el * p.sgn; RDEP = d + r; }
    else if (d > 1e-6) { RNX = (px - bqx) / d; RNY = (py - bqy) / d; RDEP = r - d; }
    else { RNX = ey2 / el * p.sgn; RNY = -ex2 / el * p.sgn; RDEP = r; }
    RQX = bqx; RQY = bqy; return true;
  }
  function segSegHit(ax, ay, bx, by, cx, cy, dx, dy) {
    var d1x = bx - ax, d1y = by - ay, d2x = dx - cx, d2y = dy - cy, den = d1x * d2y - d1y * d2x;
    if (Math.abs(den) < 1e-12) return false;
    var t = ((cx - ax) * d2y - (cy - ay) * d2x) / den, u = ((cx - ax) * d1y - (cy - ay) * d1x) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  }
  function ptSegDist2(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    var qx = ax + t * dx - px, qy = ay + t * dy - py; RQX = ax + t * dx; RQY = ay + t * dy; return qx * qx + qy * qy;
  }
  // ligt het lijnstuk a-b (met dikte) in/tegen een polygoon?
  function segTouchesPoly(ax, ay, bx, by, m, p) {
    var b = p.bb, mnx = Math.min(ax, bx) - m, mxx = Math.max(ax, bx) + m, mny = Math.min(ay, by) - m, mxy = Math.max(ay, by) + m;
    if (mxx < b[0] || mnx > b[2] || mxy < b[1] || mny > b[3]) return false;
    if (pip(ax, ay, p) || pip(bx, by, p)) return true;
    var w = p.w, n = p.n;
    for (var i = 0; i < n; i++) {
      var j = i + 1 === n ? 0 : i + 1, cx = w[2 * i], cy = w[2 * i + 1], dx = w[2 * j], dy = w[2 * j + 1];
      if (segSegHit(ax, ay, bx, by, cx, cy, dx, dy)) return true;
      if (ptSegDist2(ax, ay, cx, cy, dx, dy) < m * m || ptSegDist2(bx, by, cx, cy, dx, dy) < m * m || ptSegDist2(cx, cy, ax, ay, bx, by) < m * m || ptSegDist2(dx, dy, ax, ay, bx, by) < m * m) return true;
    }
    return false;
  }

  /* ---------- niveau -> statische wereld ---------- */
  function moverOffset(m, t) {
    var k = (1 - Math.cos(2 * Math.PI * t / m.per)) / 2, kv = Math.PI / m.per * Math.sin(2 * Math.PI * t / m.per);
    return { x: m.ax * k, y: m.ay * k, vx: m.ax * kv, vy: m.ay * kv };
  }
  function setMover(p, m, t) {
    var o = moverOffset(m, t), l = p.loc, w = p.w;
    for (var i = 0; i < p.n; i++) { w[2 * i] = l[2 * i] + o.x; w[2 * i + 1] = l[2 * i + 1] + o.y; }
    p.vx = o.vx; p.vy = o.vy; bboxOf(p); return o;
  }
  function buildWorld(lv) {
    var polys = [], i;
    (lv.solids || []).forEach(function (f) { polys.push(makePoly(f, 0)); });
    (lv.spikes || []).forEach(function (s) { polys.push(makePoly(spikePoly(s), 1)); });
    (lv.movers || []).forEach(function (m, k) { var p = makePoly(m.poly, 2); p.mv = m; p.mi = k; setMover(p, m, 0); polys.push(p); });
    polys.mover = polys.filter(function (p) { return p.kind === 2; });
    return polys;
  }
  // zaagtand-polygoon voor een spijkerstrook {x,y,w,h,dir}
  function spikePoly(s) {
    var tw = 10, n = Math.max(1, Math.round(s.w / tw)), t = s.w / n, f = [], i, dn = s.dir === 'down';
    for (i = 0; i < n; i++) { f.push(s.x + i * t, dn ? s.y : s.y + s.h, s.x + (i + 0.5) * t, dn ? s.y + s.h : s.y, s.x + (i + 1) * t, dn ? s.y : s.y + s.h); }
    // dikke basis zodat de strook massief is
    if (dn) f.push(s.x + s.w, s.y - 10, s.x, s.y - 10); else f.push(s.x + s.w, s.y + s.h + 10, s.x, s.y + s.h + 10);
    return f;
  }

  /* ---------- looproute-veld (BFS rond terrein, richting hond) ---------- */
  function fieldFor(lv) {
    if (lv._field) return lv._field;
    var polys = buildWorld(lv).filter(function (p) { return p.kind === 0; }), N = COLS * ROWS, dist = new Float32Array(N), blocked = new Uint8Array(N), i, x, y;
    for (i = 0; i < N; i++) dist[i] = 1e9;
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      var cx = (x + 0.5) * CS, cy = (y + 0.5) * CS, bl = 0;
      for (i = 0; i < polys.length; i++) if (circlePoly(cx, cy, 7, polys[i])) { bl = 1; break; }
      blocked[y * COLS + x] = bl;
    }
    var q = [], inq = new Uint8Array(N);
    lv.dogs.forEach(function (d) { var gx = Math.max(0, Math.min(COLS - 1, Math.floor(d.x / CS))), gy = Math.max(0, Math.min(ROWS - 1, Math.floor(d.y / CS))), k = gy * COLS + gx; dist[k] = 0; blocked[k] = 0; q.push(k); inq[k] = 1; });
    var dx8 = [1, -1, 0, 0, 1, 1, -1, -1], dy8 = [0, 0, 1, -1, 1, -1, 1, -1], wt = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
    for (var h = 0; h < q.length; h++) {
      var k = q[h], kx = k % COLS, ky = (k / COLS) | 0; inq[k] = 0;
      for (var d = 0; d < 8; d++) {
        var nx = kx + dx8[d], ny = ky + dy8[d]; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        var nk = ny * COLS + nx; if (blocked[nk]) continue;
        if (d >= 4 && (blocked[ky * COLS + nx] || blocked[ny * COLS + kx])) continue;
        var nd = dist[k] + wt[d]; if (nd < dist[nk] - 1e-6) { dist[nk] = nd; if (!inq[nk]) { inq[nk] = 1; q.push(nk); } }
      }
    }
    lv._field = { dist: dist, blocked: blocked };
    return lv._field;
  }

  /* ---------- lijn (pen-streek) ---------- */
  function clampPt(p) { return { x: Math.max(0, Math.min(WW, p.x)), y: Math.max(0, Math.min(WH, p.y)) }; }
  function pathLength(pts) { var L = 0; for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return L; }
  // gelijkmatig hersamplen (SPACING) zodat de physics-cirkels aaneensluiten
  function resample(pts) {
    var out = [], L = pathLength(pts); if (!pts.length) return out;
    out.push({ x: pts[0].x, y: pts[0].y }); if (L < 1e-6) return out;
    var n = Math.max(1, Math.ceil(L / SPACING)), step = L / n, acc = 0, seg = 1, k = 1;
    var px = pts[0].x, py = pts[0].y, target = step;
    // loop langs de polylijn
    var run = 0;
    for (var i = 1; i < pts.length && k <= n; i++) {
      var ax = pts[i - 1].x, ay = pts[i - 1].y, bx = pts[i].x, by = pts[i].y, sl = Math.hypot(bx - ax, by - ay);
      while (k <= n && run + sl >= k * step - 1e-9) { var t = sl > 0 ? (k * step - run) / sl : 0; out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t }); k++; }
      run += sl;
    }
    while (out.length < n + 1) out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
    return out;
  }
  // mag een stukje lijn a->b getekend worden (niet door terrein heen)?
  function canDraw(lv, a, b) {
    var ps = lv._dpolys || (lv._dpolys = buildWorld(lv));
    for (var i = 0; i < ps.length; i++) if (segTouchesPoly(a.x, a.y, b.x, b.y, LR + 0.5, ps[i])) return false;
    return true;
  }
  function stars(level, used) { var par = level.par; return used <= par * 1.3 ? 3 : used <= par * 1.8 ? 2 : 1; }

  /* ---------- simulatie ---------- */
  function createSim(lv, stroke, seed) {
    var polys = buildWorld(lv), rnd = mulberry(1000 + lv.n * 7919 + (seed || 0) * 104729), s = {
      lv: lv, t: 0, status: 'run', polys: polys, body: null, bees: [], dogs: [], events: [], rnd: rnd, hit: -1, alive: 0, endT: 0, contacts: 0, field: fieldFor(lv)
    };
    lv.dogs.forEach(function (d) { s.dogs.push({ x: d.x, y: d.y, bx: d.x, by: d.y, m: d.m === undefined ? -1 : d.m }); });
    if (stroke && stroke.length > 1) {
      var pts = resample(stroke), n = pts.length, cx = 0, cy = 0, i;
      for (i = 0; i < n; i++) { cx += pts[i].x; cy += pts[i].y; } cx /= n; cy /= n;
      var lx = new Float64Array(n), ly = new Float64Array(n), I = 0;
      for (i = 0; i < n; i++) { lx[i] = pts[i].x - cx; ly[i] = pts[i].y - cy; I += lx[i] * lx[i] + ly[i] * ly[i]; }
      s.body = { x: cx, y: cy, a: 0, vx: 0, vy: 0, w: 0, n: n, lx: lx, ly: ly, wx: new Float64Array(n), wy: new Float64Array(n), invM: 1 / n, invI: 1 / Math.max(I, 50), gone: false, ink: pathLength(pts) };
      transformBody(s.body);
    }
    var cnt = lv.bees || 8;
    for (var k = 0; k < cnt; k++) s.bees.push({ x: lv.hive.x, y: lv.hive.y, vx: 0, vy: 0, rel: 0.25 + k * 0.11, on: false, dead: false, ph: rnd() * 6.28, spd: (lv.speed || 90) * (0.88 + rnd() * 0.24), wob: 0.35 + rnd() * 0.35 });
    s.alive = cnt; return s;
  }
  function transformBody(b) { var c = Math.cos(b.a), sn = Math.sin(b.a); for (var i = 0; i < b.n; i++) { b.wx[i] = b.x + b.lx[i] * c - b.ly[i] * sn; b.wy[i] = b.y + b.lx[i] * sn + b.ly[i] * c; } }

  var C = { n: 0, rx: [], ry: [], nx: [], ny: [], dep: [], pvx: [], pvy: [], jn: [], jt: [], mN: [], mT: [], bias: [] };
  function stepBody(s) {
    var b = s.body; if (!b || b.gone) return; var dt = DT, lv = s.lv, i, p, k;
    b.vy += GRAV * dt; transformBody(b);
    // water: remt de lijn af
    var water = lv.water || [], wet = 0;
    for (k = 0; k < water.length; k++) { var W = water[k]; if (b.x > W.x && b.x < W.x + W.w && b.y > W.y && b.y < W.y + W.h) wet = 1; }
    if (wet) { var damp = Math.max(0, 1 - 5 * dt); b.vx *= damp; b.vy *= damp; b.w *= damp; b.vy -= GRAV * dt * 0.6; }
    // contacten
    var nc = 0;
    for (i = 0; i < b.n; i++) {
      var px = b.wx[i], py = b.wy[i];
      for (k = 0; k < s.polys.length; k++) {
        p = s.polys[k]; if (!circlePoly(px, py, LR, p)) continue;
        C.rx[nc] = px - b.x; C.ry[nc] = py - b.y; C.nx[nc] = RNX; C.ny[nc] = RNY; C.dep[nc] = RDEP; C.pvx[nc] = p.vx; C.pvy[nc] = p.vy; C.jn[nc] = 0; C.jt[nc] = 0;
        var rn = C.rx[nc] * RNY - C.ry[nc] * RNX, rt = C.rx[nc] * RNX + C.ry[nc] * RNY; // r x n, r x t (t = (-ny,nx))
        C.mN[nc] = 1 / (b.invM + b.invI * rn * rn); C.mT[nc] = 1 / (b.invM + b.invI * rt * rt);
        C.bias[nc] = 0.2 / dt * Math.max(0, Math.min(RDEP, 5) - 0.4); nc++;
      }
    }
    s.contacts = nc;
    for (var it = 0; it < 14; it++) for (i = 0; i < nc; i++) {
      var rx = C.rx[i], ry = C.ry[i], nx = C.nx[i], ny = C.ny[i];
      var dvx = b.vx - b.w * ry - C.pvx[i], dvy = b.vy + b.w * rx - C.pvy[i];
      var vn = dvx * nx + dvy * ny, dPn = C.mN[i] * (C.bias[i] - vn), old = C.jn[i], nw = Math.max(0, old + dPn); dPn = nw - old; C.jn[i] = nw;
      var Px = dPn * nx, Py = dPn * ny; b.vx += Px * b.invM; b.vy += Py * b.invM; b.w += b.invI * (rx * Py - ry * Px);
      dvx = b.vx - b.w * ry - C.pvx[i]; dvy = b.vy + b.w * rx - C.pvy[i];
      var vt = dvx * -ny + dvy * nx, dPt = -C.mT[i] * vt, mx = 0.75 * C.jn[i], ot = C.jt[i], nt = Math.max(-mx, Math.min(mx, ot + dPt)); dPt = nt - ot; C.jt[i] = nt;
      Px = dPt * -ny; Py = dPt * nx; b.vx += Px * b.invM; b.vy += Py * b.invM; b.w += b.invI * (rx * Py - ry * Px);
    }
    b.w *= 1 - 0.4 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; transformBody(b);
    if (b.y > WH + 400 || b.x < -400 || b.x > WW + 400) b.gone = true;
  }

  function losClear(s, x1, y1, x2, y2) {
    for (var k = 0; k < s.polys.length; k++) {
      var p = s.polys[k]; if (p.kind === 1) continue; var b = p.bb;
      if (Math.max(x1, x2) < b[0] || Math.min(x1, x2) > b[2] || Math.max(y1, y2) < b[1] || Math.min(y1, y2) > b[3]) continue;
      var w = p.w, n = p.n;
      for (var i = 0; i < n; i++) { var j = i + 1 === n ? 0 : i + 1; if (segSegHit(x1, y1, x2, y2, w[2 * i], w[2 * i + 1], w[2 * j], w[2 * j + 1])) return false; }
    }
    return true;
  }
  function nearestDog(s, x, y) { var bi = 0, bd = 1e18; for (var i = 0; i < s.dogs.length; i++) { var d = (s.dogs[i].x - x) * (s.dogs[i].x - x) + (s.dogs[i].y - y) * (s.dogs[i].y - y); if (d < bd) { bd = d; bi = i; } } return bi; }
  function beeDir(s, bee) {
    var di = nearestDog(s, bee.x, bee.y), dog = s.dogs[di], dx = dog.x - bee.x, dy = dog.y - bee.y, dl = Math.hypot(dx, dy) || 1;
    if (losClear(s, bee.x, bee.y, dog.x, dog.y)) return [dx / dl, dy / dl];
    var f = s.field, gx = Math.max(0, Math.min(COLS - 1, Math.floor(bee.x / CS))), gy = Math.max(0, Math.min(ROWS - 1, Math.floor(bee.y / CS))), k = gy * COLS + gx;
    var best = f.dist[k], bx = -1, by = -1;
    for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue; var nx = gx + ox, ny = gy + oy; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      var d = f.dist[ny * COLS + nx]; if (d < best) { best = d; bx = nx; by = ny; }
    }
    if (bx < 0) return [dx / dl, dy / dl];
    var tx = (bx + 0.5) * CS - bee.x, ty = (by + 0.5) * CS - bee.y, tl = Math.hypot(tx, ty) || 1; return [tx / tl, ty / tl];
  }

  function stepBees(s) {
    var dt = DT, lv = s.lv, b = s.body, water = lv.water || [], i, k, j;
    for (i = 0; i < s.bees.length; i++) {
      var bee = s.bees[i]; if (bee.dead) continue;
      if (!bee.on) { if (s.t >= bee.rel) { bee.on = true; bee.x = lv.hive.x + (s.rnd() - 0.5) * 8; bee.y = lv.hive.y + (s.rnd() - 0.2) * 8; bee.vx = (s.rnd() - 0.5) * 80; bee.vy = 20 + s.rnd() * 30; } else continue; }
      var d = beeDir(s, bee), per = Math.sin(s.t * 3.1 + bee.ph) * bee.wob, ux = d[0] - d[1] * per, uy = d[1] + d[0] * per, ul = Math.hypot(ux, uy) || 1;
      var kk = Math.min(1, 6 * dt); bee.vx += (ux / ul * bee.spd - bee.vx) * kk; bee.vy += (uy / ul * bee.spd - bee.vy) * kk;
      bee.x += bee.vx * dt; bee.y += bee.vy * dt;
      // terrein (vast/bewegend) en spijkers
      for (k = 0; k < s.polys.length; k++) {
        var p = s.polys[k]; if (!circlePoly(bee.x, bee.y, BR, p)) continue;
        if (p.kind === 1) { bee.dead = true; s.alive--; s.events.push({ t: s.t, e: 'die', x: bee.x, y: bee.y }); break; }
        bee.x += RNX * RDEP; bee.y += RNY * RDEP; var vr = (bee.vx - p.vx) * RNX + (bee.vy - p.vy) * RNY; if (vr < 0) { bee.vx -= vr * RNX; bee.vy -= vr * RNY; }
      }
      if (bee.dead) continue;
      for (k = 0; k < water.length; k++) { var W = water[k]; if (bee.x > W.x && bee.x < W.x + W.w && bee.y > W.y && bee.y < W.y + W.h) { bee.dead = true; s.alive--; s.events.push({ t: s.t, e: 'splash', x: bee.x, y: bee.y }); break; } }
      if (bee.dead) continue;
      // de getekende lijn: capsules tussen opeenvolgende punten
      if (b && !b.gone) {
        var R = LR + BR, R2 = R * R;
        if (Math.abs(bee.x - b.x) < 400) for (j = 0; j < b.n; j++) {
          var ax = b.wx[j], ay = b.wy[j], bx2 = j + 1 < b.n ? b.wx[j + 1] : ax, by2 = j + 1 < b.n ? b.wy[j + 1] : ay;
          var d2 = ptSegDist2(bee.x, bee.y, ax, ay, bx2, by2); if (d2 >= R2) continue;
          var dd = Math.sqrt(d2), nx = 0, ny = -1; if (dd > 1e-6) { nx = (bee.x - RQX) / dd; ny = (bee.y - RQY) / dd; }
          bee.x += nx * (R - dd); bee.y += ny * (R - dd);
          var lvx = b.vx - b.w * (RQY - b.y), lvy = b.vy + b.w * (RQX - b.x), vr2 = (bee.vx - lvx) * nx + (bee.vy - lvy) * ny; if (vr2 < 0) { bee.vx -= vr2 * nx; bee.vy -= vr2 * ny; }
        }
      }
      bee.x = Math.max(-30, Math.min(WW + 30, bee.x)); bee.y = Math.max(-60, Math.min(WH + 30, bee.y));
      for (k = 0; k < s.dogs.length; k++) { var dg = s.dogs[k]; if ((bee.x - dg.x) * (bee.x - dg.x) + (bee.y - dg.y) * (bee.y - dg.y) < STING * STING) { s.status = 'lose'; s.hit = k; s.endT = s.t; s.events.push({ t: s.t, e: 'sting', x: bee.x, y: bee.y }); return; } }
    }
    // zwerm: lichte onderlinge afstoting zodat bijen niet op één punt klonteren
    for (i = 0; i < s.bees.length; i++) {
      var a = s.bees[i]; if (!a.on || a.dead) continue;
      for (j = i + 1; j < s.bees.length; j++) { var c = s.bees[j]; if (!c.on || c.dead) continue; var ex = a.x - c.x, ey = a.y - c.y, e2 = ex * ex + ey * ey; if (e2 < 49 && e2 > 1e-6) { var el = Math.sqrt(e2), push = (7 - el) * 0.15; a.vx += ex / el * push * 20 * dt; a.vy += ey / el * push * 20 * dt; c.vx -= ex / el * push * 20 * dt; c.vy -= ey / el * push * 20 * dt; } }
    }
  }

  function stepSim(s) {
    if (s.status !== 'run') return;
    var i, p, dg;
    for (i = 0; i < s.polys.length; i++) { p = s.polys[i]; if (p.mv) setMover(p, p.mv, s.t); }
    for (i = 0; i < s.dogs.length; i++) { dg = s.dogs[i]; if (dg.m >= 0) { var mp = s.polys.mover[dg.m]; var o = moverOffset(mp.mv, s.t); dg.x = dg.bx + o.x; dg.y = dg.by + o.y; } }
    stepBody(s); stepBees(s);
    s.t += DT;
    if (s.status !== 'run') return;
    if (s.alive <= 0) { s.status = 'win'; s.endT = s.t; return; }
    if (s.t >= DURATION) { s.status = 'win'; s.endT = s.t; }
  }
  function runAll(s, maxT) { var n = Math.ceil((maxT || (DURATION + 2)) / DT); for (var i = 0; i < n && s.status === 'run'; i++) stepSim(s); return s; }

  return { WW: WW, WH: WH, DT: DT, LR: LR, BR: BR, DOGR: DOGR, SPACING: SPACING, DURATION: DURATION, MINLEN: MINLEN, STING: STING, createSim: createSim, stepSim: stepSim, runAll: runAll, resample: resample, pathLength: pathLength, canDraw: canDraw, clampPt: clampPt, stars: stars, spikePoly: spikePoly, buildWorld: buildWorld, segTouchesPoly: segTouchesPoly, ptSegDist2: ptSegDist2, pip: pip, makePoly: makePoly, moverOffset: moverOffset, mulberry: mulberry };
});
