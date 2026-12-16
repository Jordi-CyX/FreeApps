/* CyX Arcade – "nieuwe versie beschikbaar"-balk + service worker-registratie.
   Gebruik: <script src="update-banner.js"> (hub) of <script src="../update-banner.js"> (games).
   Het pad naar sw.js wordt afgeleid van de URL van dit script, dus het werkt overal. */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  if (window.__freeappsUpdateBanner) return; // nooit dubbel laden
  window.__freeappsUpdateBanner = true;

  var script = document.currentScript;
  var swUrl = new URL('sw.js', script && script.src ? script.src : location.href).href;
  var TEXT = 'ER IS EEN NIEUWE VERSIE BESCHIKBAAR';
  var SUB = 'Tik om te vernieuwen';
  var wantReload = false, reloaded = false, bar = null, waitingWorker = null, reservedH = 0;

  function injectCss() {
    var s = document.createElement('style');
    s.textContent =
      '#fa-update{position:fixed;left:0;right:0;top:0;z-index:2147483000;box-sizing:border-box;margin:0;border:0;width:100%;' +
      'padding:calc(env(safe-area-inset-top,0px) + 10px) 14px 10px;background:#ff3d9a;color:#fff;text-align:center;cursor:pointer;' +
      'font:800 14px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:.02em;' +
      'box-shadow:0 4px 14px rgba(29,26,74,.35);-webkit-tap-highlight-color:transparent;touch-action:manipulation;' +
      'animation:fa-update-in .3s ease-out}' +
      '#fa-update small{display:block;margin-top:2px;font-weight:600;font-size:11px;letter-spacing:0;opacity:.92}' +
      '#fa-update:active{filter:brightness(.92)}' +
      '@keyframes fa-update-in{from{transform:translateY(-100%)}to{transform:none}}';
    (document.head || document.documentElement).appendChild(s);
  }

  // De balk is fixed en zou de knoppen bovenaan een game of de hub bedekken. Daarom zetten we
  // html.fa-banner + --fa-banner-h (hoogte van de balk) en --sat:0 (de balk vangt de notch al op); de CSS van
  // elke game en de hub schuift zijn bovenste knoppen/overlays daarmee omlaag. Daarna volgt een 'resize' zodat canvas-games hun indeling herberekenen.
  function reserve(on) {
    var de = document.documentElement, h = on && bar ? Math.ceil(bar.offsetHeight) : 0;
    if (h === reservedH) return; reservedH = h;
    window.__faBannerH = h;
    if (h) { de.classList.add('fa-banner'); de.style.setProperty('--fa-banner-h', h + 'px'); de.style.setProperty('--sat', '0px'); }
    else { de.classList.remove('fa-banner'); de.style.removeProperty('--fa-banner-h'); de.style.removeProperty('--sat'); }
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }

  function reloadOnce() {
    if (reloaded) return; reloaded = true;
    try { sessionStorage.setItem('fa-update-reload', String(Date.now())); } catch (e) {}
    location.reload();
  }

  function applyUpdate() {
    if (!waitingWorker) { reloadOnce(); return; }
    wantReload = true;
    if (bar) { bar.disabled = true; bar.style.opacity = '.85'; }
    try { waitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
    setTimeout(reloadOnce, 4000); // vangnet als controllerchange uitblijft
  }

  function showBanner(worker) {
    waitingWorker = worker || waitingWorker;
    if (bar || !document.body) { if (!bar) document.addEventListener('DOMContentLoaded', function () { showBanner(worker); }); return; }
    injectCss();
    bar = document.createElement('button');
    bar.id = 'fa-update'; bar.type = 'button';
    bar.setAttribute('role', 'alert');
    bar.innerHTML = TEXT + '<small>' + SUB + '</small>';
    bar.addEventListener('click', applyUpdate);
    document.body.appendChild(bar);
    reserve(true);
    window.addEventListener('resize', function () { reserve(true); });
    window.addEventListener('orientationchange', function () { setTimeout(function () { reserve(true); }, 250); });
  }

  window.__faShowUpdateBanner = function () { showBanner(null); }; // alleen voor tests (tools/test-update.mjs)

  // Alleen herladen als de gebruiker op de balk tikte (niet bij de allereerste installatie)
  navigator.serviceWorker.addEventListener('controllerchange', function () { if (wantReload) reloadOnce(); });

  function watch(reg) {
    function check(w) {
      if (!w) return;
      if (w.state === 'installed' && navigator.serviceWorker.controller) showBanner(w);
      else w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) showBanner(w); });
    }
    if (reg.waiting && navigator.serviceWorker.controller) showBanner(reg.waiting);
    if (reg.installing) check(reg.installing);
    reg.addEventListener('updatefound', function () { check(reg.installing); });
  }

  function start() {
    navigator.serviceWorker.register(swUrl).then(function (reg) {
      watch(reg);
      function upd() { try { reg.update().catch(function () {}); } catch (e) {} }
      upd();
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') upd(); });
      window.addEventListener('pageshow', function (e) { if (e.persisted) upd(); });
    }).catch(function () {});
  }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
