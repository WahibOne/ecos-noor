import { VILLES, SPECIALITES } from './rangs.js';
import { normaliser } from './stats.js';

const fr = n => n.toLocaleString('fr-FR');
const places = n => `${n} ville${n > 1 ? 's' : ''}`;

// Une ville est débloquée si son dernier rang admis est au moins égal au rang virtuel.
const CLE = 'debloque-villes';
let choix = [];
try { choix = JSON.parse(localStorage.getItem(CLE) || '[]').filter(v => VILLES.includes(v)); } catch {}
let onglet = null; // null : premier onglet non vide
let recherche = '';
let rangs = [0, 0]; // [rang virtuel, rang de départ] de l’écran affiché

// Puces, onglets et recherche ne redessinent que la liste : le défilement et la saisie sont conservés
export function brancherDebloque(vue) {
  const majListe = () => { vue.querySelector('#spes').innerHTML = listeSpes(...rangs); };
  vue.addEventListener('input', e => { if (e.target.id === 'cherche-spe') { recherche = e.target.value; majListe(); } });
  vue.addEventListener('click', e => {
    const o = e.target.closest('[data-onglet]'), v = e.target.closest('[data-ville]');
    if (o) {
      onglet = o.dataset.onglet;
      majListe();
      vue.querySelector(`[data-onglet="${onglet}"]`).focus();
    }
    if (v) {
      const ville = v.dataset.ville;
      choix = !ville ? [] : choix.includes(ville) ? choix.filter(x => x !== ville) : [...choix, ville];
      try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch {}
      vue.querySelectorAll('[data-ville]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ville ? choix.includes(b.dataset.ville) : !choix.length)));
      majListe();
    }
  });
}

export function analyser(rang, depart, filtre = []) {
  return SPECIALITES.map(([code, nom, icone, limites]) => {
    const villes = limites.map((limite, i) => ({ ville: VILLES[i], limite, neuve: limite >= rang && limite < depart }))
      .filter(v => v.limite > 0 && (!filtre.length || filtre.includes(v.ville))).sort((a, b) => b.limite - a.limite);
    const ouvertes = villes.filter(v => v.limite >= rang);
    const max = villes[0]?.limite || 0;
    return { code, nom, icone, villes, ouvertes, max, neuves: ouvertes.filter(v => v.neuve).length, nouvelle: max >= rang && max < depart };
  });
}

const tete = (s, detail) => `<img src="./icons/matieres/${s.icone}.svg" alt="" width="40" height="40" loading="lazy"><span><b>${s.nom}</b><small>${detail}</small></span>`;
const carteVille = (v, rang) => v.limite >= rang
  ? `<details class="ville${v.neuve ? ' neuve' : ''}"><summary>${v.ville}</summary><small>${v.limite >= 99999 ? 'Places restantes' : `Jusqu’au rang ${fr(v.limite)}`}${v.neuve ? ', nouvelle' : ''}</small></details>`
  : `<div class="ville verrou">${v.ville}<small>encore ${fr(rang - v.limite)} places</small></div>`;
const bloc = (s, rang, detail, verrou) => `<details class="spe${verrou ? ' verrou' : ''}" data-code="${s.code}"><summary>${tete(s, detail)}</summary><div class="villes">${s.villes.map(v => carteVille(v, rang)).join('')}</div></details>`;

function listeSpes(rang, depart) {
  const q = normaliser(recherche).trim();
  const tout = analyser(rang, depart, choix).filter(s => normaliser(s.nom).includes(q));
  const groupes = [
    ['nouvelles', 'Nouvelles', tout.filter(s => s.nouvelle).sort((a, b) => b.max - a.max),
      s => bloc(s, rang, places(s.ouvertes.length))],
    ['avenir', 'À débloquer', tout.filter(s => s.max > 0 && s.max < rang).sort((a, b) => b.max - a.max),
      s => bloc(s, rang, `encore ${fr(rang - s.max)} places`, true)],
    ['deja', 'Déjà accessibles', tout.filter(s => s.max >= depart).sort((a, b) => b.neuves - a.neuves || a.nom.localeCompare(b.nom, 'fr')),
      s => bloc(s, rang, places(s.ouvertes.length) + (s.neuves ? ` · +${s.neuves}` : ''))]
  ];
  const actif = groupes.find(g => g[0] === onglet) || groupes.find(g => g[2].length) || groupes[0];
  return `<div class="onglets-spes">${groupes.map(g => `<button type="button" data-onglet="${g[0]}" aria-pressed="${g === actif}">${g[1]} <b>${g[2].length}</b></button>`).join('')}</div>
    <div class="liste-spes">${actif[2].map(actif[3]).join('') || '<p class="doux">Rien ici.</p>'}</div>`;
}

export function ecranDebloque(rang, depart) {
  rangs = [rang, depart];
  const puce = (ville, nom, actif) => `<button type="button" data-ville="${ville}" aria-pressed="${actif}">${nom}</button>`;
  return `<input type="search" id="cherche-spe" placeholder="Chercher une spécialité" aria-label="Chercher une spécialité" value="${recherche.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">
    <div class="puces-villes" role="group" aria-label="Filtrer par ville">${puce('', 'Toutes', !choix.length)}${[...VILLES].sort((a, b) => a.localeCompare(b, 'fr')).map(v => puce(v, v, choix.includes(v))).join('')}</div>
    <div id="spes">${listeSpes(rang, depart)}</div>
    <p class="doux">Rangs 2026 (JO du 27/10/2026)</p>`;
}
