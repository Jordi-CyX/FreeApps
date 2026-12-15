/* Screw Loose – spel (canvas + DOM). De regels staan in logic.js (zonder DOM); dit bestand tekent, speelt geluid en bewaart de voortgang. */
(function () {
  'use strict';
  var SJ = window.SJLogic, KEY = 'freeapps.screwjam.v1', NL = SJ.NLEVELS, BW = SJ.BW, BH = SJ.BH, COL = SJ.COLORS;
  var BOT = /[?&]bot=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- opslag ---------- */
  var save = { v: 1, unlocked: 1, stars: {}, muted: false, level: 1, tips: {} };
  (function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!o || typeof o !== 'object') return;
      save.unlocked = Math.max(1, Math.min(NL, o.unlocked | 0 || 1));
      if (o.stars && typeof o.stars === 'object') for (var k in o.stars) { var n = +k, s = o.stars[k] | 0; if (n >= 1 && n <= NL && s >= 1 && s <= 3) save.stars[n] = s; }
      save.muted = !!o.muted; save.musicOff = !!o.musicOff; save.level = Math.max(1, Math.min(save.unlocked, o.level | 0 || save.unlocked));
      if (o.tips && typeof o.tips === 'object') save.tips = o.tips;
    } catch (e) {}
  })();
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function totalStars() { var t = 0; for (var k in save.stars) t += save.stars[k]; return t; }

  /* ---------- geluid (WebAudio, gegenereerd) ---------- */
  var ac = null, noiseBuf = null;
  function ensureAudio() {
    try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === 'suspended') ac.resume(); } catch (e) {}
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (save.muted || !ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, vol, delay, freq) {
    if (save.muted || !ac) return;
    try {
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      var t0 = ac.currentTime + (delay || 0), s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 900, t0); f.frequency.exponentialRampToValueAtTime(120, t0 + dur);
      g.gain.setValueAtTime(vol || 0.2, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + dur);
    } catch (e) {}
  }
  var SFX = {
    click: function () { tone(520, 0.07, 'triangle', 0.1); },
    pick: function () { tone(700, 0.05, 'square', 0.05, 1.5); noise(0.05, 0.05, 0, 3000); },
    drop: function () { tone(300, 0.09, 'triangle', 0.12, 0.7); },
    box: function (k) { tone(500 + k * 140, 0.12, 'sine', 0.16); },
    done: function () { tone(660, 0.1, 'triangle', 0.14); tone(880, 0.1, 'triangle', 0.14, 0, 0.08); tone(1175, 0.16, 'triangle', 0.14, 0, 0.16); },
    fall: function () { noise(0.35, 0.22, 0, 700); tone(130, 0.3, 'sine', 0.2, 0.5); },
    no: function () { tone(180, 0.14, 'sawtooth', 0.07, 0.8); },
    win: function () { [523, 659, 784, 1046, 1319].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.16, 0, i * 0.1); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.28, 'sawtooth', 0.09, 0.9, i * 0.14); }); },
    power: function () { tone(440, 0.12, 'triangle', 0.14); tone(660, 0.14, 'triangle', 0.14, 0, 0.09); }
  };

  /* ---------- canvas ---------- */
  var cv = $('c'), ctx = cv.getContext('2d');
  var elMenu = $('menu'), elRes = $('result'), elLvl = $('lvl'), elStar = $('starChip'), elMute = $('mute'), elToast = $('toast');
  var W = 390, H = 844, DPR = 1, SC = 1, OX = 0, OY = 0, BOXY = 0, BOXH = 50, BOXW = 110, ROWX = 0, ROWW = 300, PREVW = 56, TRAYY = 0, TRAYH = 44;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var top = $('hud').getBoundingClientRect().bottom + 4, bot = $('bar').getBoundingClientRect().top - 4, availH = Math.max(260, bot - top), gap = 8;
    BOXH = Math.max(44, Math.min(62, availH * 0.1)); TRAYH = Math.max(40, Math.min(54, availH * 0.085));
    var bAvail = availH - BOXH - TRAYH - gap * 2;
    SC = Math.max(0.5, Math.min((W - 16) / BW, bAvail / BH, 2.2));
    var bw = BW * SC, bh = BH * SC, total = BOXH + gap + bh + gap + TRAYH, y0 = top + Math.max(0, (availH - total) / 2);
    BOXY = y0; OY = BOXY + BOXH + gap; TRAYY = OY + bh + gap; OX = (W - bw) / 2;
    ROWW = Math.max(Math.min(W - 16, 460), Math.min(bw, W - 16)); ROWX = (W - ROWW) / 2; BOXW = (ROWW - PREVW - 16) / 2;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  /* ---------- toestand ---------- */
  var L = null, S = null, state = 'menu', menuLevel = save.level;
  var vis = { boxes: {}, tray: [] }, tl = [], flies = [], falls = [], parts = [], shakes = {}, ending = null, now = 0;
  var R = 10; // schroefstraal in px (afhankelijk van schaal)

  function toast(msg, ms) { elToast.textContent = msg; elToast.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(function () { elToast.classList.add('hidden'); }, ms || 3200); }
  function setOv(el) { [elMenu, elRes].forEach(function (x) { x.classList.toggle('hidden', x !== el); }); document.body.classList.toggle('ov', !!el); }
  function updateChips() {
    elLvl.textContent = 'Level ' + (L ? L.n : save.level); elStar.textContent = '⭐ ' + totalStars(); elMute.textContent = save.muted ? '🔇' : '🔊';
    var u = $('bUndo'), sl = $('bSlot');
    if (S) {
      var canU = S.undoLeft > 0 && S.hist.length > 0 && (S.status === 'play');
      u.classList.toggle('used', !canU); u.querySelector('.badge').textContent = S.undoLeft; sl.classList.toggle('used', S.slotLeft <= 0 || S.status !== 'play'); sl.querySelector('.badge').textContent = S.slotLeft;
    }
  }
  var TIPS = {
    1: 'Tik op een schroef die vrij ligt. Drie van dezelfde kleur vullen de doos bovenin.',
    2: 'Past een schroef niet in een doos? Dan gaat hij in de bak onderin. Een volle bak betekent verlies.',
    3: 'Zie je een gekleurd stipje door een plaatje heen? Die schroef zit eronder. Haal eerst het plaatje weg.',
    5: 'Je hebt per level één gratis Terug en één gratis Extra plek.'
  };

  /* zichtbare toestand (kan wat achterlopen op de logica terwijl schroeven vliegen) */
  function syncVis() {
    vis.boxes = {}; vis.tray = []; tl = []; flies = []; falls = []; parts = []; ending = null;
    for (var k = 0; k < S.cap; k++) vis.tray.push(S.tray[k] >= 0 ? S.tray[k] : -1);
    for (var s = 0; s < SJ.NBOX; s++) { var b = S.act[s]; if (b >= 0) vis.boxes[b] = { id: b, slot: s, color: L.boxes[b], fill: S.fill[b], show: 0, leave: 0 }; }
  }
  function loadLevel(n) {
    L = SJ.getLevel(n); S = SJ.newState(L); save.level = n; persist(); syncVis(); updateChips(); state = 'play'; shakes = {};
  }
  function startLevel(n) {
    ensureAudio(); setOv(null); loadLevel(n);
    if (TIPS[n] && !save.tips[n]) { save.tips[n] = 1; persist(); toast(TIPS[n], 6500); }
  }

  /* ---------- plaatsen op het scherm ---------- */
  function scr(x, y) { return { x: OX + x * SC, y: OY + y * SC }; }
  function boxX(slot) { return ROWX + slot * (BOXW + 8); }
  function boxSlotPos(slot, k) { var bx = boxX(slot); return { x: bx + BOXW * (k + 0.5) / 3, y: BOXY + BOXH * 0.57 }; }
  function trayW() { return ROWW; }
  function trayPos(i) { var n = S.cap, w = trayW(); return { x: ROWX + w * (i + 0.5) / n, y: TRAYY + TRAYH / 2 }; }
  function sched(at, fn) { tl.push({ at: at, fn: fn }); }
  function fly(x0, y0, x1, y1, t0, dur, c, r0, r1) { flies.push({ x0: x0, y0: y0, x1: x1, y1: y1, t0: t0, dur: dur, c: c, r0: r0, r1: r1 }); }
  function burst(x, y, c, n) { for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = 40 + Math.random() * 160; parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t0: now, life: 500 + Math.random() * 400, c: c, s: 2 + Math.random() * 3 }); } }

  var FLY = 260;
  function animate(ev) {
    var tIn = now, last = now, i;
    for (i = 0; i < ev.length; i++) {
      var e = ev[i], sc = e.screw >= 0 && e.screw !== undefined ? L.screws[e.screw] : null, p, q;
      if (e.t === 'box') {
        p = scr(sc.x, sc.y); q = boxSlotPos(e.slot, e.k); fly(p.x, p.y, q.x, q.y, now, FLY, e.color, R, R * 0.9);
        (function (e) { sched(now + FLY, function () { var vb = vis.boxes[e.box]; if (vb) vb.fill++; SFX.box(e.k); }); })(e); last = Math.max(last, now + FLY);
      } else if (e.t === 'tray') {
        p = scr(sc.x, sc.y); q = trayPos(e.slot); fly(p.x, p.y, q.x, q.y, now, FLY, e.color, R, R * 0.9);
        (function (e) { sched(now + FLY, function () { vis.tray[e.slot] = e.screw; SFX.drop(); }); })(e); last = Math.max(last, now + FLY);
      } else if (e.t === 'fall') {
        falls.push({ plate: e.plate, t0: now + 40, vx: (Math.random() - 0.5) * 60, vr: (Math.random() - 0.5) * 1.6 }); sched(now + 40, SFX.fall);
      } else if (e.t === 'done') {
        (function (e, at) { sched(at, function () { var vb = vis.boxes[e.box]; if (vb) { vb.leave = at; var bp = boxSlotPos(e.slot, 1); burst(bp.x, bp.y, COL[e.color], 18); } SFX.done(); }); })(e, last + 80);
        tIn = last + 80 + 260;
      } else if (e.t === 'in') {
        vis.boxes[e.box] = { id: e.box, slot: e.slot, color: e.color, fill: 0, show: tIn, leave: 0 };
      } else if (e.t === 'tray2box') {
        (function (e, at) {
          sched(at, function () {
            var from = trayPos(e.slot), to = boxSlotPos(e.bslot, e.k); if (vis.tray[e.slot] === e.screw) vis.tray[e.slot] = -1;
            fly(from.x, from.y, to.x, to.y, at, FLY, e.color, R * 0.9, R * 0.9);
            sched(at + FLY, function () { var vb = vis.boxes[e.box]; if (vb) vb.fill++; SFX.box(e.k); });
          });
          last = Math.max(last, at + FLY);
        })(e, tIn + 40); tIn += 110;
      }
    }
    if (S.status !== 'play') ending = { at: Math.max(last, tIn) + 650, win: S.status === 'win' };
    updateChips();
  }

  /* ---------- invoer ---------- */
  function hit(px, py) {
    var best = -1, bd = Math.max(R + 8, 20), blocked = -1, i;
    for (i = 0; i < L.screws.length; i++) {
      if (S.rem[i]) continue; var p = scr(L.screws[i].x, L.screws[i].y), d = Math.hypot(p.x - px, p.y - py);
      if (d > bd) continue;
      if (SJ.isFree(S, i)) { best = i; bd = d; } else if (best < 0) blocked = i;
    }
    return best >= 0 ? best : (blocked >= 0 ? -2 - blocked : -1);
  }
  function tapScrew(i) {
    if (state !== 'play' || !S || S.status !== 'play') return false;
    var ev = SJ.tap(S, i);
    if (!ev) {
      if (S.err === 'full') { toast('De bak is vol! Kies een schroef die in een doos past.', 2600); SFX.no(); }
      return false;
    }
    SFX.pick(); animate(ev); return true;
  }
  function onDown(e) {
    if (state !== 'play') return; ensureAudio(); e.preventDefault();
    var h = hit(e.clientX, e.clientY);
    if (h >= 0) tapScrew(h);
    else if (h <= -2) {
      var j, bl = L.blockers[-2 - h]; for (j = 0; j < bl.length; j++) if (S.pc[bl[j]] > 0) shakes[bl[j]] = now;
      SFX.no(); toast('Die schroef zit nog onder een plaatje.', 1800);
    }
  }
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  /* ---------- tekenen ---------- */
  function rrect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function shade(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; } return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; }
  function drawScrew(x, y, r, c, ang, alpha) {
    var col = COL[c]; ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x + r * 0.08, y + r * 0.2, r, 0, 6.283); ctx.fill();
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, shade(col, 0.55)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.3));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.14); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = Math.max(1.4, r * 0.2); ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(x - Math.cos(ang) * r * 0.5, y - Math.sin(ang) * r * 0.5); ctx.lineTo(x + Math.cos(ang) * r * 0.5, y + Math.sin(ang) * r * 0.5); ctx.stroke();
    ctx.restore();
  }
  function screwAng(i) { return (i * 2.399) % 3.1416; }
  function drawPlate(pl, dx, dy, rot, alpha) {
    var w = pl.w * SC, h = pl.h * SC, base = SJ.PLATE_COLORS[pl.col];
    ctx.save(); ctx.translate(OX + pl.x * SC + dx, OY + pl.y * SC + dy); ctx.rotate(pl.a * Math.PI / 180 + rot); ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.32)'; rrect(-w / 2 + 1.5 * SC, -h / 2 + 4 * SC, w, h, 10 * SC); ctx.fill();
    var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, shade(base, 0.3)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.18));
    ctx.fillStyle = g; rrect(-w / 2, -h / 2, w, h, 10 * SC); ctx.fill();
    ctx.lineWidth = Math.max(1.5, 2 * SC); ctx.strokeStyle = 'rgba(40,25,70,.55)'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = Math.max(1, 1.5 * SC); rrect(-w / 2 + 3 * SC, -h / 2 + 3 * SC, w - 6 * SC, h - 6 * SC, 8 * SC); ctx.stroke();
    // gaten van de schroeven (ook van de al verwijderde)
    for (var i = 0; i < L.screws.length; i++) {
      var s = L.screws[i]; if (s.p !== pl.id) continue;
      var ddx = s.x - pl.x, ddy = s.y - pl.y, lx = (ddx * pl.ca + ddy * pl.sa) * SC, ly = (-ddx * pl.sa + ddy * pl.ca) * SC;
      ctx.fillStyle = 'rgba(30,15,50,.4)'; ctx.beginPath(); ctx.arc(lx, ly, R * 0.82, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  function ease(u) { return 1 - Math.pow(1 - u, 3); }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!L || !S) return;
    R = Math.max(8.5, SJ.SR * SC);
    var i, p, pl;
    // bordpaneel
    ctx.fillStyle = 'rgba(10,8,40,.28)'; rrect(OX - 6, OY - 6, BW * SC + 12, BH * SC + 12, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 2; ctx.stroke();
    // plaatjes + schroeven in volgorde van onder naar boven
    for (i = 0; i < L.plates.length; i++) {
      if (S.pc[i] <= 0) continue; pl = L.plates[i];
      var sh = shakes[i] ? Math.max(0, 1 - (now - shakes[i]) / 350) : 0, dx = sh ? Math.sin((now - shakes[i]) / 18) * 4 * sh : 0;
      drawPlate(pl, dx, 0, 0, 1);
      for (var k = 0; k < L.screws.length; k++) { var s = L.screws[k]; if (s.p !== i || S.rem[k]) continue; var q = scr(s.x, s.y); drawScrew(q.x + dx, q.y, R, s.c, screwAng(k)); }
    }
    // schroeven onder een plaatje: vaag zichtbaar, zodat je kunt plannen
    for (i = 0; i < L.screws.length; i++) {
      if (S.rem[i] || SJ.isFree(S, i)) continue; var g = L.screws[i], gp = scr(g.x, g.y);
      ctx.fillStyle = COL[g.c]; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(gp.x, gp.y, R * 0.55, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 0.55; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
    }
    // hulpring in de eerste levels
    if (L.n <= 2 && S.status === 'play') {
      var pulse = 0.5 + 0.5 * Math.sin(now / 220);
      for (i = 0; i < L.screws.length; i++) if (!S.rem[i] && SJ.isFree(S, i) && SJ.matchBox(S, L.screws[i].c) >= 0) { var hp = scr(L.screws[i].x, L.screws[i].y); ctx.strokeStyle = 'rgba(255,255,255,' + (0.4 + 0.5 * pulse) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hp.x, hp.y, R * (1.35 + 0.25 * pulse), 0, 6.283); ctx.stroke(); }
    }
    // vallende plaatjes
    for (i = falls.length - 1; i >= 0; i--) {
      var f = falls[i], u = (now - f.t0) / 1000; if (u < 0) continue; if (u > 1.1) { falls.splice(i, 1); continue; }
      drawPlate(L.plates[f.plate], f.vx * u, 900 * u * u * SC * 0.6 + 20 * u, f.vr * u, Math.max(0, 1 - u / 1.05));
    }
    drawBoxes(); drawTray();
    // vliegende schroeven
    for (i = flies.length - 1; i >= 0; i--) {
      var fl = flies[i], uu = (now - fl.t0) / fl.dur; if (uu < 0) continue; if (uu >= 1) { flies.splice(i, 1); continue; }
      var e = ease(uu), x = fl.x0 + (fl.x1 - fl.x0) * e, y = fl.y0 + (fl.y1 - fl.y0) * e - Math.sin(uu * Math.PI) * 26, rr = fl.r0 + (fl.r1 - fl.r0) * e;
      drawScrew(x, y, rr, fl.c, uu * 9);
    }
    // deeltjes
    for (i = parts.length - 1; i >= 0; i--) {
      var pt = parts[i], a = (now - pt.t0) / pt.life; if (a >= 1) { parts.splice(i, 1); continue; } var t = (now - pt.t0) / 1000;
      ctx.globalAlpha = 1 - a; ctx.fillStyle = pt.c; ctx.fillRect(pt.x + pt.vx * t - pt.s / 2, pt.y + pt.vy * t + 300 * t * t - pt.s / 2, pt.s, pt.s);
    }
    ctx.globalAlpha = 1;
  }
  function drawBoxes() {
    var ids = Object.keys(vis.boxes), i, k;
    for (i = 0; i < ids.length; i++) {
      var vb = vis.boxes[ids[i]]; if (now < vb.show) continue;
      var inA = Math.min(1, (now - vb.show) / 260), outA = vb.leave ? Math.min(1, (now - vb.leave) / 300) : 0;
      if (outA >= 1) { delete vis.boxes[ids[i]]; continue; }
      var bx = boxX(vb.slot), by = BOXY, w = BOXW, h = BOXH, col = COL[vb.color];
      ctx.save(); ctx.globalAlpha = (vb.show ? ease(inA) : 1) * (1 - outA);
      var oy = vb.leave ? -outA * 24 : (vb.show ? (1 - ease(inA)) * -26 : 0); ctx.translate(0, oy);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; rrect(bx, by + 3, w, h, 12); ctx.fill();
      var g = ctx.createLinearGradient(0, by, 0, by + h); g.addColorStop(0, shade(col, 0.25)); g.addColorStop(1, shade(col, -0.35));
      ctx.fillStyle = g; rrect(bx, by, w, h, 12); ctx.fill();
      ctx.fillStyle = 'rgba(15,10,45,.62)'; rrect(bx + 5, by + h * 0.2, w - 10, h * 0.7, 9); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.55)'; rrect(bx, by, w, h, 12); ctx.stroke();
      var sr = Math.min(BOXH * 0.27, (w - 20) / 6.4);
      for (k = 0; k < 3; k++) {
        var sp = boxSlotPos(vb.slot, k);
        if (k < vb.fill) drawScrew(sp.x, sp.y, sr, vb.color, 0.6 + k);
        else { ctx.strokeStyle = col; ctx.globalAlpha *= 0.85; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(sp.x, sp.y, sr, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = (vb.show ? ease(inA) : 1) * (1 - outA); }
      }
      ctx.restore();
    }
    // volgende dozen
    var px = ROWX + 2 * (BOXW + 8), py = BOXY;
    ctx.fillStyle = 'rgba(10,8,40,.4)'; rrect(px, py, PREVW, BOXH, 12); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '800 10px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Straks', px + PREVW / 2, py + 13);
    var left = L.boxes.length - S.next, show = Math.min(3, left), sz = Math.min(14, (PREVW - 12) / 3 - 2);
    for (i = 0; i < show; i++) { var cx = px + PREVW / 2 + (i - (show - 1) / 2) * (sz + 3); ctx.fillStyle = COL[L.boxes[S.next + i]]; rrect(cx - sz / 2, py + 22, sz, sz + 4, 4); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.stroke(); }
    if (left > 3) { ctx.fillStyle = '#fff'; ctx.fillText('+' + (left - 3), px + PREVW / 2, py + BOXH - 4); } else if (left === 0) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText('laatste', px + PREVW / 2, py + BOXH - 8); }
  }
  function drawTray() {
    var n = S.cap, w = trayW(), x = ROWX, y = TRAYY, h = TRAYH, full = SJ.trayCount(S) >= n, i;
    ctx.fillStyle = full ? 'rgba(160,30,50,.55)' : 'rgba(10,8,40,.45)'; rrect(x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = full ? 'rgba(255,120,120,.9)' : 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; rrect(x, y, w, h, 16); ctx.stroke();
    var sr = Math.min(h * 0.34, w / n * 0.38);
    for (i = 0; i < n; i++) {
      var p = trayPos(i); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(p.x, p.y, sr + 3, 0, 6.283); ctx.fill();
      var sid = vis.tray[i]; if (sid >= 0) drawScrew(p.x, p.y, sr, L.screws[sid].c, screwAng(sid));
    }
  }

  /* ---------- hoofdlus ---------- */
  function showResult(win) {
    var stars = win ? SJ.stars(S) : 0, n = L.n;
    $('resTitle').textContent = win ? (n === NL ? 'Alle levels gehaald!' : 'Gelukt!') : 'Bak vol!';
    var st = $('resStars'); st.innerHTML = ''; st.classList.toggle('hidden', !win);
    for (var i = 0; i < 3; i++) { var sp = document.createElement('span'); sp.className = 'star' + (i < stars ? ' on' : ''); sp.textContent = '★'; sp.style.animationDelay = (i * 0.18) + 's'; st.appendChild(sp); }
    var btn = $('btnNext'), canU = S.undoLeft > 0 && S.hist.length > 0, canS = S.slotLeft > 0;
    $('resUndo').classList.toggle('hidden', win || !canU); $('resSlot').classList.toggle('hidden', win || !canS);
    if (win) {
      var prev = save.stars[n] || 0; if (stars > prev) save.stars[n] = stars; if (n + 1 <= NL && save.unlocked < n + 1) save.unlocked = n + 1; save.level = Math.min(NL, n + 1); persist();
      $('resSub').textContent = S.moves + ' schroeven eruit gedraaid' + (stars === 3 ? ' zonder booster. Top!' : stars === 2 ? ' met één booster.' : ' met beide boosters.');
      if (n < NL) { btn.textContent = 'Volgende level'; btn.dataset.act = 'next'; } else { btn.textContent = 'Menu'; btn.dataset.act = 'menu'; }
      $('btnAgain').textContent = 'Nog een keer spelen'; $('btnAgain').classList.remove('hidden'); SFX.win(); burst(W / 2, H * 0.4, '#ffd23f', 40);
    } else {
      $('resSub').textContent = 'Geen enkele vrije schroef past nog in een doos en de bak zit vol.' + (canU || canS ? ' Gebruik een gratis booster of begin opnieuw.' : '');
      btn.textContent = 'Opnieuw proberen'; btn.dataset.act = 'again'; $('btnAgain').classList.add('hidden'); SFX.lose();
    }
    state = 'end'; updateChips(); setOv(elRes);
  }
  var last = 0;
  function frame(t) {
    now = t;
    if (tl.length) { var due = tl.filter(function (x) { return x.at <= now; }); if (due.length) { tl = tl.filter(function (x) { return x.at > now; }); due.sort(function (a, b) { return a.at - b.at; }); due.forEach(function (x) { x.fn(); }); } }
    if (ending && now >= ending.at && state === 'play') { var w = ending.win; ending = null; showResult(w); }
    draw(); requestAnimationFrame(frame);
  }
  function flush() { // voor tests: alle lopende animaties meteen afronden
    var guard = 0; while ((tl.length || flies.length) && guard++ < 50) { tl.sort(function (a, b) { return a.at - b.at; }); var x = tl.shift(); if (x) { now = Math.max(now, x.at); x.fn(); } else flies = []; }
    flies = []; falls = []; if (ending && state === 'play') { var w = ending.win; ending = null; showResult(w); }
  }

  /* ---------- menu en knoppen ---------- */
  function renderMenu() {
    var grid = $('levels'); grid.innerHTML = ''; var done = 0;
    for (var n = 1; n <= NL; n++) {
      var st = save.stars[n] || 0, lock = n > save.unlocked; if (st) done++;
      var b = document.createElement('button'); b.className = 'lv' + (st ? ' done' : '') + (n === menuLevel ? ' on' : '') + (lock ? ' lock' : ''); b.setAttribute('role', 'option'); b.dataset.n = n; b.disabled = lock;
      b.innerHTML = '<b>' + (lock ? '🔒' : n) + '</b><i>' + (st ? '★★★'.slice(0, st) : '') + '</i>'; grid.appendChild(b);
    }
    $('lvlCount').textContent = done + '/' + NL + ' gehaald'; $('menuStars').textContent = '⭐ ' + totalStars() + ' / ' + NL * 3;
    $('start').textContent = 'Speel level ' + menuLevel; updateChips();
  }
  function showMenu() { state = 'menu'; menuLevel = Math.min(save.unlocked, Math.max(1, save.level)); renderMenu(); setOv(elMenu); var on = $('levels').querySelector('.on'); if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'nearest' }); } catch (e) {} } }
  $('levels').addEventListener('click', function (e) { var b = e.target.closest('.lv'); if (!b || b.disabled) return; menuLevel = +b.dataset.n; SFX.click(); renderMenu(); });
  $('start').addEventListener('click', function () { SFX.click(); startLevel(menuLevel); });
  $('btnNext').addEventListener('click', function () { SFX.click(); var a = this.dataset.act; if (a === 'next') startLevel(L.n + 1); else if (a === 'again') startLevel(L.n); else showMenu(); });
  $('btnAgain').addEventListener('click', function () { SFX.click(); startLevel(L.n); });
  $('resMenu').addEventListener('click', function () { SFX.click(); showMenu(); });
  function rescue(kind) {
    if (kind === 'undo' ? !SJ.undo(S) : !SJ.addSlot(S)) return;
    SFX.power(); syncVis(); state = 'play'; setOv(null); updateChips(); toast(kind === 'undo' ? 'Laatste zet teruggezet' : 'Extra plek in de bak', 2000);
  }
  $('resUndo').addEventListener('click', function () { rescue('undo'); });
  $('resSlot').addEventListener('click', function () { rescue('slot'); });
  $('bUndo').addEventListener('click', function () {
    if (state !== 'play' || S.status !== 'play') return; ensureAudio();
    if (S.undoLeft <= 0) { toast('Je gratis Terug is al gebruikt in dit level', 2200); SFX.no(); return; }
    if (!S.hist.length) { toast('Er is nog niets om terug te zetten', 1800); SFX.no(); return; }
    SJ.undo(S); SFX.power(); syncVis(); updateChips();
  });
  $('bSlot').addEventListener('click', function () {
    if (state !== 'play' || S.status !== 'play') return; ensureAudio();
    if (S.slotLeft <= 0) { toast('Je gratis extra plek is al gebruikt in dit level', 2200); SFX.no(); return; }
    SJ.addSlot(S); SFX.power(); syncVis(); updateChips(); toast('Extra plek in de bak (nu ' + S.cap + ')', 2000);
  });
  $('bRestart').addEventListener('click', function () { SFX.click(); startLevel(L.n); });
  $('bMenu').addEventListener('click', function () { SFX.click(); showMenu(); });
  elMute.addEventListener('click', function () { save.muted = !save.muted; persist(); updateChips(); ensureAudio(); SFX.click(); });

  /* ---------- start ---------- */
  SJ.getLevel(save.level);
  loadLevel(save.level); resize(); showMenu();
  requestAnimationFrame(function (t) { now = t; frame(t); });
  if (BOT) window.__sj = {
    SJ: SJ, save: save, get S() { return S; }, get L() { return L; }, get state() { return state; }, get view() { return { SC: SC, OX: OX, OY: OY, W: W, H: H, R: R }; },
    pos: function (i) { return scr(L.screws[i].x, L.screws[i].y); }, tap: tapScrew, flush: flush, play: startLevel, menu: showMenu,
    get anim() { return { tl: tl.length, flies: flies.length, falls: falls.length }; }, get vis() { return vis; }
  };
  /* ---------- muziek (gedeelde module ../music.js) ---------- */
  if (window.FAMusic) {
    try {
      window.FAMusic.attachButton($('music'), { get: function () { return !save.musicOff; }, set: function (on) { save.musicOff = !on; persist(); } });
      window.FAMusic.start('screwloose');
    } catch (e) {}
  }
})();
