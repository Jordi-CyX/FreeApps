// Stack Up – spelregels zonder DOM (werkt in browser en Node).
(function (root) {
  'use strict';
  var STEP = 1 / 120;
  var BLOCK_H = 36;            // hoogte van een blok (wereld-eenheden)
  var WORLD_H = 640;           // wereldhoogte is altijd 640; breedte volgt het scherm
  var PERFECT = 6;             // afwijking (eenheden) die nog als perfect telt
  var REGAIN = 8;              // breedte die terugkomt na 3 perfecte drops op rij
  var MEDALS = [10, 25, 50, 100];

  function startWidth(w) { return Math.min(170, w * 0.46); }
  function speedFor(score) { return Math.min(430, 150 + score * 7); }

  function create(width) {
    var sw = startWidth(width);
    var s = { w: width, startW: sw, blocks: [{ x: (width - sw) / 2, w: sw }], score: 0, state: 'play',
      mover: null, debris: [], combo: 0, perfects: 0, dirNext: 1, acc: 0, time: 0, last: null };
    spawn(s);
    return s;
  }
  function spawn(s) {
    var top = s.blocks[s.blocks.length - 1];
    var dir = s.dirNext; s.dirNext = -dir;
    s.mover = { x: dir > 0 ? 0 : s.w - top.w, w: top.w, dir: dir, speed: speedFor(s.score) };
  }
  function reset(s) { var n = create(s.w); for (var k in n) s[k] = n[k]; return s; }

  function stepDebris(s, dt) {
    for (var i = 0; i < s.debris.length; i++) {
      var d = s.debris[i];
      d.vy += 1900 * dt; d.y += d.vy * dt; d.x += (d.vx || 0) * dt; d.rot += (d.vr || 0) * dt;
    }
    s.debris = s.debris.filter(function (d) { return d.y < s.blocks.length * BLOCK_H + WORLD_H * 2; });
  }

  function step(s) {
    s.time += STEP;
    stepDebris(s, STEP);
    if (s.state !== 'play' || !s.mover) return;
    var m = s.mover;
    m.x += m.dir * m.speed * STEP;
    if (m.x <= -m.w) { m.x = -m.w; m.dir = 1; }          // mag deels buiten beeld, zodat missen altijd kan
    else if (m.x >= s.w) { m.x = s.w; m.dir = -1; }
  }
  function advance(s, dt) {
    s.acc += Math.min(dt, 0.1);
    while (s.acc + 1e-9 >= STEP) { s.acc -= STEP; step(s); }
  }

  // laat het blok vallen; geeft 'perfect', 'cut', 'grow' (perfect + breder) of 'miss' terug
  function drop(s) {
    if (s.state !== 'play' || !s.mover) return null;
    var m = s.mover, top = s.blocks[s.blocks.length - 1], lvl = s.blocks.length;
    var left = Math.max(m.x, top.x), right = Math.min(m.x + m.w, top.x + top.w), ov = right - left;
    if (ov <= 0.5) {
      s.debris.push({ x: m.x, y: 0, w: m.w, lvl: lvl, vy: 60, vx: m.dir * 40, rot: 0, vr: m.dir * 2.2, miss: true });
      s.mover = null; s.state = 'dead'; s.last = 'miss';
      return 'miss';
    }
    var ev;
    if (Math.abs(m.x - top.x) <= PERFECT) {
      s.combo++; s.perfects++;
      var nb = { x: top.x, w: top.w };
      ev = 'perfect';
      if (s.combo >= 3 && top.w < s.startW) {          // bonus: toren wordt weer wat breder
        var add = Math.min(REGAIN, s.startW - top.w);
        nb.w = top.w + add; nb.x = top.x - add / 2;
        if (nb.x < 0) nb.x = 0;
        if (nb.x + nb.w > s.w) nb.x = s.w - nb.w;
        ev = 'grow';
      }
      s.blocks.push(nb);
    } else {
      s.combo = 0;
      if (m.x < top.x) s.debris.push({ x: m.x, y: 0, w: top.x - m.x, lvl: lvl, vy: 0, vx: -30, rot: 0, vr: -1.6 });
      if (m.x + m.w > top.x + top.w) s.debris.push({ x: top.x + top.w, y: 0, w: m.x + m.w - top.x - top.w, lvl: lvl, vy: 0, vx: 30, rot: 0, vr: 1.6 });
      s.blocks.push({ x: left, w: ov });
      ev = 'cut';
    }
    s.score++; s.last = ev;
    spawn(s);
    return ev;
  }
  function medal(score) { var m = 0; for (var i = 0; i < MEDALS.length; i++) if (score >= MEDALS[i]) m = i + 1; return m; }

  var api = { STEP: STEP, BLOCK_H: BLOCK_H, WORLD_H: WORLD_H, PERFECT: PERFECT, REGAIN: REGAIN, MEDALS: MEDALS,
    startWidth: startWidth, speedFor: speedFor, create: create, reset: reset, spawn: spawn, drop: drop, step: step, advance: advance, medal: medal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StackUpLogic = api;
})(typeof self !== 'undefined' ? self : this);
