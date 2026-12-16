// Vue par semaine, ordre des matières, week-end libre
import { plus, capacite, samediLibre } from './planning.js';
import { lire, enregistrer } from './db.js';
import { jour } from './seed.js';

let decalage = 0, ouvert = false;
const court = d => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export function ecranSemaine({ plan, reglages: r, affectations, stations, parId }, { echapper, dateLongue, liste }) {
  const aujourdhui = jour();
  const lundi = plus(aujourdhui, 7 * decalage - (new Date(aujourdhui).getUTCDay() + 6) % 7);
  const samedi = plus(lundi, 5);
  const libre = samediLibre(samedi.slice(0, 7), r.weekendsLibres);
  const choisies = r.ordreMatieres;
  const autres = [...new Set(stations.flatMap(s => s.matieres))].filter(m => !choisies.includes(m)).sort((a, b) => a.localeCompare(b, 'fr'));
  const ligne = (m, i) => `<li data-m="${echapper(m)}"${i == null ? '' : ' class="choisie"'}>
    ${i == null ? '' : '<span class="poignee" aria-hidden="true">≡</span>'}
    <label><input type="checkbox" class="matiere" ${i == null ? '' : 'checked'}> ${echapper(m)}</label>
    ${i == null ? '' : `<button data-pas="-1" aria-label="Monter ${echapper(m)}"${i ? '' : ' disabled'}>↑</button>
    <button data-pas="1" aria-label="Descendre ${echapper(m)}"${i < choisies.length - 1 ? '' : ' disabled'}>↓</button>`}</li>`;
  const jours = Array.from({ length: 7 }, (_, i) => plus(lundi, i)).map(d => {
    const l = affectations.filter(a => a.date === d).map(a => parId.get(a.stationId)).filter(Boolean);
    const vide = d >= r.dateEcos || capacite(d, r) === 0;
    const resume = l.length ? `${l.length} stations` : d >= r.dateEcos ? 'après la veille des ECOS' : vide ? 'week-end libre' : 'aucune station';
    return `<details${d === aujourdhui ? ' open' : ''}><summary>${dateLongue(d)} : ${resume}</summary>${l.length ? liste(l) : ''}</details>`;
  }).join('');
  const fin = plan.finPremierPassage;
  return `<dl><dt>Fin du premier passage</dt><dd>${fin ? `${dateLongue(fin)} ${fin.slice(0, 4)}` : 'Non calculable'}</dd>
    <dt>ECOS</dt><dd>${dateLongue(r.dateEcos)} ${r.dateEcos.slice(0, 4)}</dd></dl>
    ${plan.alerte ? '<p class="alerte" role="alert">Alerte : le premier passage dépasse les ECOS. Augmentez le nombre de stations par jour.</p>' : ''}
    <details id="matieres"${ouvert ? ' open' : ''}><summary>Matières et ordre</summary>
      <p class="doux">Les matières cochées passent en premier, dans cet ordre. Les autres suivent.</p>
      <ul id="ordre">${choisies.map(ligne).join('')}${autres.map(m => ligne(m)).join('')}</ul></details>
    <div class="barre"><button data-semaine="-1" aria-label="Semaine précédente">‹</button>
      <strong>${court(lundi)} au ${court(plus(lundi, 6))}</strong>
      <button data-semaine="1" aria-label="Semaine suivante">›</button></div>${jours}
    ${libre === samedi ? '<p><strong>Ce week-end est le week-end libre du mois.</strong></p>'
      : samedi >= aujourdhui && libre >= aujourdhui && samedi < r.dateEcos
        ? `<p><button data-libre="${samedi}">Rendre ce week-end libre</button></p><p class="doux">Remplace celui du ${court(libre)}.</p>` : ''}`;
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
    const { semaine, pas, libre } = b.dataset;
    if (semaine) { decalage += +semaine; rafraichir(); }
    if (libre) modifier(r => r.weekendsLibres = [...r.weekendsLibres.filter(d => !d.startsWith(libre.slice(0, 7))), libre]);
    if (pas) {
      const liste = ordreAffiche(), i = liste.indexOf(b.closest('li').dataset.m);
      [liste[i], liste[i + +pas]] = [liste[i + +pas], liste[i]];
      modifier(r => r.ordreMatieres = liste);
    }
  });

  // Glisser au doigt ou à la souris, par la poignée
  let glisse;
  vue.addEventListener('pointerdown', e => {
    if (!e.target.matches('.poignee')) return;
    glisse = e.target.closest('li');
    e.target.setPointerCapture(e.pointerId);
    // La capture reste sur la liste, qui ne bouge pas pendant le glissement
    glisse.parentElement.setPointerCapture(e.pointerId);
    glisse.classList.add('glisse');
  });
  vue.addEventListener('pointermove', e => {
    if (!glisse) return;
    const cible = document.elementFromPoint(e.clientX, e.clientY)?.closest('#ordre .choisie');
    if (!cible || cible === glisse) return;
    const apres = glisse.compareDocumentPosition(cible) & Node.DOCUMENT_POSITION_FOLLOWING;
    cible[apres ? 'after' : 'before'](glisse);
  });
  const lacher = () => {
    if (!glisse) return;
    glisse.classList.remove('glisse');
    glisse = null;
    const liste = ordreAffiche();
    modifier(r => r.ordreMatieres = liste);
  };
  vue.addEventListener('pointerup', lacher);
  vue.addEventListener('pointercancel', lacher);
}
