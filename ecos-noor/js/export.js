// Export CSV, sauvegarde et restauration JSON
import { tout, lire, enregistrer, restaurer } from './db.js';
import { jour } from './seed.js';

const MAGASINS = ['stations', 'tentatives', 'affectations', 'reglages'];

async function fabriquerCSV() {
  const [stations, tentatives] = await Promise.all([tout('stations'), tout('tentatives')]);
  // L'apostrophe empêche un tableur d'exécuter un texte commençant par = + - @
  const champ = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lignes = [['id', 'titre', 'type', 'matieres', 'sdd', 'domaines', 'date', 'heure', 'note', 'commentaire', 'importee']];
  for (const s of stations) {
    const base = [s.id, s.titre, s.type, s.matieres.join('|'), s.sdd.join('|'), s.domaines.join('|')];
    const essais = tentatives.filter(t => t.stationId === s.id).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    if (!essais.length) lignes.push([...base, '', '', '', '', '']);
    for (const t of essais) lignes.push([...base, t.date, t.heure, String(t.note).replace('.', ','), t.commentaire, t.importee ? 'oui' : 'non']);
  }
  return '\uFEFF' + lignes.map(l => l.map(champ).join(';')).join('\r\n');
}

async function fabriquerSauvegarde() {
  const contenus = await Promise.all(MAGASINS.map(tout));
  return JSON.stringify({ app: 'ecos-noor', version: 1, date: new Date().toISOString(),
    ...Object.fromEntries(MAGASINS.map((m, i) => [m, contenus[i]])) });
}

// Feuille de partage sur téléphone (« Enregistrer dans Fichiers »), sinon téléchargement
async function remettre(nom, texte, type) {
  const fichier = new File([texte], nom, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

export function lireSauvegarde(texte) {
  const s = JSON.parse(texte);
  const valide = s?.app === 'ecos-noor' && s.version === 1 && MAGASINS.every(m => Array.isArray(s[m])) &&
    s.reglages.some(r => r.cle === 'principal') &&
    s.stations.every(x => x.id && typeof x.titre === 'string' && ['PS', 'SS', 'PSS'].includes(x.type) &&
      [x.matieres, x.sdd, x.domaines].every(Array.isArray)) &&
    s.tentatives.every(t => t.stationId && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && t.note >= 0 && t.note <= 20);
  if (!valide) throw new Error('Ce fichier n’est pas une sauvegarde de cette application.');
  return s;
}

export async function rappel() {
  const s = await lire('reglages', 'sauvegarde');
  if (s && (Date.parse(jour()) - Date.parse(s.date)) / 864e5 < 7) return '';
  return `<p class="alerte">${s ? 'Dernière sauvegarde il y a 7 jours ou plus.' : 'Aucune sauvegarde pour le moment.'}
    <a href="#reglages">Sauvegarder</a></p>`;
}

export const BLOC_SAUVEGARDE = `<div class="avances-section">
  <h3>Sauvegarde &amp; export</h3>
  <p class="doux">Exporte tes données pour les conserver hors de l’application ou les transférer.</p>
  <div class="reglage-boutons">
    <button type="button" id="sauvegarder">Sauvegarder (JSON)</button>
    <button type="button" id="exporter">Exporter le suivi (CSV)</button>
  </div>
  <label class="champ-fichier">Restaurer une sauvegarde (JSON)
    <input type="file" id="restauration" accept=".json,application/json">
  </label>
  <div id="confirmation" aria-live="polite"></div>
</div>`;

export function brancherExport(vue, rafraichir) {
  let attente, pret = {};
  const message = t => vue.querySelector('#confirmation').textContent = t;

  vue.addEventListener('click', async e => {
    const { id } = e.target;
    try {
      if (id === 'exporter') await remettre(`ecos-suivi-${jour()}.csv`, await fabriquerCSV(), 'text/csv');
      if (id === 'sauvegarder' && await remettre(`ecos-sauvegarde-${jour()}.json`, await fabriquerSauvegarde(), 'application/json')) {
        await enregistrer('reglages', { cle: 'sauvegarde', date: jour() });
        message('Sauvegarde créée. Gardez ce fichier hors de l’application.');
      }
      if (id === 'remplacer' && attente) {
        await restaurer(attente);
        attente = null;
        await rafraichir();
        message('Sauvegarde restaurée.');
      }
    } catch (err) { console.error(err); message(`Opération impossible. ${err.message}`); }
  });

  vue.addEventListener('change', async e => {
    if (e.target.id !== 'restauration' || !e.target.files[0]) return;
    try {
      attente = lireSauvegarde(await e.target.files[0].text());
      vue.querySelector('#confirmation').innerHTML = `<p class="alerte">Restaurer remplace toutes les données actuelles par ${attente.stations.length} stations et ${attente.tentatives.length} tentatives.</p>
        <button type="button" id="remplacer" class="danger">Remplacer mes données</button>`;
    } catch (err) { attente = null; message(err.message); }
    e.target.value = '';
  });
}
