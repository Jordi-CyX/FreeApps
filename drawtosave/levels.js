/* Draw to Save – levels. DOM-vrij. Elk level heeft een bekende goede tekening (ref); tools/test-drawtosave.mjs speelt die af en eist winst. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DTSLevels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var WW = 360, WH = 560, LR = 3.5, GAP = 4.6; // lijn rust GAP boven de grond (straal 3,5 + 1,1 speling)

  function rect(x, y, w, h) { return [x, y, x + w, y, x + w, y + h, x, y + h]; }
  function len(pts) { var L = 0; for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return L; }
  function P(x, y) { return { x: x, y: y }; }
  function shift(pts, dy) { return pts.map(function (p) { return P(p.x, p.y - dy); }); }

  /* ----- vormen om een hond heen (op een helling: de onderkant volgt de grond) ----- */
  function shapeRef(shape, x0, x1, H, gyAt) {
    var cx = (x0 + x1) / 2, bl = gyAt(x0) - GAP, br = gyAt(x1) - GAP, top = Math.min(bl, br) - H, pts = [], i;
    if (shape === 'rect') return [P(x0, bl), P(x0, top), P(x1, top), P(x1, br), P(x0, bl)];
    if (shape === 'tent') return [P(x0 - 4, gyAt(x0 - 4) - GAP), P(cx, top - 16), P(x1 + 4, gyAt(x1 + 4) - GAP), P(x0 - 4, gyAt(x0 - 4) - GAP)];
    if (shape === 'house') return [P(x0, bl), P(x0, top), P(cx, top - 22), P(x1, top), P(x1, br), P(x0, bl)];
    // koepel: halve ellips + voetlijn
    var a = (x1 - x0) / 2 + 2, b = H + 10;
    for (i = 0; i <= 16; i++) { var th = Math.PI - Math.PI * i / 16, x = cx + a * Math.cos(th); pts.push(P(x, gyAt(x) - GAP - (i === 0 || i === 16 ? 0 : b * Math.sin(th)))); }
    pts.push(P(pts[0].x, pts[0].y)); return pts;
  }

  /* ----- families ----- */
  function pit(o) {
    var xl = o.cx - o.gap / 2, xr = o.cx + o.gap / 2, yb = Math.max(o.yl, o.yr) + o.depth;
    var L = { solids: [[-40, o.yl, xl, o.yl, xl, yb, xr, yb, xr, o.yr, 400, o.yr, 400, 620, -40, 620]], dogs: [{ x: o.cx, y: yb - 14 }],
      ref: [P(xl - 14, o.yl - 9), P(xr + 14, o.yr - 9)], fam: 'pit', caves: [{ x: xl, y: Math.min(o.yl, o.yr), w: o.gap, h: yb - Math.min(o.yl, o.yr) }] };
    return L;
  }
  function twin(o) { // twee kuilen met een pijler ertussen, één lang deksel
    var x1 = o.x1, x2 = x1 + o.g1, x3 = x2 + o.pw, x4 = x3 + o.g2, yb = o.y + o.depth;
    return { solids: [[-40, o.y, x1, o.y, x1, yb, x2, yb, x2, o.y, x3, o.y, x3, yb, x4, yb, x4, o.y, 400, o.y, 400, 620, -40, 620]],
      caves: [{ x: x1, y: o.y, w: x2 - x1, h: o.depth }, { x: x3, y: o.y, w: x4 - x3, h: o.depth }], dogs: [{ x: (x1 + x2) / 2, y: yb - 14 }, { x: (x3 + x4) / 2, y: yb - 14 }], ref: [P(x1 - 14, o.y - 9), P(x4 + 14, o.y - 9)], fam: 'twin' };
  }
  function ledge(o) { // vrijstaande rots / heuvel met een hond erop; tekening = gesloten vorm eromheen
    var yAt = function (x) { return o.y0 + (o.y1 - o.y0) * (x - o.x0) / (o.x1 - o.x0); }, th = o.th || 120;
    var dogs = o.dogsX.map(function (x) { return { x: x, y: yAt(x) - 14 }; }), mn = Math.min.apply(null, o.dogsX), mx = Math.max.apply(null, o.dogsX), hw = o.hw || 33;
    return { solids: [[o.x0, o.y0, o.x1, o.y1, o.x1 + (o.ox || 0), o.y1 + th, o.x0 - (o.ox || 0), o.y0 + th]], dogs: dogs, fam: 'ledge',
      ref: shapeRef(o.shape, mn - hw, mx + hw, o.H || 50, yAt) };
  }
  function nook(o) { // schuilhut met open voorkant; tekening = een 'deur' (gesloten rechthoek) ervoor
    var xo = o.xo, d = o.depth, gy = o.gy, Ho = o.Ho, T = 20, dw = o.dw || 22;
    var solids = [[-40, gy, 400, gy, 400, 620, -40, 620], [xo, gy - Ho - T, xo + d + 20, gy - Ho - T, xo + d + 20, gy, xo + d, gy, xo + d, gy - Ho, xo, gy - Ho]];
    var xr = xo - 5, xl = xr - dw, top = gy - Ho - 8;
    return { solids: solids, caves: [{ x: xo, y: gy - Ho, w: d, h: Ho }], dogs: [{ x: xo + d / 2, y: gy - 14 }], fam: 'nook', ref: [P(xl, gy - GAP), P(xl, top), P(xr, top), P(xr, gy - GAP), P(xl, gy - GAP)], gy: gy };
  }
  function lift(o) { // hond op een bewegend platform; tekening = gesloten vorm op het platform
    var m = { poly: [-45, 0, 45, 0, 45, 16, -45, 16], ax: o.ax || 0, ay: o.ay || 0, per: o.per || 6 }, topY = o.topY, cx = o.cx, hw = o.hw || 33;
    var ps = o.dogsX || [cx], mn = Math.min.apply(null, ps), mx = Math.max.apply(null, ps), W = o.w || 90;
    var mv = { poly: [-W / 2, 0, W / 2, 0, W / 2, 16, -W / 2, 16], ax: m.ax, ay: m.ay, per: m.per };
    mv.poly = mv.poly.map(function (v, i) { return i % 2 ? v + topY : v + cx; });
    return { solids: [], movers: [mv], dogs: ps.map(function (x) { return { x: x, y: topY - 14, m: 0 }; }), fam: 'lift', ref: shapeRef(o.shape || 'rect', mn - hw, mx + hw, o.H || 50, function () { return topY; }) };
  }

  function mirror(L) {
    var mx = function (f) { return f.map(function (v, i) { return i % 2 ? v : WW - v; }); };
    L.solids = L.solids.map(mx); (L.movers || []).forEach(function (m) { m.poly = mx(m.poly); m.ax = -m.ax; });
    L.caves = (L.caves || []).map(function (c) { return { x: WW - c.x - c.w, y: c.y, w: c.w, h: c.h }; });
    L.dogs.forEach(function (d) { d.x = WW - d.x; }); L.ref = L.ref.map(function (p) { return P(WW - p.x, p.y); });
    return L;
  }

  function finish(n, L, o) {
    L.n = n; L.hive = { x: o.hive[0], y: o.hive[1] }; L.bees = o.bees; L.speed = o.speed || 90; L.tip = o.tip || ''; L.name = o.name || '';
    if (o.spikes) L.spikes = o.spikes; if (o.water) L.water = o.water; if (o.solids) L.solids = L.solids.concat(o.solids); if (!L.movers) L.movers = [];
    if (o.drop === undefined) o.drop = 18;
    L.ref = shift(L.ref, o.drop); L.par = len(L.ref); L.ink = Math.round(L.par * (o.inkF || 2.2) / 10) * 10;
    L.theme = o.theme || 0; return L;
  }

  /* ----- de levels ----- */
  var T_LID = 'Teken een deksel boven het hondje. Laat los: de bijen komen!';
  var DEFS = [
    // 1-4: kuilen, deksel
    function () { return finish(1, pit({ cx: 180, gap: 64, yl: 400, yr: 400, depth: 70 }), { hive: [70, 110], bees: 5, speed: 80, inkF: 3.0, tip: T_LID, name: 'Eerste dekseltje' }); },
    function () { return finish(2, pit({ cx: 240, gap: 84, yl: 410, yr: 410, depth: 70 }), { hive: [300, 90], bees: 6, speed: 84, inkF: 2.8, tip: 'Het deksel moet aan beide kanten op de rand rusten.' }); },
    function () { return finish(3, pit({ cx: 120, gap: 92, yl: 400, yr: 386, depth: 75 }), { hive: [300, 130], bees: 7, speed: 86, inkF: 2.6 }); },
    function () { return finish(4, pit({ cx: 200, gap: 104, yl: 378, yr: 402, depth: 80 }), { hive: [40, 60], bees: 8, speed: 88, inkF: 2.5 }); },
    // 5-7: enclosure op een heuvel
    function () { return finish(5, ledge({ x0: 60, x1: 300, y0: 440, y1: 440, dogsX: [180], shape: 'rect' }), { hive: [310, 90], bees: 7, speed: 88, inkF: 2.4, tip: 'Geen kuil: teken een vorm helemaal om het hondje heen.', name: 'Rondom' }); },
    function () { return finish(6, ledge({ x0: 40, x1: 270, y0: 430, y1: 430, dogsX: [150], shape: 'tent' }), { hive: [320, 120], bees: 8, speed: 90, inkF: 2.3 }); },
    function () { return finish(7, ledge({ x0: 30, x1: 330, y0: 430, y1: 458, dogsX: [180], shape: 'dome' }), { hive: [40, 60], bees: 8, speed: 92, inkF: 2.3, tip: 'Op een helling: laat de onderkant van je vorm de grond volgen.' }); },
    // 8-9: schuilhut, deur
    function () { return finish(8, nook({ xo: 170, depth: 92, gy: 490, Ho: 56 }), { hive: [30, 190], bees: 7, speed: 90, inkF: 2.2, tip: 'De bijen vliegen de hut in! Sluit de opening af met een dichte vorm.', name: 'Schuilhut' }); },
    function () { return finish(9, mirror(nook({ xo: 170, depth: 100, gy: 480, Ho: 60 })), { hive: [330, 150], bees: 8, speed: 92, inkF: 2.2 }); },
    function () { return finish(10, pit({ cx: 180, gap: 124, yl: 380, yr: 380, depth: 90 }), { hive: [180, 40], bees: 9, speed: 94, inkF: 2.2 }); },
    function () { return finish(11, ledge({ x0: 70, x1: 290, y0: 420, y1: 420, dogsX: [180], shape: 'house' }), { hive: [30, 70], bees: 9, speed: 94, inkF: 2.2, water: [{ x: -10, y: 505, w: 380, h: 60 }], tip: 'Water! Bijen die erin vliegen verdrinken, en je lijn zakt er langzaam in.', name: 'Eiland' }); },
    function () { return finish(12, nook({ xo: 200, depth: 96, gy: 490, Ho: 62 }), { hive: [20, 380], bees: 10, speed: 96, inkF: 2.1, spikes: [{ x: 123, y: 462, w: 45, h: 28 }], tip: 'Spijkers! Bijen die ze raken gaan dood.' }); },
    function () { return finish(13, twin({ x1: 70, g1: 66, pw: 30, g2: 66, y: 400, depth: 70 }), { hive: [310, 80], bees: 10, speed: 94, inkF: 2.0, tip: 'Twee hondjes! Eén lange lijn moet allebei beschermen.', name: 'Dubbel' }); },
    function () { return finish(14, lift({ cx: 130, topY: 360, ax: 100, per: 7 }), { hive: [320, 60], bees: 9, speed: 90, inkF: 2.2, solids: [rect(-40, 420, 90, 200), rect(310, 420, 100, 200)], water: [{ x: 40, y: 500, w: 280, h: 70 }], tip: 'Het platform beweegt zodra je loslaat.', name: 'Lift' }); },
    function () { return finish(15, lift({ cx: 180, topY: 430, ay: -110, per: 6 }), { hive: [40, 60], bees: 10, speed: 94, inkF: 2.1, solids: [rect(-40, 330, 70, 300), rect(330, 330, 100, 300)], water: [{ x: 30, y: 505, w: 300, h: 70 }], tip: 'Dit platform gaat omhoog en omlaag.' }); },
    function () { return finish(16, pit({ cx: 150, gap: 110, yl: 370, yr: 410, depth: 80 }), { hive: [320, 70], bees: 10, speed: 96, inkF: 2.1 }); },
    function () { return finish(17, nook({ xo: 160, depth: 100, gy: 490, Ho: 76 }), { hive: [30, 250], bees: 10, speed: 96, inkF: 2.0 }); },
    function () { return finish(18, ledge({ x0: 130, x1: 214, y0: 380, y1: 380, dogsX: [172], shape: 'tent', th: 150 }), { hive: [330, 60], bees: 10, speed: 96, inkF: 2.1, solids: [rect(-40, 530, 440, 100)], water: [{ x: -10, y: 506, w: 380, h: 30 }], name: 'Pilaar' }); },
    function () { return finish(19, pit({ cx: 170, gap: 150, yl: 390, yr: 390, depth: 90 }), { hive: [60, 60], bees: 11, speed: 98, inkF: 2.0 }); },
    function () { return finish(20, ledge({ x0: 50, x1: 310, y0: 440, y1: 440, dogsX: [180], shape: 'dome', H: 54 }), { hive: [330, 200], bees: 11, speed: 98, inkF: 2.1, spikes: [{ x: 98, y: 424, w: 40, h: 16 }, { x: 222, y: 424, w: 40, h: 16 }] }); },
    function () { return finish(21, mirror(nook({ xo: 150, depth: 96, gy: 490, Ho: 64 })), { hive: [345, 400], bees: 11, speed: 100, inkF: 2.0, spikes: [{ x: 246, y: 462, w: 54, h: 28 }] }); },
    function () { return finish(22, twin({ x1: 40, g1: 70, pw: 24, g2: 90, y: 390, depth: 80 }), { hive: [270, 40], bees: 12, speed: 100, inkF: 1.9 }); },
    function () { return finish(23, lift({ cx: 190, topY: 390, ax: -90, per: 8, w: 150, dogsX: [165, 215] }), { hive: [330, 80], bees: 12, speed: 100, inkF: 2.0, solids: [rect(-40, 440, 70, 200), rect(330, 440, 100, 200)], water: [{ x: 30, y: 505, w: 300, h: 70 }], name: 'Twee op de lift' }); },
    function () { return finish(24, pit({ cx: 200, gap: 96, yl: 395, yr: 372, depth: 85 }), { hive: [30, 330], bees: 12, speed: 100, inkF: 2.0, spikes: [{ x: 40, y: 379, w: 60, h: 16 }] }); },
    function () { return finish(25, nook({ xo: 130, depth: 110, gy: 490, Ho: 88, dw: 24 }), { hive: [30, 120], bees: 12, speed: 102, inkF: 1.9, name: 'Hoge hut' }); },
    function () { return finish(26, ledge({ x0: 60, x1: 310, y0: 430, y1: 430, dogsX: [150, 222], shape: 'house', hw: 36 }), { hive: [20, 60], bees: 13, speed: 102, inkF: 1.9, water: [{ x: -10, y: 505, w: 380, h: 60 }], name: 'Tweeling' }); },
    function () { return finish(27, lift({ cx: 180, topY: 470, ay: -150, per: 7 }), { hive: [300, 60], bees: 13, speed: 102, inkF: 1.9, solids: [rect(-40, 360, 60, 300), rect(340, 360, 100, 300)], spikes: [{ x: 110, y: 0, w: 140, h: 26, dir: 'down' }], water: [{ x: 20, y: 515, w: 320, h: 60 }] }); },
    function () { return finish(28, pit({ cx: 180, gap: 170, yl: 372, yr: 404, depth: 86 }), { hive: [330, 80], bees: 14, speed: 104, inkF: 1.9 }); },
    function () { return finish(29, ledge({ x0: 140, x1: 220, y0: 360, y1: 360, dogsX: [180], shape: 'tent', th: 170, H: 52 }), { hive: [40, 90], bees: 14, speed: 104, inkF: 1.9, solids: [rect(-40, 530, 440, 100)], water: [{ x: -10, y: 500, w: 380, h: 40 }], spikes: [{ x: 250, y: 514, w: 90, h: 16 }] }); },
    function () { return finish(30, nook({ xo: 190, depth: 92, gy: 490, Ho: 70 }), { hive: [20, 330], bees: 14, speed: 104, inkF: 1.9, spikes: [{ x: 106, y: 462, w: 50, h: 28 }] }); },
    function () { return finish(31, twin({ x1: 36, g1: 84, pw: 40, g2: 84, y: 380, depth: 84 }), { hive: [320, 60], bees: 14, speed: 104, inkF: 1.9, name: 'Drie pijlers' }); },
    function () { return finish(32, lift({ cx: 120, topY: 380, ax: 140, per: 9 }), { hive: [330, 90], bees: 14, speed: 106, inkF: 1.9, solids: [rect(-40, 440, 80, 200), rect(300, 440, 120, 200)], water: [{ x: 40, y: 500, w: 260, h: 70 }] }); },
    function () { return finish(33, ledge({ x0: 40, x1: 320, y0: 420, y1: 420, dogsX: [150, 215], shape: 'dome', H: 56, hw: 36 }), { hive: [180, 30], bees: 15, speed: 106, inkF: 1.9, spikes: [{ x: 66, y: 404, w: 40, h: 16 }, { x: 254, y: 404, w: 40, h: 16 }] }); },
    function () { return finish(34, pit({ cx: 180, gap: 160, yl: 400, yr: 400, depth: 90 }), { hive: [180, 200], bees: 16, speed: 106, inkF: 1.8 }); },
    function () { return finish(35, mirror(nook({ xo: 150, depth: 100, gy: 490, Ho: 90, dw: 24 })), { hive: [345, 220], bees: 16, speed: 108, inkF: 1.8, spikes: [{ x: 246, y: 474, w: 56, h: 16 }] }); },
    function () { return finish(36, lift({ cx: 180, topY: 460, ay: -130, per: 8, w: 150, dogsX: [155, 205] }), { hive: [320, 50], bees: 18, speed: 108, inkF: 1.8, solids: [rect(-40, 340, 60, 300), rect(340, 340, 100, 300)], spikes: [{ x: 110, y: 0, w: 140, h: 24, dir: 'down' }], water: [{ x: 20, y: 515, w: 320, h: 60 }], name: 'Finale' }); }
  ];
  var levels = [];
  function build() { levels = []; for (var i = 0; i < DEFS.length; i++) { var L = DEFS[i](); levels.push(L); } return levels; }
  build();
  return { levels: levels, count: levels.length, get: function (n) { return levels[n - 1]; }, WW: WW, WH: WH };
});
