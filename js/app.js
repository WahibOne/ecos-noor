import { planifier, signature, samedisDuMois, samediLibre } from './planning.js';
import { supprimerDemo, ouvrir, tout, lire, enregistrer, remplacerPlanning } from './db.js';
import { jour } from './seed.js';
import { ecranStations, brancherStations } from './stations.js';
import { places, serie, xp, niveauXp, titreNiveau } from './stats.js';
import { ecranProgression, feter } from './progression.js';
import { brancherExport, rappel, BLOC_SAUVEGARDE } from './export.js';
import { preparer, valider } from './import.js';
import { brancherSaisie } from './saisie.js';
import { brancherSync } from './sync.js';
import { ecranSemaine, brancherSemaine } from './semaine.js';

const TITRES = { aujourdhui: 'Aujourd’hui', planning: 'Planning', stations: 'Stations', progression: 'Progression', reglages: 'Réglages' };
const NIVEAUX = [['jamais', 'Jamais faite'], ['faible', 'À revoir'], ['moyen', 'Moyen'], ['bien', 'Bien'], ['top', 'Excellent']];
const vue = document.querySelector('#vue');

// Thème clair / sombre : suit le système tant que le bouton n'a pas servi
const racine = document.documentElement, boutonTheme = document.querySelector('#theme');
const sombre = () => racine.dataset.theme ? racine.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
const majTheme = () => {
  boutonTheme.textContent = sombre() ? '☀️' : '🌙';
  boutonTheme.title = sombre() ? 'Passer en mode clair' : 'Passer en mode sombre';
  document.querySelector('meta[name=theme-color]').content = sombre() ? '#100A1F' : '#7C3AED';
};
boutonTheme.addEventListener('click', () => {
  racine.dataset.theme = sombre() ? 'light' : 'dark';
  try { localStorage.setItem('ecos-theme', racine.dataset.theme); } catch {}
  majTheme();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', majTheme);
majTheme();

const echapper = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const dateLongue = d => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const dateComplete = d => `${dateLongue(d)} ${d.slice(0, 4)}`;
const niveau = note => note == null ? 0 : note <= 10 ? 1 : note <= 15 ? 2 : note <= 18 ? 3 : 4;
const puce = (couleur, texte) => `<span class="puce" style="--c:var(--${couleur})">${echapper(texte)}</span>`;

// Les identifiants importés depuis DocECOS sont ceux des stations du site
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function carte(s, saisir) {
  const [cle, nom] = NIVEAUX[niveau(s.note)];
  const titre = UUID.test(s.id)
    ? `<a class="lien" href="https://app.docecos.fr/stations/${s.id}" target="_blank" rel="noopener"><strong>${echapper(s.titre)}</strong></a><span class="ouvrir" aria-hidden="true">↗</span>`
    : `<strong>${echapper(s.titre)}</strong>`;
  return `<li class="station${s.faite ? ' faite' : ''}" style="--c:var(--${cle})">${titre}
    <span class="doux">${echapper([...s.matieres, ...s.sdd.map(x => `SDD ${x.replace(/^SDD\s*/, '')}`)].join(', '))}</span>
    <div class="pied"><div class="puces">${puce(s.type, s.type)}${puce(cle, s.note == null ? nom : `${String(s.note).replace('.', ',')}/20, ${nom}`)}${s.faite ? puce('bien', '✓ Faite aujourd’hui') : ''}</div>${saisir ? `<button class="${saisir}" data-id="${echapper(s.id)}">${saisir === 'fiche' ? 'Voir la fiche' : 'Noter'}</button>` : ''}</div></li>`;
}
const liste = (l, saisir) => l.length ? `<ul>${l.map(s => carte(s, saisir)).join('')}</ul>` : '<p class="doux">Aucune station ici.</p>';

async function actualiser() {
  const aujourdhui = jour();
  const [stations, tentatives, affectations, reglages, etat] = await Promise.all([tout('stations'),
    tout('tentatives'), tout('affectations'), lire('reglages', 'principal'), lire('reglages', 'planning')]);
  const marque = signature(reglages);
  const plan = planifier({ aujourdhui, stations, tentatives, affectations, reglages,
    figer: etat?.jour === aujourdhui && etat.signature === marque });
  await remplacerPlanning(aujourdhui, plan.affectations, { cle: 'planning', jour: aujourdhui, signature: marque });
  return plan;
}

async function donnees() {
  const p = await lire('reglages', 'principal');
  if (!p.dateDepart) await enregistrer('reglages', { ...p, dateDepart: jour() });
  const plan = await actualiser();
  const [stations, tentatives, affectations, reglages] = await Promise.all(
    [tout('stations'), tout('tentatives'), tout('affectations'), lire('reglages', 'principal')]);
  // La dernière tentative (date puis id) donne la note affichée
  tentatives.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const notes = new Map(tentatives.map(t => [t.stationId, t.note]));
  const duJour = new Set(tentatives.filter(t => t.date === jour()).map(t => t.stationId));
  stations.forEach(s => { s.note = notes.get(s.id); s.faite = duJour.has(s.id); });
  affectations.sort((a, b) => a.date.localeCompare(b.date) || a.ordre - b.ordre);
  return { plan, tentatives, stations, affectations, reglages, parId: new Map(stations.map(s => [s.id, s])) };
}

const ECRANS = {
  aujourdhui: d => {
    const l = d.affectations.filter(a => a.date === jour()).map(a => d.parId.get(a.stationId)).filter(Boolean);
    const n = l.filter(s => s.faite).length;
    const sr = serie(jour(), d.affectations, d.tentatives, d.reglages);
    const jauge = l.length ? `<div class="jauge"><div class="anneau" style="--v:${Math.round(100 * n / l.length)}"><span>${n}/${l.length}</span></div><div><b>${n === l.length ? 'Journée terminée, bravo ! 🎉' : n ? 'Continue comme ça 💪' : 'C’est parti ✨'}</b><small>${sr ? `🔥 ${sr} jour${sr > 1 ? 's' : ''} de suite` : 'Termine ta journée pour lancer ta série'}</small></div></div>` : '';
    return `<h2>${dateLongue(jour())}</h2>` + (d.plan.jours[0]?.capacite === 0 ? '<p>Week-end libre.</p>' : jauge + liste(l, 'saisir'));
  },
  planning: d => ecranSemaine(d, { echapper, dateLongue, liste }),
  stations: d => ecranStations(d, { echapper, liste }),
  progression: d => ecranProgression(d, { echapper }),
  reglages: ({ reglages: r }) => {
    const mois = [];
    for (let m = jour().slice(0, 7); m <= r.dateEcos.slice(0, 7);
      m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 7)) mois.push(m);
    const nombre = (id, nom) => `<label>${nom}<input type="number" id="${id}" min="0" max="50" value="${r[id]}"></label>`;
    return `<label>Date des ECOS<input type="date" id="dateEcos" value="${r.dateEcos}"></label>` +
      nombre('stationsParSoir', 'Stations par soir') + nombre('stationsParJourWeekend', 'Stations par jour de week-end') +
      `      <h2>Week-ends libres</h2>` + mois.map(m => `<label>${new Date(`${m}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
        <select class="libre">${samedisDuMois(m).map(s => `<option value="${s}"${s === samediLibre(m, r.weekendsLibres) ? ' selected' : ''}>${dateLongue(s)}</option>`).join('')}</select></label>`).join('') +
      `<p><button id="sauver">Enregistrer les réglages</button></p><p class="doux">Rang de départ : ${r.rangDepart}</p>
      ${BLOC_SAUVEGARDE}<h2>Importer des stations</h2><p class="doux">ZIP ou HTML de la page DocECOS enregistrée, ou CSV.</p>
      <input type="file" id="fichier" aria-label="Fichier à importer" accept=".zip,.html,.htm,.csv">
      <div id="apercu" aria-live="polite"></div>`;
  }
};

async function afficher() {
  const nom = location.hash.slice(1) in ECRANS ? location.hash.slice(1) : 'aujourdhui';
  const d = await donnees();
  document.querySelector('#titre').textContent = TITRES[nom];
  const restant = Math.round((new Date(d.reglages.dateEcos) - new Date(jour())) / 864e5);
  document.querySelector('#compte').textContent = restant > 0 ? `ECOS dans ${restant} jours` : '';
  {
    const x = xp(d.tentatives), nv = niveauXp(x);
    document.querySelector('#rang').innerHTML = `<span class="niv" aria-hidden="true">${nv.n}</span><span class="xp"><b>Niveau ${nv.n} · ${titreNiveau(nv.n)}</b><i style="--v:${nv.pct}"></i><small>${x.toLocaleString('fr-FR')} XP · encore ${nv.reste} pour le niveau ${nv.n + 1}</small></span><span class="place">🏆 rang virtuel<b>${places(d.tentatives, d.reglages.rangDepart).toLocaleString('fr-FR')}</b></span>`;
  }
  vue.innerHTML = (nom !== 'aujourdhui' ? '' : d.stations.length ? await rappel() : '<p class="alerte">Commencez par <a href="#reglages">importer vos stations</a>.</p>') +
    ECRANS[nom](d) + (nom === 'reglages' && d.stations.some(s => s.id.startsWith('demo-'))
      ? '<p><button id="demo">Supprimer les données de démonstration</button></p>' : '');
  document.querySelectorAll('nav a').forEach(a =>
    a.hash === `#${nom}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}

const erreur = e => {
  console.error(e);
  vue.textContent = 'Impossible de lire les données. Fermez les autres onglets de l’application puis rechargez la page.';
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);
navigator.storage?.persist?.();

ouvrir().then(() => {
  document.querySelector('#accueil').hidden = !!localStorage.getItem('ecos-connecte');
  vue.classList.add('entree');
  addEventListener('hashchange', () => {
    const changer = () => afficher().then(() => { scrollTo(0, 0); vue.classList.remove('entree'); void vue.offsetWidth; vue.classList.add('entree'); }).catch(erreur);
    document.startViewTransition ? document.startViewTransition(changer) : changer();
  });
  brancherSaisie(vue, afficher, feter);
  brancherExport(vue, afficher);
  brancherStations(vue, () => afficher().catch(erreur));
  brancherSemaine(vue, () => afficher().catch(erreur));
  document.addEventListener('visibilitychange', () => document.hidden || location.hash === '#reglages' || document.querySelector('dialog[open]') || afficher().catch(erreur));
  return afficher().then(() => { brancherSync(afficher).catch(console.error); });
}).catch(erreur);

const CATEGORIES = { nouvelles: 'Nouvelles', modifiees: 'Modifiées', identiques: 'Identiques', doublons: 'Doublons probables', erreurs: 'Erreurs' };
let attente; // import en attente de validation

vue.addEventListener('change', async e => {
  if (e.target.id !== 'fichier' || !e.target.files[0]) return;
  const zone = vue.querySelector('#apercu');
  zone.textContent = 'Analyse en cours…';
  try {
    const r = attente = await preparer(e.target.files[0]);
    zone.innerHTML = '<h2>Aperçu</h2>' + Object.entries(CATEGORIES).map(([c, nom]) =>
      `<details><summary>${nom} : ${r[c].length}</summary><ul>${r[c].map(s =>
        `<li><strong>${echapper(s.titre)}</strong>${echapper(s.detail || s.type || '')}</li>`).join('')}</ul></details>`).join('') +
      `<p>Notes à importer : ${r.notes.length}</p>` +
      (r.doublons.length ? '<label><input type="checkbox" id="doublons"> Importer aussi les doublons probables</label>' : '') +
      '<p><button id="valider">Valider l’import</button> <button id="annuler">Annuler</button></p>';
  } catch (err) {
    zone.textContent = `Fichier illisible. ${err.message}`;
  }
  e.target.value = '';
});

vue.addEventListener('click', async e => {
  const zone = vue.querySelector('#apercu');
  if (e.target.id === 'annuler') { attente = null; zone.textContent = 'Import annulé.'; }
  if (e.target.id !== 'valider' || !attente) return;
  e.target.disabled = true;
  const r = attente;
  attente = null;
  try {
    const bilan = await valider(r, vue.querySelector('#doublons')?.checked);
    await afficher();
    vue.querySelector('#apercu').textContent = bilan;
  } catch (err) {
    zone.textContent = `Import impossible, rien n’a été modifié. ${err.message}`;
  }
});

vue.addEventListener('click', async e => {
  if (e.target.id !== 'sauver') return;
  const valeur = id => vue.querySelector(`#${id}`).value;
  const r = await lire('reglages', 'principal');
  r.dateEcos = valeur('dateEcos') || r.dateEcos;
  for (const c of ['stationsParSoir', 'stationsParJourWeekend'])
    r[c] = Math.min(50, Math.max(0, Math.round(Number(valeur(c)) || 0)));
  r.weekendsLibres = [...vue.querySelectorAll('.libre')].map(s => s.value);
  try {
    await enregistrer('reglages', r);
    await afficher();
    vue.insertAdjacentHTML('afterbegin', '<p role="status">Réglages enregistrés.</p>');
  } catch (err) { erreur(err); }
});

vue.addEventListener('click', e => {
  if (e.target.id === 'demo') supprimerDemo().then(afficher).catch(erreur);
});
