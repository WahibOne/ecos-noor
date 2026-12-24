// Fiches de révision (créées avec Claude par copier-coller) et quiz en répétition espacée
import { lire, enregistrer, tout } from './db.js';
import { jour } from './seed.js';
import { plus } from './planning.js';
import { normaliser, couleurMatiere } from './stats.js';
import { esc, nettoyer, aDuContenu, pageFiche, fusionnerQuestions } from './fiche.js';

const INTERVALLES = [1, 3, 7, 14, 30]; // jours avant le retour d'une question réussie
const PAR_JOUR = 20;
const fiches = async () => (await tout('reglages')).filter(r => r.cle.startsWith('fiche:'));

const consigne = titre => `Je révise la station ECOS « ${titre} ». Je joins des captures : sujet, grille d'évaluation notée et explications.
Fais-moi une fiche d'une seule page, uniquement sur mes erreurs et oublis. Écris court.

- erreurs : les items ratés sur la grille, 8 maximum, les plus importants d'abord. « oubli » : 8 mots maximum. « phrase » : ce que j'aurais dû dire ou faire, comme à l'oral, 20 mots maximum. « pourquoi » : pourquoi cet item est dans la grille, 25 mots maximum : ce que l'examinateur évalue et le lien avec la mission du sujet. Pas de cours médical ni de diagnostic sauf si la mission le demande. Si la raison n'est pas donnée par les captures, commence par « À mon avis : ».
- aVerifier : ce qui est incertain, illisible ou à vérifier, 3 maximum, 15 mots maximum chacun.
- questions : 5 à 8 questions à choix multiple sur mes erreurs, 4 choix, une seule bonne réponse à des positions variées, explication de 25 mots maximum.

Mets "horsGrille": true quand un item vient de tes connaissances et non de la grille. N'invente rien à partir des captures.

Réponds uniquement avec ce JSON :
{"erreurs":[{"oubli":"...","phrase":"...","pourquoi":"...","horsGrille":false}],
"aVerifier":["..."],
"questions":[{"q":"...","choix":["...","...","...","..."],"bonne":0,"explication":"..."}]}`;

export function lireReponse(texte) {
  let o;
  try { o = JSON.parse(texte.slice(texte.indexOf('{'), texte.lastIndexOf('}') + 1)); }
  catch { throw new Error('Je ne trouve pas de JSON valide. Copie toute la réponse de Claude.'); }
  const questions = (Array.isArray(o.questions) ? o.questions : []).filter(q => q && q.q && Array.isArray(q.choix) && q.choix.length >= 2 && Number.isInteger(q.bonne) && q.choix[q.bonne] != null)
    .map(q => ({ q: String(q.q), choix: q.choix.map(String), bonne: q.bonne, explication: String(q.explication || ''), boite: 0 }));
  const fiche = nettoyer(o);
  if (!questions.length && !aDuContenu(fiche)) throw new Error('La réponse ne contient ni fiche ni question.');
  return { ...fiche, questions };
}

// Questions du jour : les ratées d'abord, puis les révisions dues, puis les nouvelles (20 réponses par jour au plus)
export function choisirQuestions(liste, auj) {
  const toutes = liste.flatMap(f => f.questions.map((q, i) => ({ ...q, i, cle: f.cle, titre: f.titre })));
  const faites = toutes.filter(q => q.vu === auj).length;
  const ordre = q => !q.vu ? 2 : q.boite === 0 ? 0 : 1;
  return toutes.filter(q => q.vu !== auj && (!q.du || q.du <= auj)).sort((a, b) => ordre(a) - ordre(b)).slice(0, Math.max(0, PAR_JOUR - faites));
}

// Répétition espacée : seule une réponse au quiz du jour la fait avancer
export function repondre(question, choisie, auj) {
  const ok = choisie === question.bonne;
  question.vu = auj;
  question.du = plus(auj, ok ? INTERVALLES[Math.min(question.boite, 4)] : 1);
  question.boite = ok ? Math.min(question.boite + 1, 5) : 0;
  question.choisie = choisie; // indice dans « choix », avant mélange
}

const aplatir = liste => liste.flatMap(f => f.questions.map((q, i) => ({ ...q, i, cle: f.cle, titre: f.titre })));
export const ratee = q => !!q.vu && q.boite === 0;
export const historique = liste => aplatir(liste).filter(q => q.vu).sort((a, b) => b.vu.localeCompare(a.vu));
export function melanger(liste, hasard = Math.random) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

let vueQuiz = 'jour'; // jour | histo | toutes
let courante = null;  // quiz du jour : { q, ordre, reponse }
let entrainement = null; // { nom, file, n, bons, total, ordre, reponse } : rien n’est enregistré
let correction = false;
let recherche = '', matiere = '', seulementRatees = false;
let rechercheFiche = '', sansFiche = false;
let donneesQuiz = { liste: [], stations: [], matieres: new Map() };

export function ecranQuiz() { return '<div id="quiz"><p class="doux">Chargement…</p></div>'; }

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const matieresDe = cle => donneesQuiz.matieres.get(cle.slice('fiche:'.length)) || [];
const bouton = (action, texte, attrs = '') => `<button type="button" data-quiz="${action}" ${attrs}>${texte}</button>`;

function question({ q, ordre, reponse }, entete, suite) {
  const repondu = reponse != null;
  return `<p class="doux">${entete} · ${esc(q.titre)}</p><h2>${esc(q.q)}</h2>
    ${ordre.map(i => `<button type="button" class="choix-quiz${!repondu ? '' : i === q.bonne ? ' juste' : i === reponse ? ' faux' : ''}" data-choix="${i}"${repondu ? ' disabled' : ''}>${esc(q.choix[i])}</button>`).join('')}
    ${repondu ? `<p><b>${reponse === q.bonne ? 'Bonne réponse' : suite}.</b> ${esc(q.explication)}</p>${bouton('suite', 'Question suivante')}` : ''}`;
}

// Correction d'une question déjà posée (les anciennes réponses n'ont pas « choisie »)
function corrige(q) {
  const faux = q.choisie != null && q.choisie !== q.bonne && q.choix[q.choisie] != null;
  return `${faux ? `<p class="rep-fausse">✗ Ma réponse : ${esc(q.choix[q.choisie])}</p>` : ''}
    <p class="rep-juste">✓ ${q.choisie === q.bonne ? 'Ma réponse : ' : ''}${esc(q.choix[q.bonne])}</p>
    ${q.explication ? `<p class="doux">${esc(q.explication)}</p>` : ''}`;
}
const dateCourte = d => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const etat = q => `<span class="puce" style="--c:var(--${ratee(q) ? 'faible' : 'bien'})">${ratee(q) ? 'Raté' : 'Réussi'}</span>`;
const carteFaite = q => `<li class="carte-question"><small class="doux">${esc(q.titre)} · ${dateCourte(q.vu)}</small>${etat(q)}<strong>${esc(q.q)}</strong>${corrige(q)}</li>`;

const boutonRatees = () => {
  const n = aplatir(donneesQuiz.liste).filter(ratee).length;
  return n ? bouton('entrainer-ratees', `M’entraîner sur mes ratées (${n})`, 'class="entrainer"') : '';
};

function ecranDuJour() {
  const auj = jour();
  if (courante) return question(courante, `${pluriel(choisirQuestions(donneesQuiz.liste, auj).length + (courante.reponse == null ? 0 : 1), 'question')} aujourd’hui`, 'Raté, elle reviendra demain');
  const faites = historique(donneesQuiz.liste).filter(q => q.vu === auj);
  if (!faites.length) return `<p class="doux">${donneesQuiz.liste.some(f => f.questions.length) ? 'Rien à réviser aujourd’hui 🌴' : 'Aucune question pour l’instant. Crée une fiche depuis la section « Fiches ».'}</p>`;
  const bons = faites.filter(q => !ratee(q)).length;
  return `<div class="score-quiz"><p>Quiz du jour terminé 🎉</p><b>${bons}/${faites.length}</b></div>
    <div class="actions-quiz">${bouton('correction', correction ? 'Masquer la correction' : 'Revoir la correction', `aria-expanded="${correction}"`)}${boutonRatees()}</div>
    ${correction ? `<ul>${faites.map(carteFaite).join('')}</ul>` : ''}`;
}

function ecranHistorique() {
  const l = historique(donneesQuiz.liste);
  if (!l.length) return '<p class="doux">Aucune question faite pour l’instant.</p>';
  return `<div class="actions-quiz">${boutonRatees()}</div><ul>${l.map(carteFaite).join('')}</ul>`;
}

function listeToutes() {
  const texte = normaliser(recherche).trim();
  const groupes = donneesQuiz.liste
    .filter(f => !matiere || matieresDe(f.cle).includes(matiere))
    .map(f => ({ f, questions: aplatir([f]).filter(q => (!seulementRatees || ratee(q)) &&
      normaliser([q.titre, q.q, q.explication, ...q.choix].join(' ')).includes(texte)) }))
    .filter(g => g.questions.length)
    .sort((a, b) => a.f.titre.localeCompare(b.f.titre, 'fr'));
  return groupes.map(({ f, questions }) => `<section class="groupe-quiz"><div><h2>${esc(f.titre)}</h2>${bouton('entrainer-station', 'M’entraîner', `data-cle="${esc(f.cle)}" aria-label="M’entraîner sur ${esc(f.titre)}"`)}</div>
    ${questions.map(q => `<details class="question-quiz"><summary><span>${esc(q.q)}</span>${q.vu ? etat(q) : ''}</summary><div>${corrige(q)}</div></details>`).join('')}</section>`).join('')
    || '<p class="doux">Aucune question ne correspond.</p>';
}

function ecranToutes() {
  if (!donneesQuiz.liste.some(f => f.questions.length)) return '<p class="doux">Aucune question pour l’instant.</p>';
  const noms = [...new Set(donneesQuiz.liste.flatMap(f => matieresDe(f.cle)))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (!noms.includes(matiere)) matiere = '';
  return `<input type="search" id="cherche-question" placeholder="Chercher une question" aria-label="Chercher une question" value="${esc(recherche)}">
    <div class="filtres-quiz"><select id="matiere-quiz" aria-label="Filtrer par matière"><option value="">Toutes les matières</option>${noms.map(m => `<option${m === matiere ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select>
    ${bouton('filtre-ratees', 'Ratées', `aria-pressed="${seulementRatees}"`)}</div>
    <div class="actions-quiz">${matiere ? bouton('entrainer-matiere', `M’entraîner : ${esc(matiere)}`, 'class="entrainer"') : ''}${boutonRatees()}</div>
    <div id="liste-questions">${listeToutes()}</div>`;
}

const stationsAvecFiche = () => new Set(donneesQuiz.liste.map(f => f.cle.slice('fiche:'.length)));
function listeFiches() {
  const avec = stationsAvecFiche(), texte = normaliser(rechercheFiche).trim();
  const l = donneesQuiz.stations.filter(s => avec.has(s.id) !== sansFiche && normaliser([s.titre, ...s.matieres].join(' ')).includes(texte))
    .sort((a, b) => a.titre.localeCompare(b.titre, 'fr'));
  if (!l.length) return `<p class="doux">${texte ? 'Aucune station ne correspond.' : sansFiche ? 'Toutes tes stations ont leur fiche 🎉' : 'Aucune fiche pour l’instant : crée-en une depuis « Sans fiche ».'}</p>`;
  return `<ul>${l.map(s => `<li class="ligne-fiche"><div><strong>${esc(s.titre)}</strong><small class="doux">${esc(s.matieres.join(', '))}</small></div>
    <button type="button" class="revision" data-id="${esc(s.id)}" aria-label="${sansFiche ? 'Créer' : 'Ouvrir'} la fiche ${esc(s.titre)}">${sansFiche ? 'Créer' : 'Ouvrir'}</button></li>`).join('')}</ul>`;
}
function ecranFiches() {
  const avec = stationsAvecFiche(), n = donneesQuiz.stations.filter(s => avec.has(s.id)).length;
  const filtre = (valeur, nom) => bouton('sans-fiche', nom, `data-sans="${valeur}" aria-pressed="${sansFiche === !!valeur}"`);
  return `<input type="search" id="cherche-fiche" placeholder="Chercher une station" aria-label="Chercher une station" value="${esc(rechercheFiche)}">
    <div class="filtres-quiz filtres-fiches">${filtre('', `Avec fiche (${n})`)}${filtre('1', `Sans fiche (${donneesQuiz.stations.length - n})`)}</div>
    <div id="liste-fiches">${listeFiches()}</div>`;
}

function ecranEntrainement() {
  const e = entrainement;
  const tete = `<div class="tete-entrainement"><b>Entraînement · ${esc(e.nom)}</b>${bouton('quitter', 'Quitter')}</div>`;
  if (e.n >= e.file.length) return `${tete}<div class="score-quiz"><p>Entraînement terminé</p><b>${e.bons}/${e.file.length}</b></div><div class="actions-quiz">${bouton('recommencer', 'Recommencer')}</div>`;
  return tete + question({ q: e.file[e.n], ordre: e.ordre, reponse: e.reponse }, `${e.n + 1}/${e.file.length}`, 'Raté');
}

function peindre(vue) {
  const zone = vue.querySelector('#quiz');
  if (!zone) return;
  if (entrainement) { zone.innerHTML = ecranEntrainement(); return; }
  const onglets = `<div class="sous-onglets">${[['jour', 'Du jour'], ['histo', 'Historique'], ['toutes', 'Toutes les questions'], ['fiches', 'Fiches']]
    .map(([v, nom]) => bouton('vue', nom, `data-vue="${v}" aria-pressed="${v === vueQuiz}"`)).join('')}</div>`;
  zone.innerHTML = onglets + { jour: ecranDuJour, histo: ecranHistorique, toutes: ecranToutes, fiches: ecranFiches }[vueQuiz]();
}

// Relit les fiches puis redessine ; la question affichée reste en place (retour sur l'application, synchro)
async function dessiner(vue) {
  if (!vue.querySelector('#quiz')) return;
  const [liste, stations] = await Promise.all([fiches(), tout('stations')]);
  donneesQuiz = { liste, stations, matieres: new Map(stations.map(s => [s.id, s.matieres])) };
  // Une question en attente dont la fiche a changé est abandonnée
  if (courante && !aplatir(liste).some(q => q.cle === courante.q.cle && q.i === courante.q.i && q.q === courante.q.q)) courante = null;
  if (!courante) prochaine();
  peindre(vue);
}
function prochaine() {
  const q = choisirQuestions(donneesQuiz.liste, jour())[0];
  courante = q ? { q, ordre: melanger(q.choix.map((_, i) => i)), reponse: null } : null;
}
function poser() {
  const e = entrainement, q = e.file[e.n];
  e.reponse = null;
  e.ordre = q ? melanger(q.choix.map((_, i) => i)) : [];
}
function entrainer(nom, questions) {
  if (!questions.length) return;
  entrainement = { nom, source: questions, file: melanger(questions), n: 0, bons: 0 };
  poser();
}

function brancherQuiz(vue) {
  new MutationObserver(() => { if (vue.querySelector('#quiz')?.firstElementChild?.textContent === 'Chargement…') dessiner(vue); })
    .observe(vue, { childList: true });
  addEventListener('hashchange', () => {
    if (location.hash === '#quiz') return;
    courante = entrainement = null;
    correction = false;
    vueQuiz = 'jour';
  });

  vue.addEventListener('input', e => {
    if (e.target.id === 'cherche-fiche') {
      rechercheFiche = e.target.value;
      vue.querySelector('#liste-fiches').innerHTML = listeFiches();
    }
    if (e.target.id !== 'cherche-question') return;
    recherche = e.target.value;
    vue.querySelector('#liste-questions').innerHTML = listeToutes();
  });
  vue.addEventListener('change', e => {
    if (e.target.id !== 'matiere-quiz') return;
    matiere = e.target.value;
    peindre(vue);
  });

  vue.addEventListener('click', async e => {
    const choix = e.target.closest('.choix-quiz');
    if (choix) {
      const n = +choix.dataset.choix;
      if (entrainement) {
        if (entrainement.reponse != null) return;
        entrainement.reponse = n;
        if (n === entrainement.file[entrainement.n].bonne) entrainement.bons++;
        return peindre(vue);
      }
      if (!courante || courante.reponse != null) return;
      const { q } = courante;
      courante.reponse = n; // tout de suite : un double appui ne compte qu'une fois
      const f = await lire('reglages', q.cle);
      if (f?.questions[q.i]?.q !== q.q) { courante = null; return dessiner(vue); }
      repondre(f.questions[q.i], n, jour());
      await enregistrer('reglages', f);
      donneesQuiz.liste = await fiches();
      return peindre(vue);
    }
    const b = e.target.closest('[data-quiz]');
    if (!b) return;
    const action = b.dataset.quiz, toutes = aplatir(donneesQuiz.liste);
    if (action === 'vue') { vueQuiz = b.dataset.vue; if (vueQuiz === 'jour' && courante?.reponse != null) prochaine(); }
    if (action === 'correction') correction = !correction;
    if (action === 'sans-fiche') sansFiche = !!b.dataset.sans;
    if (action === 'filtre-ratees') seulementRatees = !seulementRatees;
    if (action === 'entrainer-ratees') entrainer('mes ratées', toutes.filter(ratee));
    if (action === 'entrainer-station') entrainer(toutes.find(q => q.cle === b.dataset.cle)?.titre || '', toutes.filter(q => q.cle === b.dataset.cle));
    if (action === 'entrainer-matiere') entrainer(matiere, toutes.filter(q => matieresDe(q.cle).includes(matiere)));
    if (action === 'recommencer') entrainer(entrainement.nom, entrainement.source);
    if (action === 'quitter') entrainement = null;
    if (action === 'suite') {
      if (entrainement) { entrainement.n++; poser(); }
      else prochaine();
    }
    peindre(vue);
    if (action.startsWith('entrainer') || action === 'quitter') scrollTo(0, 0);
  });
}

export function brancherRevision(vue) {
  const boite = document.querySelector('#revision');
  const zone = boite.querySelector('div');
  let id, titre, matiere, fiche;
  brancherQuiz(vue);

  vue.addEventListener('click', async e => {
    const b = e.target.closest('.revision');
    if (!b) return;
    id = b.dataset.id;
    const station = await lire('stations', id);
    titre = station?.titre || '';
    matiere = station?.matieres?.[0] || '';
    fiche = await lire('reglages', `fiche:${id}`);
    boite.style.setProperty('--matiere', couleurMatiere(matiere || 'divers'));
    if (!boite.open) boite.showModal();
    if (fiche && (aDuContenu(fiche) || fiche.questions.length)) montrer(); else formulaire();
  });

  const entete = (extra = '') => `<div class="f-haut"><b>${esc(titre)}</b>${extra}<button type="button" data-fermer aria-label="Fermer">✕</button></div>`;

  function montrer() {
    zone.innerHTML = `${entete('<button type="button" data-refaire aria-label="Refaire la fiche">✎</button>')}
      <div class="f-page" tabindex="-1">${pageFiche(fiche)}
      ${fiche.questions.length ? `<button type="button" class="f-action" data-tester>Me tester (${fiche.questions.length})</button>` : ''}
      <p class="doux">Fiche générée par IA : vérifie avec ton cours.</p></div>`;
    zone.querySelector('.f-page').focus();
  }

  function formulaire() {
    const q = fiche?.questions.length;
    zone.innerHTML = `${entete(fiche ? '<button type="button" data-retour aria-label="Revenir à la fiche">↩</button>' : '')}
      <div class="f-form"><h3>${fiche ? 'Refaire la fiche' : 'Créer la fiche'}</h3>
      <p>1. Copie la consigne et colle-la dans Claude avec tes captures.</p><button type="button" id="copier">Copier la consigne</button>
      <textarea id="consigne" readonly rows="3">${esc(consigne(titre))}</textarea>
      <p>2. Colle ici la réponse de Claude.</p><textarea id="reponse-ia" rows="5"></textarea>
      ${q ? `<label><input type="checkbox" id="remplacer-questions"> Remplacer mes ${q} questions au lieu de les garder</label>
      <p id="alerte-remplacer" class="alerte" role="alert" hidden>Les ${q} questions actuelles et leur historique seront effacés.</p>` : ''}
      <p id="erreur-fiche" role="alert"></p><button type="button" id="enregistrer-fiche">Enregistrer la fiche</button></div>`;
  }

  boite.addEventListener('click', async e => {
    const t = e.target, b = t.closest('button');
    if (b?.hasAttribute('data-fermer')) return boite.close();
    if (b?.hasAttribute('data-refaire')) return formulaire();
    if (b?.hasAttribute('data-retour')) return montrer();
    if (b?.hasAttribute('data-tester')) {
      entrainer(titre, aplatir([fiche]));
      vueQuiz = 'jour';
      boite.close();
      if (location.hash === '#quiz') peindre(vue);
      else location.hash = '#quiz';
      return;
    }

    if (b?.id === 'copier') {
      try { await navigator.clipboard.writeText(consigne(titre)); b.textContent = 'Copiée ✓'; }
      catch { boite.querySelector('#consigne').select(); }
    }
    if (b?.id === 'enregistrer-fiche') {
      try {
        const lue = lireReponse(boite.querySelector('#reponse-ia').value);
        const ancienne = await lire('reglages', `fiche:${id}`);
        const remplacer = !!boite.querySelector('#remplacer-questions')?.checked;
        const alerte = boite.querySelector('#alerte-remplacer');
        // Un premier appui prévient, le second remplace
        if (remplacer && alerte.hidden) {
          alerte.hidden = false;
          b.textContent = 'Remplacer les questions';
          b.classList.add('danger');
          return;
        }
        fiche = { cle: `fiche:${id}`, titre, ...lue,
          questions: remplacer ? lue.questions : fusionnerQuestions(ancienne?.questions, lue.questions),
          ...(ancienne?.suivi && { suivi: ancienne.suivi }) };
        await enregistrer('reglages', fiche);
        vue.querySelectorAll(`.station .revision[data-id="${CSS.escape(id)}"]`).forEach(x => x.textContent = 'Fiche ✓');
        courante = null;
        montrer();
        dessiner(vue);
      } catch (err) { boite.querySelector('#erreur-fiche').textContent = err.message; }
    }
  });
  boite.addEventListener('change', e => {
    if (e.target.id !== 'remplacer-questions') return;
    boite.querySelector('#alerte-remplacer').hidden = true;
    const b = boite.querySelector('#enregistrer-fiche');
    b.textContent = 'Enregistrer la fiche';
    b.classList.remove('danger');
  });
}
