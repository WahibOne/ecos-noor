// Graphique d'évolution des notes : SVG dessiné à la taille réelle de l'écran, filtres et détail au survol / toucher
import { plus } from './planning.js';
import { jour } from './seed.js';
import { chrono } from './essais.js';

const PERIODES = [['7', '7 j'], ['30', '30 j'], ['90', '3 mois'], ['', 'Tout']];
const VUES = [['essai', 'Chaque essai'], ['jour', 'Moyenne par jour'], ['semaine', 'Moyenne par semaine']];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const filtres = { periode: '', matiere: '', type: '', vue: 'essai' }; // conservés tant que l'application reste ouverte

const fr = n => String(Math.round(n * 100) / 100).replace('.', ',');
const dateFr = d => d.split('-').reverse().join('/');
const couleur = n => n <= 10 ? 'var(--faible)' : n <= 15 ? 'var(--moyen)' : n <= 18 ? 'var(--bien)' : 'var(--top)';
const lundi = d => plus(d, -((new Date(d).getUTCDay() + 6) % 7));

// Calcul pur : les points à afficher, dans l'ordre chronologique
export function pointsGraphique(tentatives, parId, { periode, matiere, type, vue }, aujourdhui) {
  const debut = periode ? plus(aujourdhui, 1 - Number(periode)) : '';
  const essais = tentatives.filter(t => {
    const s = parId.get(t.stationId);
    return s && t.note != null && t.date >= debut && (!matiere || s.matieres.includes(matiere)) && (!type || s.type === type);
  }).sort(chrono);
  if (vue === 'essai') return essais.map(t => ({ date: t.date, note: Number(t.note), essais: [t] }));
  const groupes = new Map();
  for (const t of essais) {
    const cle = vue === 'semaine' ? lundi(t.date) : t.date;
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(t);
  }
  return [...groupes].map(([date, l]) => ({ date, note: l.reduce((n, t) => n + Number(t.note), 0) / l.length, essais: l }));
}

export function blocGraphique(stations, tentatives, echapper) {
  if (!tentatives.length) return '<p class="doux">Ajoute une première note pour voir ton évolution.</p>';
  const matieres = [...new Set(stations.flatMap(s => s.matieres))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (!matieres.includes(filtres.matiere)) filtres.matiere = '';
  const choix = (cle, nom, paires) => `<label>${nom}<select data-graphe="${cle}">${paires.map(([v, t]) =>
    `<option value="${echapper(v)}"${filtres[cle] === v ? ' selected' : ''}>${echapper(t)}</option>`).join('')}</select></label>`;
  return `<div id="graphe" class="graphe-notes">
    <div class="graphe-filtres">
      ${choix('periode', 'Période', PERIODES)}
      ${choix('matiere', 'Matière', [['', 'Toutes'], ...matieres.map(m => [m, m])])}
      ${choix('type', 'Type', [['', 'Tous'], ['PS', 'PS'], ['SS', 'SS'], ['PSS', 'PSS']])}
      ${choix('vue', 'Vue', VUES)}
    </div>
    <div class="graphe-zone"><div class="graphe-svg"></div><div class="graphe-bulle" hidden></div></div>
    <p class="doux graphe-resume" aria-live="polite"></p>
  </div>`;
}

let observateur, fermer; // du graphique précédent

// À appeler après chaque affichage de l'écran : sans graphique dans la page, ne fait que nettoyer
export function monterGraphique(racine, { stations, tentatives }, echapper) {
  observateur?.disconnect();
  fermer?.abort();
  const boite = racine.querySelector('#graphe');
  if (!boite) return;
  const zone = boite.querySelector('.graphe-zone'), dessin = zone.querySelector('.graphe-svg'), bulle = zone.querySelector('.graphe-bulle');
  const parId = new Map(stations.map(s => [s.id, s]));
  let points = [], positions = [], actif = -1, epingle = false, largeur = 0;

  const cacher = () => {
    actif = -1; epingle = false; bulle.hidden = true;
    dessin.querySelector('.repere')?.setAttribute('visibility', 'hidden');
  };

  const lienStation = t => {
    const s = parId.get(t.stationId);
    return `<button type="button" class="fiche lien-fiche" data-id="${echapper(s.id)}">${echapper(s.titre)}</button>`;
  };

  function montrer(i) {
    actif = i;
    const p = points[i], [x, y] = positions[i], t = p.essais[0];
    if (filtres.vue === 'essai') {
      bulle.innerHTML = `${lienStation(t)}<span>${dateFr(t.date)}${t.heure ? ` à ${t.heure}` : ''} · <b>${fr(p.note)}/20</b></span>` +
        (UUID.test(t.stationId) ? `<a href="https://app.docecos.fr/stations/${t.stationId}" target="_blank" rel="noopener">Ouvrir la station ↗</a>` : '');
    } else {
      bulle.innerHTML = `<span>${filtres.vue === 'semaine' ? 'Semaine du' : 'Le'} ${dateFr(p.date)} · <b>${fr(p.note)}/20</b> en moyenne (${p.essais.length} essai${p.essais.length > 1 ? 's' : ''})</span>
        <ul>${p.essais.map(e => `<li>${lienStation(e)}<span>${dateFr(e.date).slice(0, 5)} · ${fr(e.note)}</span></li>`).join('')}</ul>`;
    }
    bulle.hidden = false;
    // Du côté du point où il y a de la place, sans sortir du graphique
    const w = bulle.offsetWidth, h = bulle.offsetHeight;
    bulle.style.left = `${Math.max(0, Math.min(zone.clientWidth - w, x - w / 2))}px`;
    bulle.style.top = `${y > h + 14 ? y - h - 10 : y + 10}px`;
    const repere = dessin.querySelector('.repere');
    repere.setAttribute('cx', x);
    repere.setAttribute('cy', y);
    repere.setAttribute('visibility', 'visible');
  }

  function dessiner() {
    cacher();
    points = pointsGraphique(tentatives, parId, filtres, jour());
    const resume = boite.querySelector('.graphe-resume');
    largeur = dessin.clientWidth;
    const W = Math.max(240, largeur), H = matchMedia('(min-width:960px)').matches ? 360 : 240;
    if (!points.length) {
      dessin.innerHTML = `<p class="doux graphe-vide" style="height:${H}px">Aucune note pour ces filtres.</p>`;
      resume.textContent = '';
      positions = [];
      return;
    }
    const gauche = 30, droite = 12, haut = 12, bas = 28;
    const cw = W - gauche - droite, ch = H - haut - bas, n = points.length;
    const x = i => n === 1 ? gauche + cw / 2 : gauche + 6 + i / (n - 1) * (cw - 12);
    const y = v => haut + ch - Math.max(0, Math.min(20, v)) / 20 * ch;
    positions = points.map((p, i) => [+x(i).toFixed(1), +y(p.note).toFixed(1)]);
    const grille = [0, 5, 10, 15, 20].map(v =>
      `<line x1="${gauche}" y1="${y(v)}" x2="${W - droite}" y2="${y(v)}" class="grid-line"/><text x="${gauche - 6}" y="${y(v) + 4}" text-anchor="end" class="axis-lbl">${v}</text>`).join('');
    const annees = points[0].date.slice(0, 4) !== points.at(-1).date.slice(0, 4);
    const court = d => annees ? `${dateFr(d).slice(0, 6)}${d.slice(2, 4)}` : dateFr(d).slice(0, 5);
    const nb = Math.min(n, Math.max(2, Math.floor(cw / (annees ? 90 : 70))));
    const indices = [...new Set(Array.from({ length: nb }, (_, k) => nb === 1 ? 0 : Math.round(k * (n - 1) / (nb - 1))))];
    let precedent = '';
    const dates = indices.map(i => {
      const texte = court(points[i].date);
      if (texte === precedent) return '';
      precedent = texte;
      const ancre = n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle';
      return `<text x="${x(i)}" y="${H - 8}" text-anchor="${ancre}" class="axis-lbl">${texte}</text>`;
    }).join('');
    const r = n > cw / 8 ? 3 : 5;
    dessin.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Évolution des notes. Flèches gauche et droite pour parcourir les points.">
      ${grille}${n > 1 ? `<polyline points="${positions.join(' ')}" class="courbe"/>` : ''}
      ${points.map((p, i) => `<circle cx="${positions[i][0]}" cy="${positions[i][1]}" r="${r}" fill="${couleur(p.note)}"/>`).join('')}
      <circle class="repere" r="${r + 4}" visibility="hidden"/>${dates}</svg>`;
    const total = points.reduce((s, p) => s + p.essais.length, 0);
    const moyenne = points.reduce((s, p) => s + p.note * p.essais.length, 0) / total;
    resume.textContent = `${total} essai${total > 1 ? 's' : ''} · moyenne ${fr(Math.round(moyenne * 10) / 10)}/20`;
  }

  // Point le plus proche du pointeur (d'abord en largeur, puis en hauteur)
  const proche = e => {
    const r = dessin.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let meilleur = -1, score = Infinity;
    positions.forEach(([x, y], i) => {
      const d = Math.abs(x - px) * 4 + Math.abs(y - py);
      if (d < score) { score = d; meilleur = i; }
    });
    return meilleur;
  };
  // Survol : aperçu. Clic ou toucher : la bulle reste en place pour pouvoir atteindre la station
  dessin.addEventListener('pointermove', e => {
    if (epingle && e.pointerType === 'mouse') return;
    const i = proche(e);
    if (i >= 0 && i !== actif) montrer(i);
  });
  dessin.addEventListener('pointerdown', e => {
    const i = proche(e);
    if (i < 0) return;
    epingle = true;
    montrer(i);
  });
  dessin.addEventListener('keydown', e => {
    const pas = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!pas || !points.length) return;
    e.preventDefault();
    epingle = true;
    montrer(actif < 0 ? points.length - 1 : Math.max(0, Math.min(points.length - 1, actif + pas)));
  });
  boite.addEventListener('change', e => {
    const { graphe } = e.target.dataset;
    if (!graphe) return;
    filtres[graphe] = e.target.value;
    dessiner();
  });
  fermer = new AbortController();
  const { signal } = fermer;
  document.addEventListener('pointerdown', e => { if (!zone.contains(e.target) && !e.target.closest('dialog')) cacher(); }, { signal });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cacher(); }, { signal });

  dessiner();
  // Redessine si la largeur ou le format (téléphone / PC) change
  observateur = new ResizeObserver(() => { if (dessin.clientWidth !== largeur) dessiner(); });
  observateur.observe(dessin);
}
