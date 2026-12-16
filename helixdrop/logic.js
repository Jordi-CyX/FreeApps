// Helix Drop – spelregels zonder DOM (werkt in browser en Node).
(function (root) {
  'use strict';
  var STEP = 1 / 120;
  var TAU = Math.PI * 2;
  var WORLD_H = 640;           // wereldhoogte is altijd 640; breedte volgt het scherm
  var SECTORS = 24;            // vakjes per ring
  var SEC = TAU / SECTORS;
  var RINGS = 12;              // ringen per level (daarna een eindplatform)
  var SPACING = 96;            // afstand tussen ringen
  var G = 2400, BOUNCE = 800;   // zwaartekracht en stuitsnelheid (topsprong ~133)
  var BALL_R = 15;
  var COMBO = 3;               // na 3 ringen zonder stuiteren: bal in vuur, sloopt de volgende ring
  var GAP = 0, SAFE = 1, DANGER = 2;

  function rng(seed) {           // kleine vaste generator (mulberry32)
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function norm(a) { a = a % TAU; return a < 0 ? a + TAU : a; }
  // moeilijkheid per level: minder gaten, meer gevaarlijke (rode) vakjes
  function params(level) {
    var L = Math.max(1, level | 0);
    return { gaps: L <= 6 ? 2 : 1, gapSize: L <= 2 ? 5 : L <= 6 ? 4 : 3,
      danger: L <= 1 ? 0 : Math.min(8, L), dangerMax: L <= 3 ? 2 : L <= 7 ? 3 : 4 };
  }
  // ring: array van SECTORS vakjes (0 gat, 1 veilig, 2 gevaar)
  function makeRing(rand, level, first) {
    var p = params(level), s = [], i;
    for (i = 0; i < SECTORS; i++) s.push(SAFE);
    var gaps = p.gaps, occupied = [];
    for (var g = 0; g < gaps; g++) {
      var start;
      if (!occupied.length) start = Math.floor(rand() * SECTORS);
      else { // volgend gat op ongeveer gelijke afstand, met kleine variatie
        var k = occupied.length, off = Math.round(SECTORS * k / gaps) + Math.floor(rand() * 3) - 1;
        start = (occupied[0] + off) % SECTORS;
      }
      occupied.push(start);
      for (var j = 0; j < p.gapSize; j++) s[(start + j) % SECTORS] = GAP;
    }
    if (first) { // eerste ring: onder de bal (voorkant) ligt een veilig vakje, zodat het spel rustig begint
      var bad = function () { for (var i = SECTORS - 1; i <= SECTORS + 1; i++) if (s[i % SECTORS] === GAP) return true; return false; };
      for (var rot = 0; rot < SECTORS && bad(); rot++) { var cp = s.slice(); for (var q = 0; q < SECTORS; q++) s[q] = cp[(q + 1) % SECTORS]; }
    }
    var placed = 0, guard = 0;
    while (placed < p.danger && guard++ < 200) {
      var len = 1 + Math.floor(rand() * p.dangerMax), st = Math.floor(rand() * SECTORS), ok = true;
      for (var m = -1; m <= len; m++) { var v = s[((st + m) % SECTORS + SECTORS) % SECTORS]; if (v !== SAFE) ok = false; }
      if (first) for (var n = -1; n <= len; n++) { var idx = ((st + n) % SECTORS + SECTORS) % SECTORS; if (idx <= 1 || idx >= SECTORS - 1) ok = false; }
      if (!ok) continue;
      for (var r = 0; r < len; r++) s[(st + r) % SECTORS] = DANGER;
      placed += len;
    }
    return s;
  }
  function makeLevel(level, seed) {
    var rand = rng((seed >>> 0) + level * 7919), rings = [];
    for (var i = 0; i < RINGS; i++) rings.push({ sectors: makeRing(rand, level, i === 0), broken: false, hue: i });
    return rings;
  }

  function create(seed) {
    var s = { seed: (seed == null ? (Date.now() & 0xffffffff) : seed) >>> 0, level: 1, score: 0, levelScore: 0, rings: null, rot: 0,
      ball: { y: 0, vy: 0 }, next: 0, combo: 0, fire: false, maxCombo: 0, state: 'play', events: [], acc: 0, time: 0, debris: [] };
    s.rings = makeLevel(1, s.seed);
    resetBall(s);
    return s;
  }
  function resetBall(s) { s.ball.y = -BOUNCE * BOUNCE / (2 * G) * 0.55; s.ball.vy = 0; s.next = 0; s.combo = 0; s.fire = false; s.rot = 0; }
  function startLevel(s, level) { s.level = level; s.rings = makeLevel(level, s.seed); s.levelScore = 0; s.state = 'play'; s.debris = []; resetBall(s); return s; }
  function reset(s, seed) { var n = create(seed == null ? s.seed : seed); for (var k in n) s[k] = n[k]; return s; }

  // welk vakje van ring i ligt onder de bal (voorkant van de toren = hoek 0)?
  function sectorAt(s, i) {
    var ring = s.rings[i];
    if (!ring) return SAFE;
    var a = norm(-s.rot);
    return ring.sectors[Math.floor(a / SEC) % SECTORS];
  }
  function ringY(i) { return i * SPACING; }                 // bovenkant van ring i
  function bottomY() { return RINGS * SPACING; }             // eindplatform

  function collide(s, i) {
    var ev;
    if (i >= RINGS) { // eindplatform: level gehaald
      s.state = 'clear'; s.ball.vy = 0; s.score += 10; s.levelScore += 10;
      s.events.push({ type: 'clear', ring: i }); return;
    }
    var ring = s.rings[i], sec = ring.broken ? GAP : sectorAt(s, i);
    if (sec === GAP) {
      s.combo++; if (s.combo > s.maxCombo) s.maxCombo = s.combo;
      s.score++; s.levelScore++; s.next = i + 1;
      if (s.combo >= COMBO && !s.fire) { s.fire = true; ev = 'fire'; } else ev = 'pass';
      s.events.push({ type: ev, ring: i, combo: s.combo });
    } else if (sec === DANGER) { // rood = einde van de poging, ook als de bal in vuur is
      s.state = 'dead'; s.ball.vy = 0; s.events.push({ type: 'danger', ring: i });
    } else if (s.fire) { // in vuur: sloopt de ring (ook rood) en valt door
      ring.broken = true; s.combo++; if (s.combo > s.maxCombo) s.maxCombo = s.combo;
      s.score += 2; s.levelScore += 2; s.next = i + 1;
      s.events.push({ type: 'smash', ring: i, combo: s.combo });
    } else {
      s.ball.vy = -BOUNCE; s.combo = 0; s.fire = false; s.events.push({ type: 'bounce', ring: i });
    }
  }

  function step(s) {
    s.time += STEP;
    for (var d = 0; d < s.debris.length; d++) { var p = s.debris[d]; p.vy += 1800 * STEP; p.y += p.vy * STEP; p.x += p.vx * STEP; p.rot += p.vr * STEP; p.life -= STEP; }
    s.debris = s.debris.filter(function (p) { return p.life > 0; });
    if (s.state !== 'play') return;
    var b = s.ball, prevBottom = b.y + BALL_R;
    b.vy += G * STEP; b.y += b.vy * STEP;
    if (b.vy <= 0) return;
    var bottom = b.y + BALL_R;
    // kan in één stap door een gat van een ring vallen; controleer alle ringen die de onderkant passeert
    while (s.state === 'play' && b.vy > 0 && s.next <= RINGS && prevBottom <= ringY(s.next) && bottom >= ringY(s.next)) { collide(s, s.next); prevBottom = ringY(s.next); }
  }
  function advance(s, dt) {
    s.acc += Math.min(dt, 0.1);
    while (s.acc + 1e-9 >= STEP) { s.acc -= STEP; step(s); }
  }
  function rotate(s, d) { s.rot = norm(s.rot + d); }
  function takeEvents(s) { var e = s.events; s.events = []; return e; }

  var api = { STEP: STEP, TAU: TAU, WORLD_H: WORLD_H, SECTORS: SECTORS, SEC: SEC, RINGS: RINGS, SPACING: SPACING, G: G, BOUNCE: BOUNCE,
    BALL_R: BALL_R, COMBO: COMBO, GAP: GAP, SAFE: SAFE, DANGER: DANGER,
    rng: rng, norm: norm, params: params, makeRing: makeRing, makeLevel: makeLevel, create: create, reset: reset, startLevel: startLevel,
    sectorAt: sectorAt, ringY: ringY, bottomY: bottomY, step: step, advance: advance, rotate: rotate, takeEvents: takeEvents };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HelixDropLogic = api;
})(typeof self !== 'undefined' ? self : this);
