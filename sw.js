// AnimaSom Agenda — service worker (app shell offline; API always network)
const CACHE = 'animasom-shell-v5';
const SHELL = [
  './', './index.html',
  './assets/app.css', './assets/app.js', './assets/api.js', './assets/ui.js',
  './assets/dashboard.js', './assets/events.js',
  './assets/clients.js', './assets/reports.js', './assets/settings.js', './assets/pdf.js',
  './assets/locais.js', './assets/realizados.js',
  './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // Only handle same-origin GETs; the API (cross-origin) always goes to network.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // network-first (bypass HTTP cache) so deploys show up; fall back to cached shell offline
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // network-first for assets too: installed apps pick up new deploys on next launch
  e.respondWith(
    fetch(req, { cache: 'no-store' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req))
  );
});