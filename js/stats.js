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

// Barème du jeu (modifiable dans Réglages > Niveaux, XP et rang)
export const BAREME_DEFAUT = Object.freeze({
  paliers: [{ seuil: 10, gain: 1 }, { seuil: 15, gain: 3 }, { seuil: 18, gain: 5 }], // note > seuil : +gain places
  xpTentative: 10, // XP à chaque note enregistrée
  xpParPoint: 1,   // XP par point de note
  xpPremiere: 15,  // XP en plus la première fois sur une station
  xpNiveau: 60     // le niveau n commence à xpNiveau × (n − 1)² XP
});
const borne = (v, defaut, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defaut; };
// Barème complet et valide à partir des réglages (valeurs manquantes ou absurdes : valeurs par défaut)
export function baremeDe(reglages) {
  const b = reglages?.bareme || {}, d = BAREME_DEFAUT;
  const paliers = Array.isArray(b.paliers) && b.paliers.length
    ? b.paliers.map(p => ({ seuil: borne(p?.seuil, 0, 0, 20), gain: Math.round(borne(p?.gain, 0, 0, 1000)) })).sort((x, y) => x.seuil - y.seuil)
    : d.paliers.map(p => ({ ...p }));
  return { paliers, xpTentative: Math.round(borne(b.xpTentative, d.xpTentative, 0, 1000)),
    xpParPoint: borne(b.xpParPoint, d.xpParPoint, 0, 100), xpPremiere: Math.round(borne(b.xpPremiere, d.xpPremiere, 0, 1000)),
    xpNiveau: Math.round(borne(b.xpNiveau, d.xpNiveau, 1, 100000)) };
}
// Places gagnées par une note : le dernier palier dépassé (note strictement supérieure au seuil)
export const gainPlaces = (note, bareme = BAREME_DEFAUT) =>
  bareme.paliers.reduce((g, p) => note > p.seuil ? p.gain : g, 0);

export function places(tentatives, rangDepart, bareme = BAREME_DEFAUT) {
  const meilleures = meilleuresNotes(tentatives);
  const gains = [...meilleures.values()].reduce((n, x) => n + gainPlaces(x, bareme), 0);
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

// Gamification : XP par note enregistrée + points de la note + bonus la première fois sur une station
export const gainXp = (note, premiere, bareme = BAREME_DEFAUT) =>
  bareme.xpTentative + Math.round(note * bareme.xpParPoint) + (premiere ? bareme.xpPremiere : 0);
export function xp(tentatives, bareme = BAREME_DEFAUT) {
  const vues = new Set();
  return tentatives.reduce((n, t) => {
    const premiere = !vues.has(t.stationId);
    vues.add(t.stationId);
    return n + gainXp(t.note, premiere, bareme);
  }, 0);
}
export const seuilNiveau = (n, bareme = BAREME_DEFAUT) => bareme.xpNiveau * (n - 1) ** 2;
export function niveauXp(x, bareme = BAREME_DEFAUT) {
  const n = Math.floor(Math.sqrt(x / bareme.xpNiveau)) + 1, a = seuilNiveau(n, bareme), b = seuilNiveau(n + 1, bareme);
  return { n, pct: Math.round(100 * (x - a) / (b - a)), reste: b - x };
}
export const TITRES_NIVEAU = ['Stagiaire', 'Externe', 'FFI', 'Interne', 'Docteur junior', 'Jeune médecin', 'Chef de clinique', 'Praticien', 'Maître de conférences', 'Professeur'];
export const titreNiveau = n => TITRES_NIVEAU[Math.min(TITRES_NIVEAU.length - 1, Math.floor((n - 1) / 2))];
export function badges(tentatives, jours, { spes = 0 } = {}) {
  const meilleures = meilleuresNotes(tentatives);
  const f = meilleures.size, notes = [...meilleures.values()], excellentes = notes.filter(n => n > 18).length;
  const reels = tentatives.filter(t => !t.importee);
  const progres = reels.reduce((max, t) => tentatives.reduce((m, u) =>
    u.stationId === t.stationId && `${u.date} ${u.heure}` < `${t.date} ${t.heure}` ? Math.max(m, t.note - u.note) : m, max), 0);
  const enUnJour = Math.max(0, ...Object.values(reels.reduce((c, t) => (c[t.date] = (c[t.date] || 0) + 1, c), {})));
  const gagnees = 7000 - places(tentatives, 7000);
  // [icône, nom, valeur actuelle, valeur à atteindre]
  return [['🌱', 'Première station', f, 1], ['📚', '10 stations', f, 10], ['🎯', '50 stations', f, 50], ['🏛️', '100 stations', f, 100],
    ['🔥', '3 jours de suite', jours, 3], ['⚡', '7 jours de suite', jours, 7], ['👑', '30 jours de suite', jours, 30],
    ['⭐', '5 notes excellentes', excellentes, 5], ['💎', 'Un 20/20', notes.some(n => n >= 20) ? 1 : 0, 1],
    ['🧗', '200 stations', f, 200], ['🔁', '100 essais', tentatives.length, 100], ['🌋', '14 jours de suite', jours, 14], ['🗿', '60 jours de suite', jours, 60],
    ['🌟', '25 notes excellentes', excellentes, 25], ['📈', '+5 points sur une station', progres, 5], ['🏃', '10 stations en un jour', enUnJour, 10],
    ...[500, 1000, 3000].map(p => ['🏆', `${p} places gagnées`, gagnees, p]),
    ...[1, 5, 15].map(n => ['🔓', `${n} spé${n > 1 ? 's' : ''} débloquée${n > 1 ? 's' : ''}`, spes, n])]
    .map(([ico, nom, val, cible]) => ({ ico, nom, val: Math.min(val, cible), cible, ok: val >= cible }));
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
