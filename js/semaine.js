// Vue par semaine, ordre des matières, jours libres
import { plus, capacite } from './planning.js';
import { lire, enregistrer } from './db.js';
import { jour } from './seed.js';

let mois, choisi, sens = 0, ouvert = false;
const moisPlus = (m, n) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);

export function ecranSemaine({ plan, reglages: r, affectations, tentatives, stations, parId }, { echapper, dateLongue, liste }) {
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
  const choisies = r.ordreMatieres;
  const autres = [...new Set(stations.flatMap(s => s.matieres))].filter(m => !choisies.includes(m)).sort((a, b) => a.localeCompare(b, 'fr'));
  const ligne = (m, i) => `<li data-m="${echapper(m)}"${i == null ? '' : ' class="choisie"'}>
    ${i == null ? '' : '<span class="poignee" aria-hidden="true">≡</span>'}
    <label><input type="checkbox" class="matiere" ${i == null ? '' : 'checked'}> ${echapper(m)}</label>
    ${i == null ? '' : `<button data-pas="-1" aria-label="Monter ${echapper(m)}"${i ? '' : ' disabled'}>↑</button>
    <button data-pas="1" aria-label="Descendre ${echapper(m)}"${i < choisies.length - 1 ? '' : ' disabled'}>↓</button>`}</li>`;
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
    <details id="matieres"${ouvert ? ' open' : ''}><summary>Matières et ordre</summary>
      <p class="doux">Les matières cochées passent en premier, dans cet ordre.</p>
      <ul id="ordre">${choisies.map(ligne).join('')}${autres.map(m => ligne(m)).join('')}</ul></details>
    <p class="doux">Départ le ${dateLongue(depart)} ${depart.slice(0, 4)}. Fin du premier passage : ${fin ? `${dateLongue(fin)} ${fin.slice(0, 4)}` : 'non calculable'}.</p>`;
}

export function brancherSemaine(vue, rafraichir) {
  const modifier = async changer => {
    const r = await lire('reglages', 'principal');
    changer(r);
    await enregistrer('reglages', r);
    await rafraichir();
  };
  const ordreAffiche = () => [...vue.querySelectorAll('#ordre .choisie')].map(li => li.dataset.m);

  vue.addEventListener('toggle', e => { if (e.target.id === 'matieres') ouvert = e.target.open; }, true);
  vue.addEventListener('change', e => {
    if (!e.target.matches('.matiere')) return;
    const m = e.target.closest('li').dataset.m;
    modifier(r => r.ordreMatieres = e.target.checked ? [...r.ordreMatieres, m] : r.ordreMatieres.filter(x => x !== m));
  });
  vue.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { mois: saut, jour: date, pas, libre } = b.dataset;
    if (saut) { sens = +saut; if (sens) mois = moisPlus(mois, sens); else { choisi = jour(); mois = choisi.slice(0, 7); } rafraichir(); }
    if (date) { choisi = date; rafraichir(); }
    if (libre) modifier(r => {
      const jours = new Set(r.joursLibres);
      if (!jours.delete(libre)) jours.add(libre);
      r.joursLibres = [...jours].sort();
    });
    if (pas && b.closest('#ordre')) {
      const liste = ordreAffiche(), i = liste.indexOf(b.closest('li').dataset.m);
      [liste[i], liste[i + +pas]] = [liste[i + +pas], liste[i]];
      modifier(r => r.ordreMatieres = liste);
    }
  });

  let x = null;
  vue.addEventListener('touchstart', e => x = e.target.closest('.calendrier') ? e.touches[0].clientX : null, { passive: true });
  vue.addEventListener('touchend', e => {
    const dx = x == null ? 0 : e.changedTouches[0].clientX - x;
    if (Math.abs(dx) > 60) vue.querySelector(`[data-mois="${dx < 0 ? 1 : -1}"]`)?.click();
  });

  // Glisser au doigt ou à la souris, par la poignée
  let glisse = null, listeEl = null, pointerId = null, ordreInitial = null;
  vue.addEventListener('pointerdown', e => {
    const poignee = e.target.closest('#ordre .poignee');
    if (!poignee) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    glisse = poignee.closest('li');
    listeEl = glisse?.parentElement;
    if (!glisse || !listeEl) return;
    e.preventDefault();
    pointerId = e.pointerId;
    ordreInitial = ordreAffiche().join('\0');
    glisse.classList.add('glisse');
    try { listeEl.setPointerCapture(pointerId); } catch {}
  });
  vue.addEventListener('pointermove', e => {
    if (!glisse || e.pointerId !== pointerId) return;
    e.preventDefault();
    const autres = [...listeEl.querySelectorAll('.choisie')].filter(el => el !== glisse);
    const apres = autres.find(el => {
      const rect = el.getBoundingClientRect();
      return e.clientY < rect.top + rect.height / 2;
    });
    if (apres) {
      if (glisse.nextElementSibling !== apres) listeEl.insertBefore(glisse, apres);
    } else if (autres.length) {
      const dernier = autres.at(-1);
      if (dernier.nextElementSibling !== glisse) dernier.after(glisse);
    }
  });
  const lacher = e => {
    if (!glisse || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
    const listeCourante = listeEl, init = ordreInitial, pid = pointerId;
    glisse.classList.remove('glisse');
    try { listeCourante.releasePointerCapture(pid); } catch {}
    glisse = null; listeEl = null; pointerId = null; ordreInitial = null;
    const liste = ordreAffiche();
    if (liste.join('\0') !== init) modifier(r => r.ordreMatieres = liste);
  };
  vue.addEventListener('pointerup', lacher);
  vue.addEventListener('pointercancel', lacher);
}
