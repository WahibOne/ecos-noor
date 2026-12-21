// Calculs purs (testables avec Node)
import { plus, capaciteBase } from './planning.js';

export const normaliser = t => String(t).normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/œ/g, 'oe').replace(/’/g, "'");
export const statut = s => s.note == null ? 'afaire' : s.note <= 10 ? 'arefaire' : 'faite';

export function meilleuresNotes(tentatives) {
  const meilleures = new Map();
  for (const t of tentatives) {
    if (t.note == null) continue;
    const note = Number(t.note);
    if (Number.isNaN(note)) continue;
    const prev = meilleures.get(t.stationId);
    if (prev == null || note > prev) meilleures.set(t.stationId, note);
  }
  return meilleures;
}

export function places(tentatives, rangDepart) {
  const meilleures = meilleuresNotes(tentatives);
  const gains = [...meilleures.values()].reduce((n, x) => n + (x > 18 ? 5 : x > 15 ? 3 : x > 10 ? 1 : 0), 0);
  return Math.max(1, rangDepart - gains);
}

// Vrai si chaque station prévue a été notée entre sa date prévue et « jusqua » (les imports ne comptent pas).
// « extras » : nombre de stations facultatives (supplémentaires) qu'on peut ne pas avoir faites.
export const atteint = (prevues, tentatives, jusqua, extras = 0) => prevues.length > extras &&
  prevues.filter(a => !tentatives.some(t => !t.importee && t.stationId === a.stationId && t.date >= a.date && t.date <= (jusqua || a.date))).length <= extras;

export function serie(aujourdhui, affectations, tentatives, reglages) {
  const depart = reglages.dateDepart;
  const filtrees = depart ? affectations.filter(a => a.date >= depart) : affectations;
  const debut = filtrees.reduce((m, a) => a.date < m ? a.date : m, aujourdhui);
  let n = 0;
  for (let d = aujourdhui; d >= debut; d = plus(d, -1)) {
    const prevues = filtrees.filter(a => a.date === d);
    const retirees = reglages.retirees?.[d]?.length || 0;
    if (!capaciteBase(d, reglages) || (!prevues.length && retirees > 0)) continue; // jour libre ou journée retirée : ni compté, ni cassé
    const extrasEff = Math.max(0, (reglages.extras?.[d] || 0) - retirees);
    if (atteint(prevues, tentatives, undefined, extrasEff)) n++;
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
  const meilleures = meilleuresNotes(tentatives);
  const f = meilleures.size, notes = [...meilleures.values()];
  return [['🌱', 'Première station', f >= 1], ['📚', '10 stations', f >= 10], ['🎯', '50 stations', f >= 50], ['🏛️', '100 stations', f >= 100],
    ['🔥', '3 jours de suite', jours >= 3], ['⚡', '7 jours de suite', jours >= 7], ['👑', '30 jours de suite', jours >= 30],
    ['⭐', '5 notes excellentes', notes.filter(n => n > 18).length >= 5], ['💎', 'Un 20/20', notes.some(n => n >= 20)]]
    .map(([ico, nom, ok]) => ({ ico, nom, ok }));
}

// Couleur dédiée pour chaque matière (avec fallback déterministe)
const COULEURS_MATIERES = {
  cardiologie: '#E11D48',
  pneumologie: '#0EA5E9',
  neurologie: '#7C3AED',
  pediatrie: '#F59E0B',
  gynecologie: '#EC4899',
  psychiatrie: '#6366F1',
  'gastro-enterologie': '#D97706',
  nephrologie: '#0891B2',
  hematologie: '#DC2626',
  endocrinologie: '#10B981',
  infectiologie: '#16A34A',
  dermatologie: '#FB7185',
  rhumatologie: '#8B5CF6',
  ophtalmologie: '#2563EB',
  orl: '#14B8A6',
  urologie: '#0284C7',
  geriatrie: '#9333EA',
  urgences: '#EF4444',
  reanimation: '#B91C1C',
  'sante publique': '#059669'
};
const PALETTE_FALLBACK = ['#E11D48', '#0EA5E9', '#7C3AED', '#F59E0B', '#EC4899', '#10B981', '#6366F1', '#14B8A6', '#D97706', '#2563EB'];

export function couleurMatiere(nom) {
  const cle = normaliser(nom || '').trim();
  if (COULEURS_MATIERES[cle]) return COULEURS_MATIERES[cle];
  let h = 0;
  for (let i = 0; i < cle.length; i++) h = (h * 31 + cle.charCodeAt(i)) >>> 0;
  return PALETTE_FALLBACK[h % PALETTE_FALLBACK.length];
}

export function moyennesParMatiere(stations) {
  const map = new Map();
  for (const s of stations) {
    if (s.note == null) continue;
    for (const m of s.matieres || []) {
      if (!map.has(m)) map.set(m, { nom: m, somme: 0, nb: 0 });
      const e = map.get(m);
      e.somme += Number(s.note);
      e.nb += 1;
    }
  }
  return [...map.values()]
    .map(e => ({ nom: e.nom, moyenne: e.somme / e.nb, nb: e.nb, couleur: couleurMatiere(e.nom) }))
    .sort((a, b) => b.moyenne - a.moyenne || a.nom.localeCompare(b.nom, 'fr'));
}
