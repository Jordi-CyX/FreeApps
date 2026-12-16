/* CyX Arcade – muziekmodule: simpele, zelfgemaakte achtergrondmuziek, procedureel met WebAudio (geen audiobestanden).
   Gebruik in een game (na ../music.js):
     FAMusic.attachButton(document.getElementById('music'), {
       get: function () { return !save.musicOff; },                 // huidige voorkeur (opgeslagen in de game)
       set: function (on) { save.musicOff = !on; persist(); }       // voorkeur bewaren
     });
     FAMusic.start('pinfall');   // of 'mixin', 'screwloose', 'savinglines' (en later andere thema's)
   De muziek begint pas na de eerste tik/toets van de speler (autoplay-regels), pauzeert als de pagina verborgen is
   en geeft geen fouten als WebAudio ontbreekt. */
(function () {
  'use strict';
  // Thema: tempo (BPM), swing, golven, nootlengtes, volume per stem. Melodie: stappen van een 1/8 (of 1/16 bij sub=2),
  // getallen = trap in de toonladder (0 = grondtoon, 7 = octaaf hoger, -1 = octaaf lager), null = rust, '.' = vorige noot aanhouden.
  // Bas: één waarde per maat (4 tellen), zelfde notatie.
  var THEMES = {
    pinfall: { // avontuurlijk en speels: marsachtig, majeur, huppelend
      tempo: 124, swing: 0.08, root: 62, scale: [0, 2, 4, 5, 7, 9, 11], sub: 2,
      lead: { wave: 'triangle', vol: 0.22, len: 0.7 }, bass: { wave: 'triangle', vol: 0.3, len: 0.45 },
      melody: [0, '.', 2, 4, '.', 2, 0, '.', 4, '.', 5, 7, '.', '.', 4, '.',
               5, '.', 4, 2, '.', 4, 5, '.', 2, '.', 1, 2, '.', '.', null, null,
               7, '.', 6, 7, '.', 4, 5, '.', 4, '.', 2, 4, '.', 0, 2, '.',
               1, '.', 2, 3, '.', 4, 5, '.', 4, '.', 1, '.', 0, '.', '.', null],
      bassline: [0, 4, 3, 4, 0, 4, 1, 0], bassSteps: [0, 1.5, 2, 3.5],
      perc: 'x...o...x...o...'
    },
    mixin: { // rustig en bubbelig: langzaam, pentatonisch, zachte klokjes
      tempo: 78, swing: 0.12, root: 65, scale: [0, 2, 4, 7, 9], sub: 1,
      lead: { wave: 'sine', vol: 0.26, len: 1.6, bell: true }, bass: { wave: 'sine', vol: 0.26, len: 0.95 },
      melody: [4, null, 2, 3, null, 4, null, null, 2, null, 1, null, 0, '.', null, null,
               3, null, 4, 5, null, 4, null, 2, 1, null, 2, null, 0, '.', null, null],
      bassline: [0, 3, 1, 0], bassSteps: [0, 2],
      perc: null
    },
    screwloose: { // vrolijke werkplaats: upbeat, staccato, hamerende tikjes
      tempo: 132, swing: 0, root: 60, scale: [0, 2, 4, 5, 7, 9, 10], sub: 2,
      lead: { wave: 'square', vol: 0.1, len: 0.5 }, bass: { wave: 'sawtooth', vol: 0.14, len: 0.4 },
      melody: [0, null, 4, null, 7, null, 4, 5, null, 4, null, 2, 0, null, null, null,
               2, null, 5, null, 7, null, 5, 4, null, 2, null, 1, 2, null, null, null,
               7, null, 7, 6, null, 5, null, 4, 5, null, 4, null, 2, null, 4, null,
               3, null, 4, null, 2, null, 1, null, 0, null, null, null, 0, 2, 4, null],
      bassline: [0, 3, 5, 4, 0, 3, 4, 0], bassSteps: [0, 1, 2, 3],
      perc: 'x.k.o.k.x.k.o.kk'
    },
    savinglines: { // licht maar spannend: mineur, tikkende puls, kleine sprongen
      tempo: 112, swing: 0, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], sub: 2,
      lead: { wave: 'triangle', vol: 0.2, len: 0.6 }, bass: { wave: 'triangle', vol: 0.28, len: 0.5 },
      melody: [0, '.', 2, '.', 4, '.', 2, '.', 1, '.', 2, '.', 0, '.', '.', null,
               4, '.', 5, '.', 4, '.', 2, '.', 3, '.', 2, '.', 1, '.', '.', null,
               7, '.', 6, '.', 4, '.', 6, '.', 5, '.', 4, '.', 2, '.', 4, '.',
               3, '.', 2, '.', 1, '.', 2, '.', 0, '.', '.', '.', null, null, null, null],
      bassline: [0, 0, 5, 4, 0, 0, 3, 4], bassSteps: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
      perc: 'k.k.k.k.k.k.k.kk'
    },
    armygrow: { // legermars: stevig marstempo, tromgeroffel, majeur met kleine-septiem-kleur
      tempo: 116, swing: 0, root: 58, scale: [0, 2, 4, 5, 7, 9, 10], sub: 2,
      lead: { wave: 'square', vol: 0.09, len: 0.75 }, bass: { wave: 'triangle', vol: 0.3, len: 0.45 },
      melody: [0, null, 0, 0, 4, '.', '.', null, 2, null, 2, 2, 5, '.', '.', null,
               4, '.', 2, '.', 0, '.', 4, '.', 7, '.', '.', '.', 4, '.', null, null,
               7, null, 7, 6, 5, '.', 4, '.', 5, null, 5, 4, 2, '.', '.', null,
               4, '.', 5, '.', 6, '.', 4, '.', 0, '.', '.', '.', null, null, 0, 2],
      bassline: [0, 4, 3, 4, 0, 4, 5, 0], bassSteps: [0, 1, 2, 3],
      perc: 'x.k.o.kkx.k.o.ko'
    },
    fastfood: { // vrolijke keuken: swingend, luchtig, stuiterende bas
      tempo: 126, swing: 0.18, root: 65, scale: [0, 2, 4, 5, 7, 9, 11], sub: 2,
      lead: { wave: 'triangle', vol: 0.22, len: 0.55 }, bass: { wave: 'sine', vol: 0.32, len: 0.4 },
      melody: [4, null, 5, 4, null, 2, null, 0, 2, null, 4, null, 2, '.', null, null,
               5, null, 7, 5, null, 4, null, 2, 4, null, 1, null, 2, '.', null, null,
               7, '.', 5, null, 4, null, 5, 7, null, 9, null, 7, 5, '.', null, null,
               4, null, 2, 4, null, 5, null, 4, 2, null, 1, null, 0, '.', '.', null],
      bassline: [0, 3, 4, 0, 5, 3, 4, 0], bassSteps: [0, 1, 2, 3],
      perc: 'k...o...k.k.o...'
    },
    mergeblox: { // chill merge: langzaam, warm, rustige akkoordtonen
      tempo: 84, swing: 0.1, root: 60, scale: [0, 2, 4, 7, 9], sub: 1,
      lead: { wave: 'triangle', vol: 0.2, len: 1.4 }, bass: { wave: 'sine', vol: 0.28, len: 0.95 },
      melody: [0, null, 2, null, 4, '.', 2, null, 1, null, 2, null, 0, '.', null, null,
               4, null, 3, null, 2, '.', 3, null, 4, null, 2, null, 1, '.', null, null,
               5, null, 4, null, 3, '.', 4, null, 2, null, 3, null, 4, '.', null, null,
               1, null, 2, null, 0, '.', null, null, 2, null, 1, null, 0, '.', '.', null],
      bassline: [0, 3, 1, 4, 0, 3, 4, 0], bassSteps: [0, 2.5],
      perc: null
    },
    puzzlejam: { // speelse puzzel: licht, springerig, korte nootjes
      tempo: 108, swing: 0.14, root: 67, scale: [0, 2, 4, 5, 7, 9, 11], sub: 2,
      lead: { wave: 'sine', vol: 0.26, len: 0.5, bell: true }, bass: { wave: 'triangle', vol: 0.24, len: 0.35 },
      melody: [0, null, 4, null, 2, null, 4, 7, null, null, 5, null, 4, null, null, null,
               2, null, 5, null, 4, null, 2, 1, null, null, 2, null, 0, null, null, null,
               7, null, 4, null, 5, null, 7, 9, null, null, 7, null, 5, null, 4, null,
               2, null, 4, null, 1, null, 2, null, 0, '.', null, null, 4, null, 2, null],
      bassline: [0, 5, 3, 4, 0, 5, 1, 0], bassSteps: [0, 1.5, 2, 3.5],
      perc: '..k...o...k...o.'
    },
    commander: { // heldhaftige commandant: breed, plechtig, mineur met grote sprongen
      tempo: 104, swing: 0, root: 55, scale: [0, 2, 3, 5, 7, 8, 10], sub: 2,
      lead: { wave: 'sawtooth', vol: 0.07, len: 0.85 }, bass: { wave: 'triangle', vol: 0.32, len: 0.6 },
      melody: [0, '.', '.', 0, 4, '.', '.', '.', 3, '.', 4, '.', 5, '.', '.', '.',
               7, '.', '.', 5, 4, '.', '.', '.', 3, '.', 2, '.', 3, '.', '.', null,
               7, '.', '.', 7, 6, '.', 5, '.', 4, '.', '.', 5, 7, '.', '.', '.',
               5, '.', 4, '.', 3, '.', 2, '.', 0, '.', '.', '.', '.', '.', null, null],
      bassline: [0, 0, 5, 3, 0, 6, 3, 4], bassSteps: [0, 1, 2, 3],
      perc: 'x...o...x..xo..o'
    },
    stackup: { // upbeat en ritmisch: stevige beat, stuiterende melodie, dorische kleur
      tempo: 136, swing: 0, root: 62, scale: [0, 2, 3, 5, 7, 9, 10], sub: 2,
      lead: { wave: 'square', vol: 0.09, len: 0.45 }, bass: { wave: 'triangle', vol: 0.3, len: 0.35 },
      melody: [0, null, 2, 4, null, 4, 5, null, 4, null, 2, null, 0, 2, null, null,
               4, null, 5, 7, null, 7, 5, null, 4, null, 5, null, 2, '.', null, null,
               7, null, 7, 5, null, 4, 5, null, 7, null, 9, null, 7, null, 5, null,
               4, null, 2, 4, null, 5, null, 2, 1, null, 2, null, 0, '.', null, null],
      bassline: [0, 0, 3, 4, 0, 0, 5, 4], bassSteps: [0, 0.5, 1.5, 2, 2.5, 3.5],
      perc: 'x.k.o.k.x.kk.o.kx'
    },
    mazy: { // nieuwsgierig en mysterieus, maar kalm: langzaam, mineur met dorische kleur, zachte klokjes
      tempo: 84, swing: 0.1, root: 57, scale: [0, 2, 3, 5, 7, 9, 10], sub: 1,
      lead: { wave: 'sine', vol: 0.24, len: 1.5, bell: true }, bass: { wave: 'sine', vol: 0.26, len: 0.95 },
      melody: [0, null, 2, null, 4, '.', null, 3, 2, null, null, null, 6, null, 4, null,
               5, null, 4, null, 2, '.', null, 1, 0, null, null, null, -1, null, 0, null,
               4, null, 6, null, 7, '.', null, 6, 4, null, 5, null, 4, null, 2, null,
               3, null, 2, null, 1, '.', null, 2, 0, '.', null, null, null, null, null, null],
      bassline: [0, 5, 3, 4, 0, 5, 6, 4], bassSteps: [0, 2.5],
      perc: null
    },
    parkbuilder: { // vrolijke kermis: draaimolenwals (3/4), zwierige melodie, boem-tsjak-tsjak-bas
      tempo: 168, swing: 0, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], sub: 2,
      lead: { wave: 'triangle', vol: 0.22, len: 0.8 }, bass: { wave: 'triangle', vol: 0.28, len: 0.4 },
      melody: [4, '.', 5, '.', 7, '.', 9, '.', '.', '.', 7, '.', 5, '.', 4, '.', 2, '.', 4, '.', '.', '.',
               5, '.', 4, '.', 2, '.', 4, '.', '.', '.', 1, '.', 2, '.', 4, '.', 2, '.', '.', '.', '.', '.',
               7, '.', 9, '.', 7, '.', 5, '.', 7, '.', 5, '.', 4, '.', 5, '.', 4, '.', 2, '.', '.', '.',
               4, '.', 2, '.', 1, '.', 2, '.', '.', '.', 0, '.', 2, '.', 4, '.', 0, '.', '.', '.', '.', '.'],
      bassline: [0, 3, 4, 4, 0, 3, 4, 0], bassSteps: [0, 1, 2],
      perc: 'x...o...o...x...o...o...'
    },
    helixdrop: { // draaiend en stuiterend: vlot tempo, springerige melodie, mixolydische kleur
      tempo: 128, swing: 0.06, root: 64, scale: [0, 2, 4, 5, 7, 9, 10], sub: 2,
      lead: { wave: 'triangle', vol: 0.22, len: 0.5 }, bass: { wave: 'sine', vol: 0.3, len: 0.4 },
      melody: [0, null, 4, 7, null, 7, 4, null, 5, null, 4, 2, null, 2, '.', null,
               2, null, 5, 9, null, 9, 5, null, 4, null, 2, 4, null, 0, '.', null,
               7, null, 9, 7, null, 5, 7, null, 9, null, 10, 9, null, 7, '.', null,
               5, null, 4, 5, null, 2, 4, null, 2, null, 1, 2, null, 0, '.', null],
      bassline: [0, 5, 3, 4, 0, 5, 6, 4], bassSteps: [0, 1.5, 2, 3.5],
      perc: 'x..ko..kx..ko.k.'
    },
  };

  var AC = null, ctx = null, master = null, noiseBuf = null;
  var theme = null, themeName = null, enabled = true, wantPlay = false, unlocked = false;
  var timer = null, step = 0, nextT = 0, lastOn = null;
  var LOOKAHEAD = 0.3, TICK = 60;

  function audioOK() { try { AC = window.AudioContext || window.webkitAudioContext; } catch (e) { AC = null; } return !!AC; }
  function ensureCtx() {
    if (ctx) return true;
    if (!audioOK()) return false;
    try {
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.16; // zacht
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      master.connect(lp); lp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.1), ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; return false; }
    return true;
  }
  function freq(t, deg) { var n = t.scale.length, o = Math.floor(deg / n), k = ((deg % n) + n) % n; return 440 * Math.pow(2, (t.root + t.scale[k] + 12 * o - 69) / 12); }
  function tone(f, at, dur, ins) {
    try {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = ins.wave; o.frequency.setValueAtTime(f, at);
      var a = ins.bell ? 0.005 : 0.015;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(ins.vol, at + a);
      g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(dur, a + 0.05));
      o.connect(g); g.connect(master); o.start(at); o.stop(at + Math.max(dur, a + 0.05) + 0.02);
      if (ins.bell) { var o2 = ctx.createOscillator(), g2 = ctx.createGain(); o2.type = 'sine'; o2.frequency.setValueAtTime(f * 2, at);
        g2.gain.setValueAtTime(0.0001, at); g2.gain.exponentialRampToValueAtTime(ins.vol * 0.25, at + a); g2.gain.exponentialRampToValueAtTime(0.0001, at + dur * 0.5);
        o2.connect(g2); g2.connect(master); o2.start(at); o2.stop(at + dur * 0.5 + 0.02); }
    } catch (e) {}
  }
  function hit(kind, at) {
    try {
      if (kind === 'k') { // zachte tik (hi-hat-achtig)
        var s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf;
        hp.type = 'highpass'; hp.frequency.value = 6000; g.gain.setValueAtTime(0.05, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
        s.connect(hp); hp.connect(g); g.connect(master); s.start(at); s.stop(at + 0.05);
      } else { // 'x' lage tik, 'o' houten tik
        var o = ctx.createOscillator(), g2 = ctx.createGain(); o.type = 'sine';
        var f0 = kind === 'x' ? 150 : 700; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f0 * 0.5, at + 0.08);
        g2.gain.setValueAtTime(kind === 'x' ? 0.22 : 0.08, at); g2.gain.exponentialRampToValueAtTime(0.0001, at + (kind === 'x' ? 0.12 : 0.05));
        o.connect(g2); g2.connect(master); o.start(at); o.stop(at + 0.14);
      }
    } catch (e) {}
  }
  function schedule() {
    var t = theme; if (!t || !ctx) return;
    var sub = t.sub || 1, beat = 60 / t.tempo, sd = beat / 2 / sub; // duur van één stap
    var mlen = t.melody.length, barSteps = 8 * sub, total = Math.max(mlen, t.bassline.length * barSteps);
    if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + LOOKAHEAD) {
      var i = step % total, at = nextT + ((i % 2 === 1 && t.swing) ? t.swing * sd : 0);
      // melodie
      var mi = i % mlen, m = t.melody[mi];
      if (typeof m === 'number') {
        var hold = 1; while (hold < mlen && t.melody[(mi + hold) % mlen] === '.') hold++;
        lastOn = mi; tone(freq(t, m), at, sd * hold * t.lead.len + (t.lead.bell ? sd : 0), t.lead);
      }
      // bas
      var bs = t.bassSteps, inBar = i % barSteps, beatPos = inBar / (2 * sub);
      for (var b = 0; b < bs.length; b++) if (Math.abs(bs[b] - beatPos) < 1e-6) {
        var bd = t.bassline[Math.floor(i / barSteps) % t.bassline.length];
        if (typeof bd === 'number') tone(freq(t, bd - 14), at, beat * 0.5 * t.bass.len * 2, t.bass);
      }
      // percussie (patroon per maat in 1/16)
      if (t.perc && sub === 2) { var p = t.perc.charAt(inBar % t.perc.length); if (p !== '.') hit(p, at); }
      if (t.perc && sub === 1 && inBar % 2 === 0) { /* geen */ }
      nextT += sd; step++;
    }
  }
  function active() { return !!(wantPlay && enabled && unlocked && theme && !document.hidden); }
  function sync() {
    if (active()) {
      if (!ensureCtx()) return;
      try { if (ctx.state === 'suspended') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
      if (!timer) { nextT = ctx.currentTime + 0.08; timer = setInterval(function () { try { schedule(); } catch (e) {} }, TICK); try { schedule(); } catch (e) {} }
    } else {
      if (timer) { clearInterval(timer); timer = null; }
      if (ctx && document.hidden) { try { var q = ctx.suspend(); if (q && q.catch) q.catch(function () {}); } catch (e) {} }
    }
    updateButtons();
  }
  function unlock() { if (unlocked) return; unlocked = true; sync(); }
  function onGesture() { unlock(); }
  try {
    ['pointerdown', 'touchend', 'mousedown', 'keydown'].forEach(function (ev) { window.addEventListener(ev, onGesture, true); });
    document.addEventListener('visibilitychange', sync);
  } catch (e) {}

  var buttons = [];
  function updateButtons() {
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i], on = b.opts.get ? !!b.opts.get() : enabled;
      b.el.textContent = on ? '🎵' : '🎵';
      b.el.classList.toggle('musoff', !on);
      b.el.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.el.setAttribute('aria-label', on ? 'Muziek uit' : 'Muziek aan');
      b.el.title = on ? 'Muziek: aan' : 'Muziek: uit';
    }
  }
  function injectCss() {
    try { if (document.getElementById('fa-music-css')) return; var s = document.createElement('style'); s.id = 'fa-music-css';
      s.textContent = '.musoff{position:relative;opacity:.75}.musoff::after{content:"";position:absolute;left:9px;right:9px;top:50%;height:3px;border-radius:2px;background:#ff5a5a;transform:rotate(-45deg);box-shadow:0 0 0 1px rgba(0,0,0,.25)}';
      (document.head || document.documentElement).appendChild(s); } catch (e) {}
  }

  var api = {
    themes: THEMES,
    start: function (name) { if (name && THEMES[name]) { if (themeName !== name) { step = 0; } themeName = name; theme = THEMES[name]; } wantPlay = true; sync(); },
    stop: function () { wantPlay = false; sync(); },
    setEnabled: function (on) { enabled = !!on; sync(); },
    isEnabled: function () { return enabled; },
    isPlaying: function () { return !!timer; },
    current: function () { return themeName; },
    attachButton: function (el, opts) {
      if (!el) return;
      opts = opts || {}; injectCss();
      try { el.classList.add('ico'); } catch (e) {}
      buttons.push({ el: el, opts: opts });
      if (opts.get) enabled = !!opts.get();
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        var on = !(opts.get ? !!opts.get() : enabled);
        if (opts.set) { try { opts.set(on); } catch (err) {} }
        unlock(); api.setEnabled(on);
      });
      updateButtons();
    }
  };
  window.FAMusic = api;
})();
