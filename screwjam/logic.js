/* Screw Jam – pure spellogica (geen DOM), ook testbaar in Node.
   Bord: 300 x 320 eenheden. Gekleurde plaatjes liggen in lagen (hoger in de lijst = hoger op de stapel) en worden vastgehouden
   door gekleurde schroeven. Een schroef is vrij als geen enkel nog aanwezig plaatje daarboven hem bedekt. Een vrije schroef die je
   aantikt gaat in de actieve doos van zijn kleur (elke doos neemt 3 schroeven; zodra hij vol is vertrekt hij en komt de volgende
   doos), anders in de opbergbak (5 plekken). Past een schroef nergens en is de bak vol, dan verlies je. Alles is deterministisch:
   level n is altijd hetzelfde (vaste seed) en wordt bij het genereren ook echt uitgespeeld, dus is altijd winbaar. */
(function (root) {
  'use strict';
  var BW = 300, BH = 320, NLEVELS = 48, CAP = 5, SR = 11, NBOX = 2;
  var COLORS = ['#ff4d4d', '#3d8bff', '#3ecf5a', '#ffd23f', '#ff9a2e', '#b266ff', '#2ed3d3', '#ff6fb5'];
  var NAMES = ['rood', 'blauw', 'groen', 'geel', 'oranje', 'paars', 'turquoise', 'roze'];
  var PLATE_COLORS = ['#d9b38c', '#a9b9cf', '#c9c88f', '#c4a3d6', '#9fd0bd', '#e3a9a0', '#b9c7a2'];

  /* ---------- deterministische random ---------- */
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function shuffle(r, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rd(x) { return Math.round(x * 1e6) / 1e6; }

  /* ---------- moeilijkheid per level ---------- */
  function params(n) {
    var t = (n - 1) / (NLEVELS - 1);
    var m = 3 + Math.round(t * 12);                       // aantal dozen (3 schroeven per doos): 9 .. 45 schroeven
    var P = Math.max(3, Math.min(13, Math.round(3 + t * 10)));
    var C = Math.max(2, Math.min(7, Math.round(2 + t * 5.2), m));
    return {
      n: n, m: m, N: m * 3, P: Math.min(P, m * 3), C: C,
      p: n <= 2 ? 0 : 0.08 + 0.42 * t,                     // kans op een schroef die nog niet in een actieve doos past
      trayLim: n <= 3 ? 1 : Math.round(1.5 + t * 2.5),      // hoeveel schroeven de bedoelde oplossing max. in de bak laat staan
      reach: 1 + Math.floor(t * 3.2),                       // hoe ver vooruit (in de doosrij) die 'verkeerde' schroeven horen
      cover: 0.2 + 0.5 * t                                  // ongeveer welk deel van de schroeven in het begin bedekt is
    };
  }

  /* ---------- geometrie ---------- */
  function sdBox(px, py, pl) {            // afstand tot de rand van een (gedraaid) plaatje: > 0 = erbinnen
    var dx = px - pl.x, dy = py - pl.y, lx = dx * pl.ca + dy * pl.sa, ly = -dx * pl.sa + dy * pl.ca;
    var qx = Math.abs(lx) - pl.w / 2, qy = Math.abs(ly) - pl.h / 2, ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    return -(Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0));
  }
  function genGeometry(r, par, k) {
    var P = par.P, N = par.N, minPer = N >= 2 * P ? 2 : 1, cnt = [], i, j;
    for (i = 0; i < P; i++) cnt.push(minPer);
    for (var rest = N - P * minPer; rest > 0;) { j = ri(r, 0, P - 1); if (cnt[j] < 4) { cnt[j]++; rest--; } }
    shuffle(r, cnt);
    var plates = [], screws = [];
    for (i = 0; i < P; i++) {
      var ok = false;
      for (var tr = 0; tr < 250 && !ok; tr++) {
        var shr = tr > 120 ? 0.8 : 1, w = Math.max(100, Math.round(ri(r, 100, P <= 4 ? 210 : 190) * shr)), h = Math.max(62, Math.round(ri(r, 64, P <= 4 ? 120 : 104) * shr)), ang = pick(r, [-16, -10, -6, 0, 0, 0, 6, 10, 16]), a = ang * Math.PI / 180;
        var ca = rd(Math.cos(a)), sa = rd(Math.sin(a)), wb = w * Math.abs(ca) + h * Math.abs(sa), hb = w * Math.abs(sa) + h * Math.abs(ca);
        if (wb > BW - 8) { w = Math.floor((BW - 8 - h * Math.abs(sa)) / Math.abs(ca)); wb = w * Math.abs(ca) + h * Math.abs(sa); }
        if (w < 100) continue;
        var cx, cy;
        if (i > 0 && screws.length && r() < 0.7) { var tg = pick(r, screws); cx = tg.x + ri(r, -45, 45); cy = tg.y + ri(r, -35, 35); }
        else { cx = ri(r, Math.ceil(wb / 2 + 4), Math.floor(BW - wb / 2 - 4)); cy = ri(r, Math.ceil(hb / 2 + 4), Math.floor(BH - hb / 2 - 4)); }
        cx = Math.max(wb / 2 + 4, Math.min(BW - wb / 2 - 4, cx)); cy = Math.max(hb / 2 + 4, Math.min(BH - hb / 2 - 4, cy));
        var pl = { id: i, x: Math.round(cx), y: Math.round(cy), w: w, h: h, a: ang, ca: ca, sa: sa, col: (i * 2 + par.n) % PLATE_COLORS.length };
        var bad = false;
        for (j = 0; j < screws.length && !bad; j++) { var sd = sdBox(screws[j].x, screws[j].y, pl); if (sd > -8 && sd < 8) bad = true; }   // duidelijk bedekt of duidelijk vrij
        if (bad) continue;
        var mine = [], ix = w / 2 - 17, iy = h / 2 - 17;
        for (var q = 0; q < cnt[i]; q++) {
          var placed = false;
          for (var t2 = 0; t2 < 60 && !placed; t2++) {
            var lx = (r() * 2 - 1) * ix, ly = (r() * 2 - 1) * iy, x = Math.round(pl.x + lx * ca - ly * sa), y = Math.round(pl.y + lx * sa + ly * ca);
            if (x < 14 || x > BW - 14 || y < 14 || y > BH - 14) continue;
            var far = true, all = screws.concat(mine);
            for (j = 0; j < all.length; j++) if (Math.hypot(all[j].x - x, all[j].y - y) < 26) { far = false; break; }
            if (far) { mine.push({ x: x, y: y, p: i, c: -1 }); placed = true; }
          }
          if (!placed) { bad = true; break; }
        }
        if (bad) continue;
        plates.push(pl); for (j = 0; j < mine.length; j++) screws.push(mine[j]); ok = true;
      }
      if (!ok) return null;
    }
    for (i = 0; i < screws.length; i++) screws[i].id = i;
    return { plates: plates, screws: screws };
  }
  function addCover(L) {
    var nb = 0, i, j;
    L.blockers = []; L.pcount = [];
    for (i = 0; i < L.plates.length; i++) L.pcount.push(0);
    for (i = 0; i < L.screws.length; i++) {
      var s = L.screws[i], b = []; L.pcount[s.p]++;
      for (j = s.p + 1; j < L.plates.length; j++) if (sdBox(s.x, s.y, L.plates[j]) > 0) b.push(j);
      L.blockers.push(b); if (b.length) nb++;
    }
    return nb / L.screws.length;
  }

  /* ---------- toestand en regels ---------- */
  function newState(L, opt) {
    var S = { L: L, rem: [], pc: L.pcount.slice(), fill: [], act: [], next: NBOX, tray: [], cap: CAP, done: 0, removed: 0, moves: 0, status: 'play',
      hist: [], log: [], undoLeft: 1, slotLeft: 1, undoUsed: false, slotUsed: false, peak: 0, err: '', noHist: !!(opt && opt.noHist) };
    var i; for (i = 0; i < L.screws.length; i++) S.rem.push(false);
    for (i = 0; i < L.boxes.length; i++) S.fill.push(0);
    for (i = 0; i < NBOX; i++) S.act.push(i < L.boxes.length ? i : -1);
    for (i = 0; i < CAP; i++) S.tray.push(-1);
    return S;
  }
  function cloneState(S) {
    return { L: S.L, rem: S.rem.slice(), pc: S.pc.slice(), fill: S.fill.slice(), act: S.act.slice(), next: S.next, tray: S.tray.slice(), cap: S.cap, done: S.done, removed: S.removed,
      moves: S.moves, status: S.status, hist: [], log: S.log.slice(), undoLeft: S.undoLeft, slotLeft: S.slotLeft, undoUsed: S.undoUsed, slotUsed: S.slotUsed, peak: S.peak, err: '', noHist: true };
  }
  function isFree(S, i) {
    if (S.rem[i]) return false;
    var b = S.L.blockers[i]; for (var j = 0; j < b.length; j++) if (S.pc[b[j]] > 0) return false;
    return true;
  }
  function freeList(S) { var out = []; for (var i = 0; i < S.rem.length; i++) if (isFree(S, i)) out.push(i); return out; }
  function plateAlive(S, p) { return S.pc[p] > 0; }
  function matchBox(S, c) {   // welke actieve doos (slot 0/1) neemt een schroef van kleur c?
    for (var s = 0; s < NBOX; s++) { var b = S.act[s]; if (b >= 0 && S.fill[b] < 3 && S.L.boxes[b] === c) return s; }
    return -1;
  }
  function trayCount(S) { var n = 0; for (var i = 0; i < S.tray.length; i++) if (S.tray[i] >= 0) n++; return n; }
  function evalStatus(S) {
    if (S.done >= S.L.boxes.length) { S.status = 'win'; return; }
    S.status = 'play';
    if (trayCount(S) >= S.cap) {            // bak vol: alleen nog door als een vrije schroef in een doos past
      for (var i = 0; i < S.rem.length; i++) if (isFree(S, i) && matchBox(S, S.L.screws[i].c) >= 0) return;
      S.status = 'lose';
    }
  }
  function snap(S) { return { rem: S.rem.slice(), pc: S.pc.slice(), fill: S.fill.slice(), act: S.act.slice(), next: S.next, tray: S.tray.slice(), done: S.done, removed: S.removed, moves: S.moves, nlog: S.log.length }; }
  /* Tik op schroef i. Geeft de lijst gebeurtenissen terug (voor de animaties) of null als de zet niet kan (S.err zegt waarom). */
  function tap(S, i) {
    S.err = '';
    if (S.status !== 'play' || i < 0 || i >= S.rem.length || S.rem[i]) return null;
    if (!isFree(S, i)) { S.err = 'covered'; return null; }
    var sc = S.L.screws[i], c = sc.c, slot = matchBox(S, c), ts = -1;
    if (slot < 0) { ts = S.tray.indexOf(-1); if (ts < 0) { S.err = 'full'; return null; } }
    if (!S.noHist) S.hist.push(snap(S));
    var ev = [];
    S.rem[i] = true; S.removed++; S.moves++; S.log.push(i); S.pc[sc.p]--;
    if (slot >= 0) { var b = S.act[slot]; S.fill[b]++; ev.push({ t: 'box', screw: i, box: b, slot: slot, k: S.fill[b] - 1, color: c }); }
    else { S.tray[ts] = i; ev.push({ t: 'tray', screw: i, slot: ts, color: c }); }
    if (S.pc[sc.p] === 0) ev.push({ t: 'fall', plate: sc.p });
    for (var changed = true; changed;) {
      changed = false;
      for (var s = 0; s < NBOX; s++) {
        var bb = S.act[s];
        if (bb >= 0 && S.fill[bb] >= 3) {
          ev.push({ t: 'done', box: bb, slot: s, color: S.L.boxes[bb] }); S.done++;
          if (S.next < S.L.boxes.length) { S.act[s] = S.next; ev.push({ t: 'in', box: S.next, slot: s, color: S.L.boxes[S.next] }); S.next++; } else S.act[s] = -1;
          changed = true;
        }
      }
      for (var k = 0; k < S.tray.length; k++) {
        if (S.tray[k] < 0) continue;
        var tc = S.L.screws[S.tray[k]].c, ms = matchBox(S, tc);
        if (ms >= 0) { var tb = S.act[ms]; S.fill[tb]++; ev.push({ t: 'tray2box', screw: S.tray[k], slot: k, box: tb, bslot: ms, k: S.fill[tb] - 1, color: tc }); S.tray[k] = -1; changed = true; }
      }
    }
    var tc2 = trayCount(S); if (tc2 > S.peak) S.peak = tc2;
    evalStatus(S);
    return ev;
  }
  function undo(S) {
    if (S.undoLeft <= 0 || !S.hist.length) return false;
    var h = S.hist.pop();
    S.rem = h.rem; S.pc = h.pc; S.fill = h.fill; S.act = h.act; S.next = h.next; S.tray = h.tray; S.done = h.done; S.removed = h.removed; S.moves = h.moves; S.log.length = h.nlog;
    while (S.tray.length < S.cap) S.tray.push(-1);
    S.undoLeft--; S.undoUsed = true; evalStatus(S); return true;
  }
  function addSlot(S) {
    if (S.slotLeft <= 0) return false;
    S.cap++; S.tray.push(-1); S.slotLeft--; S.slotUsed = true; evalStatus(S); return true;
  }
  function stars(S) { return Math.max(1, 3 - (S.undoUsed ? 1 : 0) - (S.slotUsed ? 1 : 0)); }

  /* ---------- level genereren ---------- */
  function makeBoxes(r, par) {
    var cols = [1, 0, 2, 3, 5, 4, 6, 7].slice(0, par.C), boxes = [], i;   // eerst de kleuren die het best te onderscheiden zijn
    for (i = 0; i < par.m; i++) boxes.push(cols[i % par.C]);
    return shuffle(r, boxes);
  }
  /* Kleurt de schroeven door een echte (willekeurige) uitspeelvolgorde na te spelen: de gekozen volgorde is daarmee een bewijs dat het level winbaar is. */
  function colorize(r, L, par) {
    var S = newState(L, { noHist: true }), rem = [], i;
    for (i = 0; i < 8; i++) rem.push(0);
    for (i = 0; i < L.boxes.length; i++) rem[L.boxes[i]] += 3;
    for (i = 0; i < L.screws.length; i++) L.screws[i].c = -1;
    while (S.status === 'play') {
      var fr = freeList(S); if (!fr.length) return null;
      var id = fr[Math.floor(r() * fr.length)], A = [], fut = [], other = [], c, s;
      for (s = 0; s < NBOX; s++) { var b = S.act[s]; if (b >= 0 && S.fill[b] < 3 && rem[L.boxes[b]] > 0 && A.indexOf(L.boxes[b]) < 0) A.push(L.boxes[b]); }
      for (i = S.next; i < Math.min(L.boxes.length, S.next + par.reach); i++) { var fc = L.boxes[i]; if (rem[fc] > 0 && A.indexOf(fc) < 0 && fut.indexOf(fc) < 0) fut.push(fc); }
      for (i = 0; i < 8; i++) if (rem[i] > 0 && A.indexOf(i) < 0 && fut.indexOf(i) < 0) other.push(i);
      if (fut.length && r() < par.p && trayCount(S) < par.trayLim) c = pick(r, fut);
      else if (A.length) c = pick(r, A);
      else if (fut.length) c = pick(r, fut);
      else if (other.length) c = pick(r, other);
      else return null;
      L.screws[id].c = c; rem[c]--;
      if (!tap(S, id)) return null;
    }
    return S.status === 'win' ? S.log.slice() : null;
  }
  /* Hoe vaak wint een speler die willekeurig vrije schroeven aantikt (maar wel altijd een schroef die in een doos past pakt als dat kan)? Maatstaf voor moeilijkheid. */
  function winRate(L, seed, trials) {
    var r = rng(seed), wins = 0;
    for (var t = 0; t < trials; t++) {
      var S = newState(L, { noHist: true });
      while (S.status === 'play') {
        var fr = freeList(S), m = [], i;
        for (i = 0; i < fr.length; i++) if (matchBox(S, L.screws[fr[i]].c) >= 0) m.push(fr[i]);
        var c = m.length ? m : fr; if (!tap(S, c[Math.floor(r() * c.length)])) { var alt = fr.filter(function (j) { return S.tray.indexOf(-1) >= 0 || matchBox(S, L.screws[j].c) >= 0; }); if (!alt.length || !tap(S, alt[0])) break; }
      }
      if (S.status === 'win') wins++;
    }
    return wins / trials;
  }
  function targetRate(n) { return n <= 3 ? 1 : Math.max(0.15, 1 - 0.85 * Math.pow((n - 1) / (NLEVELS - 1), 0.9)); }
  /* Maakt het level lastiger zonder het onwinbaar te maken: wissel de kleur van twee schroeven en houd de wissel alleen als de oplosser nog steeds een winnende volgorde vindt. */
  function harden(r, L, n) {
    var target = targetRate(n), seed = n * 31 + 7, trials = 60, cur = winRate(L, seed, trials), sol = null, it = 0, N = L.screws.length;
    if (n <= 3) return;
    for (; cur > target && it < 400; it++) {
      var a = Math.floor(r() * N), b = Math.floor(r() * N), ca = L.screws[a].c, cb = L.screws[b].c; if (ca === cb) continue;
      L.screws[a].c = cb; L.screws[b].c = ca;
      var res = solve(L, { budget: 4000 }), rate = res.win ? winRate(L, seed, trials) : 2;
      if (res.win && rate <= cur && rate >= target * 0.5) { cur = rate; sol = res.moves; } else { L.screws[a].c = ca; L.screws[b].c = cb; }
    }
    if (sol) L.sol = sol;
    L.rate = cur;
  }
  var cache = {};
  function fromTable(n, T) {
    var L = { n: n, plates: [], screws: [], boxes: T.b.slice(), sol: T.sol.slice(), name: 'Level ' + n, par: params(n), rate: T.rate }, i;
    for (i = 0; i < T.p.length; i++) { var q = T.p[i], a = q[4] * Math.PI / 180; L.plates.push({ id: i, x: q[0], y: q[1], w: q[2], h: q[3], a: q[4], ca: rd(Math.cos(a)), sa: rd(Math.sin(a)), col: q[5] }); }
    for (i = 0; i < T.s.length; i++) L.screws.push({ id: i, x: T.s[i][0], y: T.s[i][1], p: T.s[i][2], c: T.s[i][3] });
    L.cover = addCover(L); return L;
  }
  function toTable(L) {
    return { p: L.plates.map(function (q) { return [q.x, q.y, q.w, q.h, q.a, q.col]; }), s: L.screws.map(function (q) { return [q.x, q.y, q.p, q.c]; }), b: L.boxes.slice(), sol: L.sol.slice(), rate: Math.round(L.rate * 1000) / 1000 };
  }
  function getLevel(n) {
    n = Math.max(1, Math.min(NLEVELS, n | 0)); if (cache[n]) return cache[n];
    var tb = root.SJ_TABLE; if (tb && tb[n - 1]) { cache[n] = fromTable(n, tb[n - 1]); return cache[n]; }
    cache[n] = generate(n); return cache[n];
  }
  function generate(n) {
    var par = params(n);
    for (var k = 0; k < 600; k++) {
      var r = rng(n * 1000003 + k * 7919 + 12345), g = genGeometry(r, par, k); if (!g) continue;
      var L = { n: n, plates: g.plates, screws: g.screws, boxes: null, par: par, attempt: k };
      var frac = addCover(L); if (Math.abs(frac - par.cover) > 0.14 + 0.02 * Math.floor(k / 4)) continue;
      L.boxes = makeBoxes(r, par);
      var sol = colorize(r, L, par); if (!sol) continue;
      L.sol = sol; L.cover = frac; L.name = 'Level ' + n; L.rate = 1; harden(r, L, n);
      var chk = solve(L, { budget: 400000 }); if (!chk.win) continue; L.sol = chk.moves; return L;
    }
    throw new Error('level ' + n + ' kon niet gegenereerd worden');
  }

  /* ---------- oplosser (zonder boosters) ---------- */
  function key(S) {
    var a = [], i; for (i = 0; i < S.rem.length; i++) a.push(S.rem[i] ? 1 : 0);
    var t = []; for (i = 0; i < S.tray.length; i++) if (S.tray[i] >= 0) t.push(S.L.screws[S.tray[i]].c); t.sort();
    return a.join('') + '|' + t.join('') + '|' + S.act.map(function (b) { return b < 0 ? -1 : b * 4 + S.fill[b]; }).join(',');
  }
  /* Diepte-eerst met geheugen. Past een vrije schroef in een actieve doos, dan is die zet altijd minstens zo goed (hij bespaart bakruimte en
     maakt plaatjes eerder vrij), dus dan proberen we alleen die. Anders proberen we de schroef waarvan de doos het eerst aan de beurt is. */
  function solve(L, opt) {
    var budget = (opt && opt.budget) || 400000, nodes = 0, seen = {}, path = [], S0 = (opt && opt.state) ? cloneState(opt.state) : newState(L, { noHist: true });
    function qpos(S, c) { for (var b = 0; b < L.boxes.length; b++) if (b >= S.next - NBOX && L.boxes[b] === c && !(b < S.next && S.act.indexOf(b) < 0)) return b; return 99; }
    function dfs(S) {
      if (S.status === 'win') return true; if (S.status === 'lose') return false;
      if (++nodes > budget) return false;
      var k = key(S); if (seen[k]) return false; seen[k] = 1;
      var fr = freeList(S), m = [], i;
      for (i = 0; i < fr.length; i++) if (matchBox(S, L.screws[fr[i]].c) >= 0) m.push(fr[i]);
      var cand = m.length ? [m[0]] : fr.slice().sort(function (a, b) {
        var qa = qpos(S, L.screws[a].c), qb = qpos(S, L.screws[b].c); if (qa !== qb) return qa - qb;
        return S.pc[L.screws[a].p] - S.pc[L.screws[b].p];
      });
      for (i = 0; i < cand.length; i++) {
        var T = cloneState(S); if (!tap(T, cand[i])) continue;
        path.push(cand[i]); if (dfs(T)) return true; path.pop();
      }
      return false;
    }
    var ok = dfs(S0);
    return { win: ok, moves: ok ? path.slice() : null, nodes: nodes };
  }

  var API = { BW: BW, BH: BH, NLEVELS: NLEVELS, CAP: CAP, SR: SR, NBOX: NBOX, COLORS: COLORS, NAMES: NAMES, PLATE_COLORS: PLATE_COLORS,
    params: params, getLevel: getLevel, generate: generate, toTable: toTable, winRate: winRate, targetRate: targetRate, newState: newState, cloneState: cloneState, isFree: isFree, freeList: freeList, plateAlive: plateAlive, matchBox: matchBox,
    trayCount: trayCount, tap: tap, undo: undo, addSlot: addSlot, stars: stars, solve: solve, sdBox: sdBox, rng: rng, evalStatus: evalStatus };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SJLogic = API;
})(typeof window !== 'undefined' ? window : globalThis);
