// Calcul pur : aucune dépendance au navigateur. Les dates sont des chaînes AAAA-MM-JJ.
export const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const semaine = d => new Date(d).getUTCDay(); // 0 = dimanche, 6 = samedi
const ecart = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

export function samedisDuMois(mois) {
  const liste = [];
  for (let d = `${mois}-01`; d.startsWith(mois); d = plus(d, 1)) if (semaine(d) === 6) liste.push(d);
  return liste;
}
// Le samedi choisi pour ce mois, sinon le dernier
export const samediLibre = (mois, choisis) =>
  choisis.find(d => d.startsWith(mois)) || samedisDuMois(mois).at(-1);

export function capacite(date, r) {
  const j = semaine(date);
  if (j !== 0 && j !== 6) return r.stationsParSoir;
  const samedi = j === 6 ? date : plus(date, -1);
  return samediLibre(samedi.slice(0, 7), r.weekendsLibres) === samedi ? 0 : r.stationsParJourWeekend;
}

export const signature = r => JSON.stringify(
  [r.dateEcos, r.ordreMatieres, r.weekendsLibres, r.stationsParSoir, r.stationsParJourWeekend]);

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
  const premiers = new Map(); // id -> date du premier essai
  for (const t of [...tentatives].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
    if (!connues.has(t.stationId)) continue;
    dernier.set(t.stationId, { date: t.date, note: t.note });
    if (!premiers.has(t.stationId)) premiers.set(t.stationId, t.date);
  }
  const triees = [...affectations].filter(a => connues.has(a.stationId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.ordre - b.ordre);
  const fait = a => dernier.get(a.stationId)?.date >= a.date;
  const duJour = triees.filter(a => a.date === aujourdhui);
  const gele = figer && duJour.length > 0;
  // Sans gel, on conserve seulement ce qui a déjà été fait aujourd'hui
  const gardees = (gele ? duJour : duJour.filter(fait).slice(0, capacite(aujourdhui, reglages)))
    .map(a => a.stationId);

  const jamais = new Set(stations.filter(s => !dernier.has(s.id)).map(s => s.id));
  let fin = [...premiers.values()].sort().at(-1) || null;
  const placer = (id, date) => {
    if (jamais.delete(id)) fin = date;
    dernier.set(id, { date, note: dernier.get(id)?.note });
  };
  gardees.forEach(id => placer(id, aujourdhui));

  const manquees = [...new Set(triees.filter(a => a.date < aujourdhui && !fait(a)).map(a => a.stationId))]
    .filter(id => !gardees.includes(id));
  const premier = ordrePremierPassage(stations.filter(s => jamais.has(s.id) && !manquees.includes(s.id)),
    reglages.ordreMatieres);
  const eligible = (id, d) => jamais.has(id) || ecart(dernier.get(id).date, d) >= 7;
  const extraire = (file, d) => {
    const i = file.findIndex(id => eligible(id, d));
    return i < 0 ? null : file.splice(i, 1)[0];
  };
  let ronde = []; // chaque ronde de reprises passe par toutes les stations faites
  const completer = () => {
    const cle = id => [dernier.get(id).note ?? 21, dernier.get(id).date];
    ronde.push(...[...dernier.keys()].filter(id => !ronde.includes(id) && !manquees.includes(id))
      .sort((a, b) => cle(a)[0] - cle(b)[0] || cle(a)[1].localeCompare(cle(b)[1])));
  };
  const choisir = d => {
    let id = extraire(manquees, d) || premier.shift();
    if (!id && !jamais.size) {
      id = extraire(ronde, d);
      if (!id) { completer(); id = extraire(ronde, d); }
    }
    if (id) ronde = ronde.filter(x => x !== id);
    return id;
  };

  const resultat = [], jours = [];
  for (let d = aujourdhui; d < reglages.dateEcos; d = plus(d, 1)) {
    const max = capacite(d, reglages);
    const liste = d === aujourdhui ? [...gardees] : [];
    if (!(d === aujourdhui && gele)) {
      for (let id; liste.length < max && (id = choisir(d));) { liste.push(id); placer(id, d); }
    }
    liste.forEach((stationId, ordre) => resultat.push({ date: d, stationId, ordre }));
    jours.push({ date: d, capacite: max });
  }
  // Projection au-delà des ECOS pour dater la fin du premier passage
  const alerte = jamais.size > 0;
  let d = reglages.dateEcos > aujourdhui ? reglages.dateEcos : aujourdhui;
  for (let n = 0; jamais.size && n < 2000; n++, d = plus(d, 1)) {
    for (let k = capacite(d, reglages); k > 0 && jamais.size; k--) placer(jamais.values().next().value, d);
  }
  return { affectations: resultat, jours, finPremierPassage: jamais.size ? null : fin, alerte };
}
