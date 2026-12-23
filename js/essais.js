// Calculs purs sur les essais d'une station (testables avec Node)

// Ordre chronologique : date, puis heure (absente pour les imports), puis ordre d'enregistrement
export const chrono = (a, b) => a.date.localeCompare(b.date) ||
  (a.heure || '').localeCompare(b.heure || '') || (a.id || 0) - (b.id || 0);

export const dernierEssai = (tentatives, stationId) =>
  tentatives.filter(t => t.stationId === stationId).sort(chrono).at(-1);

// « Corriger ma dernière note » n'est coché d'office que pour une note d'aujourd'hui :
// refaire une station un autre jour crée un nouvel essai, que le planning prend en compte
export const corrigerParDefaut = (dernier, aujourdhui) => dernier?.date === aujourdhui;
