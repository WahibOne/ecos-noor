// Petit personnage original : une tenue par palier de 3 niveaux
export const TENUES = [['Stagiaire', '#60A5FA'], ['Externe', '#FFFFFF'], ['Interne', '#10B981'], ['Chef de clinique', '#FFFFFF'], ['Praticien', '#FFFFFF'], ['Professeur', '#4C1D95']];
export const rangTenue = n => Math.min(5, Math.floor((n - 1) / 3));

export function perso(i, taille = 44) {
  const [nom, c] = TENUES[i];
  const blouse = i === 1 || i >= 3 && i <= 4;
  return `<svg class="perso" viewBox="0 0 48 56" width="${taille}" height="${taille * 56 / 48}" role="img" aria-label="Tenue ${nom}">
<path d="M8 56V42c0-8 7-12 16-12s16 4 16 12v14z" fill="${c}" stroke="#334155" stroke-width="1.5"/>
${blouse ? '<path d="M18 31l6 10 6-10M24 41v15" fill="none" stroke="#334155" stroke-width="1.5"/>' : ''}
${i === 4 ? '<path d="M22 33h4l1 14-3 4-3-4z" fill="#DC2626"/>' : ''}
<circle cx="24" cy="19" r="12" fill="#F2C9A0"/>
<path d="M12 18c0-9 6-13 12-13s13 4 12 14c-5-1-9-4-11-8-3 4-8 7-13 7z" fill="#3F2A1D"/>
<circle cx="20" cy="20" r="1.6" fill="#1E293B"/><circle cx="28" cy="20" r="1.6" fill="#1E293B"/>
<path d="M20 25q4 3 8 0" fill="none" stroke="#1E293B" stroke-width="1.5" stroke-linecap="round"/>
${i >= 3 ? '<g fill="none" stroke="#1E293B"><circle cx="20" cy="20" r="3.5"/><circle cx="28" cy="20" r="3.5"/><path d="M23.500 20h1"/></g>' : ''}
${i >= 2 && i <= 4 ? '<path d="M17 33c0 14 14 14 14 0" fill="none" stroke="#0F172A" stroke-width="2"/><circle cx="31" cy="34" r="3" fill="#94A3B8"/>' : ''}
${i === 1 ? '<rect x="29" y="42" width="7" height="5" rx="1" fill="#60A5FA"/>' : ''}
${i === 5 ? '<path d="M24 0l17 6-17 6L7 6z" fill="#1E293B"/><path d="M38 7v9" stroke="#F59E0B" stroke-width="2"/><path d="M18 33l6 23 6-23" fill="none" stroke="#F59E0B" stroke-width="3"/>' : ''}
</svg>`;
}

export const galerie = niveau => `<div class="tenues">${TENUES.map(([nom], i) => {
  const ok = i <= rangTenue(niveau);
  return `<figure class="${ok ? '' : 'verrou'}">${perso(i, 56)}<figcaption>${nom}<small>${ok ? 'Débloquée' : `Niveau ${3 * i + 1}`}</small></figcaption></figure>`;
}).join('')}</div>`;
