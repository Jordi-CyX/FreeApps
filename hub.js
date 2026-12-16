/* FreeApps hub – alles komt uit config.json (zie README.md). */
(function () {
  'use strict';
  // Noodconfig als config.json niet geladen kan worden (bv. direct van bestand geopend)
  var FALLBACK = {
    title: 'FreeApps', subtitle: 'Gratis games. Geen advertenties. Geen paywalls.', sectionTitle: 'Kies een game',
    footer: 'FreeApps – geen advertenties, geen paywalls', colors: {},
    games: [{ id: 'army-grow', name: 'Army Grow', description: 'Kies de beste poortjes, laat je leger groeien en versla de baas.', icon: 'assets/icons/army-grow.png', path: 'army-grow/' }]
  };
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function okColor(v) { return typeof v === 'string' && window.CSS && CSS.supports && CSS.supports('color', v); }
  // laadt een plaatje; roept ok(url) alleen als het echt bestaat
  function probe(src, ok, fail) { if (!src) { fail && fail(); return; } var i = new Image(); i.onload = function () { ok(src); }; i.onerror = function () { fail && fail(); }; i.src = src; }

  function progressText(p) {
    if (!p || !p.storageKey) return '';
    try {
      var s = JSON.parse(localStorage.getItem(p.storageKey) || 'null'); if (!s) return '';
      var out = [], u = s[p.unlockedField || 'unlocked'];
      if (u != null) out.push((p.label || 'Level') + ' ' + Math.min(u, p.total || u) + (p.total ? '/' + p.total : ''));
      var st = s[p.starsField || 'stars'];
      if (st && typeof st === 'object') { var n = 0; for (var k in st) n += +st[k] || 0; out.push('★ ' + n); }
      return out.join(' · ');
    } catch (e) { return ''; }
  }

  function render(cfg) {
    var c = cfg.colors || {}, root = document.documentElement.style;
    if (okColor(c.background)) root.setProperty('--bg', c.background);
    if (okColor(c.backgroundGlow)) root.setProperty('--glow', c.backgroundGlow);
    if (okColor(c.accent)) root.setProperty('--accent', c.accent);
    if (okColor(c.card)) root.setProperty('--card', c.card);
    if (okColor(c.text)) root.setProperty('--text', c.text);
    if (okColor(c.accentText)) root.setProperty('--accent-text', c.accentText);
    if (okColor(c.cardBorder)) root.setProperty('--card-border', c.cardBorder);
    if (okColor(c.tag)) root.setProperty('--tag', c.tag);
    if (okColor(c.background)) { var tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.setAttribute('content', c.background); }

    if (cfg.title) { document.title = cfg.title; $('title').textContent = cfg.title; }
    if (cfg.subtitle != null) $('subtitle').textContent = cfg.subtitle;
    if (cfg.sectionTitle != null) $('section').textContent = cfg.sectionTitle;
    if (cfg.footer != null) $('footer').textContent = cfg.footer;

    // achtergrondafbeelding en banner: alleen tonen als het bestand echt bestaat
    probe(cfg.backgroundImage, function (src) { $('bg').style.backgroundImage = 'url("' + src + '")'; $('bg').classList.add('on'); });
    var logo = $('logo');
    probe(cfg.banner, function (src) { logo.src = src; logo.classList.add('banner'); logo.removeAttribute('width'); logo.removeAttribute('height'); if (cfg.hideTitleWithBanner !== false) $('title').style.display = 'none'; },
      function () { logo.onerror = function () { logo.style.display = 'none'; }; });

    allGames = (cfg.games || []).filter(function (g) { return g && g.enabled !== false && g.path; });
    favs = readFavs();
    soonCfg = cfg.soonCard;
    buildFilter();
    showGames();
  }

  // ---- categoriefilter (keuzemenu boven de tegels)
  var CAT_KEY = 'freeapps.hub.category', ALL = '__all__';
  var FAV_KEY = 'freeapps.hub.favorites', FAVS = '__fav__'; // favorieten: lijst met game-ids
  var allGames = [], soonCfg = null, chosen = ALL, favs = [];
  function gid(g) { return String(g.id || g.path || ''); }
  function readFavs() {
    try { var a = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; }
    catch (e) { return []; }
  }
  function saveFavs() { try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) {} }
  function isFav(g) { return favs.indexOf(gid(g)) >= 0; }
  function favGames() { return allGames.filter(isFav); }
  // favorieten eerst, verder de oorspronkelijke volgorde (stabiel)
  function favFirst(list) { return list.filter(isFav).concat(list.filter(function (g) { return !isFav(g); })); }
  function toggleFav(g) {
    var id = gid(g), i = favs.indexOf(id);
    if (i >= 0) favs.splice(i, 1); else favs.push(id);
    saveFavs();
    buildFilter();
    showGames();
    // focus terug op dezelfde ster (de tegels zijn opnieuw opgebouwd)
    var btns = document.querySelectorAll('#games .fav'), b = null;
    for (var k = 0; k < btns.length; k++) if (btns[k].getAttribute('data-id') === id) b = btns[k];
    if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }
  }
  function catOf(g) { return typeof g.category === 'string' ? g.category.trim() : ''; }
  function readCat() { try { return localStorage.getItem(CAT_KEY) || ''; } catch (e) { return ''; } }
  function saveCat(v) { try { if (v === ALL) localStorage.removeItem(CAT_KEY); else localStorage.setItem(CAT_KEY, v); } catch (e) {} }
  function buildFilter() {
    var sel = $('category'), box = $('filter'); if (!sel || !box) return;
    var order = [], count = {};
    allGames.forEach(function (g) { var c = catOf(g); if (!c) return; if (!(c in count)) { count[c] = 0; order.push(c); } count[c]++; });
    var PREF = ['Puzzel', 'Reflex & actie', 'Idle & bouwen', 'Klassiekers']; // vaste volgorde; onbekende categorieën volgen in config-volgorde
    order = PREF.filter(function (c) { return c in count; }).concat(order.filter(function (c) { return PREF.indexOf(c) < 0; }));
    sel.innerHTML = '';
    var o = el('option', null, 'Alle games (' + allGames.length + ')'); o.value = ALL; sel.appendChild(o);
    var nf = favGames().length;
    if (nf > 0) { var of_ = el('option', null, 'Favorieten (' + nf + ')'); of_.value = FAVS; sel.appendChild(of_); } // alleen tonen als er favorieten zijn
    order.forEach(function (c) { var op = el('option', null, c + ' (' + count[c] + ')'); op.value = c; sel.appendChild(op); });
    var stored = readCat();
    chosen = stored && count[stored] ? stored : (stored === FAVS && nf > 0 ? FAVS : ALL); // opgeslagen categorie bestaat niet meer (of geen favorieten meer) -> Alle games
    sel.value = chosen;
    box.hidden = order.length === 0;
    if (!sel._faBound) { sel._faBound = true; sel.addEventListener('change', function () { chosen = sel.value || ALL; saveCat(chosen); showGames(); }); }
  }
  function showGames() {
    var root2 = $('games'); root2.innerHTML = '';
    var list = chosen === ALL ? allGames : chosen === FAVS ? favGames() : allGames.filter(function (g) { return catOf(g) === chosen; });
    list = favFirst(list);
    var empty = $('empty'); if (empty) { empty.hidden = list.length > 0; empty.textContent = chosen === FAVS ? 'Je hebt nog geen favorieten. Tik op de ster bij een game.' : 'In deze categorie staan nog geen games. Kies een andere categorie.'; }
    list.forEach(function (g) {
      var a = el('a', 'card'); a.href = g.path; a.setAttribute('role', 'listitem'); a.setAttribute('aria-label', (g.name || g.id) + ' spelen');
      if (catOf(g)) a.setAttribute('data-category', catOf(g));
      var ic = el('div', 'icon'), initial = el('span', 'initial', (g.name || g.id || '?').charAt(0).toUpperCase()); ic.appendChild(initial);
      probe(g.icon, function (src) { var im = new Image(); im.src = src; im.alt = ''; im.width = 96; im.height = 96; ic.innerHTML = ''; ic.appendChild(im); });
      var body = el('div', 'body');
      body.appendChild(el('h3', null, g.name || g.id));
      if (g.description) body.appendChild(el('p', 'desc', g.description));
      var meta = el('div', 'meta');
      (g.tags || []).forEach(function (t) { meta.appendChild(el('span', 'tag', t)); });
      var pr = progressText(g.progress); if (pr) meta.appendChild(el('span', 'tag prog', pr));
      if (meta.childNodes.length) body.appendChild(meta);
      body.appendChild(el('span', 'cta', 'Speel nu ▶'));
      a.appendChild(ic); a.appendChild(body);
      var wrap = el('div', 'tile'); wrap.setAttribute('role', 'presentation');
      var fav = isFav(g), star = el('button', 'fav' + (fav ? ' on' : ''), fav ? '\u2605' : '\u2606');
      star.type = 'button'; star.setAttribute('data-id', gid(g));
      star.setAttribute('aria-pressed', fav ? 'true' : 'false');
      star.setAttribute('aria-label', (fav ? 'Verwijder ' : 'Voeg ') + (g.name || g.id) + (fav ? ' uit favorieten' : ' toe aan favorieten'));
      star.setAttribute('title', fav ? 'Uit favorieten halen' : 'Favoriet maken');
      (function (game, btn) {
        btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); toggleFav(game); });
      })(g, star);
      wrap.appendChild(a); wrap.appendChild(star); root2.appendChild(wrap);
    });
    var sc = soonCfg;
    if (chosen === ALL && (!sc || sc.enabled !== false)) {
      sc = sc || {};
      var soon = el('div', 'card soon'); soon.setAttribute('role', 'listitem');
      var q = el('div', 'icon'); q.appendChild(el('span', 'initial', '?'));
      var sb = el('div', 'body'); sb.appendChild(el('h3', null, sc.title || 'Binnenkort meer games')); sb.appendChild(el('p', 'desc', sc.text || ''));
      soon.appendChild(q); soon.appendChild(sb); root2.appendChild(soon);
    }
  }

  function boot() {
    var done = false;
    fetch('config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (cfg) { done = true; render(cfg); })
      .catch(function () { if (!done) render(FALLBACK); });
  }
  boot();

  // service worker + update-melding: zie update-banner.js
  window.addEventListener('pageshow', function (e) { if (e.persisted) boot(); });
})();
