/* CyX Arcade service worker – offline spelen. Verhoog CACHE bij elke release zodat oude bestanden vervangen worden.
   v14: bij installatie alleen de "schil" (hub + iconen) vooraf opslaan; games worden pas opgeslagen als ze geladen worden
   (runtime cache-first). Zo is de eerste start na een update veel sneller. */
const CACHE = 'freeapps-v15';
// Schil: hub-bestanden, gedeelde scripts, app-iconen en alle tegel-iconen.
const SHELL = [
  './', 'index.html', 'hub.css', 'hub.js', 'update-banner.js', 'music.js', 'config.json', 'manifest.webmanifest',
  'assets/background.png', 'assets/banner.png',
  'assets/icons/app-192.png', 'assets/icons/app-512.png', 'assets/icons/app-maskable-512.png', 'assets/icons/apple-touch-icon.png',
  'assets/icons/army-grow.png', 'assets/icons/fastfood.png', 'assets/icons/mergeblox.png', 'assets/icons/puzzlejam.png',
  'assets/icons/commander-force.png', 'assets/icons/pullthepin.png', 'assets/icons/watersort.png', 'assets/icons/screwjam.png',
  'assets/icons/drawtosave.png', 'assets/icons/flappy.png', 'assets/icons/tanglerope.png', 'assets/icons/idlefarm.png',
  'assets/icons/minesweeper.png', 'assets/icons/solitaire.png', 'assets/icons/mazy.png', 'assets/icons/stackup.png',
  'assets/icons/parkbuilder.png', 'assets/icons/helixdrop.png'
];
// Optioneel: alleen opslaan als het bestand bestaat (404 = overslaan, installatie gaat gewoon door).
// Nieuwe game waarvan het icoon nog niet bestaat? Zet het hier in plaats van in SHELL.
const OPTIONAL = [];
// Hub-bestanden: stale-while-revalidate (direct uit cache, op de achtergrond verversen). config.json: network-first.
const HUB_FILES = ['', 'index.html', 'hub.js', 'hub.css', 'update-banner.js', 'manifest.webmanifest'];

const scopePath = new URL(self.registration.scope).pathname; // bv. '/FreeApps/'
function rel(url) { let p = url.pathname; if (p.startsWith(scopePath)) p = p.slice(scopePath.length); return p; }
function cacheable(res) { return res && res.ok && res.status === 200 && res.type === 'basic'; }

async function put(req, res) { try { const c = await caches.open(CACHE); await c.put(req, res); } catch (e) {} }

async function precache(c, url) {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (res && res.ok) await c.put(url, res);
  } catch (e) { /* netwerkfout: overslaan, runtime-cache vult later aan */ }
}

self.addEventListener('install', (e) => {
  // per bestand apart en foutbestendig: een ontbrekend of mislukt bestand breekt de installatie nooit
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.concat(OPTIONAL).map((a) => precache(c, a)))));
  // Geen automatische skipWaiting: een update blijft 'waiting' tot de gebruiker op de update-balk tikt (zie update-banner.js).
  // De allereerste installatie heeft geen oude worker en wordt dus meteen actief.
});
self.addEventListener('message', (e) => {
  if (!e.data) return;
  if (e.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data.type === 'WARM' && Array.isArray(e.data.urls)) e.waitUntil(warm(e.data.urls));
});

// Neem eerder (runtime) opgeslagen games uit de vorige cache over, zodat ze na een update offline blijven werken.
// Alleen bestanden die niet in de schil zitten; de schil komt vers uit de installatie. Verouderde gamebestanden
// worden bij het eerstvolgende online gebruik op de achtergrond ververst (stale-while-revalidate).
async function carryOver(oldKeys) {
  const c = await caches.open(CACHE);
  const shellUrls = new Set(SHELL.concat(OPTIONAL).map((a) => new URL(a, self.registration.scope).href));
  for (const k of oldKeys) {
    if (!/^freeapps-/.test(k)) continue;
    try {
      const old = await caches.open(k);
      for (const req of await old.keys()) {
        const u = new URL(req.url); u.search = '';
        if (shellUrls.has(u.href)) continue;
        if (await c.match(req, { ignoreSearch: true })) continue;
        const res = await old.match(req);
        if (res && res.ok) await c.put(req, res);
      }
    } catch (e) {}
  }
}

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(async (ks) => {
    const old = ks.filter((k) => k !== CACHE);
    await carryOver(old);
    await Promise.all(old.map((k) => caches.delete(k)));
  }).then(() => self.clients.claim()));
});

// Achtergrond: bestanden van een geopende game die nog niet in de cache staan alsnog opslaan.
async function warm(urls) {
  const c = await caches.open(CACHE);
  await Promise.allSettled(urls.map(async (u) => {
    try {
      const url = new URL(u, self.registration.scope);
      if (url.origin !== location.origin) return;
      if (await c.match(url.href, { ignoreSearch: true })) return;
      const res = await fetch(url.href, { cache: 'no-cache' });
      if (cacheable(res)) await c.put(url.href, res);
    } catch (e) {}
  }));
}

// Gamepagina geopend: sla de pagina zelf + alle src/href uit de HTML op (voor zover nog niet gecached).
async function warmGame(pageUrl, html) {
  const urls = [pageUrl];
  const re = /(?:src|href)\s*=\s*["']([^"'#]+)["']/gi; let m;
  while ((m = re.exec(html))) {
    const v = m[1];
    if (/^(?:[a-z]+:|\/\/|data:|mailto:)/i.test(v)) continue;
    try { const u = new URL(v, pageUrl); if (u.origin === location.origin && u.pathname.startsWith(scopePath)) urls.push(u.href); } catch (e) {}
  }
  await warm(urls);
}

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.headers.has('range')) return;
  const p = rel(url);

  // config.json: eerst netwerk (wijzigingen direct zichtbaar), anders cache
  if (p === 'config.json') {
    e.respondWith(fetch(req).then((res) => { if (cacheable(res)) { const copy = res.clone(); e.waitUntil(put(req, copy)); } return res; })
      .catch(async () => (await caches.match(req, { ignoreSearch: true })) || Response.error()));
    return;
  }

  const isHub = req.mode === 'navigate' ? (p === '' || p === 'index.html') : HUB_FILES.includes(p);
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) {
      // stale-while-revalidate: op de achtergrond verversen, zodat wijzigingen (ook na een update) bij het volgende gebruik zichtbaar zijn
      const net = fetch(req).then((res) => { if (cacheable(res)) return cache.put(req, res.clone()); }).catch(() => {});
      e.waitUntil(net);
      if (req.mode === 'navigate' && !isHub) { try { const html = await hit.clone().text(); e.waitUntil(warmGame(url.href, html)); } catch (x) {} }
      return hit;
    }
    try {
      const res = await fetch(req);
      if (cacheable(res)) {
        const copy = res.clone();
        if (req.mode === 'navigate' && !isHub) {
          try { const html = await res.clone().text(); e.waitUntil(warmGame(url.href, html)); } catch (x) {}
        }
        e.waitUntil(cache.put(req, copy).catch(() => {}));
      }
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        // bv. 'mazy' zonder slash -> 'mazy/'
        const alt = await cache.match(req.url.replace(/\/?(\?.*)?$/, '/'), { ignoreSearch: true });
        if (alt) return alt;
        return (await cache.match('index.html')) || Response.error();
      }
      return Response.error();
    }
  }));
});
