// Changer le numéro de version à chaque mise en ligne
const PREFIXE = 'ecos-noor-';
const CACHE = PREFIXE + 'v18';
const FICHIERS = ['./', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/db.js', './js/seed.js', './js/planning.js', './js/export.js', './js/stats.js', './js/stations.js', './js/progression.js', './js/saisie.js', './js/semaine.js', './js/import.js', './js/sync.js', './js/fusion.js', './js/vendor/supabase.js', './js/vendor/jszip.min.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(noms => Promise.all(
    noms.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n))))
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async c =>
    await c.match(e.request, { ignoreSearch: true }) ||
    (e.request.mode === 'navigate' ? await c.match('./index.html') : null) ||
    fetch(e.request)));
});
