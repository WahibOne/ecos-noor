// Calculs purs (testables avec Node)
import { plus, capaciteBase } from './planning.js';

export const normaliser = t => String(t).normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/œ/g, 'oe').replace(/’/g, "'");
export const statut = s => s.note == null ? 'afaire' : s.note <= 10 ? 'arefaire' : 'faite';

export function places(tentatives, rangDepart) {
  const meilleures = new Map();
  for (const t of tentatives) meilleures.set(t.stationId, Math.max(t.note, meilleures.get(t.stationId) ?? 0));
  const gains = [...meilleures.values()].reduce((n, x) => n + (x > 18 ? 5 : x > 15 ? 3 : x > 10 ? 1 : 0), 0);
  return Math.max(1, rangDepart - gains);
}

// Vrai si chaque station prévue a été notée entre sa date prévue et « jusqua » (les imports ne comptent pas).
// « extras » : nombre de stations facultatives (supplémentaires) qu'on peut ne pas avoir faites.
export const atteint = (prevues, tentatives, jusqua, extras = 0) => prevues.length > extras &&
  prevues.filter(a => !tentatives.some(t => !t.importee && t.stationId === a.stationId && t.date >= a.date && t.date <= (jusqua || a.date))).length <= extras;

export function serie(aujourdhui, affectations, tentatives, reglages) {
  const debut = affectations.reduce((m, a) => a.date < m ? a.date : m, aujourdhui);
  let n = 0;
  for (let d = aujourdhui; d >= debut; d = plus(d, -1)) {
    if (!capaciteBase(d, reglages)) continue; // jour libre : ni compté, ni cassé
    if (atteint(affectations.filter(a => a.date === d), tentatives, undefined, reglages.extras?.[d] || 0)) n++;
    else if (d !== aujourdhui) break; // la journée en cours ne casse pas la série
  }
  return n;
}

// Gamification : XP = 10 par tentative + la note + 15 à la première fois sur une station
export function xp(tentatives) {
  const vues = new Set();
  return tentatives.reduce((n, t) => n + 10 + Math.round(t.note) + (vues.has(t.stationId) ? 0 : (vues.add(t.stationId), 15)), 0);
}
export function niveauXp(x) {
  const n = Math.floor(Math.sqrt(x / 60)) + 1, a = 60 * (n - 1) ** 2, b = 60 * n ** 2;
  return { n, pct: Math.round(100 * (x - a) / (b - a)), reste: b - x };
}
export const TITRES_NIVEAU = ['Stagiaire', 'Externe', 'Interne', 'Chef de clinique', 'Praticien', 'Professeur'];
export const titreNiveau = n => TITRES_NIVEAU[Math.min(5, Math.floor((n - 1) / 3))];
export function badges(tentatives, jours) {
  const meilleures = new Map();
  for (const t of tentatives) meilleures.set(t.stationId, Math.max(t.note, meilleures.get(t.stationId) ?? 0));
  const f = meilleures.size, notes = [...meilleures.values()];
  return [['🌱', 'Première station', f >= 1], ['📚', '10 stations', f >= 10], ['🎯', '50 stations', f >= 50], ['🏛️', '100 stations', f >= 100],
    ['🔥', '3 jours de suite', jours >= 3], ['⚡', '7 jours de suite', jours >= 7], ['👑', '30 jours de suite', jours >= 30],
    ['⭐', '5 notes excellentes', notes.filter(n => n > 18).length >= 5], ['💎', 'Un 20/20', notes.some(n => n >= 20)]]
    .map(([ico, nom, ok]) => ({ ico, nom, ok }));
}
