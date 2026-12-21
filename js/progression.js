// Avancement, série, places virtuelles et célébrations
import { tout, lire, enregistrer } from './db.js';
import { places, serie, atteint, badges } from './stats.js';
import { plus } from './planning.js';
import { jour } from './seed.js';

export function ecranProgression({ stations, tentatives, affectations, reglages }, { echapper }) {
  const barre = (nom, l) => {
    const n = l.filter(s => s.note != null).length;
    return `<label>${echapper(nom)} : ${n} sur ${l.length}<progress value="${n}" max="${l.length || 1}"></progress></label>`;
  };
  const matieres = [...new Set(stations.flatMap(s => s.matieres))].sort((a, b) => a.localeCompare(b, 'fr'));
  return `<dl><dt>Série de jours</dt><dd>${serie(jour(), affectations, tentatives, reglages)}</dd>
    <dt>Places virtuelles</dt><dd>${places(tentatives, reglages.rangDepart).toLocaleString('fr-FR')}</dd></dl>
    <h2>Badges</h2><div class="badges">${badges(tentatives, serie(jour(), affectations, tentatives, reglages)).map(b => `<span class="badge${b.ok ? ' ok' : ''}"><span aria-hidden="true">${b.ico}</span>${b.nom}<small class="doux">${b.ok ? 'Débloqué' : 'À débloquer'}</small></span>`).join('')}</div>
    <p class="doux"><strong>C'est un jeu, pas une prévision de classement.</strong></p>
    <h2>Avancement global</h2>${barre('Stations faites', stations)}
    <h2>Par type</h2>${['PS', 'SS', 'PSS'].map(t => barre(t, stations.filter(s => s.type === t))).join('')}
    <h2>Par matière</h2>${matieres.map(m => barre(m, stations.filter(s => s.matieres.includes(m)))).join('')}`;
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
