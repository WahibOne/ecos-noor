const NOM = 'ecos-noor';
const VERSION = 1;

export const REGLAGES_DEFAUT = {
  cle: 'principal',
  dateEcos: '2027-05-19',
  rangDepart: 7000,
  ordreMatieres: ['Cardiologie', 'Pneumologie', 'Neurologie', 'Pédiatrie', 'Gynécologie', 'Psychiatrie'],
  joursLibres: [], // dates des jours sans station
  extras: {}, // date -> nombre de stations supplémentaires ce jour-là
  retirees: {}, // date -> ids retirés ce jour-là
  reportees: {}, // date -> ids à placer en tête du premier jour actif suivant
  stationsParSoir: 4,
  stationsParJourWeekend: 12
};

let base;
const attendre = req => new Promise((ok, ko) => {
  req.onsuccess = () => ok(req.result);
  req.onerror = () => ko(req.error);
});
const finie = tx => new Promise((ok, ko) => {
  tx.oncomplete = ok;
  tx.onabort = tx.onerror = () => ko(tx.error);
});

export async function ouvrir() {
  const req = indexedDB.open(NOM, VERSION);
  req.onupgradeneeded = () => {
    const db = req.result;
    db.createObjectStore('stations', { keyPath: 'id' });
    db.createObjectStore('tentatives', { keyPath: 'id', autoIncrement: true })
      .createIndex('stationId', 'stationId');
    db.createObjectStore('affectations', { keyPath: ['date', 'stationId'] })
      .createIndex('date', 'date');
    db.createObjectStore('reglages', { keyPath: 'cle' });
  };
  base = await attendre(req);
  await initialiser();
}

// Crée les réglages au premier lancement seulement
async function initialiser() {
  const tx = base.transaction('reglages', 'readwrite');
  const reglages = tx.objectStore('reglages');
  reglages.get('principal').onsuccess = e => {
    if (!e.target.result) reglages.put(REGLAGES_DEFAUT);
  };
  await finie(tx);
}

export const tout = magasin => attendre(base.transaction(magasin).objectStore(magasin).getAll());
export const lire = (magasin, cle) => attendre(base.transaction(magasin).objectStore(magasin).get(cle));

export async function enregistrer(magasin, objet) {
  const tx = base.transaction(magasin, 'readwrite');
  tx.objectStore(magasin).put(objet);
  await finie(tx);
}
export async function supprimer(magasin, cle) {
  const tx = base.transaction(magasin, 'readwrite');
  tx.objectStore(magasin).delete(cle);
  await finie(tx);
}

// Une seule transaction : tout est écrit, ou rien. Ne supprime jamais rien.
export async function importer(stations, tentatives, reglages) {
  const tx = base.transaction(['stations', 'tentatives', 'reglages'], 'readwrite');
  let ajoutees = 0;
  stations.forEach(s => tx.objectStore('stations').put(s));
  const magasin = tx.objectStore('tentatives');
  tentatives.forEach(t => {
    magasin.index('stationId').count(t.stationId).onsuccess = e => {
      if (!e.target.result) { magasin.add(t); ajoutees++; }
    };
  });
  tx.objectStore('reglages').put(reglages);
  await finie(tx);
  return ajoutees;
}

// Remplace les affectations à partir d'aujourd'hui ; le passé sert à repérer les retards
export async function remplacerPlanning(aujourdhui, affectations, etat) {
  const tx = base.transaction(['affectations', 'reglages'], 'readwrite');
  const magasin = tx.objectStore('affectations');
  magasin.delete(IDBKeyRange.lowerBound([aujourdhui]));
  affectations.forEach(a => magasin.put(a));
  tx.objectStore('reglages').put(etat);
  await finie(tx);
}

export async function ajouter(magasin, objet) {
  const tx = base.transaction(magasin, 'readwrite');
  const req = tx.objectStore(magasin).add(objet);
  await finie(tx);
  return req.result;
}

// Remplace tout, dans une seule transaction : en cas d'erreur, rien ne change
export async function restaurer(sauvegarde) {
  const noms = ['stations', 'tentatives', 'affectations', 'reglages'];
  const tx = base.transaction(noms, 'readwrite');
  for (const nom of noms) {
    const magasin = tx.objectStore(nom);
    magasin.clear();
    sauvegarde[nom].forEach(o => magasin.put(o));
  }
  await finie(tx);
}

// Retire les stations fictives des premières versions, avec leurs notes
export async function supprimerDemo() {
  const tx = base.transaction(['stations', 'tentatives', 'affectations'], 'readwrite');
  for (const nom of ['stations', 'tentatives', 'affectations']) {
    tx.objectStore(nom).openCursor().onsuccess = e => {
      const c = e.target.result;
      if (!c) return;
      if (String(c.value.stationId ?? c.value.id).startsWith('demo-')) c.delete();
      c.continue();
    };
  }
  await finie(tx);
}
