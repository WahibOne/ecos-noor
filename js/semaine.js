// Vue par semaine et jours libres
import { plus, capacite } from './planning.js';
import { lire, enregistrer } from './db.js';
import { jour } from './seed.js';

let mois, choisi, sens = 0;
const moisPlus = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);

export function ecranSemaine({ plan, reglages: r, affectations, tentatives, parId }, { echapper, dateLongue, liste }) {
  const aujourdhui = jour(), depart = r.dateDepart, min = (depart < aujourdhui ? depart : aujourdhui).slice(0, 7), max = r.dateEcos.slice(0, 7);
  choisi ||= aujourdhui;
  mois ||= choisi.slice(0, 7);
  const duJour = d => affectations.filter(a => a.date === d && parId.has(a.stationId));
  const faite = a => tentatives.some(t => t.stationId === a.stationId && t.date >= a.date);
  const vide = (new Date(`${mois}-01`).getUTCDay() + 6) % 7;
  let cases = '<i></i>'.repeat(vide);
  for (let d = `${mois}-01`; d.startsWith(mois); d = plus(d, 1)) {
    const l = duJour(d), ecos = d === r.dateEcos, hors = d < depart || d > r.dateEcos;
    const libre = !hors && !ecos && capacite(d, r) === 0;
    const classes = [d === aujourdhui && 'auj', d === choisi && 'choix', libre && 'libre', ecos && 'ecos', l.length && l.every(faite) && 'fini'].filter(Boolean).join(' ');
    cases += `<button data-jour="${d}" class="${classes}" aria-label="${dateLongue(d)}, ${l.length} stations" aria-pressed="${d === choisi}"${hors ? ' disabled' : ''}>${+d.slice(8)}<small>${ecos ? '🎓' : libre ? '🌴' : l.length || ''}</small></button>`;
  }
  const titre = new Date(`${mois}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const l = duJour(choisi).map(a => parId.get(a.stationId));
  const estLibre = (r.joursLibres || []).includes(choisi);
  const anim = sens > 0 ? 'droite' : sens < 0 ? 'gauche' : '';
  sens = 0;
  const fin = plan.finPremierPassage;
  const msgVide = choisi === r.dateEcos ? 'Jour des ECOS 🎓'
    : choisi < depart ? `Le planning démarre le ${dateLongue(depart)} ${depart.slice(0, 4)}.`
    : capacite(choisi, r) === 0 ? 'Jour libre 🌴'
    : 'Aucune station ce jour.';
  return `${plan.alerte ? '<p class="alerte" role="alert">Le premier passage dépasse les ECOS. Augmente le nombre de stations par jour.</p>' : ''}
    <section class="calendrier">
      <div class="barre"><button data-mois="-1" aria-label="Mois précédent"${mois <= min ? ' disabled' : ''}>‹</button><strong>${titre}</strong><button data-mois="1" aria-label="Mois suivant"${mois >= max ? ' disabled' : ''}>›</button></div>
      <div class="jours ${anim}">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<b>${x}</b>`).join('')}${cases}</div>
      <div class="actions-jour"><button data-mois="0">Revenir à aujourd’hui</button>
      ${choisi >= aujourdhui && choisi >= depart && choisi < r.dateEcos ? `<button data-libre="${choisi}">${estLibre ? 'Reprendre ce jour' : 'Rendre ce jour libre'}</button>` : ''}</div></section>
    <h2>${dateLongue(choisi)}</h2>${l.length ? liste(l) : `<p class="doux">${msgVide}</p>`}
    <p class="doux">Départ le ${dateLongue(depart)} ${depart.slice(0, 4)}. Fin du premier passage : ${fin ? `${dateLongue(fin)} ${fin.slice(0, 4)}` : 'non calculable'}.</p>`;
}

export function brancherSemaine(vue, rafraichir) {
  const modifier = async changer => {
    const r = await lire('reglages', 'principal');
    changer(r);
    await enregistrer('reglages', r);
    await rafraichir();
  };
  vue.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { mois: saut, jour: date, libre } = b.dataset;
    if (saut) { sens = +saut; if (sens) mois = moisPlus(mois, sens); else { choisi = jour(); mois = choisi.slice(0, 7); } rafraichir(); }
    if (date) { choisi = date; rafraichir(); }
    if (libre) modifier(r => {
      const jours = new Set(r.joursLibres);
      if (!jours.delete(libre)) jours.add(libre);
      r.joursLibres = [...jours].sort();
    });
  });

  let x = null;
  vue.addEventListener('touchstart', e => x = e.target.closest('.calendrier') ? e.touches[0].clientX : null, { passive: true });
  vue.addEventListener('touchend', e => {
    const dx = x == null ? 0 : e.changedTouches[0].clientX - x;
    if (Math.abs(dx) > 60) vue.querySelector(`[data-mois="${dx < 0 ? 1 : -1}"]`)?.click();
  });
}
