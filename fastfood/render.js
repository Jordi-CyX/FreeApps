/* FastFood – tekenen op Canvas 2D. */
(function (G) {
  'use strict';
  var FF = G.FF;
  var EM = {};
  var EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  function emojiImg(e) {
    if (EM[e]) return EM[e];
    var c = document.createElement('canvas'); c.width = c.height = 96;
    var x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '76px ' + EMOJI_FONT; x.fillText(e, 48, 54);
    return (EM[e] = c);
  }
  function emoji(ctx, e, x, y, size) { ctx.drawImage(emojiImg(e), x - size / 2, y - size / 2, size, size); }
  FF.emojiImg = emojiImg;
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function shade(hex, f) { // f<0 donkerder, f>0 lichter
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function m(v) { return Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f); }
    return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
  }

  FF.render = function (ctx, view, time) {
    var S = FF.state(), R = FF.rt(), d = R.def, th = d.theme, L = FF.L, W = FF.W, H = FF.H;
    var cw = view.cw, ch = view.ch;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    // achtergrond buiten de wereld
    ctx.fillStyle = th.floorB; ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = th.wall2; ctx.fillRect(0, 0, cw, view.y0 + L.wallH * view.s);
    ctx.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.x0, view.dpr * view.y0);
    var X0 = -view.x0 / view.s, X1 = (cw - view.x0) / view.s;

    // eetzaal-vloer (dambord)
    var T = 32;
    for (var y = L.counterY; y < (ch - view.y0) / view.s + T; y += T) for (var x = Math.floor(X0 / T) * T; x < X1; x += T) {
      ctx.fillStyle = ((x / T + (y - L.counterY) / T) & 1) ? th.floorA : th.floorB; ctx.fillRect(x, y, T, T);
    }
    // keukenvloer
    var K = 24;
    for (y = L.wallH; y < L.counterY; y += K) for (x = Math.floor(X0 / K) * K; x < X1; x += K) {
      ctx.fillStyle = ((x / K + y / K) & 1) ? th.kitchen : th.kitchen2; ctx.fillRect(x, y, K, Math.min(K, L.counterY - y));
    }
    // muur
    ctx.fillStyle = th.wall; ctx.fillRect(X0, -200, X1 - X0, 200 + L.wallH);
    ctx.fillStyle = th.wall2; ctx.fillRect(X0, L.wallH - 6, X1 - X0, 6);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    for (x = Math.floor(X0 / 40) * 40; x < X1; x += 40) ctx.fillRect(x, 0, 20, L.wallH - 6);

    // stations
    var n = d.stations.length, sp = Math.min(62, (W - 30) / n), bw = sp - 8;
    var bounce = Math.sin(time * 6) * 2;
    for (var i = 0; i < n; i++) {
      var sx = FF.stationX(i, n), lv = S.rest.levels[i], top = L.stationY - 32, bh = 60;
      var locked = !lv, isNext = locked && i === FF.nextLocked();
      ctx.fillStyle = 'rgba(0,0,0,.15)'; rr(ctx, sx - bw / 2 + 2, top + 4, bw, bh, 9); ctx.fill();
      if (locked) {
        ctx.globalAlpha = isNext ? 0.85 : 0.45;
        ctx.fillStyle = '#9aa0a8'; rr(ctx, sx - bw / 2, top, bw, bh, 9); ctx.fill();
        ctx.globalAlpha = 0.35; emoji(ctx, d.stations[i].e, sx, top + 24, 30); ctx.globalAlpha = 1;
        emoji(ctx, '🔒', sx, top + 22, 18);
        if (isNext) {
          var can = S.coins >= FF.unlockCost(i);
          ctx.fillStyle = can ? '#2bb24c' : 'rgba(0,0,0,.55)'; rr(ctx, sx - bw / 2 + 2, top + bh - 18, bw - 4, 16, 8); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(FF.fmtCost(FF.unlockCost(i)), sx, top + bh - 10);
          if (can) { ctx.strokeStyle = '#2bb24c'; ctx.lineWidth = 2.5; rr(ctx, sx - bw / 2 - 2, top - 2 + bounce * 0.3, bw + 4, bh + 4, 11); ctx.stroke(); }
        }
        ctx.globalAlpha = 1;
        continue;
      }
      // werkbank
      var g = ctx.createLinearGradient(0, top, 0, top + bh);
      g.addColorStop(0, '#f4f6f8'); g.addColorStop(1, '#b9c0c9');
      ctx.fillStyle = g; rr(ctx, sx - bw / 2, top, bw, bh, 9); ctx.fill();
      ctx.fillStyle = th.accent; rr(ctx, sx - bw / 2, top, bw, 7, 4); ctx.fill();
      emoji(ctx, d.stations[i].e, sx, top + 27, 30);
      // level-badge
      ctx.fillStyle = 'rgba(20,25,40,.82)'; rr(ctx, sx - 19, top + bh - 15, 38, 15, 7); ctx.fill();
      ctx.fillStyle = lv >= FF.MAX_LEVEL ? '#ffd23f' : '#fff'; ctx.font = 'bold 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(lv >= FF.MAX_LEVEL ? 'MAX' : 'Lv ' + lv, sx, top + bh - 7);
      // upgrade mogelijk: groene pijl
      if (lv < FF.MAX_LEVEL && S.coins >= FF.upgradeCost(i, 1)) {
        ctx.fillStyle = '#2bb24c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        var ax = sx + bw / 2 - 6, ay = top + 2 + bounce;
        ctx.beginPath(); ctx.arc(ax, ay, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(ax, ay - 5); ctx.lineTo(ax + 4.5, ay + 0.5); ctx.lineTo(ax + 1.6, ay + 0.5); ctx.lineTo(ax + 1.6, ay + 4.5); ctx.lineTo(ax - 1.6, ay + 4.5); ctx.lineTo(ax - 1.6, ay + 0.5); ctx.lineTo(ax - 4.5, ay + 0.5); ctx.closePath(); ctx.fill();
      }
    }

    // uitgiftebalie
    ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(ctx, 14, L.counterY - 8, W - 28, 26, 8); ctx.fill();
    ctx.fillStyle = shade(th.counter, -0.15); rr(ctx, 12, L.counterY - 10, W - 24, 24, 8); ctx.fill();
    ctx.fillStyle = shade(th.counter, 0.25); rr(ctx, 12, L.counterY - 10, W - 24, 10, 6); ctx.fill();
    R.dishes.forEach(function (ds, k) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ds.x, L.counterY - 4, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      emoji(ctx, ds.e, ds.x, L.counterY - 10, 18);
    });

    // tafels
    for (i = 0; i < FF.MAX_TABLES; i++) {
      var t = FF.TABLES[i];
      if (i >= S.rest.tables) {
        if (i === S.rest.tables) { ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; rr(ctx, t.x - 26, t.y - 18, 52, 36, 10); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.font = 'bold 20px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', t.x, t.y + 1); }
        continue;
      }
      // stoelen
      [-1, 1].forEach(function (sd) {
        ctx.fillStyle = shade(th.table, -0.35); rr(ctx, t.x + sd * 36 - 10, t.y - 4, 20, 18, 5); ctx.fill();
        ctx.fillStyle = shade(th.table, -0.15); rr(ctx, t.x + sd * 36 - 10, t.y - 10, 20, 8, 4); ctx.fill();
      });
      ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(ctx, t.x - 25, t.y - 13, 50, 34, 9); ctx.fill();
      ctx.fillStyle = th.table; rr(ctx, t.x - 26, t.y - 18, 52, 34, 9); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(ctx, t.x - 22, t.y - 15, 44, 8, 5); ctx.fill();
    }
    // deur(mat)
    ctx.fillStyle = shade(th.wall, -0.2); rr(ctx, L.doorX - 34, H - 18, 68, 30, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.font = 'bold 9px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('WELKOM', L.doorX, H - 6);

    // personages (op y gesorteerd)
    var ents = R.customers.concat(R.chefs, R.waiters).sort(function (a, b) { return a.y - b.y; });
    ents.forEach(function (a) { drawChar(ctx, a, time); });
    // etende klanten: gerecht op tafel
    R.customers.forEach(function (c) { if (c.st === 'eat' && c.dish) { var t = FF.TABLES[c.seat >> 1]; emoji(ctx, c.dish, t.x + (c.seat & 1 ? 12 : -12), t.y - 4, 16); } });
    // bubbels van wachtende klanten
    R.customers.forEach(function (c) {
      if (c.st !== 'wait' || !c.order) return;
      var bx = c.x, by = c.y - 46 + Math.sin(time * 3 + c.seat) * 1.5;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(bx, by, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 4, by + 11); ctx.lineTo(bx, by + 18); ctx.lineTo(bx + 4, by + 11); ctx.fill();
      emoji(ctx, d.stations[c.order.s].e, bx, by, 17);
    });
    // kook-voortgang
    R.chefs.forEach(function (c) {
      if (c.st !== 'cook') return;
      var p = Math.min(1, c.t / c.dur);
      ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ctx, c.x - 15, c.y - 52, 30, 6, 3); ctx.fill();
      ctx.fillStyle = '#ffd23f'; rr(ctx, c.x - 14, c.y - 51, 28 * p, 4, 2); ctx.fill();
    });
    // muntjes
    var boost = S.boosts.profit > 0;
    R.pops.forEach(function (p) {
      var a = 1 - p.t / 1.1; ctx.globalAlpha = Math.max(0, a);
      ctx.font = 'bold 14px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; var yy = p.y - p.t * 34;
      ctx.strokeText(p.txt, p.x + 8, yy); ctx.fillStyle = boost ? '#7cff6b' : '#ffd23f'; ctx.fillText(p.txt, p.x + 8, yy);
      emoji(ctx, '🪙', p.x - 6 - ctx.measureText(p.txt).width / 2, yy, 13);
      ctx.globalAlpha = 1;
    });
  };

  function drawChar(ctx, a, time) {
    var walking = a.tx != null, ph = walking ? Math.sin(a.walk * 14) : 0, x = a.x, y = a.y, bob = walking ? Math.abs(ph) * 2 : 0;
    var sitting = a.kind === 'cust' && (a.st === 'wait' || a.st === 'eat');
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
    var shirt, skin = a.skin || '#f1c27d';
    if (a.kind === 'chef') shirt = '#ffffff'; else if (a.kind === 'waiter') shirt = '#22262e'; else shirt = a.shirt;
    // benen
    if (!sitting) {
      ctx.fillStyle = a.kind === 'cust' ? '#3d4a66' : '#2b2f38';
      ctx.fillRect(x - 5, y - 9 + ph * 1.5, 4, 9 - ph * 1.5); ctx.fillRect(x + 1, y - 9 - ph * 1.5, 4, 9 + ph * 1.5);
    }
    var by = y - (sitting ? 8 : 9) - bob;
    // lijf
    ctx.fillStyle = shirt; rr(ctx, x - 9, by - 17, 18, 19, 7); ctx.fill();
    if (a.kind === 'chef') { ctx.fillStyle = '#e4e7ec'; rr(ctx, x - 6, by - 10, 12, 12, 3); ctx.fill(); ctx.strokeStyle = '#cfd4db'; ctx.lineWidth = 1; rr(ctx, x - 9, by - 17, 18, 19, 7); ctx.stroke(); }
    if (a.kind === 'waiter') { ctx.fillStyle = '#fff'; ctx.fillRect(x - 3, by - 17, 6, 12); ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.moveTo(x - 4, by - 15); ctx.lineTo(x, by - 13); ctx.lineTo(x + 4, by - 15); ctx.lineTo(x + 4, by - 11); ctx.lineTo(x, by - 13); ctx.lineTo(x - 4, by - 11); ctx.fill(); }
    // hoofd
    var hy = by - 25;
    ctx.fillStyle = a.kind === 'cust' ? skin : '#f1c27d'; ctx.beginPath(); ctx.arc(x, hy, 9, 0, Math.PI * 2); ctx.fill();
    // haar / muts
    if (a.kind === 'chef') {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#d5d9e0'; ctx.lineWidth = 1;
      ctx.fillRect(x - 8, hy - 11, 16, 5);
      ctx.beginPath(); ctx.arc(x - 5, hy - 14, 5.5, 0, 7); ctx.arc(x + 5, hy - 14, 5.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x, hy - 17, 6.5, 0, 7); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = a.kind === 'waiter' ? '#2b1d0e' : a.hair; ctx.beginPath(); ctx.arc(x, hy - 2, 9, Math.PI, 0); ctx.fill();
    }
    // ogen
    var f = a.face || 1; ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(x - 3 + f, hy + 1, 1.3, 0, 7); ctx.arc(x + 3 + f, hy + 1, 1.3, 0, 7); ctx.fill();
    if (a.kind === 'cust' && a.st === 'eat') { ctx.strokeStyle = '#222'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x + f, hy + 4, 2.5, 0.1, Math.PI - 0.1); ctx.stroke(); }
    // draagt eten
    if (a.carry) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x + 10 * f, by - 10, 9, 3.5, 0, 0, 7); ctx.fill();
      emoji(ctx, a.carry, x + 10 * f, by - 16, 16);
    }
  }
})(window);
