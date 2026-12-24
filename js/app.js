import { planifier, signature, migrerJoursLibres, capacite } from './planning.js';
import { chrono } from './essais.js';
import { supprimerDemo, ouvrir, tout, lire, enregistrer, supprimer, remplacerPlanning } from './db.js';
import { jour } from './seed.js';
import { ecranStations, brancherStations } from './stations.js';
import { places, serie, xp, niveauXp, titreNiveau, couleurMatiere, meilleuresNotes, gainPlaces, baremeDe } from './stats.js';
import { ecranProgression, ecranBadges, brancherProgression, feter } from './progression.js';
import { monterGraphique } from './graphique.js';
import { brancherExport, BLOC_SAUVEGARDE } from './export.js';
import { preparer, valider } from './import.js';
import { brancherSaisie } from './saisie.js';
import { brancherSync, etatCompte } from './sync.js';
import { ecranQuiz, brancherRevision } from './revision.js';
import { perso, rangTenue, parcours } from './perso.js';
import { ecranDebloque, brancherDebloque } from './debloque.js';
import { ecranSemaine, brancherSemaine } from './semaine.js';

const TITRES = { quiz: 'Quiz et fiches', 'progression/debloque': 'Progrès', 'progression/badges': 'Progrès', aujourdhui: 'Aujourd’hui', planning: 'Planning', stations: 'Stations', progression: 'Progrès', reglages: 'Réglages' };
const NIVEAUX = [['jamais', 'Jamais faite'], ['faible', 'À revoir'], ['moyen', 'Moyen'], ['bien', 'Bien'], ['top', 'Excellent']];
const vue = document.querySelector('#vue');
let expertsOuvert = false;
let aideOuverte = false;

// Thème clair / sombre : bouton déplacé dans Réglages
const racine = document.documentElement;
const sombre = () => racine.dataset.theme ? racine.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
const majTheme = () => {
  document.querySelector('meta[name=theme-color]').content = sombre() ? '#100A1F' : '#7C3AED';
  const btn = document.querySelector('#theme');
  if (btn) {
    btn.textContent = sombre() ? '☀️ Mode clair' : '🌙 Mode sombre';
  }
  const etatTheme = document.querySelector('#theme-etat');
  if (etatTheme) {
    etatTheme.textContent = sombre() ? 'Mode sombre actif' : 'Mode clair actif';
  }
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', majTheme);
majTheme();

const echapper = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const dateLongue = d => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const dateComplete = d => `${dateLongue(d)} ${d.slice(0, 4)}`;
const niveau = note => note == null ? 0 : note <= 10 ? 1 : note <= 15 ? 2 : note <= 18 ? 3 : 4;
const puce = (couleur, texte) => `<span class="puce" style="--c:var(--${couleur})">${echapper(texte)}</span>`;

// Les identifiants importés depuis DocECOS sont ceux des stations du site
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function carte(s, saisir, retirable = false) {
  const [cle, nom] = NIVEAUX[niveau(s.note)];
  const titre = UUID.test(s.id)
    ? `<a class="lien" href="https://app.docecos.fr/stations/${s.id}" target="_blank" rel="noopener"><strong>${echapper(s.titre)}</strong></a><span class="ouvrir" aria-hidden="true">↗</span>`
    : `<strong>${echapper(s.titre)}</strong>`;
  const btnRetirer = retirable && !s.faite
    ? `<button type="button" class="retirer-jour" data-id="${echapper(s.id)}" aria-label="Retirer ${echapper(s.titre)} de la journée">Retirer</button>`
    : '';
  const btnAction = saisir ? `<button class="${saisir}" data-id="${echapper(s.id)}"${saisir === 'saisir' && s.note != null ? ' data-modif="1"' : ''}>${saisir === 'fiche' ? 'Mes notes' : s.note == null ? 'Noter' : 'Modifier la note'}</button>` : '';
  const btnNote = saisir === 'saisir' ? '' : `<button class="saisir" data-id="${echapper(s.id)}"${s.note == null ? '' : ' data-modif="1"'}>${s.note == null ? 'Noter' : 'Modifier la note'}</button>`;
  const boutons = btnNote ? `<div class="actions-carte">${btnAction}${btnNote}</div>` : btnRetirer && btnAction ? `<div class="actions-carte">${btnRetirer}${btnAction}</div>` : (btnRetirer || btnAction);
  return `<li class="station${s.faite ? ' faite' : ''}" style="--c:var(--${cle})">${titre}
    <span class="doux">${echapper(s.sdd.map(x => `SDD ${x.replace(/^SDD\s*/, '')}`).join(', '))}</span>
    <div class="pied"><div class="puces">${s.matieres.map(m => `<span class="puce puce-matiere" style="--mc:${couleurMatiere(m)}">${echapper(m)}</span>`).join('')}${puce(s.type, s.type)}${puce(cle, s.note == null ? nom : `${String(s.note).replace('.', ',')}/20, ${nom}`)}${s.faite ? puce('bien', '✓ Faite aujourd’hui') : ''}</div><div class="actions-carte"><button type="button" class="revision" data-id="${echapper(s.id)}">${s.aFiche ? 'Fiche ✓' : '+ Fiche'}</button></div>${boutons}</div></li>`;
}
const liste = (l, saisir, retirable) => l.length ? `<ul>${l.map(s => carte(s, saisir, retirable)).join('')}</ul>` : '<p class="doux">Aucune station ici.</p>';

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
  if (!p.dateDepart || !p.joursLibres || !p.extras || !p.retirees) {
    const dateDepart = p.dateDepart || jour();
    await enregistrer('reglages', { ...p, dateDepart, extras: p.extras || {}, retirees: p.retirees || {},
      joursLibres: p.joursLibres || migrerJoursLibres(p, dateDepart, p.dateEcos) });
  }
  const plan = await actualiser();
  const [stations, tentatives, affectations, reglages] = await Promise.all(
    [tout('stations'), tout('tentatives'), tout('affectations'), lire('reglages', 'principal')]);
  // La dernière tentative (date, heure, puis id) donne la note affichée
  tentatives.sort(chrono);
  const notes = new Map(tentatives.map(t => [t.stationId, t.note]));
  const duJour = new Set(tentatives.filter(t => t.date === jour() && !t.importee).map(t => t.stationId));
  const fiches = new Set((await tout('reglages')).map(r => r.cle));
  stations.forEach(s => { s.note = notes.get(s.id); s.faite = duJour.has(s.id); s.aFiche = fiches.has(`fiche:${s.id}`); });
  affectations.sort((a, b) => a.date.localeCompare(b.date) || a.ordre - b.ordre);
  return { plan, tentatives, stations, affectations, reglages, parId: new Map(stations.map(s => [s.id, s])) };
}

// Réglages experts : champs du barème (l’explication est dans Progrès > Rang et spés)
function blocBareme(r) {
  const b = baremeDe(r);
  const champ = (id, nom, val, min, max, pas = 1) =>
    `<label>${nom}<input type="number" id="${id}" min="${min}" max="${max}" step="${pas}" inputmode="decimal" value="${val}"></label>`;
  return `<details id="reglages-experts" class="experts"${expertsOuvert ? ' open' : ''}>
      <summary><span class="avances-titre"><strong>Réglages experts</strong><small class="doux">Barème des places et de l’XP</small></span></summary>
      <p><a href="#progression/debloque">Voir mon parcours et le rang →</a></p>
      <h3>Places gagnées par note</h3>
      ${b.paliers.map((p, i) => `<div class="reglage-grille">${champ(`bareme-seuil-${i}`, 'Note supérieure à', p.seuil, 0, 20, 0.5)}${champ(`bareme-gain-${i}`, 'Places gagnées', p.gain, 0, 1000)}</div>`).join('')}
      <h3>XP et niveaux</h3>
      <div class="reglage-grille">
        ${champ('bareme-xpTentative', 'XP par note enregistrée', b.xpTentative, 0, 1000)}
        ${champ('bareme-xpParPoint', 'XP par point de note', b.xpParPoint, 0, 100, 0.5)}
        ${champ('bareme-xpPremiere', 'XP bonus, première fois', b.xpPremiere, 0, 1000)}
        ${champ('bareme-xpNiveau', 'XP du niveau 2 (base)', b.xpNiveau, 1, 100000)}
      </div>
      <div class="reglage-actions-principales">
        <button type="button" id="sauver-bareme">Enregistrer le barème</button>
        <button type="button" id="defaut-bareme" class="secondaire">Rétablir les valeurs par défaut</button>
      </div>
    </details>`;
}

const sousOnglets = actif => `<div class="sous-onglets">${[['progression', 'Statistiques'], ['progression/debloque', 'Rang et spés'], ['progression/badges', 'Badges']]
  .map(([h, nom]) => `<a href="#${h}"${h === actif ? ' aria-current="page"' : ''}>${nom}</a>`).join('')}</div>`;

function resume({ tentatives, reglages }) {
  const bareme = baremeDe(reglages), total = xp(tentatives, bareme), rang = places(tentatives, reglages.rangDepart, bareme);
  return { total, nv: niveauXp(total, bareme), rang, gain: Math.max(0, reglages.rangDepart - rang) };
}
const nombreFr = n => n.toLocaleString('fr-FR');
function carteXp(d) {
  const { total, nv, rang, gain } = resume(d);
  return `<section class="carte-xp" aria-label="Niveau et rang">${perso(rangTenue(nv.n))}<div class="xp"><b>Niveau ${nv.n} · ${titreNiveau(nv.n)}</b><i style="--v:${nv.pct}"></i><small>${nombreFr(total)} XP · encore ${nv.reste} pour le niveau ${nv.n + 1}</small></div><p class="place">🏆 rang virtuel<b>${nombreFr(rang)}</b><span class="gain-places">+${nombreFr(gain)}</span></p></section>`;
}

// Une carte par palier du barème réel, puis l’aide repliée (5 lignes)
function blocJeu(d) {
  const b = baremeDe(d.reglages), { nv } = resume(d);
  const fr = n => Number(n).toLocaleString('fr-FR');
  const points = b.xpParPoint === 1 ? 'la note' : `${fr(b.xpParPoint)} × la note`;
  return `${parcours(nv.n)}
    <div class="gains">${b.paliers.map(p => `<p><small>note &gt; ${fr(p.seuil)}</small><b>+${fr(p.gain)}</b><small>place${p.gain > 1 ? 's' : ''}</small></p>`).join('')}</div>
    <div class="aide-jeu"><details id="aide-jeu"${aideOuverte ? ' open' : ''}><summary>Comment ça marche ?</summary><ul>
      <li>Rang = départ − places gagnées.</li>
      <li>Par station, ta meilleure note compte.</li>
      <li>XP : ${fr(b.xpTentative)} + ${points} + ${fr(b.xpPremiere)} la 1re fois.</li>
      <li>Niveau n dès ${fr(b.xpNiveau)} × (n − 1)² XP.</li>
      <li><a href="#reglages" data-experts>Modifier le barème</a></li>
    </ul></details><span class="doux">Jeu, pas une prévision</span></div>`;
}

let vuJour = null; // jour affiché dans « Aujourd’hui » (null = aujourd’hui)

const ECRANS = {
  quiz: ecranQuiz,
  'progression/debloque': d => sousOnglets('progression/debloque') + carteXp(d) + blocJeu(d) +
    ecranDebloque(places(d.tentatives, d.reglages.rangDepart, baremeDe(d.reglages)), Number(d.reglages.rangDepart)),
  aujourdhui: d => {
    const auj = jour();
    const debut = d.reglages.dateDepart && d.reglages.dateDepart < auj ? d.reglages.dateDepart : auj;
    const vu = vuJour || auj;
    const barre = `<div class="barre-jour"><button type="button" data-jn="-1" aria-label="Jour précédent"${vu <= debut ? ' disabled' : ''}>‹</button><h2>${dateLongue(vu)}</h2><button type="button" data-jn="1" aria-label="Jour suivant"${vu >= d.reglages.dateEcos ? ' disabled' : ''}>›</button></div>${vu === auj ? '' : '<p class="retour-jour"><button type="button" data-jn="0">Revenir à aujourd’hui</button></p>'}`;
    if (vu !== auj) {
      const jourVu = d.affectations.filter(a => a.date === vu).map(a => d.parId.get(a.stationId)).filter(Boolean);
      return barre + (jourVu.length ? liste(jourVu, 'saisir') : `<p class="doux">${vu === d.reglages.dateEcos ? 'Jour des ECOS 🎓' : 'Aucune station ce jour.'}</p>`);
    }
    const l = d.affectations.filter(a => a.date === auj).map(a => d.parId.get(a.stationId)).filter(Boolean);
    const n = l.filter(s => s.faite).length;
    const sr = serie(auj, d.affectations, d.tentatives, d.reglages);
    const jauge = l.length ? `<div class="jauge"><div class="anneau" style="--v:${Math.round(100 * n / l.length)}"><span>${n}/${l.length}</span></div><div><b>${n === l.length ? 'Journée terminée, bravo ! 🎉' : n ? 'Continue comme ça 💪' : 'C’est parti ✨'}</b><small>${sr ? `🔥 ${sr} jour${sr > 1 ? 's' : ''} de suite` : 'Termine ta journée pour lancer ta série'}</small></div></div>` : '';
    const alerteRetard = d.plan.retard > 0 ? `<p class="alerte retard">⏳ ${d.plan.retard} station${d.plan.retard > 1 ? 's' : ''} en retard — le planning a été décalé.</p>` : '';
    const avantDepart = d.reglages.dateDepart > auj;
    const nbRetirees = d.reglages.retirees?.[auj]?.length || 0;
    const labelAjout = d.plan.jours[0]?.capacite === 0 && !nbRetirees && !avantDepart
      ? 'Faire une station quand même'
      : 'Ajouter une station supplémentaire';
    const carteAjout = d.stations.length
      ? `<li class="station-ajout"><button type="button" id="plus">${labelAjout}</button></li>`
      : '';
    const blocAjoutSeul = carteAjout ? `<ul>${carteAjout}</ul>` : '';
    const blocListe = avantDepart && !l.length
      ? `<p class="doux">Le planning démarre le ${dateComplete(d.reglages.dateDepart)}.</p>${blocAjoutSeul}`
      : !l.length && nbRetirees > 0
        ? `<p class="doux">Toutes les stations de la journée ont été retirées et décalées.</p>${blocAjoutSeul}`
        : d.plan.jours[0]?.capacite === 0
          ? `<p>Journée libre 🌴</p>${blocAjoutSeul}`
          : l.length
            ? jauge + `<ul>${l.map(s => carte(s, 'saisir', true)).join('')}${carteAjout}</ul>`
            : `<p class="doux">Aucune station ici.</p>${blocAjoutSeul}`;
    return barre + alerteRetard + blocListe;
  },
  planning: d => ecranSemaine(d, { echapper, dateLongue, liste }),
  stations: d => ecranStations(d, { echapper, liste }),
  progression: d => sousOnglets('progression') + ecranProgression(d, { echapper }),
  'progression/badges': d => sousOnglets('progression/badges') + ecranBadges(d),
  reglages: ({ reglages: r, plan, stations, tentatives }) => {
    const auj = jour();
    const nombre = (id, nom) => `<label>${nom}<input type="number" id="${id}" min="0" max="50" value="${r[id]}"></label>`;
    const syncLabel = { ok: 'À jour', cours: 'Synchronisation…', erreur: 'Erreur' }[document.documentElement.dataset.sync] || 'En attente';
    const { email } = etatCompte();
    const hasDemo = stations.some(s => s.id.startsWith('demo-'));
    const depart = Number(r.rangDepart) || 1;
    const bareme = baremeDe(r);
    const gagnees = [...meilleuresNotes(tentatives).values()].reduce((n, note) => n + gainPlaces(note, bareme), 0);
    const carte = (id, titre, aide, corps) => `<section class="reglage-bloc" aria-labelledby="titre-${id}">
        <div class="reglage-bloc-entete"><h2 id="titre-${id}">${titre}</h2><p class="doux">${aide}</p></div>
        ${corps}
      </section>`;
    const planning = carte('planning', 'Planning', 'Tes dates et le nombre de stations prévues chaque jour.', `
        <div class="reglage-grille">
          <label>Date de départ<input type="date" id="dateDepart" max="${r.dateEcos}" value="${r.dateDepart || auj}"></label>
          <label>Date des ECOS<input type="date" id="dateEcos" min="${r.dateDepart || ''}" value="${r.dateEcos}"></label>
        </div>
        <p class="doux note-reglage">Les stations prévues avant la date de départ ne sont plus comptées en retard (${plan.retard} en retard actuellement).</p>
        <div class="reglage-grille">
          ${nombre('stationsParSoir', 'Stations par soir')}
          ${nombre('stationsParJourWeekend', 'Stations par jour de week-end')}
        </div>
        <div class="reglage-actions-principales"><button type="button" id="sauver">Enregistrer le planning</button></div>`);
    const jeu = carte('jeu', 'Jeu', 'Un jeu de motivation, pas une prévision de ton classement.', `
        <div class="rang-depart">
          <label for="rangDepart">Rang de départ</label>
          <div><input type="number" id="rangDepart" min="1" max="100000" step="1" inputmode="numeric" value="${depart}" data-gagnees="${gagnees}"><button type="button" id="sauver-rang">Enregistrer</button></div>
          <p id="apercu-rang" aria-live="polite">${phraseRang(depart, gagnees)}</p>
          <p id="rang-info" role="status"></p>
        </div>
        ${blocBareme(r)}`);
    const apparence = carte('apparence', 'Apparence', 'Clair ou sombre, sur cet appareil.', `
        <div class="reglage-liste"><div class="reglage-ligne">
          <div class="reglage-ligne-info"><strong>Thème</strong><small class="doux" id="theme-etat">${sombre() ? 'Mode sombre actif' : 'Mode clair actif'}</small></div>
          <button type="button" id="theme">${sombre() ? '☀️ Mode clair' : '🌙 Mode sombre'}</button>
        </div></div>`);
    const compte = carte('compte', 'Compte et synchro', 'Retrouve tes données sur tous tes appareils.', `
        <div class="reglage-liste">
          <div class="reglage-ligne"><div class="reglage-ligne-info"><strong>Compte Google</strong><small class="doux adresse">${email ? echapper(email) : 'Non connecté'}</small></div></div>
          ${email ? `<div class="reglage-ligne"><div class="reglage-ligne-info"><strong>Synchronisation</strong></div>
            <span class="sync-statut"><i class="pastille-sync" aria-hidden="true"></i><span id="sync-statut-texte">${syncLabel}</span></span></div>` : ''}
        </div>
        <div class="reglage-actions-principales">${email
          ? '<button type="button" id="se-deconnecter" class="danger">Se déconnecter</button>'
          : '<button type="button" id="se-connecter">Se connecter avec Google</button>'}</div>`);
    const sauvegarde = carte('sauvegarde', 'Sauvegarde et import', 'Garde une copie de tes données ou ajoute des stations.', `
        ${BLOC_SAUVEGARDE}
        <div class="avances-section">
          <h3>Importer des stations</h3>
          <p class="doux">ZIP ou HTML de la page DocECOS enregistrée, ou CSV.</p>
          <input type="file" id="fichier" aria-label="Fichier à importer" accept=".zip,.html,.htm,.csv">
          <div id="apercu" aria-live="polite"></div>
        </div>
        ${hasDemo ? '<div class="reglages-demo"><button type="button" id="demo" class="danger">Supprimer les données de démonstration</button></div>' : ''}`);
    return `<div class="reglages-page"><div class="reglages-col">${planning}${jeu}</div><div class="reglages-col">${apparence}${compte}${sauvegarde}</div></div>`;
  }
};

const phraseRang = (depart, gagnees) => depart >= 1
  ? `Rang obtenu : <b>${nombreFr(Math.max(1, depart - gagnees))}</b> <span class="doux">(${nombreFr(gagnees)} places gagnées avec tes notes)</span>`
  : 'Le rang de départ doit être au moins 1.';

vue.addEventListener('input', e => {
  if (e.target.id !== 'rangDepart') return;
  vue.querySelector('#apercu-rang').innerHTML = phraseRang(Math.round(Number(e.target.value)), Number(e.target.dataset.gagnees));
  vue.querySelector('#rang-info').textContent = '';
});
vue.addEventListener('click', async e => {
  if (e.target.id === 'se-connecter') document.querySelector('#google').click();
  if (e.target.closest('a[data-experts]')) expertsOuvert = true;
  if (e.target.id !== 'sauver-rang') return;
  const rang = Math.round(Number(vue.querySelector('#rangDepart').value));
  if (!(rang >= 1 && rang <= 100000)) {
    vue.querySelector('#rang-info').textContent = 'Saisis un rang entre 1 et 100 000.';
    return;
  }
  try {
    const r = await lire('reglages', 'principal');
    await enregistrer('reglages', { ...r, rangDepart: rang });
    await afficher();
    vue.querySelector('#rang-info').textContent = 'Rang de départ enregistré.';
  } catch (err) { erreur(err); }
});

async function afficher() {
  // Ancien lien de « Débloquer spé/villes »
  if (location.hash === '#debloque') history.replaceState(null, '', '#progression/debloque');
  const nom = location.hash.slice(1) in ECRANS ? location.hash.slice(1) : 'aujourdhui';
  const d = await donnees();
  document.querySelector('#titre').textContent = TITRES[nom];
  const restant = Math.round((new Date(d.reglages.dateEcos) - new Date(jour())) / 864e5);
  document.querySelector('#compte').textContent = restant > 0 ? `ECOS dans ${restant} jours` : '';
  const { nv, rang } = resume(d);
  const pastille = document.querySelector('#rang');
  pastille.innerHTML = `<b>Niv. ${nv.n}</b><span><span aria-hidden="true">🏆</span> ${nombreFr(rang)}</span>`;
  pastille.setAttribute('aria-label', `Niveau ${nv.n}, rang virtuel ${nombreFr(rang)} : voir les progrès`);
  vue.innerHTML = (nom !== 'aujourdhui' ? '' : d.stations.length ? '' : '<p class="alerte">Commencez par <a href="#reglages">importer vos stations</a>.</p>') +
    ECRANS[nom](d);
  monterGraphique(vue, d, echapper);
  document.querySelectorAll('nav a, #engrenage').forEach(a =>
    a.hash === `#${nom.split('/')[0]}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}

const erreur = e => {
  console.error(e);
  vue.textContent = 'Impossible de lire les données. Fermez les autres onglets de l’application puis rechargez la page.';
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);
navigator.storage?.persist?.();

let fin;
ouvrir().then(() => {
  document.querySelector('#accueil').hidden = !!localStorage.getItem('ecos-connecte');
  vue.classList.add('entree'); setTimeout(() => vue.classList.remove('entree'), 900);
  addEventListener('hashchange', () => {
    if (location.hash !== '#reglages') expertsOuvert = false;
    const changer = () => afficher().then(() => { scrollTo(0, 0); vue.classList.remove('entree'); void vue.offsetWidth; vue.classList.add('entree'); clearTimeout(fin); fin = setTimeout(() => vue.classList.remove('entree'), 900); }).catch(erreur);
    document.startViewTransition ? document.startViewTransition(changer) : changer();
  });
  vue.addEventListener('toggle', e => {
    if (e.target.id === 'reglages-experts') expertsOuvert = e.target.open;
    if (e.target.id === 'aide-jeu') aideOuverte = e.target.open;
  }, true);
  brancherSaisie(vue, afficher, feter);
  brancherExport(vue, afficher);
  brancherStations(vue, () => afficher().catch(erreur), echapper);
  brancherSemaine(vue, () => afficher().catch(erreur));
  brancherProgression(vue, () => afficher().catch(erreur));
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
    zone.innerHTML = '<h4>Aperçu de l’import</h4>' + Object.entries(CATEGORIES).map(([c, nom]) =>
      `<details><summary>${nom} : ${r[c].length}</summary><ul>${r[c].map(s =>
        `<li><strong>${echapper(s.titre)}</strong>${echapper(s.detail || s.type || '')}</li>`).join('')}</ul></details>`).join('') +
      `<p>Notes à importer : ${r.notes.length}</p>` +
      (r.doublons.length ? '<label><input type="checkbox" id="doublons"> Importer aussi les doublons probables</label>' : '') +
      '<div class="reglage-boutons"><button type="button" id="valider">Valider l’import</button><button type="button" id="annuler">Annuler</button></div>';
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

// Retirer une station de la journée (placée en tête du prochain jour prévu) + annulation
const info = document.querySelector('#info');
let dernierRetrait = null;
const clonerObjet = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));

vue.addEventListener('click', async e => {
  const btnRet = e.target.closest('.retirer-jour');
  if (btnRet) {
    const stationId = btnRet.dataset.id;
    const auj = jour();
    try {
      const [r, affs] = await Promise.all([lire('reglages', 'principal'), tout('affectations')]);
      const snapshot = affs.filter(a => a.date === auj);
      if (!snapshot.some(a => a.stationId === stationId)) return;
      const prevReglages = {
        extras: clonerObjet(r.extras),
        retirees: clonerObjet(r.retirees),
        reportees: clonerObjet(r.reportees)
      };
      // Si une station supplémentaire était active ce jour-là, on consomme l'extra plutôt que d'empiler dans retirees
      if ((r.extras?.[auj] || 0) > 0) {
        const extras = { ...r.extras };
        if (extras[auj] > 1) extras[auj] -= 1;
        else delete extras[auj];
        r.extras = extras;
      } else {
        const retirees = { ...(r.retirees || {}) };
        retirees[auj] = [...new Set([...(retirees[auj] || []), stationId])];
        r.retirees = retirees;
      }
      // On la place tout en tête du prochain jour actif (pile LIFO : dernier retrait = 1re du lendemain)
      const reportees = { ...(r.reportees || {}) };
      reportees[auj] = [stationId, ...(reportees[auj] || []).filter(x => x !== stationId)];
      r.reportees = reportees;
      dernierRetrait = { date: auj, snapshot, prevReglages };
      await supprimer('affectations', [auj, stationId]);
      await enregistrer('reglages', r);
      await enregistrer('reglages', { cle: 'planning', jour: auj, signature: signature(r) });
      await afficher();
      info.dataset.mode = 'retrait';
      info.querySelector('span').textContent = 'Station retirée : placée en tête du prochain jour.';
      info.querySelector('button').hidden = false;
      info.hidden = false;
      clearTimeout(info._timer);
      info._timer = setTimeout(() => { info.hidden = true; dernierRetrait = null; }, 8000);
    } catch (err) { erreur(err); }
  }
});

info.querySelector('button').addEventListener('click', async () => {
  if (info.dataset.mode !== 'retrait' || !dernierRetrait) return;
  const { date, snapshot, prevReglages } = dernierRetrait;
  dernierRetrait = null;
  info.hidden = true;
  clearTimeout(info._timer);
  try {
    const r = await lire('reglages', 'principal');
    for (const k of ['extras', 'retirees', 'reportees']) {
      if (prevReglages[k] !== undefined) r[k] = prevReglages[k];
      else delete r[k];
    }
    for (const a of snapshot) await enregistrer('affectations', a);
    await enregistrer('reglages', r);
    await enregistrer('reglages', { cle: 'planning', jour: date, signature: signature(r) });
    await afficher();
  } catch (err) { erreur(err); }
});

// Lit les champs de l'écran Réglages dans l'objet des réglages
function lireChamps(r) {
  const valeur = id => vue.querySelector(`#${id}`).value;
  const dep = valeur('dateDepart') || r.dateDepart;
  const ecos = valeur('dateEcos') || r.dateEcos;
  if (dep && ecos && dep > ecos) {
    throw Object.assign(new Error('La date de départ doit être antérieure ou égale à la date des ECOS.'), { saisie: true });
  }
  r.dateDepart = dep;
  r.dateEcos = ecos;
  for (const c of ['stationsParSoir', 'stationsParJourWeekend'])
    r[c] = Math.min(50, Math.max(0, Math.round(Number(valeur(c)) || 0)));
}

// Lit les champs du barème ; refuse les valeurs incohérentes avec un message clair
function lireBareme(r) {
  const erreurSaisie = m => Object.assign(new Error(m), { saisie: true });
  const n = id => Number(vue.querySelector(`#${id}`).value.replace(',', '.'));
  const paliers = [0, 1, 2].map(i => ({ seuil: n(`bareme-seuil-${i}`), gain: Math.round(n(`bareme-gain-${i}`)) }));
  if (paliers.some(p => !(p.seuil >= 0 && p.seuil <= 20) || !(p.gain >= 0))) throw erreurSaisie('Les seuils doivent être entre 0 et 20, et les places gagnées positives.');
  if (new Set(paliers.map(p => p.seuil)).size < paliers.length) throw erreurSaisie('Deux paliers ne peuvent pas avoir le même seuil.');
  const xpNiveau = Math.round(n('bareme-xpNiveau'));
  if (!(xpNiveau >= 1)) throw erreurSaisie('L’XP de base d’un niveau doit être au moins 1.');
  r.bareme = baremeDe({ bareme: { paliers, xpTentative: n('bareme-xpTentative'), xpParPoint: n('bareme-xpParPoint'),
    xpPremiere: n('bareme-xpPremiere'), xpNiveau } });
}

vue.addEventListener('click', async e => {
  const btnPlus = e.target.closest('#plus');
  const { id } = e.target;
  if (!btnPlus && !['sauver', 'sauver-bareme', 'defaut-bareme'].includes(id)) return;
  try {
    const r = await lire('reglages', 'principal');
    let message = 'Réglages enregistrés.';
    if (btnPlus) {
      if (btnPlus.dataset.enCours) return;
      btnPlus.dataset.enCours = '1';
      const auj = jour();
      const [affs, stations] = await Promise.all([tout('affectations'), tout('stations')]);
      const connues = new Set(stations.map(s => s.id));
      const duJour = affs.filter(a => a.date === auj);
      const dejaLa = new Set(duJour.map(a => a.stationId));
      const suivantes = affs
        .filter(a => a.date > auj && connues.has(a.stationId) && !dejaLa.has(a.stationId))
        .sort((a, b) => a.date.localeCompare(b.date) || a.ordre - b.ordre);
      if (!suivantes.length) {
        info.dataset.mode = 'info';
        info.querySelector('span').textContent = 'Aucune station à avancer depuis les prochains jours.';
        info.querySelector('button').hidden = true;
        info.hidden = false;
        clearTimeout(info._timer);
        info._timer = setTimeout(() => { info.hidden = true; }, 4000);
        delete btnPlus.dataset.enCours;
        return;
      }
      const stationId = suivantes[0].stationId;
      // On retire la station de la file des reports du jour si elle y était
      if (r.reportees?.[auj]?.includes(stationId)) {
        const reportees = { ...r.reportees };
        const reste = reportees[auj].filter(x => x !== stationId);
        if (reste.length) reportees[auj] = reste;
        else delete reportees[auj];
        r.reportees = reportees;
      }
      const oldCap = capacite(auj, r);
      if (r.retirees?.[auj]?.includes(stationId)) {
        const retirees = { ...r.retirees };
        const reste = retirees[auj].filter(x => x !== stationId);
        if (reste.length) retirees[auj] = reste;
        else delete retirees[auj];
        r.retirees = retirees;
      }
      const manque = (oldCap + 1) - capacite(auj, r);
      if (manque > 0) r.extras = { ...r.extras, [auj]: (r.extras?.[auj] || 0) + manque };
      const ordre = duJour.reduce((m, a) => Math.max(m, a.ordre ?? -1), -1) + 1;
      dernierRetrait = null;
      if (info.dataset.mode === 'retrait') { info.hidden = true; clearTimeout(info._timer); }
      // Mémorisée comme ajoutée à la main : le planning ne la remplacera pas
      r.ajoutees = { ...r.ajoutees, [auj]: [...new Set([...(r.ajoutees?.[auj] || []), stationId])] };
      await enregistrer('affectations', { date: auj, stationId, ordre });
      await enregistrer('reglages', r);
      await enregistrer('reglages', { cle: 'planning', jour: auj, signature: signature(r) });
      await afficher();
      return;
    } else if (id === 'sauver-bareme') {
      lireBareme(r);
      message = 'Barème enregistré.';
    } else if (id === 'defaut-bareme') {
      delete r.bareme;
      message = 'Barème par défaut rétabli.';
    } else {
      lireChamps(r);
    }
    await enregistrer('reglages', r);
    await afficher();
    if (message) vue.insertAdjacentHTML('afterbegin', `<p class="alerte succes" role="status">${echapper(message)}</p>`);
  } catch (err) {
    if (btnPlus) delete btnPlus.dataset.enCours;
    if (err.saisie) {
      vue.querySelector('.alerte-saisie')?.remove();
      vue.insertAdjacentHTML('afterbegin', `<p class="alerte alerte-saisie" role="alert">${echapper(err.message)}</p>`);
      scrollTo(0, 0);
      return;
    }
    erreur(err);
  }
});

vue.addEventListener('click', e => {
  if (e.target.id === 'demo') supprimerDemo().then(afficher).catch(erreur);
  if (e.target.id === 'theme') {
    racine.dataset.theme = sombre() ? 'light' : 'dark';
    try { localStorage.setItem('ecos-theme', racine.dataset.theme); } catch {}
    majTheme();
  }
});

// Navigation jour par jour : flèches ou glissement dans « Aujourd’hui »
const changerJour = n => {
  const b = vue.querySelector(`[data-jn="${n}"]`);
  if (!b || b.disabled) return;
  const d = new Date(`${vuJour || jour()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  const cible = d.toISOString().slice(0, 10);
  vuJour = n && cible !== jour() ? cible : null;
  afficher();
};
vue.addEventListener('click', e => {
  const b = e.target.closest('[data-jn]');
  if (b) changerJour(+b.dataset.jn);
});
let depart = null;
vue.addEventListener('touchstart', e => depart = [e.touches[0].clientX, e.touches[0].clientY], { passive: true });
vue.addEventListener('touchend', e => {
  if (!depart || !vue.querySelector('.barre-jour')) return;
  const dx = e.changedTouches[0].clientX - depart[0], dy = e.changedTouches[0].clientY - depart[1];
  if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) changerJour(dx < 0 ? 1 : -1);
});
addEventListener('hashchange', () => { if (vuJour) { vuJour = null; afficher(); } });
brancherDebloque(vue);
brancherRevision(vue);
