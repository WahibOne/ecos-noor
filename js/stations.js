// Liste filtrable et fiche d'une station
import { tout, lire, enregistrer, supprimer } from './db.js';
import { normaliser, statut } from './stats.js';

const filtres = { texte: '', matiere: '', type: '', sdd: '', statut: '', tri: '' };
const PAQUET = 40; // affichage par paquets : des centaines de cartes d'un coup font planter Safari sur iPhone
let donnees, outils, limite = PAQUET;
const numero = x => x.replace(/^SDD\s*/, '');

function resultats() {
  const q = normaliser(filtres.texte.trim());
  const l = donnees.stations.filter(s =>
    (!q || normaliser([s.titre, ...s.matieres, ...s.sdd].join(' ')).includes(q)) &&
    (!filtres.matiere || s.matieres.includes(filtres.matiere)) &&
    (!filtres.type || s.type === filtres.type) &&
    (!filtres.sdd || s.sdd.map(numero).includes(filtres.sdd)) &&
    (!filtres.statut || statut(s) === filtres.statut));
  const sens = filtres.tri === 'desc' ? -1 : 1;
  l.sort((a, b) => (filtres.tri && ((a.note == null) - (b.note == null) || sens * (a.note - b.note))) || a.titre.localeCompare(b.titre, 'fr'));
  return `<p class="doux">${l.length} stations</p>${outils.liste(l.slice(0, limite), 'fiche')}` +
    (l.length > limite ? `<p><button type="button" id="plus-stations">Afficher plus (${l.length - limite} restantes)</button></p>` : '');
}

export function ecranStations(d, o) {
  donnees = d; outils = o; limite = PAQUET;
  const uniques = f => [...new Set(d.stations.flatMap(f))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const choix = (cle, nom, paires) => `<label>${nom}<select data-filtre="${cle}">${paires.map(([v, t]) =>
    `<option value="${o.echapper(v)}"${filtres[cle] === v ? ' selected' : ''}>${o.echapper(t)}</option>`).join('')}</select></label>`;
  const tous = (l, t = x => x) => [['', 'Tout'], ...l.map(x => [x, t(x)])];
  return `<input type="search" data-filtre="texte" placeholder="Rechercher" aria-label="Rechercher" value="${o.echapper(filtres.texte)}">
    <div class="filtres">${choix('matiere', 'Matière', tous(uniques(s => s.matieres)))}
    ${choix('type', 'Type', tous(['PS', 'SS', 'PSS']))}
    ${choix('sdd', 'SDD', tous(uniques(s => s.sdd.map(numero))))}
    ${choix('statut', 'Statut', [['', 'Tout'], ['afaire', 'À faire'], ['arefaire', 'À refaire'], ['faite', 'Faite']])}
    ${choix('tri', 'Tri', [['', 'Titre'], ['asc', 'Note croissante'], ['desc', 'Note décroissante']])}</div>
    <div id="resultats">${resultats()}</div>`;
}

export function brancherStations(vue, rafraichir) {
  const boite = document.querySelector('#fiche');
  const zone = boite.querySelector('div');
  let id;

  vue.addEventListener('input', e => {
    const { filtre } = e.target.dataset;
    if (!filtre) return;
    filtres[filtre] = e.target.value;
    limite = PAQUET;
    vue.querySelector('#resultats').innerHTML = resultats();
  });

  async function montrer() {
    const { echapper } = outils;
    const [s, toutes] = await Promise.all([lire('stations', id), tout('tentatives')]);
    const essais = toutes.filter(t => t.stationId === id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    zone.innerHTML = `<h2>${echapper(s.titre)}</h2><p class="doux">${echapper([s.type, ...s.matieres, ...s.sdd.map(x => `SDD ${numero(x)}`), ...s.domaines].join(', '))}</p>` +
      (essais.length ? essais.map(t => `<details><summary>${t.date.split('-').reverse().join('/')} ${t.heure || ''} : ${String(t.note).replace('.', ',')}/20${t.importee ? ' (importée)' : ''}</summary>
        <form data-essai="${t.id}">
        <label>Date<input type="date" name="date" value="${t.date}" required></label>
        <label>Note<input type="number" name="note" min="0" max="20" step="any" inputmode="decimal" value="${t.note}" required></label>
        <label>Commentaire<textarea name="commentaire">${echapper(t.commentaire)}</textarea></label>
        <button>Enregistrer</button> <button type="button" class="effacer">Supprimer</button></form></details>`).join('')
        : '<p>Aucune note pour le moment.</p>');
  }

  vue.addEventListener('click', async e => {
    if (e.target.closest('#plus-stations')) {
      limite += PAQUET;
      vue.querySelector('#resultats').innerHTML = resultats();
      return;
    }
    const bouton = e.target.closest('.fiche');
    if (!bouton) return;
    id = bouton.dataset.id;
    await montrer();
    boite.showModal();
  });

  zone.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target.elements;
    const t = await lire('tentatives', +e.target.dataset.essai);
    // Les autres champs (heure, origine) sont conservés
    await enregistrer('tentatives', { ...t, date: f.date.value, note: +f.note.value, commentaire: f.commentaire.value.trim() });
    await montrer();
  });
  zone.addEventListener('click', async e => {
    const b = e.target.closest('.effacer');
    if (!b) return;
    if (!b.dataset.sur) { b.dataset.sur = 1; b.textContent = 'Confirmer la suppression'; return; }
    await supprimer('tentatives', +b.closest('form').dataset.essai);
    await montrer();
  });
  boite.addEventListener('close', rafraichir);
}
