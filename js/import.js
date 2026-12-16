// Import des stations : lecture du fichier, comparaison, écriture. Aucun accès réseau.
import { tout, lire, importer } from './db.js';
import { jour } from './seed.js';

const COLONNES = ['id', 'titre', 'type', 'matieres', 'sdd', 'domaines', 'statut', 'meilleure_note'];
const LIEN = /\/stations\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/;
const LISTES = ['matieres', 'sdd', 'domaines'];

// Portage de docecos_parser.py : chaque station est une carte <a href=".../stations/<id>">
function lireHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const lignes = [];
  for (const a of doc.querySelectorAll('a[href]')) {
    const id = a.getAttribute('href').match(LIEN)?.[1];
    if (!id) continue;
    const s = { id, titre: '', type: '', statut: '', meilleure_note: '' };
    const matieres = [], sdd = [], domaines = [];
    const textes = doc.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    for (let n; (n = textes.nextNode());) {
      const el = n.parentElement.closest('div,h2');
      const t = n.data.trim();
      if (!t || !el || !a.contains(el)) continue;
      const classes = el.getAttribute('class') || '';
      let m;
      if (el.tagName === 'H2') s.titre += n.data;
      else if (['SS', 'PS', 'PSS'].includes(t)) s.type = t;
      else if (t === 'Fait' || t === 'À faire') s.statut = t === 'Fait' ? 'faite' : 'à faire';
      else if (t.startsWith('SDD')) { if (t.slice(3).trim()) sdd.push(t.slice(3).trim()); }
      else if (classes.includes('bg-brand-lavande')) matieres.push(t);
      else if (t === 'Annale' || classes.includes('ring-brand-violet')) domaines.push(t);
      else if ((m = t.match(/^([\d,.]+)\s*\/\s*20$/))) s.meilleure_note = m[1];
    }
    s.titre = s.titre.trim();
    if (s.titre) lignes.push({ ...s, matieres: matieres.join('|'), sdd: sdd.join('|'), domaines: domaines.join('|') });
  }
  return lignes;
}

function lireCSV(texte) {
  const rangs = [];
  let rang = [], champ = '', guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c !== '"') champ += c;
      else if (texte[i + 1] === '"') { champ += '"'; i++; }
      else guillemets = false;
    } else if (c === '"' && !champ) guillemets = true;
    else if (c === ';') { rang.push(champ); champ = ''; }
    else if (c === '\n') { rangs.push([...rang, champ]); rang = []; champ = ''; }
    else if (c !== '\r') champ += c;
  }
  if (champ || rang.length) rangs.push([...rang, champ]);
  const entetes = (rangs.shift() || []).map(e => e.trim().toLowerCase());
  const manquantes = COLONNES.filter(c => !entetes.includes(c));
  if (manquantes.length) throw new Error(`Colonnes manquantes : ${manquantes.join(', ')}`);
  return rangs.map((r, i) => ({ ligne: i + 2, ...Object.fromEntries(entetes.map((e, j) => [e, (r[j] || '').trim()])) }))
    .filter(o => COLONNES.some(c => o[c]));
}

async function lireFichier(fichier) {
  const nom = fichier.name.toLowerCase();
  if (nom.endsWith('.csv')) {
    const octets = await fichier.arrayBuffer();
    try { return lireCSV(new TextDecoder('utf-8', { fatal: true }).decode(octets)); }
    catch (e) {
      if (!(e instanceof TypeError)) throw e;
      return lireCSV(new TextDecoder('windows-1252').decode(octets)); // CSV réenregistré par Excel
    }
  }
  let pages;
  if (nom.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(fichier);
    pages = await Promise.all(Object.values(zip.files)
      .filter(f => !f.dir && /\.html?$/i.test(f.name) && !/(^|\/)(__MACOSX|\._)/.test(f.name))
      .map(f => f.async('string')));
  } else pages = [await fichier.text()];
  const lignes = [...new Map(pages.flatMap(lireHTML).map(s => [s.id, s])).values()];
  if (!lignes.length) throw new Error('Aucune station trouvée : la structure de la page a peut-être changé.');
  return lignes;
}

const cle = s => `${s.type}|${s.titre.normalize('NFC').toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')}`;

export async function preparer(fichier) {
  const lignes = await lireFichier(fichier);
  const [stations, tentatives] = await Promise.all([tout('stations'), tout('tentatives')]);
  const existantes = new Map(stations.map(s => [s.id, s]));
  const titres = new Map(stations.map(s => [cle(s), s.id]));
  const notees = new Set(tentatives.map(t => t.stationId));
  const vus = new Set();
  const r = { nouvelles: [], modifiees: [], identiques: [], doublons: [], erreurs: [], notes: [] };

  for (const l of lignes) {
    const type = (l.type || '').toUpperCase();
    const texteNote = (l.meilleure_note || '').trim();
    const note = Number(texteNote.replace(',', '.'));
    const probleme = !l.id ? 'id manquant' : vus.has(l.id) ? 'id en double dans le fichier'
      : !l.titre ? 'titre manquant' : !['PS', 'SS', 'PSS'].includes(type) ? `type invalide « ${type} »`
      : !(note >= 0 && note <= 20) ? `note invalide « ${texteNote} »` : '';
    if (probleme) {
      r.erreurs.push({ titre: l.titre || l.id || 'Sans titre', detail: (l.ligne ? `ligne ${l.ligne}, ` : '') + probleme });
      continue;
    }
    vus.add(l.id);
    const ancienne = existantes.get(l.id);
    const s = { ...ancienne, id: l.id, titre: l.titre, type };
    // Un champ vide dans le fichier n'efface pas une valeur déjà connue
    for (const c of LISTES) {
      const v = (l[c] || '').split('|').map(x => x.trim()).filter(Boolean);
      s[c] = v.length ? v : ancienne?.[c] || [];
    }
    let categorie = 'nouvelles';
    if (ancienne) {
      const ecarts = ['titre', 'type', ...LISTES].filter(c => JSON.stringify(s[c]) !== JSON.stringify(ancienne[c]));
      categorie = ecarts.length ? 'modifiees' : 'identiques';
      s.detail = ecarts.join(', ');
    } else if (titres.has(cle(s))) categorie = 'doublons';
    titres.set(cle(s), s.id);
    r[categorie].push(s);
    if (note > 0 && !notees.has(s.id))
      r.notes.push({ stationId: s.id, date: jour(), note, commentaire: '', importee: true });
  }
  return r;
}

export async function valider(r, avecDoublons) {
  const stations = [...r.nouvelles, ...r.modifiees, ...(avecDoublons ? r.doublons : [])]
    .map(({ detail, ...s }) => s);
  const ignorees = new Set(avecDoublons ? [] : r.doublons.map(s => s.id));
  const reglages = await lire('reglages', 'principal');
  const ajoutees = await importer(stations, r.notes.filter(t => !ignorees.has(t.stationId)), reglages);
  return `${stations.length} stations enregistrées, ${ajoutees} notes importées.`;
}
