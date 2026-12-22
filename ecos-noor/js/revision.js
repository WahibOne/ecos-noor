// Fiches de révision (créées avec Claude par copier-coller) et quiz en répétition espacée
import { lire, enregistrer, tout } from './db.js';
import { jour } from './seed.js';
import { plus } from './planning.js';

const INTERVALLES = [1, 3, 7, 14, 30]; // jours avant le retour d'une question réussie
const PAR_JOUR = 20;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fiches = async () => (await tout('reglages')).filter(r => r.cle.startsWith('fiche:'));

const consigne = titre => `Je révise la station ECOS « ${titre} ». Je joins des captures : sujet, grille d'évaluation notée et explications.
Prépare une fiche de révision centrée sur mes erreurs et oublis, à partir de ces captures et de tes connaissances. Signale ce qui est incertain ou à vérifier dans le cours.
Puis écris 5 à 8 questions à choix multiple (4 choix, une seule bonne réponse) sur ces erreurs.
Réponds uniquement avec ce JSON :
{"essentiel":["..."],"erreurs":["..."],"pieges":["..."],"aVerifier":["..."],"questions":[{"q":"...","choix":["...","...","...","..."],"bonne":0,"explication":"..."}]}`;

export function lireReponse(texte) {
  let o;
  try { o = JSON.parse(texte.slice(texte.indexOf('{'), texte.lastIndexOf('}') + 1)); }
  catch { throw new Error('Je ne trouve pas de JSON valide. Copie toute la réponse de Claude.'); }
  const liste = v => Array.isArray(v) ? v.map(String) : [];
  const questions = (Array.isArray(o.questions) ? o.questions : []).filter(q => q && q.q && Array.isArray(q.choix) && q.choix.length >= 2 && Number.isInteger(q.bonne) && q.choix[q.bonne] != null)
    .map(q => ({ q: String(q.q), choix: q.choix.map(String), bonne: q.bonne, explication: String(q.explication || ''), boite: 0 }));
  if (!questions.length && !liste(o.essentiel).length) throw new Error('La réponse ne contient ni fiche ni question.');
  return { essentiel: liste(o.essentiel), erreurs: liste(o.erreurs), pieges: liste(o.pieges), aVerifier: liste(o.aVerifier), questions };
}

// Questions du jour : les ratées d'abord, puis les révisions dues, puis les nouvelles (20 réponses par jour au plus)
export function choisirQuestions(liste, auj) {
  const toutes = liste.flatMap(f => f.questions.map((q, i) => ({ ...q, i, cle: f.cle, titre: f.titre })));
  const faites = toutes.filter(q => q.vu === auj).length;
  const ordre = q => !q.vu ? 2 : q.boite === 0 ? 0 : 1;
  return toutes.filter(q => q.vu !== auj && (!q.du || q.du <= auj)).sort((a, b) => ordre(a) - ordre(b)).slice(0, Math.max(0, PAR_JOUR - faites));
}

let file = [], reponse = null, total = 0;

export function ecranQuiz() { return '<div id="quiz"><p class="doux">Chargement…</p></div>'; }

async function dessiner(vue) {
  const zone = vue.querySelector('#quiz');
  if (!zone) return;
  if (reponse == null) {
    const liste = await fiches();
    file = choisirQuestions(liste, jour());
    total = liste.length;
  }
  const q = file[0];
  if (!q) {
    zone.innerHTML = total ? '<p>Quiz du jour terminé 🎉</p>' : '<p class="doux">Aucune question pour l’instant. Crée une fiche avec le bouton « Fiche » d’une station.</p>';
    return;
  }
  zone.innerHTML = `<p class="doux">${file.length} question${file.length > 1 ? 's' : ''} aujourd’hui · ${esc(q.titre)}</p><h2>${esc(q.q)}</h2>
    ${q.choix.map((c, i) => `<button type="button" class="choix-quiz${reponse == null ? '' : i === q.bonne ? ' juste' : i === reponse ? ' faux' : ''}" data-choix="${i}"${reponse == null ? '' : ' disabled'}>${esc(c)}</button>`).join('')}
    ${reponse == null ? '' : `<p><b>${reponse === q.bonne ? 'Bonne réponse' : 'Raté, elle reviendra demain'}.</b> ${esc(q.explication)}</p><button type="button" id="suite">Question suivante</button>`}`;
}

export function brancherRevision(vue) {
  const boite = document.querySelector('#revision');
  let id, titre;
  new MutationObserver(() => { if (vue.querySelector('#quiz')?.firstElementChild?.textContent === 'Chargement…') { reponse = null; dessiner(vue); } })
    .observe(vue, { childList: true });

  vue.addEventListener('click', async e => {
    const choix = e.target.closest('.choix-quiz');
    if (choix && reponse == null) {
      const q = file[0], f = await lire('reglages', q.cle);
      if (!f) return;
      reponse = +choix.dataset.choix;
      const ok = reponse === q.bonne, cible = f.questions[q.i];
      cible.vu = jour();
      cible.du = plus(cible.vu, ok ? INTERVALLES[Math.min(cible.boite, 4)] : 1);
      cible.boite = ok ? Math.min(cible.boite + 1, 5) : 0;
      await enregistrer('reglages', f);
      dessiner(vue);
    }
    if (e.target.id === 'suite') { reponse = null; dessiner(vue); }
    const b = e.target.closest('.revision');
    if (!b) return;
    id = b.dataset.id;
    titre = (await lire('stations', id))?.titre || '';
    montrer(await lire('reglages', `fiche:${id}`));
    boite.showModal();
  });

  function montrer(f) {
    const bloc = (nom, l) => l?.length ? `<h3>${nom}</h3><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    boite.querySelector('div').innerHTML = `<h2>${esc(titre)}</h2>
      ${f ? bloc('L’essentiel', f.essentiel) + bloc('Mes erreurs', f.erreurs) + bloc('Pièges', f.pieges) + bloc('À vérifier', f.aVerifier) + `<p class="doux">${f.questions.length} questions dans le quiz. Fiche générée par IA : vérifie avec ton cours.</p>` : ''}
      <details${f ? '' : ' open'}><summary>${f ? 'Refaire la fiche' : 'Créer la fiche'}</summary>
      <p>1. Copie la consigne et colle-la dans Claude avec tes captures.</p><button type="button" id="copier">Copier la consigne</button>
      <textarea id="consigne" readonly rows="3">${esc(consigne(titre))}</textarea>
      <p>2. Colle ici la réponse de Claude.</p><textarea id="reponse-ia" rows="5"></textarea>
      <p id="erreur-fiche" role="alert"></p><button type="button" id="enregistrer-fiche">Enregistrer la fiche</button></details>`;
  }

  boite.addEventListener('click', async e => {
    if (e.target.id === 'copier') {
      try { await navigator.clipboard.writeText(consigne(titre)); e.target.textContent = 'Copiée ✓'; }
      catch { boite.querySelector('#consigne').select(); }
    }
    if (e.target.id === 'enregistrer-fiche') {
      try {
        const f = { cle: `fiche:${id}`, titre, ...lireReponse(boite.querySelector('#reponse-ia').value) };
        await enregistrer('reglages', f);
        montrer(f);
        dessiner(vue);
      } catch (err) { boite.querySelector('#erreur-fiche').textContent = err.message; }
    }
  });
}
