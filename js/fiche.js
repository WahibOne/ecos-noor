// Fiche de révision en cartes : lecture des deux formats, mise en cartes et icônes (sans accès aux données)
import { normaliser, couleurMatiere } from './stats.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const cleTexte = t => normaliser(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const texte = v => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
const textes = v => Array.isArray(v) ? v.map(texte).filter(Boolean) : [];
const objets = v => Array.isArray(v) ? v.filter(o => o && typeof o === 'object') : [];

// Met au propre la réponse de Claude (nouveau format ou ancien) avant de l'enregistrer
export function nettoyer(o) {
  const patient = o.patient && typeof o.patient === 'object' ? {
    qui: texte(o.patient.qui), motif: texte(o.patient.motif),
    chiffres: objets(o.patient.chiffres).map(c => ({ valeur: texte(c.valeur), legende: texte(c.legende) })).filter(c => c.valeur)
  } : null;
  const erreurs = (Array.isArray(o.erreurs) ? o.erreurs : []).map(e => e && typeof e === 'object'
    ? { oubli: texte(e.oubli), phrase: texte(e.phrase), horsGrille: e.horsGrille === true }
    : texte(e)).filter(e => typeof e === 'string' ? e : e.oubli);
  const themes = objets(o.themes).map(t => ({ titre: texte(t.titre), icone: texte(t.icone), motsCles: textes(t.motsCles),
    detail: texte(t.detail), horsGrille: t.horsGrille === true })).filter(t => t.titre);
  const f = { essentiel: textes(o.essentiel), erreurs, pieges: textes(o.pieges), aVerifier: textes(o.aVerifier) };
  if (o.version === 2 || patient || themes.length || o.retenir) Object.assign(f, {
    version: 2, patient, mission: texte(o.mission), retenir: textes(o.retenir), themes, memo: texte(o.memo)
  });
  return f;
}
export const aDuContenu = f => !!(f.essentiel?.length || f.erreurs?.length || f.pieges?.length || f.aVerifier?.length ||
  f.retenir?.length || f.themes?.length || f.mission || f.patient?.qui || f.patient?.motif || f.patient?.chiffres?.length);

export const ICONES = {
  assiette: '<circle cx="14" cy="12" r="7"/><circle cx="14" cy="12" r="3"/><path d="M3 3v6a2 2 0 0 0 2 2v10M5 3v5"/>',
  cerveau: '<path d="M12 5a3 3 0 0 0-6 1 3 3 0 0 0-1 5 3 3 0 0 0 2 5 3 3 0 0 0 5 2zM12 5a3 3 0 0 1 6 1 3 3 0 0 1 1 5 3 3 0 0 1-2 5 3 3 0 0 1-5 2z"/>',
  coeur: '<path d="M12 20S3 14.500 3 8.500A4.500 4.500 0 0 1 12 6a4.500 4.500 0 0 1 9 2.500C21 14.500 12 20 12 20z"/>',
  poumon: '<path d="M12 3v8M12 11l-3 3M12 11l3 3M9 7C5 8 3 15 3 18s2 3 4 2 2-2 2-5zM15 7c4 1 6 8 6 11s-2 3-4 2-2-2-2-5z"/>',
  goutte: '<path d="M12 3s7 7.500 7 12a7 7 0 0 1-14 0c0-4.500 7-12 7-12z"/>',
  rein: '<path d="M9 4C5 4 4 8 4 12s2 8 5 8 4-2 4-4-2-2-2-4 2-2 2-4-1-4-4-4zM13 12h3q3 0 3 3v6"/>',
  estomac: '<path d="M9 3v5c0 2 2 2 4 1s6-1 6 5-5 7-8 7-5-2-7-1"/><path d="M13 3v5"/>',
  pilule: '<path d="M10.500 20.500a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7zM8.500 8.500l7 7"/>',
  seringue: '<path d="M18 2l4 4M20 4l-4 4M14 6l4 4-9 9H5v-4zM5 19l-3 3M11 9l2 2M8 12l2 2"/>',
  thermometre: '<path d="M14 14V5a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0zM12 9v8"/>',
  stethoscope: '<path d="M5 3v6a5 5 0 0 0 10 0V3M10 14v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="12" r="2"/>',
  course: '<circle cx="15" cy="4" r="2"/><path d="M5 21l5-5 2-4-3-2-3 3M12 8l3 4h4M12 14l4 2-1 5"/>',
  sommeil: '<path d="M20 14A8 8 0 1 1 10 4a6.500 6.500 0 0 0 10 10z"/>',
  bulle: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  famille: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.500"/><path d="M3 20c0-8 12-8 12 0M15 14c4-1 6 2 6 6"/>',
  alerte: '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>',
  analyse: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.500 15h9"/>',
  orientation: '<path d="M12 3v18M12 5h7l2 2.500-2 2.500h-7M12 12H5l-2 2.500L5 17h7"/>'
};
export const nomIcone = n => Object.hasOwn(ICONES, n) ? n : 'stethoscope';
export const ico = n => `<svg class="f-ico" viewBox="0 0 24 24" aria-hidden="true">${ICONES[nomIcone(n)]}</svg>`;

// Illustration (icons/matieres/) d'après le nom de la matière ; « neuro » passe avant « uro »
const ILLUSTRATIONS = [[/cardio|vascul/, 'cardiologie'], [/pneumo|allergo/, 'pneumologie'], [/neuro/, 'neurologie'], [/pediat/, 'pediatrie'],
  [/gyneco|obstet/, 'gynecologie'], [/psych|addicto/, 'psychiatrie'], [/gastro|hepato|digesti|hge/, 'hge'], [/nephro/, 'nephrologie'], [/urolog/, 'urologie'],
  [/hemato|onco|cancer|interne|immuno/, 'onco-hemato-mi'], [/endocrin|diabet|nutrition/, 'endoc-nutri'], [/infect/, 'infectiologie'], [/dermato/, 'dermatologie'],
  [/rhumato|orthop|traumato|reeducation|mpr/, 'rhumato-ortho-mpr'], [/ophtalm/, 'ophtalmologie'], [/\borl\b|maxillo|stomato/, 'orl-cmf'], [/geriatr/, 'geriatrie'],
  [/urgence|reanim|anesth/, 'urgence-vitale-are'], [/imagerie|radio/, 'imagerie'], [/genet|anapath/, 'anapath-genetique'], [/sante publique|travail|legale/, 'sp-ml-mt']];
export const illustration = matiere => ILLUSTRATIONS.find(([re]) => re.test(normaliser(matiere || '')))?.[1] || 'divers';

// Anciennes fiches : « Alimentation : … » devient une tuile « Alimentation »
const PREFIXES = [[/contexte|famil|social|entourage/, 'famille'], [/aliment|nutrition|diet|repas/, 'assiette'], [/activit|sport|physique/, 'course'],
  [/sommeil/, 'sommeil'], [/traitement|medicament|ordonnance/, 'pilule'], [/examen|bilan|biolog|analyse/, 'analyse'], [/orientation|suivi|adressage/, 'orientation'],
  [/urgence|gravite|alerte|risque/, 'alerte'], [/communication|annonce|information|education|relation/, 'bulle'], [/cardio|coeur/, 'coeur'],
  [/respir|poumon|tabac/, 'poumon'], [/psych|moral|neuro/, 'cerveau']];
export const iconePrefixe = titre => PREFIXES.find(([re]) => re.test(normaliser(titre)))?.[1] || 'stethoscope';

export function ancienEssentiel(lignes = []) {
  const themes = [], retenir = [];
  for (const ligne of lignes) {
    const m = ligne.match(/^\s*([^:]{2,30}?)\s*:\s*(\S[\s\S]*)$/);
    if (!m) { retenir.push(ligne); continue; }
    const [, titre, reste] = m;
    // Découpe en mots-clés aux virgules et points-virgules, hors parenthèses
    const motsCles = reste.split(/(?:;|,(?!\d))(?![^()]*\))/).map(x => x.trim().replace(/\.$/, '')).filter(Boolean);
    const deja = themes.find(t => cleTexte(t.titre) === cleTexte(titre));
    if (deja) { deja.motsCles.push(...motsCles); deja.detail += ` ${reste}`; }
    else themes.push({ titre, icone: iconePrefixe(titre), motsCles, detail: reste, horsGrille: false });
  }
  return { themes, retenir };
}

// Les « À revoir » d'abord, puis les pas encore vues, puis les « Je l'ai »
export function ordonnerErreurs(erreurs = [], suivi = {}) {
  const rang = e => ({ revoir: 0, su: 2 })[suivi[e.cle]] ?? 1;
  return erreurs.map(e => typeof e === 'string' ? { oubli: e, phrase: '', horsGrille: false } : e)
    .map(e => ({ ...e, cle: cleTexte(e.oubli) }))
    .map(e => ({ ...e, etat: suivi[e.cle] || '' }))
    .sort((a, b) => rang(a) - rang(b));
}

export const paquets = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));

// Hauteur approximative d'une tuile à 375 px : sert à ne jamais dépasser l'écran
export function hauteurTuile(t) {
  let lignes = 0, large = Infinity;
  for (const m of [...t.motsCles, ...(t.horsGrille ? ['hors grille'] : [])]) {
    const l = Math.min(310, m.length * 7 + 25);
    if (large + l > 310) { lignes++; large = 0; }
    large += l;
  }
  return 52 + lignes * 28;
}
export function paginerThemes(themes, hauteur = 480) {
  const pages = [];
  let page = [], reste = 0;
  for (const t of themes) {
    const h = hauteurTuile(t) + 8;
    if (page.length && (page.length === 3 || h > reste)) page = [];
    if (!page.length) { pages.push(page); reste = hauteur; }
    page.push(t);
    reste -= h;
  }
  return pages;
}

const COULEURS_TUILES = ['#7C3AED', '#D97706', '#0891B2', '#4F46E5', '#DB2777', '#0E9F6E'];
const HG = '<span class="f-hg">hors grille</span>';
const coupe = (t, lignes) => `<span class="f-coupe" style="--l:${lignes}">${esc(t)}</span>`;

// Liste des cartes, dans l'ordre ; une rubrique vide ne donne pas de carte
export function cartes(f, { titre, matiere }) {
  const l = [], ancien = ancienEssentiel(f.essentiel);
  const themes = f.themes?.length ? f.themes : ancien.themes;
  const retenir = f.retenir?.length ? f.retenir : ancien.retenir;
  const p = f.patient;
  const carte = (nom, html, ton = '') => l.push({ nom, html, ton });

  if (p?.qui || p?.motif || p?.chiffres?.length || f.mission) carte('Patient', `<div class="f-patient">
    <img class="f-illu" src="./icons/matieres/${illustration(matiere)}.svg" alt="" width="96" height="96">
    <h2 class="f-station">${coupe(titre, 2)}</h2>
    ${p?.qui || p?.motif ? `<p class="doux">${coupe([p.qui, p.motif].filter(Boolean).join(' · '), 3)}</p>` : ''}</div>
    ${p?.chiffres?.length ? `<div class="f-chiffres">${p.chiffres.slice(0, 4).map(c => `<div><b class="${c.valeur.length > 7 ? 'long' : ''}">${coupe(c.valeur, 2)}</b><small>${coupe(c.legende, 2)}</small></div>`).join('')}</div>` : ''}
    ${f.mission ? `<p class="f-mission">${coupe(f.mission, 3)}</p>` : ''}`);

  paquets(retenir, 3).forEach((page, i) => carte('À retenir', `<h3>À retenir</h3><ol class="f-retenir">${page.map((t, k) => `<li><b>${3 * i + k + 1}</b>${coupe(t, 3)}</li>`).join('')}</ol>`));

  const pages = paginerThemes(themes);
  let n = 0;
  pages.forEach((page, i) => carte('Mon plan', `<h3>Mon plan${pages.length > 1 ? ` · ${i + 1}/${pages.length}` : ''}</h3><div class="f-tuiles">${page.map(t => {
    const k = n++;
    return `<button type="button" class="f-tuile" style="--c:${COULEURS_TUILES[k % COULEURS_TUILES.length]}" data-theme-fiche="${k}"><span class="f-titre">${ico(t.icone)}<span>${esc(t.titre)}</span></span>
      <span class="f-mots">${t.motsCles.slice(0, 6).map(m => `<span>${esc(m)}</span>`).join('')}${t.horsGrille ? HG : ''}</span></button>`;
  }).join('')}</div>`));

  const erreurs = ordonnerErreurs(f.erreurs, f.suivi);
  erreurs.forEach((e, i) => {
    const choix = `<div class="f-choix" data-cle="${esc(e.cle)}">${[['revoir', 'À revoir'], ['su', 'Je l’ai']].map(([v, nom]) => `<button type="button" class="${v}" data-suivi="${v}" aria-pressed="${e.etat === v}">${nom}</button>`).join('')}</div>`;
    const oubli = `${ico('alerte')}<strong class="${e.oubli.length > 60 ? 'long' : ''}">${coupe(e.oubli, 6)}</strong>${e.horsGrille ? HG : ''}`;
    carte('Mes erreurs', `<h3>Mes erreurs · ${i + 1}/${erreurs.length}</h3>${e.phrase ? `<div class="f-flip"><div class="f-dedans">
      <div class="f-face f-devant">${oubli}<button type="button" class="f-tourner">Voir la phrase à dire</button></div>
      <div class="f-face f-derriere" inert><p class="f-bulle">${coupe(e.phrase, 7)}</p>${choix}<button type="button" class="f-retour">Revoir l’oubli</button></div></div></div>`
      : `<div class="f-flip"><div class="f-face">${oubli}${choix}</div></div>`}`);
  });

  for (const [nom, ton, liste] of [['Pièges', 'rouge', f.pieges], ['À vérifier', 'orange', f.aVerifier]])
    paquets(liste || [], 3).forEach(page => carte(nom, `<h3>${ton === 'rouge' ? ico('alerte') : ''}${nom}</h3><div class="f-liste">${page.map(t => `<div class="f-item">${coupe(t, 3)}</div>`).join('')}</div>`, ton));

  if (f.memo || f.questions?.length) carte('Pour finir', `<div class="f-fin"><h3>Pour finir</h3>
    ${f.memo ? `<p class="f-memo">${coupe(f.memo, 6)}</p>` : ''}
    ${f.questions?.length ? `<button type="button" class="f-action" data-tester>Me tester</button><p class="doux">${f.questions.length} question${f.questions.length > 1 ? 's' : ''}, sans effet sur la répétition espacée</p>` : ''}
    <p class="doux">Fiche générée par IA : vérifie avec ton cours.</p></div>`);
  return { cartes: l, themes };
}

export function couleurFiche(matiere) { return couleurMatiere(matiere || 'divers'); }

// « Refaire la fiche » : les anciennes questions (et leur progression) restent, seules les nouvelles s'ajoutent
export function fusionnerQuestions(anciennes = [], nouvelles = []) {
  const vues = new Set(anciennes.map(q => cleTexte(q.q)));
  return [...anciennes, ...nouvelles.filter(q => !vues.has(cleTexte(q.q)) && vues.add(cleTexte(q.q)))];
}
