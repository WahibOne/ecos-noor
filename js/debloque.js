import { VILLES, SPECIALITES } from './rangs.js';

const fr = n => n.toLocaleString('fr-FR');
const places = n => `${n} ville${n > 1 ? 's' : ''}`;

// Une ville est débloquée si son dernier rang admis est au moins égal au rang virtuel.
export function analyser(rang, depart) {
  return SPECIALITES.map(([code, nom, icone, limites]) => {
    const villes = limites.map((limite, i) => ({ ville: VILLES[i], limite, neuve: limite >= rang && limite < depart }))
      .filter(v => v.limite > 0).sort((a, b) => b.limite - a.limite);
    const ouvertes = villes.filter(v => v.limite >= rang);
    const max = villes[0]?.limite || 0;
    return { code, nom, icone, ouvertes, max, neuves: ouvertes.filter(v => v.neuve).length, nouvelle: max >= rang && max < depart };
  });
}

const limite = n => n >= 99999 ? 'places restantes' : `jusqu’au rang ${fr(n)}`;
const tete = (s, detail) => `<img src="./icons/matieres/${s.icone}.svg" alt="" width="40" height="40" loading="lazy"><span><b>${s.nom}</b><small>${detail}</small></span>`;
const bloc = (s, detail) => `<details class="spe"><summary>${tete(s, detail)}</summary><ul>${s.ouvertes.map(v =>
  `<li><span>${v.ville}${v.neuve ? ' <em>nouveau</em>' : ''}</span><small>${limite(v.limite)}</small></li>`).join('')}</ul></details>`;

export function ecranDebloque(rang, depart) {
  const tout = analyser(rang, depart);
  const nouvelles = tout.filter(s => s.nouvelle).sort((a, b) => b.max - a.max);
  const deja = tout.filter(s => s.max >= depart).sort((a, b) => b.neuves - a.neuves || a.nom.localeCompare(b.nom, 'fr'));
  const aVenir = tout.filter(s => s.max > 0 && s.max < rang).sort((a, b) => b.max - a.max);
  return `<p class="doux">Avec ton rang virtuel de <b>${fr(rang)}</b> (départ ${fr(depart)}). Touche une spécialité pour voir les villes.</p>
    <h2>Nouvelles spécialités débloquées (${nouvelles.length})</h2>
    ${nouvelles.map(s => bloc(s, places(s.ouvertes.length))).join('') || '<p class="doux">Pas encore de nouvelle spécialité. Note des stations pour gagner des places.</p>'}
    ${aVenir.length ? `<h2>Prochaines à débloquer</h2>${aVenir.slice(0, 3).map(s => `<div class="spe verrou">${tete(s, `encore ${fr(rang - s.max)} places à gagner`)}</div>`).join('')}` : ''}
    <h2>Déjà accessibles au départ (${deja.length})</h2>
    ${deja.map(s => bloc(s, places(s.ouvertes.length) + (s.neuves ? `, dont ${s.neuves} nouvelle${s.neuves > 1 ? 's' : ''}` : ''))).join('')}
    <p class="doux">Repère de motivation d’après le fichier des rangs limites (après le rang 8 706), pas une prévision.</p>`;
}
