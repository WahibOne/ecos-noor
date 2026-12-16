// Calculs purs (testables avec Node)
import { plus, capacite } from './planning.js';

export const normaliser = t => String(t).normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/œ/g, 'oe').replace(/’/g, "'");
export const statut = s => s.note == null ? 'afaire' : s.note <= 10 ? 'arefaire' : 'faite';

export function places(tentatives, rangDepart) {
  const meilleures = new Map();
  for (const t of tentatives) meilleures.set(t.stationId, Math.max(t.note, meilleures.get(t.stationId) ?? 0));
  const gains = [...meilleures.values()].reduce((n, x) => n + (x > 18 ? 5 : x > 15 ? 3 : x > 10 ? 1 : 0), 0);
  return Math.max(1, rangDepart - gains);
}

// Vrai si chaque station prévue a été notée entre sa date prévue et « jusqua » (les imports ne comptent pas)
export const atteint = (prevues, tentatives, jusqua) => prevues.length > 0 && prevues.every(a =>
  tentatives.some(t => !t.importee && t.stationId === a.stationId && t.date >= a.date && t.date <= (jusqua || a.date)));

export function serie(aujourdhui, affectations, tentatives, reglages) {
  const debut = affectations.reduce((m, a) => a.date < m ? a.date : m, aujourdhui);
  let n = 0;
  for (let d = aujourdhui; d >= debut; d = plus(d, -1)) {
    if (!capacite(d, reglages)) continue; // week-end libre : ni compté, ni cassé
    if (atteint(affectations.filter(a => a.date === d), tentatives)) n++;
    else if (d !== aujourdhui) break; // la journée en cours ne casse pas la série
  }
  return n;
}
