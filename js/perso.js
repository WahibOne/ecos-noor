// Petit personnage original : une tenue par palier de 2 niveaux
// [titre, couleur, blouse, stéthoscope, lunettes, cravate, poche, toque, costume]
export const TENUES = [
  ['Stagiaire', '#60A5FA'], ['Externe', '#FFFFFF', 1, 0, 0, 0, '#60A5FA'], ['FFI', '#2DD4BF', 0, 1],
  ['Interne', '#10B981', 0, 1], ['Docteur junior', '#FFFFFF', 1, 1], ['Jeune médecin', '#FFFFFF', 1, 1, 1],
  ['Chef de clinique', '#FFFFFF', 1, 0, 1, '#DC2626'], ['Praticien', '#FFFFFF', 1, 1, 1, '#1D4ED8'],
  ['Maître de conférences', '#1E3A8A', 0, 0, 1, '#F59E0B', 0, 0, 1], ['Professeur', '#4C1D95', 0, 0, 1, 0, 0, 1]
].map(([nom, c, blouse, steth, lunettes, cravate, poche, toque, costume]) => ({ nom, c, blouse, steth, lunettes, cravate, poche, toque, costume }));
export const rangTenue = n => Math.min(TENUES.length - 1, Math.floor((n - 1) / 2));

export function perso(i, taille = 44) {
  const { nom, c, blouse, steth, lunettes, cravate, poche, toque, costume } = TENUES[i];
  return `<svg class="perso" viewBox="0 0 48 56" width="${taille}" height="${taille * 56 / 48}" role="img" aria-label="Tenue ${nom}">
<path d="M8 56V42c0-8 7-12 16-12s16 4 16 12v14z" fill="${c}" stroke="#334155" stroke-width="1.5"/>
${blouse ? '<path d="M18 31l6 10 6-10M24 41v15" fill="none" stroke="#334155" stroke-width="1.5"/>' : ''}
${costume ? '<path d="M18 31l6 12 6-12" fill="#fff" stroke="#F59E0B" stroke-width="1.5"/>' : ''}
${cravate ? `<path d="M22 33h4l1 14-3 4-3-4z" fill="${cravate}"/>` : ''}
<circle cx="24" cy="19" r="12" fill="#F2C9A0"/>
<path d="M12 18c0-9 6-13 12-13s13 4 12 14c-5-1-9-4-11-8-3 4-8 7-13 7z" fill="#3F2A1D"/>
<circle cx="20" cy="20" r="1.6" fill="#1E293B"/><circle cx="28" cy="20" r="1.6" fill="#1E293B"/>
<path d="M20 25q4 3 8 0" fill="none" stroke="#1E293B" stroke-width="1.5" stroke-linecap="round"/>
${lunettes ? '<g fill="none" stroke="#1E293B"><circle cx="20" cy="20" r="3.5"/><circle cx="28" cy="20" r="3.5"/><path d="M23.500 20h1"/></g>' : ''}
${steth ? '<path d="M17 33c0 14 14 14 14 0" fill="none" stroke="#0F172A" stroke-width="2"/><circle cx="31" cy="34" r="3" fill="#94A3B8"/>' : ''}
${poche ? `<rect x="29" y="42" width="7" height="5" rx="1" fill="${poche}"/>` : ''}
${toque ? '<path d="M24 0l17 6-17 6L7 6z" fill="#1E293B"/><path d="M38 7v9" stroke="#F59E0B" stroke-width="2"/><path d="M18 33l6 23 6-23" fill="none" stroke="#F59E0B" stroke-width="3"/>' : ''}
</svg>`;
}

// Les 10 tenues en chemin : acquises, position actuelle, puis la suite en gris
export const parcours = niveau => {
  const ici = rangTenue(niveau);
  return `<div class="parcours" role="list" aria-label="Parcours des tenues">${TENUES.map(({ nom }, i) => {
    const etat = i < ici ? 'fait' : i === ici ? 'ici' : i === ici + 1 ? 'suite' : 'verrou';
    const legende = etat === 'ici' ? 'Toi' : etat === 'suite' ? `Niv. ${2 * i + 1}` : '';
    return `<figure role="listitem" class="${etat}" title="${nom}">${perso(i, 40)}<figcaption>${legende}</figcaption></figure>`;
  }).join('')}</div>`;
};
