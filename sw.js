// Caché para jugar sin conexión.
// shortcut: cache-first; tras cambiar cualquier archivo hay que subir VERSION para que el iPhone lo descargue.
const VERSION = 'sc40re-v14';
const FILES = [
  './', 'index.html', 'css/app.css', 'js/app.js', 'js/scoring.js', 'js/voice.js', 'js/presses.js', 'manifest.webmanifest',
  'fonts/barlow-condensed-600.woff2', 'fonts/barlow-condensed-800.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
