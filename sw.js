// Les fichiers se mettent à jour tout seuls (réseau d'abord) : pas de numéro de version à changer.
// Ajoute simplement tout nouveau fichier à la liste FICHIERS pour qu'il soit aussi disponible hors ligne.
const PREFIXE = 'ecos-noor-';
const CACHE = PREFIXE + 'v508b2221';
const FICHIERS = ['./', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/db.js', './js/seed.js', './js/planning.js', './js/essais.js', './js/export.js', './js/stats.js', './js/stations.js', './js/progression.js', './js/graphique.js', './js/saisie.js', './js/semaine.js', './js/import.js', './js/sync.js', './js/fusion.js', './js/debloque.js', './js/perso.js', './js/revision.js', './js/fiche.js', './js/rangs.js', './js/vendor/supabase.js', './js/vendor/jszip.min.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './icons/matieres/anapath-genetique.svg', './icons/matieres/cardiologie.svg', './icons/matieres/dermatologie.svg', './icons/matieres/divers.svg', './icons/matieres/endoc-nutri.svg', './icons/matieres/geriatrie.svg', './icons/matieres/gynecologie.svg', './icons/matieres/hge.svg', './icons/matieres/imagerie.svg', './icons/matieres/infectiologie.svg', './icons/matieres/nephrologie.svg', './icons/matieres/neurologie.svg', './icons/matieres/onco-hemato-mi.svg', './icons/matieres/ophtalmologie.svg', './icons/matieres/orl-cmf.svg', './icons/matieres/pediatrie.svg', './icons/matieres/pneumologie.svg', './icons/matieres/psychiatrie.svg', './icons/matieres/rhumato-ortho-mpr.svg', './icons/matieres/sp-ml-mt.svg', './icons/matieres/urgence-vitale-are.svg', './icons/matieres/urologie.svg'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(noms => Promise.all(
    noms.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n))))
));
// Réseau d'abord : en ligne, on récupère toujours la dernière version des fichiers (et on la garde en cache) ;
// hors ligne, ou si le réseau met plus de 4 s, on utilise la copie en cache. Aucune version à changer à la main.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const reponse = await Promise.race([
        fetch(e.request, { cache: 'no-cache' }),
        new Promise((_, ko) => setTimeout(() => ko(new Error('lent')), 4000))
      ]);
      if (reponse.ok) cache.put(e.request, reponse.clone());
      return reponse;
    } catch {
      return await cache.match(e.request, { ignoreSearch: true }) ||
        (e.request.mode === 'navigate' ? await cache.match('./index.html') : null) || Response.error();
    }
  })());
});
