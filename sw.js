/* FreeApps service worker – offline spelen. Verhoog CACHE bij elke release zodat oude bestanden vervangen worden. */
const CACHE = 'freeapps-v10';
const ASSETS = [
  './', 'index.html', 'hub.css', 'hub.js', 'update-banner.js', 'config.json', 'manifest.webmanifest',
  'assets/background.png', 'assets/banner.png',
  'assets/icons/app-192.png', 'assets/icons/app-512.png', 'assets/icons/app-maskable-512.png', 'assets/icons/apple-touch-icon.png', 'assets/icons/army-grow.png', 'assets/icons/fastfood.png',
  // Army Grow
  'army-grow/', 'army-grow/index.html', 'army-grow/style.css', 'army-grow/game.js', 'army-grow/levels.js',
  // FastFood
  'fastfood/', 'fastfood/index.html', 'fastfood/style.css', 'fastfood/data.js', 'fastfood/sim.js', 'fastfood/render.js', 'fastfood/ui.js', 'fastfood/icon-180.png',
  // MergeBlox
  'mergeblox/', 'mergeblox/index.html', 'mergeblox/style.css', 'mergeblox/logic.js', 'mergeblox/game.js', 'mergeblox/icon-180.png', 'assets/icons/mergeblox.png',
  // PuzzleJam
  'assets/icons/puzzlejam.png', 'puzzlejam/', 'puzzlejam/index.html', 'puzzlejam/style.css', 'puzzlejam/levels.js', 'puzzlejam/game.js', 'puzzlejam/icon-180.png',
  // Commander Force
  'assets/icons/commander-force.png', 'commander-force/', 'commander-force/index.html', 'commander-force/style.css', 'commander-force/table.js', 'commander-force/logic.js', 'commander-force/game.js', 'commander-force/icon-180.png'
  // Nieuwe game? Voeg hier zijn bestanden toe (zie README.md).
];

self.addEventListener('install', (e) => {
  // allSettled: een ontbrekend (optioneel) plaatje breekt de installatie niet
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(ASSETS.map((a) => c.add(a)))));
  // Geen automatische skipWaiting: een update blijft 'waiting' tot de gebruiker op de update-balk tikt (zie update-banner.js).
  // De allereerste installatie heeft geen oude worker en wordt dus meteen actief.
});
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // config.json: eerst netwerk (wijzigingen direct zichtbaar), anders cache
  if (url.pathname.endsWith('/config.json')) {
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  // rest: cache eerst (snel + offline), op de achtergrond verversen
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
    return Response.error();
  }));
});
