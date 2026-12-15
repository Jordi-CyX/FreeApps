// Birdy Flap – regels en natuurkunde zonder DOM (werkt in browser en Node).
(function (root) {
  'use strict';
  var STEP = 1 / 120;                 // vaste tijdstap
  var G = 1750;                       // zwaartekracht (wereld-eenheden per s^2)
  var FLAP = -470;                    // snelheid omhoog na een tik
  var MAXFALL = 760;
  var BIRD_R = 16;                    // zichtbare straal
  var HIT_R = 12.5;                   // eerlijke hitbox: iets kleiner dan zichtbaar
  var BIRD_X = 0.28;                  // positie als deel van de breedte
  var PIPE_W = 66;
  var SPACING = 215;                  // afstand tussen obstakels
  var GROUND_H = 70;
  var WORLD_H = 640;                  // wereldhoogte is altijd 640; breedte volgt het scherm
  var MEDALS = [10, 25, 50, 100];
  var UNLOCK = [0, 10, 25];           // beste score nodig voor vogel 1, 2, 3

  function difficulty(score) {
    var t = Math.min(1, score / 40);
    return { speed: 150 + 70 * t, gap: 176 - 30 * t };
  }
  function create(width, seed) {
    return { w: width, h: WORLD_H, ground: WORLD_H - GROUND_H, bird: { y: WORLD_H * 0.42, vy: 0, rot: 0 },
      pipes: [], score: 0, state: 'ready', acc: 0, time: 0, scroll: 0, seed: seed || 1, nextGap: null };
  }
  function rnd(s) { s.seed = (s.seed * 1664525 + 1013904223) >>> 0; return s.seed / 4294967296; }
  function spawnPipe(s, x) {
    var d = difficulty(s.score), top = 50, bot = s.ground - 50;
    var gy = top + d.gap / 2 + rnd(s) * (bot - top - d.gap);
    // gat verschuift niet te ver ten opzichte van het vorige
    if (s.nextGap != null) gy = Math.max(s.nextGap - 170, Math.min(s.nextGap + 170, gy));
    s.nextGap = gy;
    s.pipes.push({ x: x, gy: gy, gap: d.gap, passed: false });
  }
  function reset(s, seed) {
    var n = create(s.w, seed || ((Math.random() * 1e9) | 0) || 1);
    for (var k in n) s[k] = n[k];
    return s;
  }
  function start(s) { if (s.state === 'ready') { s.state = 'play'; flap(s); } }
  function flap(s) { if (s.state === 'play') s.bird.vy = FLAP; }

  // één vaste stap; geeft 'score', 'hit' of null terug
  function step(s) {
    if (s.state !== 'play') return null;
    var b = s.bird, d = difficulty(s.score), ev = null;
    s.time += STEP;
    b.vy = Math.min(MAXFALL, b.vy + G * STEP);
    b.y += b.vy * STEP;
    b.rot = Math.max(-0.5, Math.min(1.4, b.vy / 500));
    var dx = d.speed * STEP;
    s.scroll += dx;
    for (var i = 0; i < s.pipes.length; i++) s.pipes[i].x -= dx;
    s.pipes = s.pipes.filter(function (p) { return p.x + PIPE_W > -10; });
    var last = s.pipes[s.pipes.length - 1];
    if (!last) spawnPipe(s, s.w + 120);
    else if (last.x + SPACING <= s.w + 120) spawnPipe(s, last.x + SPACING);
    var bx = s.w * BIRD_X;
    for (var j = 0; j < s.pipes.length; j++) {
      var p = s.pipes[j];
      if (!p.passed && p.x + PIPE_W < bx) { p.passed = true; s.score++; ev = 'score'; }
      if (hitPipe(b.y, bx, p)) { s.state = 'dead'; return 'hit'; }
    }
    if (b.y + HIT_R >= s.ground) { b.y = s.ground - HIT_R; s.state = 'dead'; return 'hit'; }
    if (b.y - BIRD_R < 0) { b.y = BIRD_R; if (b.vy < 0) b.vy = 0; }
    return ev;
  }
  function circleRect(cx, cy, r, x0, y0, x1, y1) {
    var nx = Math.max(x0, Math.min(cx, x1)), ny = Math.max(y0, Math.min(cy, y1));
    var ddx = cx - nx, ddy = cy - ny;
    return ddx * ddx + ddy * ddy < r * r;
  }
  function hitPipe(by, bx, p) {
    var top = p.gy - p.gap / 2, bot = p.gy + p.gap / 2;
    return circleRect(bx, by, HIT_R, p.x, -1000, p.x + PIPE_W, top) || circleRect(bx, by, HIT_R, p.x, bot, p.x + PIPE_W, 1e4);
  }
  // vaste tijdstap: frame-tijd wordt opgeknipt in stappen van STEP (max 0.1 s per frame)
  function advance(s, dt) {
    var out = [];
    s.acc += Math.min(dt, 0.1);
    while (s.acc + 1e-9 >= STEP) { s.acc -= STEP; var e = step(s); if (e) out.push(e); if (s.state !== 'play') { s.acc = 0; break; } }
    return out;
  }
  function medal(score) { var m = 0; for (var i = 0; i < MEDALS.length; i++) if (score >= MEDALS[i]) m = i + 1; return m; }
  function unlockedFor(best) { var n = 1; for (var i = 1; i < UNLOCK.length; i++) if (best >= UNLOCK[i]) n = i + 1; return n; }

  var api = { STEP: STEP, G: G, FLAP: FLAP, BIRD_R: BIRD_R, HIT_R: HIT_R, BIRD_X: BIRD_X, PIPE_W: PIPE_W, SPACING: SPACING,
    GROUND_H: GROUND_H, WORLD_H: WORLD_H, MEDALS: MEDALS, UNLOCK: UNLOCK,
    difficulty: difficulty, create: create, reset: reset, start: start, flap: flap, step: step, advance: advance,
    hitPipe: hitPipe, circleRect: circleRect, medal: medal, unlockedFor: unlockedFor, spawnPipe: spawnPipe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FlappyLogic = api;
})(typeof self !== 'undefined' ? self : this);
