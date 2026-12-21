// Avancement, série, places virtuelles, graphique d'évolution et célébrations
import { tout, lire, enregistrer } from './db.js';
import { places, serie, atteint, badges, couleurMatiere, moyennesParMatiere } from './stats.js';
import { plus } from './planning.js';
import { jour } from './seed.js';

function graphiqueNotes(tentatives) {
  const triees = [...tentatives].sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0));
  if (!triees.length) return '<p class="doux">Ajoute une première note pour voir ton évolution.</p>';
  const W = 560, H = 200, padL = 32, padR = 16, padT = 16, padB = 28;
  const cw = W - padL - padR, ch = H - padT - padB;
  const x = i => triees.length === 1 ? padL + cw / 2 : padL + (i / (triees.length - 1)) * cw;
  const y = n => padT + ch - (Math.max(0, Math.min(20, n)) / 20) * ch;
  const pts = triees.map((t, i) => `${x(i).toFixed(1)},${y(t.note).toFixed(1)}`).join(' ');
  const grille = [0, 5, 10, 15, 20].map(v =>
    `<line x1="${padL}" y1="${y(v).toFixed(1)}" x2="${W - padR}" y2="${y(v).toFixed(1)}" class="grid-line"/>` +
    `<text x="${padL - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="axis-lbl">${v}</text>`
  ).join('');
  const points = triees.map((t, i) => {
    const c = t.note <= 10 ? 'var(--faible)' : t.note <= 15 ? 'var(--moyen)' : t.note <= 18 ? 'var(--bien)' : 'var(--top)';
    return `<circle cx="${x(i).toFixed(1)}" cy="${y(t.note).toFixed(1)}" r="4" fill="${c}"><title>${t.date} : ${String(t.note).replace('.', ',')}/20</title></circle>`;
  }).join('');
  const debut = triees[0].date.slice(5).split('-').reverse().join('/');
  const fin = triees.at(-1).date.slice(5).split('-').reverse().join('/');
  return `<div class="graphe-notes"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution des notes">
    ${grille}
    ${triees.length > 1 ? `<polyline points="${pts}" fill="none" stroke="var(--p)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${points}
    <text x="${padL}" y="${H - 6}" class="axis-lbl">${debut}</text>
    <text x="${W - padR}" y="${H - 6}" text-anchor="end" class="axis-lbl">${fin}</text>
  </svg></div>`;
}

export function ecranProgression({ stations, tentatives, affectations, reglages }, { echapper }) {
  const barre = (nom, l, couleur) => {
    const n = l.filter(s => s.note != null).length;
    const style = couleur ? ` style="--mc:${couleur}"` : '';
    return `<label${style}>${echapper(nom)} : ${n} sur ${l.length}<progress value="${n}" max="${l.length || 1}"></progress></label>`;
  };
  const matieres = [...new Set(stations.flatMap(s => s.matieres))].sort((a, b) => a.localeCompare(b, 'fr'));
  const moyennes = moyennesParMatiere(stations);
  const blocMoyennes = moyennes.length
    ? `<div class="moyennes-matieres">${moyennes.map(m => `<div class="moyenne-ligne" style="--mc:${m.couleur}"><span>${echapper(m.nom)}</span><div class="moyenne-barre"><i style="width:${Math.round((m.moyenne / 20) * 100)}%"></i></div><b>${m.moyenne.toFixed(1).replace('.', ',')}/20</b></div>`).join('')}</div>`
    : '<p class="doux">Pas encore de moyenne par matière.</p>';
  const rangActuel = places(tentatives, reglages.rangDepart);
  const gain = Math.max(0, reglages.rangDepart - rangActuel);
  return `<dl><dt>Série de jours</dt><dd>${serie(jour(), affectations, tentatives, reglages)}</dd>
    <dt>Places virtuelles</dt><dd>${rangActuel.toLocaleString('fr-FR')} <small class="gain-places">(+${gain.toLocaleString('fr-FR')})</small></dd></dl>
    <h2>Évolution des notes</h2>${graphiqueNotes(tentatives)}
    <h2>Moyenne par matière</h2>${blocMoyennes}
    <h2>Badges</h2><div class="badges">${badges(tentatives, serie(jour(), affectations, tentatives, reglages)).map(b => `<span class="badge${b.ok ? ' ok' : ''}"><span aria-hidden="true">${b.ico}</span>${b.nom}<small class="doux">${b.ok ? 'Débloqué' : 'À débloquer'}</small></span>`).join('')}</div>
    <p class="doux"><strong>C'est un jeu, pas une prévision de classement.</strong></p>
    <h2>Avancement global</h2>${barre('Stations faites', stations)}
    <h2>Par type</h2>${['PS', 'SS', 'PSS'].map(t => barre(t, stations.filter(s => s.type === t))).join('')}
    <h2>Par matière</h2>${matieres.map(m => barre(m, stations.filter(s => s.matieres.includes(m)), couleurMatiere(m))).join('')}`;
}

function confettis() {
  const zone = document.createElement('div');
  zone.className = 'confetti';
  zone.setAttribute('aria-hidden', 'true');
  const couleurs = ['#7C3AED', '#DB2777', '#FB7A45', '#FFD166', '#14C8A8', '#2F7FD1'];
  zone.innerHTML = Array.from({ length: 48 }, () => `<i style="--x:${Math.random() * 100}%;--dx:${Math.random() * 160 - 80}px;--r:${Math.random() * 360}deg;--d:${1.6 + Math.random() * 1.4}s;--k:${couleurs[Math.floor(Math.random() * 6)]}"></i>`).join('');
  document.body.append(zone);
  setTimeout(() => zone.remove(), 3200);
}

// Appelée après une note saisie : chaque objectif n'est fêté qu'une fois
export async function feter(stationId) {
  const [stations, tentatives, affectations, memoire, reglages] = await Promise.all(
    [tout('stations'), tout('tentatives'), tout('affectations'), lire('reglages', 'fetes'), lire('reglages', 'principal')]);
  const deja = new Set(memoire?.cles);
  const auj = jour();
  const lundi = plus(auj, -((new Date(auj).getUTCDay() + 6) % 7));
  const dimanche = plus(lundi, 6);
  const gagnes = [];
  const extras = (a, b) => Object.entries(reglages.extras || {}).reduce((n, [d, k]) => n + (d >= a && d <= b ? k : 0), 0);
  if (atteint(affectations.filter(a => a.date === auj), tentatives, undefined, extras(auj, auj)))
    gagnes.push([`jour:${auj}`, 'Objectif du jour atteint']);
  if (atteint(affectations.filter(a => a.date >= lundi && a.date <= dimanche), tentatives, dimanche, extras(lundi, dimanche)))
    gagnes.push([`semaine:${lundi}`, 'Objectif de la semaine atteint']);
  const faites = new Set(tentatives.map(t => t.stationId));
  for (const m of stations.find(s => s.id === stationId)?.matieres || [])
    if (stations.every(s => !s.matieres.includes(m) || faites.has(s.id))) gagnes.push([`matiere:${m}`, `${m} terminée`]);
  const nouveaux = gagnes.filter(([c]) => !deja.has(c));
  if (!nouveaux.length) return;
  await enregistrer('reglages', { cle: 'fetes', cles: [...deja, ...nouveaux.map(([c]) => c)] });
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calme) confettis();
  const fete = document.createElement('div');
  fete.className = 'fete';
  fete.setAttribute('role', 'status');
  fete.textContent = `🎉 ${nouveaux.map(n => n[1]).join(' · ')}`;
  document.body.append(fete);
  setTimeout(() => fete.remove(), 3500);
}
