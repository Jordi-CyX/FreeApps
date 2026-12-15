/* FreeApps service worker – offline spelen. Verhoog CACHE bij elke release zodat oude bestanden vervangen worden. */
const CACHE = 'freeapps-v5';
const ASSETS = [
  './', 'index.html', 'hub.css', 'hub.js', 'config.json', 'manifest.webmanifest',
  'assets/background.png', 'assets/banner.png',
  'assets/icons/app-192.png', 'assets/icons/app-512.png', 'assets/icons/app-maskable-512.png', 'assets/icons/apple-touch-icon.png', 'assets/icons/army-grow.png', 'assets/icons/fastfood.png',
  // Army Grow
  'army-grow/', 'army-grow/index.html', 'army-grow/style.css', 'army-grow/game.js', 'army-grow/levels.js',
  // FastFood
  'fastfood/', 'fastfood/index.html', 'fastfood/style.css', 'fastfood/data.js', 'fastfood/sim.js', 'fastfood/render.js', 'fastfood/ui.js', 'fastfood/icon-180.png'
  // Nieuwe game? Voeg hier zijn bestanden toe (zie README.md).
];

self.addEventListener('install', (e) => {
  // allSettled: een ontbrekend (optioneel) plaatje breekt de installatie niet
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(ASSETS.map((a) => c.add(a)))).then(() => self.skipWaiting()));
});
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
