// Calcul pur : aucune dépendance au navigateur. Les dates sont des chaînes AAAA-MM-JJ.
import { chrono } from './essais.js';

export const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const semaine = d => new Date(d).getUTCDay(); // 0 = dimanche, 6 = samedi
const ecart = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

export function samedisDuMois(mois) {
  const liste = [];
  for (let d = `${mois}-01`; d.startsWith(mois); d = plus(d, 1)) if (semaine(d) === 6) liste.push(d);
  return liste;
}
// Ancien réglage : un seul samedi libre par mois (le dernier par défaut)
export const samediLibre = (mois, choisis) =>
  choisis.find(d => d.startsWith(mois)) || samedisDuMois(mois).at(-1);

// Transforme l'ancien réglage en liste de jours libres (samedi + dimanche de chaque mois)
export function migrerJoursLibres(r, depart, fin) {
  const jours = [];
  for (let m = depart.slice(0, 7); m <= fin.slice(0, 7);
    m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 7)) {
    const s = samediLibre(m, r.weekendsLibres || []);
    if (s) jours.push(s, plus(s, 1));
  }
  return jours.filter(d => d >= depart);
}

// Capacité normale du jour : 0 avant la date de départ ou si le jour est libre
export function capaciteBase(date, r) {
  if (r.dateDepart && date < r.dateDepart) return 0;
  if ((r.joursLibres || []).includes(date)) return 0;
  const j = semaine(date);
  return j !== 0 && j !== 6 ? r.stationsParSoir : r.stationsParJourWeekend;
}
// Capacité du jour, avec les stations supplémentaires demandées et les stations retirées
export const capacite = (date, r) =>
  Math.max(0, capaciteBase(date, r) + (r.extras?.[date] || 0) - (r.retirees?.[date]?.length || 0));

export const signature = r => JSON.stringify(
  [r.dateDepart, r.dateEcos, r.ordreMatieres, r.joursLibres, r.stationsParSoir, r.stationsParJourWeekend, r.extras, r.retirees,
    ...(r.reportees && Object.keys(r.reportees).length ? [r.reportees] : [])]);

function ordrePremierPassage(stations, ordre) {
  const rang = m => ordre.includes(m) ? ordre.indexOf(m) : ordre.length;
  const groupes = new Map();
  for (const s of [...stations].sort((a, b) => a.titre.localeCompare(b.titre, 'fr') || a.id.localeCompare(b.id))) {
    const m = [...s.matieres].sort((a, b) => rang(a) - rang(b))[0] || '';
    if (!groupes.has(m)) groupes.set(m, { PS: [], SS: [], PSS: [] });
    groupes.get(m)[s.type].push(s.id);
  }
  return [...groupes.keys()].sort((a, b) => rang(a) - rang(b) || a.localeCompare(b, 'fr')).flatMap(m => {
    const files = Object.values(groupes.get(m)), suite = [];
    while (files.some(f => f.length)) files.forEach(f => f.length && suite.push(f.shift()));
    return suite;
  });
}

/**
 * affectations : celles déjà en base (passées et à venir).
 * figer : garder la liste du jour telle quelle.
 */
export function planifier({ aujourdhui, stations, tentatives, affectations, reglages, figer }) {
  const connues = new Set(stations.map(s => s.id));
  const dernier = new Map(); // id -> { date, note }
  const dernierReel = new Map(); // id -> date de la dernière note saisie ici (hors import)
  const premiers = new Map(); // id -> date du premier essai
  for (const t of [...tentatives].sort(chrono)) {
    if (!connues.has(t.stationId)) continue;
    dernier.set(t.stationId, { date: t.date, note: t.note });
    if (!t.importee) dernierReel.set(t.stationId, t.date);
    if (!premiers.has(t.stationId)) premiers.set(t.stationId, t.date);
  }
  const vraiDernier = new Map(dernier);
  const exclue = (id, d) => (reglages.retirees?.[d] || []).includes(id);
  const triees = [...affectations].filter(a => connues.has(a.stationId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.ordre - b.ordre);
  const fait = a => dernier.get(a.stationId)?.date >= a.date;
  const faitAvant = a => vraiDernier.get(a.stationId)?.date >= a.date;
  const faitReel = a => dernierReel.get(a.stationId) >= a.date;
  // Une station seulement importée n'est pas « faite aujourd'hui » : elle ne reste pas dans la liste du jour
  const importeeSeule = a => fait(a) && !(dernierReel.get(a.stationId) >= a.date);
  const toutDuJour = triees.filter(a => a.date === aujourdhui);
  const duJour = toutDuJour.filter(a => !importeeSeule(a) && (!exclue(a.stationId, aujourdhui) || faitReel(a)));
  const gele = figer && duJour.length > 0 && duJour.length === toutDuJour.length;
  // Sans gel, on conserve seulement ce qui a déjà été fait aujourd'hui
  let gardees = (gele ? duJour : duJour.filter(faitReel).slice(0, capacite(aujourdhui, reglages)))
    .map(a => a.stationId);
  // Liste figée : la synchro a pu apporter depuis une note d'un autre appareil. Une station notée un jour
  // précédent depuis moins de 7 jours est remplacée, sauf si elle est reportée ou ajoutée à la main.
  const reportee = id => Object.entries(reglages.reportees || {}).some(([orig, ids]) =>
    orig <= aujourdhui && (!reglages.dateDepart || orig >= reglages.dateDepart) &&
    ids?.includes(id) && !(vraiDernier.get(id)?.date >= orig));
  const perimee = id => {
    const date = vraiDernier.get(id)?.date;
    return date < aujourdhui && ecart(date, aujourdhui) < 7 &&
      !reportee(id) && !reglages.ajoutees?.[aujourdhui]?.includes(id);
  };
  const aRemplacer = gele ? gardees.filter(perimee).length : 0;
  if (aRemplacer) gardees = gardees.filter(id => !perimee(id));

  const jamais = new Set(stations.filter(s => !dernier.has(s.id)).map(s => s.id));
  let fin = [...premiers.values()].sort().at(-1) || null;
  const placer = (id, date) => {
    if (jamais.delete(id)) fin = date;
    dernier.set(id, { date, note: dernier.get(id)?.note });
  };
  gardees.forEach(id => placer(id, aujourdhui));

  const depart = reglages.dateDepart;
  const manqueesVraies = [...new Set(triees
    .filter(a => a.date < aujourdhui && (!depart || a.date >= depart) && !faitAvant(a))
    .map(a => a.stationId))];
  const nbRetard = manqueesVraies.length;
  const manquees = manqueesVraies.filter(id => !gardees.includes(id));
  // Stations retirées : placées en tête du premier jour actif suivant leur retrait
  const reporteesMap = new Map(); // id -> origDate (la plus récente)
  const reporteesFile = [];
  for (const [origDate, ids] of Object.entries(reglages.reportees || {})
    .filter(([orig]) => !depart || orig >= depart)
    .sort((a, b) => b[0].localeCompare(a[0]))) {
    for (const id of ids || []) {
      if (!connues.has(id) || reporteesMap.has(id)) continue;
      // Déjà faite (ou conservée aujourd'hui) à origDate ou après : report soldé
      if (dernier.get(id)?.date >= origDate) continue;
      // Déjà replanifiée sur un jour passé strictement après origDate : elle passe en retard
      if (origDate < aujourdhui && triees.some(a => a.stationId === id && a.date > origDate && a.date < aujourdhui)) continue;
      reporteesMap.set(id, origDate);
      reporteesFile.push({ id, origDate });
    }
  }
  const differe = (id, d) => reporteesMap.has(id) && d <= reporteesMap.get(id);
  const premier = ordrePremierPassage(stations.filter(s => jamais.has(s.id) && !manquees.includes(s.id)),
    reglages.ordreMatieres);
  const eligible = (id, d) => !exclue(id, d) && !differe(id, d) && (jamais.has(id) || ecart(dernier.get(id).date, d) >= 7);
  const extraire = (file, d) => {
    const i = file.findIndex(id => eligible(id, d));
    return i < 0 ? null : file.splice(i, 1)[0];
  };
  const extraireReportee = d => {
    const i = reporteesFile.findIndex(x => d > x.origDate && !exclue(x.id, d));
    return i < 0 ? null : reporteesFile.splice(i, 1)[0].id;
  };
  let ronde = []; // chaque ronde de reprises passe par toutes les stations faites
  const completer = () => {
    const cle = id => [dernier.get(id).note ?? 21, dernier.get(id).date];
    ronde.push(...[...dernier.keys()].filter(id => !ronde.includes(id) && !manquees.includes(id))
      .sort((a, b) => cle(a)[0] - cle(b)[0] || cle(a)[1].localeCompare(cle(b)[1])));
  };
  const choisir = d => {
    let id = extraireReportee(d) || extraire(manquees, d) || extraire(premier, d);
    if (!id && !jamais.size) {
      id = extraire(ronde, d);
      if (!id) { completer(); id = extraire(ronde, d); }
    }
    if (id) {
      const m = manquees.indexOf(id); if (m >= 0) manquees.splice(m, 1);
      const p = premier.indexOf(id); if (p >= 0) premier.splice(p, 1);
      ronde = ronde.filter(x => x !== id);
    }
    return id;
  };

  const resultat = [], jours = [];
  for (let d = aujourdhui; d < reglages.dateEcos; d = plus(d, 1)) {
    const max = capacite(d, reglages);
    const liste = d === aujourdhui ? [...gardees] : [];
    // Liste du jour figée : on ne complète que les stations remplacées
    const cible = d === aujourdhui && gele ? liste.length + aRemplacer : max;
    for (let id; liste.length < cible && (id = choisir(d));) { liste.push(id); placer(id, d); }
    liste.forEach((stationId, ordre) => resultat.push({ date: d, stationId, ordre }));
    jours.push({ date: d, capacite: max });
  }
  // Projection au-delà des ECOS pour dater la fin du premier passage
  const alerte = jamais.size > 0;
  let d = reglages.dateEcos > aujourdhui ? reglages.dateEcos : aujourdhui;
  for (let n = 0; jamais.size && n < 2000; n++, d = plus(d, 1)) {
    for (let k = capacite(d, reglages); k > 0 && jamais.size; k--) placer(jamais.values().next().value, d);
  }
  return { affectations: resultat, jours, finPremierPassage: jamais.size ? null : fin, alerte, retard: nbRetard };
}
