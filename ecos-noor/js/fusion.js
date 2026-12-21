// Fusion à trois : local, serveur, et dernier état synchronisé (base)
export const canon = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort()) : v);

export function fusionner(local, distant, base) {
  const r = { envoyer: [], effacer: [], ecrire: [], retirer: [], base: {} };
  if (!local.size) base = {}; // appareil vidé : on ne supprime rien sur le serveur
  for (const k of new Set([...local.keys(), ...distant.keys()])) {
    const l = local.get(k), d = distant.get(k), avant = base[k];
    const L = l && canon(l), D = d && canon(d);
    let final;
    if (L === D) final = L;
    else if (!l) {
      if (avant === D) r.effacer.push(d); else { r.ecrire.push(d); final = D; }
    } else if (!d) {
      if (avant === L) r.retirer.push(l); else { r.envoyer.push(l); final = L; }
    } else if (avant === D) { r.envoyer.push(l); final = L; }
    else { r.ecrire.push(d); final = D; } // en cas de conflit, le serveur gagne
    if (final) r.base[k] = final;
  }
  return r;
}

// Fusion à trois d'un objet de réglages, champ par champ (et en profondeur pour les tables date -> valeur).
// Deux appareils qui modifient des champs différents ne s'écrasent donc pas ; sur le même champ, le serveur gagne.
const objet = v => v && typeof v === 'object' && !Array.isArray(v);
export function fusionnerObjets(local, distant, avant) {
  const L = canon(local), D = canon(distant), A = canon(avant);
  if (L === D || A === D) return local;
  if (A === L) return distant;
  if (objet(local) && objet(distant)) {
    const origine = objet(avant) ? avant : {}, r = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(distant)])) {
      const v = fusionnerObjets(local[k], distant[k], origine[k]);
      if (v !== undefined) r[k] = v;
    }
    return r;
  }
  return distant;
}
