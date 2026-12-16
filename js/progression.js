// Avancement, série, places virtuelles et célébrations
import { tout, lire, enregistrer } from './db.js';
import { places, serie, atteint } from './stats.js';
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
    <p class="doux"><strong>C'est un jeu, pas une prévision de classement.</strong></p>
    <h2>Avancement global</h2>${barre('Stations faites', stations)}
    <h2>Par type</h2>${['PS', 'SS', 'PSS'].map(t => barre(t, stations.filter(s => s.type === t))).join('')}
    <h2>Par matière</h2>${matieres.map(m => barre(m, stations.filter(s => s.matieres.includes(m)))).join('')}`;
}

// Appelée après une note saisie : chaque objectif n'est fêté qu'une fois
export async function feter(stationId) {
  const [stations, tentatives, affectations, memoire] = await Promise.all(
    [tout('stations'), tout('tentatives'), tout('affectations'), lire('reglages', 'fetes')]);
  const deja = new Set(memoire?.cles);
  const auj = jour();
  const lundi = plus(auj, -((new Date(auj).getUTCDay() + 6) % 7));
  const dimanche = plus(lundi, 6);
  const gagnes = [];
  if (atteint(affectations.filter(a => a.date === auj), tentatives))
    gagnes.push([`jour:${auj}`, 'Objectif du jour atteint']);
  if (atteint(affectations.filter(a => a.date >= lundi && a.date <= dimanche), tentatives, dimanche))
    gagnes.push([`semaine:${lundi}`, 'Objectif de la semaine atteint']);
  const faites = new Set(tentatives.map(t => t.stationId));
  for (const m of stations.find(s => s.id === stationId)?.matieres || [])
    if (stations.every(s => !s.matieres.includes(m) || faites.has(s.id))) gagnes.push([`matiere:${m}`, `${m} terminée`]);
  const nouveaux = gagnes.filter(([c]) => !deja.has(c));
  if (!nouveaux.length) return;
  await enregistrer('reglages', { cle: 'fetes', cles: [...deja, ...nouveaux.map(([c]) => c)] });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fete = document.createElement('div');
  fete.className = 'fete';
  fete.setAttribute('role', 'status');
  fete.textContent = `🎉 ${nouveaux.map(n => n[1]).join(' · ')}`;
  document.body.append(fete);
  setTimeout(() => fete.remove(), 3500);
}
