// Avancement, série, places virtuelles, graphique d'évolution, ordre des matières et célébrations
import { analyser } from './debloque.js';
import { tout, lire, enregistrer } from './db.js';
import { baremeDe, places, serie, atteint, badges, couleurMatiere, moyennesParMatiere, meilleuresNotes } from './stats.js';
import { plus } from './planning.js';
import { jour } from './seed.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const niveauCle = note => note == null ? 'jamais' : note <= 10 ? 'faible' : note <= 15 ? 'moyen' : note <= 18 ? 'bien' : 'top';
const ouvertes = new Set(); // matières dépliées conservées lors des rafraîchissements

function graphiqueNotes(tentatives) {
  const triees = [...tentatives].sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0));
  if (!triees.length) return '<p class="doux">Ajoute une première note pour voir ton évolution.</p>';
  const W = 560, H = 200, padL = 32, padR = 16, padT = 16, padB = 28;
  const cw = W - padL - padR, ch = H - padT - padB;
  const x = i => triees.length === 1 ? padL + cw / 2 : padL + (i / (triees.length - 1)) * cw;
  const y = n => padT + ch - (Math.max(0, Math.min(20, n)) / 20) * ch;
  const pts = triees.map((t, i) => `${x(i).toFixed(1)},${y(t.note).toFixed(1)}`).join(' ');
  const grille = [0, 5, 10, 15, 20].map(v =>
    `<line x1="${padL}" y1="${y(v).toFixed(1)}" x2="${W - padR}" y2="${y(v).toFixed(1)}" class="grid-line"/>` +
    `<text x="${padL - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="axis-lbl">${v}</text>`
  ).join('');
  const points = triees.map((t, i) => {
    const c = t.note <= 10 ? 'var(--faible)' : t.note <= 15 ? 'var(--moyen)' : t.note <= 18 ? 'var(--bien)' : 'var(--top)';
    return `<circle cx="${x(i).toFixed(1)}" cy="${y(t.note).toFixed(1)}" r="4" fill="${c}"><title>${t.date} : ${String(t.note).replace('.', ',')}/20</title></circle>`;
  }).join('');
  const debut = triees[0].date.slice(5).split('-').reverse().join('/');
  const fin = triees.at(-1).date.slice(5).split('-').reverse().join('/');
  return `<div class="graphe-notes"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution des notes">
    ${grille}
    ${triees.length > 1 ? `<polyline points="${pts}" fill="none" stroke="var(--p)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    ${points}
    <text x="${padL}" y="${H - 6}" class="axis-lbl">${debut}</text>
    <text x="${W - padR}" y="${H - 6}" text-anchor="end" class="axis-lbl">${fin}</text>
  </svg></div>`;
}

export function ecranProgression({ stations, tentatives, affectations, reglages }, { echapper }) {
  const barre = (nom, l, couleur) => {
    const n = l.filter(s => s.note != null).length;
    const style = couleur ? ` style="--mc:${couleur}"` : '';
    return `<label${style}>${echapper(nom)} : ${n} sur ${l.length}<progress value="${n}" max="${l.length || 1}"></progress></label>`;
  };
  const best = meilleuresNotes(tentatives);
  const toutesMatieres = [...new Set(stations.flatMap(s => s.matieres))];
  const ordre = reglages.ordreMatieres || [];
  const matieres = [...toutesMatieres].sort((a, b) => {
    const ia = ordre.indexOf(a), ib = ordre.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, 'fr');
  });
  const renduStation = s => {
    const note = best.get(s.id);
    const cle = niveauCle(note);
    const libelleNote = note == null ? 'Pas faite' : `${String(note).replace('.', ',')}/20`;
    const titreHtml = UUID.test(s.id)
      ? `<a class="lien-station" href="https://app.docecos.fr/stations/${echapper(s.id)}" target="_blank" rel="noopener">${echapper(s.titre)} <span class="ouvrir-station" aria-hidden="true">↗</span></a>`
      : `<span class="nom-station">${echapper(s.titre)}</span>`;
    return `<li class="station-matiere">
      ${titreHtml}
      <div class="station-matiere-meta">
        <span class="puce puce-type" style="--c:var(--${echapper(s.type)})">${echapper(s.type)}</span>
        <button type="button" class="puce puce-note saisir" style="--c:var(--${cle})" data-id="${echapper(s.id)}"${note == null ? '' : ' data-modif="1"'} aria-label="Noter ${echapper(s.titre)}">${libelleNote} ✎</button>
      </div>
    </li>`;
  };
  const ligneMatiere = (m, i) => {
    const l = stations.filter(s => s.matieres.includes(m));
    const n = l.filter(s => best.has(s.id)).length;
    const couleur = couleurMatiere(m);
    const estOuverte = ouvertes.has(m);
    const triees = [...l].sort((a, b) => {
      const na = best.get(a.id), nb = best.get(b.id);
      if ((na == null) !== (nb == null)) return na == null ? 1 : -1;
      if (na != null && nb != null && na !== nb) return nb - na;
      return a.titre.localeCompare(b.titre, 'fr');
    });
    const listeHtml = triees.length
      ? `<ul class="liste-stations-matiere">${triees.map(renduStation).join('')}</ul>`
      : '<p class="doux">Aucune station dans cette matière.</p>';
    return `<li class="matiere-ordre${estOuverte ? ' ouvert' : ''}" data-m="${echapper(m)}" style="--mc:${couleur}">
      <div class="matiere-entete">
        <span class="poignee" aria-hidden="true" title="Glisser pour changer l’ordre">≡</span>
        <span class="rang-matiere" aria-hidden="true">${i + 1}</span>
        <div class="matiere-corps">
          <div class="matiere-titre"><span>${echapper(m)}</span><small class="doux">${n} sur ${l.length}</small></div>
          <progress value="${n}" max="${l.length || 1}"></progress>
        </div>
        <button type="button" class="toggle-stations" aria-expanded="${estOuverte}" aria-controls="st-mat-${i}" aria-label="${estOuverte ? 'Masquer' : 'Afficher'} les stations de ${echapper(m)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
        </button>
      </div>
      <div class="matiere-stations" id="st-mat-${i}"${estOuverte ? '' : ' hidden'}>
        ${listeHtml}
      </div>
    </li>`;
  };
  const moyennes = moyennesParMatiere(stations);
  const blocMoyennes = moyennes.length
    ? `<div class="moyennes-matieres">${moyennes.map(m => `<div class="moyenne-ligne" style="--mc:${m.couleur}"><span>${echapper(m.nom)}</span><div class="moyenne-barre"><i style="width:${Math.round((m.moyenne / 20) * 100)}%"></i></div><b>${m.moyenne.toFixed(1).replace('.', ',')}/20</b></div>`).join('')}</div>`
    : '<p class="doux">Pas encore de moyenne par matière.</p>';
  const sr = serie(jour(), affectations, tentatives, reglages);
  const rangActuel = places(tentatives, reglages.rangDepart, baremeDe(reglages));
  const gain = Math.max(0, reglages.rangDepart - rangActuel);
  return `<dl><dt>Série de jours</dt><dd>${sr}</dd>
    <dt>Places virtuelles</dt><dd>${rangActuel.toLocaleString('fr-FR')} <small class="gain-places">(+${gain.toLocaleString('fr-FR')})</small></dd></dl>
    <h2>Évolution des notes</h2>${graphiqueNotes(tentatives)}
    <h2>Moyenne par matière</h2>${blocMoyennes}
    <h2>Badges</h2><div class="badges">${badges(tentatives, sr, { stations, spes: analyser(places(tentatives, reglages.rangDepart, baremeDe(reglages)), Number(reglages.rangDepart)).filter(s => s.nouvelle).length }).map(b => `<span class="badge${b.ok ? ' ok' : ''}"><span aria-hidden="true">${b.ico}</span>${b.nom}<small class="doux">${b.ok ? 'Débloqué' : 'À débloquer'}</small></span>`).join('')}</div>
    <p class="doux"><strong>C'est un jeu, pas une prévision de classement.</strong> <a href="#reglages">Comment sont calculés le niveau, l'XP et le rang ?</a></p>
    <h2>Avancement global</h2>${barre('Stations faites', stations)}
    <h2>Par type</h2>${['PS', 'SS', 'PSS'].map(t => barre(t, stations.filter(s => s.type === t))).join('')}
    <h2>Par matière</h2>
    ${matieres.length
      ? `<p class="doux consigne-ordre">Glisse les matières avec <strong>≡</strong> pour changer leur ordre dans le planning, ou appuie sur la flèche pour voir leurs stations et meilleures notes.</p>
         <ul id="ordre-progression">${matieres.map(ligneMatiere).join('')}</ul>`
      : '<p class="doux">Importe des stations pour voir et classer les matières.</p>'}`;
}

export function brancherProgression(vue, rafraichir) {
  const sauverOrdre = async nouveau => {
    const r = await lire('reglages', 'principal');
    const horsStations = (r.ordreMatieres || []).filter(m => !nouveau.includes(m));
    r.ordreMatieres = [...nouveau, ...horsStations];
    await enregistrer('reglages', r);
    await rafraichir();
  };
  const majRangs = listeEl => {
    listeEl.querySelectorAll('li.matiere-ordre[data-m]').forEach((li, i) => {
      const rang = li.querySelector('.rang-matiere');
      if (rang) rang.textContent = String(i + 1);
    });
  };

  // Déplier / replier la liste des stations d'une matière
  vue.addEventListener('click', e => {
    const b = e.target.closest('.toggle-stations');
    if (!b) return;
    const li = b.closest('li.matiere-ordre[data-m]');
    const panneau = li?.querySelector('.matiere-stations');
    if (!li || !panneau) return;
    const m = li.dataset.m;
    const seraOuvert = !ouvertes.has(m);
    if (seraOuvert) ouvertes.add(m);
    else ouvertes.delete(m);
    li.classList.toggle('ouvert', seraOuvert);
    b.setAttribute('aria-expanded', String(seraOuvert));
    b.setAttribute('aria-label', `${seraOuvert ? 'Masquer' : 'Afficher'} les stations de ${m}`);
    panneau.hidden = !seraOuvert;
  });

  // Glisser au doigt ou à la souris via la poignée ≡
  let glisse = null, listeEl = null, pointerId = null, ordreInitial = null;
  vue.addEventListener('pointerdown', e => {
    const poignee = e.target.closest('#ordre-progression .poignee');
    if (!poignee) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    glisse = poignee.closest('li.matiere-ordre[data-m]');
    listeEl = glisse?.parentElement;
    if (!glisse || !listeEl) return;
    e.preventDefault();
    pointerId = e.pointerId;
    ordreInitial = [...listeEl.querySelectorAll(':scope > li.matiere-ordre[data-m]')].map(li => li.dataset.m).join('\0');
    glisse.classList.add('glisse');
    listeEl.classList.add('en-glissement');
    try { listeEl.setPointerCapture(pointerId); } catch {}
  });
  vue.addEventListener('pointermove', e => {
    if (!glisse || e.pointerId !== pointerId) return;
    e.preventDefault();
    if (e.clientY < 80) scrollBy(0, -10);
    else if (e.clientY > innerHeight - 100) scrollBy(0, 10);
    const autres = [...listeEl.querySelectorAll(':scope > li.matiere-ordre[data-m]')].filter(el => el !== glisse);
    const apres = autres.find(el => {
      const rect = (el.querySelector('.matiere-entete') || el).getBoundingClientRect();
      return e.clientY < rect.top + rect.height / 2;
    });
    if (apres) {
      if (glisse.nextElementSibling !== apres) {
        listeEl.insertBefore(glisse, apres);
        majRangs(listeEl);
      }
    } else if (listeEl.lastElementChild !== glisse) {
      listeEl.appendChild(glisse);
      majRangs(listeEl);
    }
  });
  const lacher = e => {
    if (!glisse || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
    const listeCourante = listeEl, init = ordreInitial, pid = pointerId;
    glisse.classList.remove('glisse');
    listeCourante.classList.remove('en-glissement');
    try { listeCourante.releasePointerCapture(pid); } catch {}
    glisse = null; listeEl = null; pointerId = null; ordreInitial = null;
    const nouveau = [...listeCourante.querySelectorAll(':scope > li.matiere-ordre[data-m]')].map(li => li.dataset.m);
    if (nouveau.join('\0') !== init) {
      navigator.vibrate?.(15);
      sauverOrdre(nouveau).catch(console.error);
    }
  };
  vue.addEventListener('pointerup', lacher);
  vue.addEventListener('pointercancel', lacher);
}

function confettis() {
  const zone = document.createElement('div');
  zone.className = 'confetti';
  zone.setAttribute('aria-hidden', 'true');
  const couleurs = ['#7C3AED', '#DB2777', '#FB7A45', '#FFD166', '#14C8A8', '#2F7FD1'];
  zone.innerHTML = Array.from({ length: 48 }, () => `<i style="--x:${Math.random() * 100}%;--dx:${Math.random() * 160 - 80}px;--r:${Math.random() * 360}deg;--d:${1.6 + Math.random() * 1.4}s;--k:${couleurs[Math.floor(Math.random() * 6)]}"></i>`).join('');
  document.body.append(zone);
  setTimeout(() => zone.remove(), 3200);
}

// Appelée après une note saisie : chaque objectif n'est fêté qu'une fois
export async function feter(stationId) {
  const [stations, tentatives, affectations, memoire, reglages] = await Promise.all(
    [tout('stations'), tout('tentatives'), tout('affectations'), lire('reglages', 'fetes'), lire('reglages', 'principal')]);
  const deja = new Set(memoire?.cles);
  const auj = jour();
  const lundi = plus(auj, -((new Date(auj).getUTCDay() + 6) % 7));
  const dimanche = plus(lundi, 6);
  const gagnes = [];
  const extras = (a, b) => {
    let n = 0;
    for (let d = a; d <= b; d = plus(d, 1)) {
      n += Math.max(0, (reglages.extras?.[d] || 0) - (reglages.retirees?.[d]?.length || 0));
    }
    return n;
  };
  if (atteint(affectations.filter(a => a.date === auj), tentatives, undefined, extras(auj, auj)))
    gagnes.push([`jour:${auj}`, 'Objectif du jour atteint']);
  if (atteint(affectations.filter(a => a.date >= lundi && a.date <= dimanche), tentatives, dimanche, extras(lundi, dimanche)))
    gagnes.push([`semaine:${lundi}`, 'Objectif de la semaine atteint']);
  const faites = new Set(tentatives.map(t => t.stationId));
  for (const m of stations.find(s => s.id === stationId)?.matieres || [])
    if (stations.every(s => !s.matieres.includes(m) || faites.has(s.id))) gagnes.push([`matiere:${m}`, `${m} terminée`]);
  const nouveaux = gagnes.filter(([c]) => !deja.has(c));
  if (!nouveaux.length) return;
  await enregistrer('reglages', { cle: 'fetes', cles: [...deja, ...nouveaux.map(([c]) => c)] });
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calme) confettis();
  const fete = document.createElement('div');
  fete.className = 'fete';
  fete.setAttribute('role', 'status');
  fete.textContent = `🎉 ${nouveaux.map(n => n[1]).join(' · ')}`;
  document.body.append(fete);
  setTimeout(() => fete.remove(), 3500);
}
