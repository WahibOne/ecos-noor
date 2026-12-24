// Fiche de révision d'une page : mes erreurs et pourquoi elles sont notées (sans accès aux données)
import { normaliser } from './stats.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const cleTexte = t => normaliser(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const texte = v => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
const textes = v => Array.isArray(v) ? v.map(texte).filter(Boolean) : [];
// Une erreur d'une ancienne fiche est un simple texte
const erreur = e => e && typeof e === 'object'
  ? { oubli: texte(e.oubli), phrase: texte(e.phrase), pourquoi: texte(e.pourquoi), horsGrille: e.horsGrille === true }
  : { oubli: texte(e), phrase: '', pourquoi: '', horsGrille: false };
const erreursDe = f => (Array.isArray(f.erreurs) ? f.erreurs : []).map(erreur).filter(e => e.oubli);

// Met au propre la réponse de Claude avant de l'enregistrer
export const nettoyer = o => ({ erreurs: erreursDe(o), aVerifier: textes(o.aVerifier), essentiel: textes(o.essentiel), pieges: textes(o.pieges) });
export const aDuContenu = f => !!(f.erreurs?.length || f.aVerifier?.length || f.essentiel?.length || f.pieges?.length);

export function pageFiche(f) {
  const erreurs = erreursDe(f);
  const liste = (titre, l) => l?.length ? `<h3>${titre}</h3><ul>${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
  const corps = erreurs.length ? `<ol>${erreurs.map(e => `<li><h3>${esc(e.oubli)}${e.horsGrille ? ' <span class="f-hg">hors grille</span>' : ''}</h3>
      ${e.phrase ? `<p class="f-dire">« ${esc(e.phrase.replace(/^«\s*|\s*»$/g, ''))} »</p>` : ''}
      ${e.pourquoi ? `<p><strong>Pourquoi c’est noté :</strong> ${esc(e.pourquoi)}</p>` : ''}</li>`).join('')}</ol>`
    : liste('L’essentiel', f.essentiel) || '<p class="doux">Aucune erreur dans cette fiche.</p>';
  const ancienne = erreurs.length && !erreurs.some(e => e.pourquoi);
  return `${ancienne ? '<p class="doux">Ancienne fiche : refais-la (✎) pour avoir le « pourquoi ».</p>' : ''}${corps}${liste('À vérifier', f.aVerifier)}`;
}

// « Refaire la fiche » : les anciennes questions (et leur progression) restent, seules les nouvelles s'ajoutent
export function fusionnerQuestions(anciennes = [], nouvelles = []) {
  const vues = new Set(anciennes.map(q => cleTexte(q.q)));
  return [...anciennes, ...nouvelles.filter(q => !vues.has(cleTexte(q.q)) && vues.add(cleTexte(q.q)))];
}
