// Connexion Google et synchronisation Supabase. L'application reste utilisable hors ligne.
import { tout, enregistrer, supprimer } from './db.js';
import { fusionner, fusionnerObjets, canon } from './fusion.js';

const client = window.supabase.createClient('https://wvoqenrhhfnlanhchidd.supabase.co',
  'sb_publishable_TNkzVkZgPAdrDJos7-g_9g_sCO2UwTg', { auth: { flowType: 'pkce' } });

const verifier = ({ data, error }) => { if (error) throw error; return data; };
async function lireTable(table, ordre) {
  const lignes = [];
  for (;;) {
    let q = client.from(table).select('*');
    for (const c of ordre) q = q.order(c);
    const page = verifier(await q.range(lignes.length, lignes.length + 999));
    if (quitte) throw new Error('Déconnexion en cours.');
    lignes.push(...page);
    if (page.length < 1000) return lignes;
  }
}
const paquets = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));

const champs = (o, noms) => Object.fromEntries(noms.map(n => [n, o[n]]));
const STATION = ['id', 'titre', 'type', 'matieres', 'sdd', 'domaines'];
const PARTAGES = ['principal', 'planning', 'fetes'];

const TABLES = [
  { nom: 'stations', ordre: ['id'], cle: r => r.id,
    versLigne: o => champs(o, STATION), versLocal: r => champs(r, STATION), cleLocale: o => o.id },
  { nom: 'tentatives', ordre: ['id'], cle: r => r.id,
    versLigne: t => ({ id: t.uid, station_id: t.stationId, date: t.date, heure: t.heure ?? null, note: +t.note,
      commentaire: t.commentaire || '', importee: !!t.importee, mode: t.mode ?? null }),
    versLocal: (r, ancien) => ({ ...(ancien && { id: ancien.id }), uid: r.id, stationId: r.station_id, date: r.date,
      ...(r.heure && { heure: r.heure }), note: +r.note, commentaire: r.commentaire, importee: r.importee,
      ...(r.mode && { mode: r.mode }) }),
    cleLocale: o => o.id },
  { nom: 'affectations', ordre: ['date', 'station_id'], cle: r => `${r.date}|${r.station_id}`,
    versLigne: a => ({ date: a.date, station_id: a.stationId, ordre: a.ordre }),
    versLocal: r => ({ date: r.date, stationId: r.station_id, ordre: r.ordre }),
    cleLocale: o => [o.date, o.stationId] },
  { nom: 'reglages', ordre: ['cle'], cle: r => r.cle,
    versLigne: o => ({ cle: o.cle, valeur: o }), versLocal: r => r.valeur, cleLocale: o => o.cle }
];

// Les réglages se fusionnent champ par champ : deux appareils qui changent des choses différentes ne s'écrasent pas
async function synchroniserReglages(t, base, locaux, serveur) {
  const loc = new Map(locaux.map(o => [o.cle, o])), srv = new Map(serveur.map(r => [r.cle, r.valeur]));
  const nouvelleBase = {}, envoyer = [];
  let change = false;
  for (const cle of new Set([...loc.keys(), ...srv.keys()])) {
    const l = loc.get(cle), d = srv.get(cle);
    const avant = base?.[cle] ? JSON.parse(base[cle]).valeur : undefined;
    const fusion = fusionnerObjets(l, d, avant);
    if (fusion === undefined) continue;
    if (canon(fusion) !== canon(d)) envoyer.push({ cle, valeur: fusion });
    if (canon(fusion) !== canon(l)) { await enregistrer(t.nom, fusion); change = true; }
    nouvelleBase[cle] = canon({ cle, valeur: fusion });
  }
  for (const p of paquets(envoyer, 500)) verifier(await client.from(t.nom).upsert(p));
  return { base: nouvelleBase, change };
}

async function synchroniserTable(t, base) {
  const serveur = (await lireTable(t.nom, t.ordre)).map(r => t.versLigne(t.versLocal(r)));
  let locaux = await tout(t.nom);
  if (t.nom === 'reglages') locaux = locaux.filter(o => PARTAGES.includes(o.cle) || o.cle.startsWith('fiche:'));
  // Première connexion de cet appareil : si le serveur a des données, elles remplacent celles de l'appareil
  if (!base && serveur.length) {
    const aRemplacer = t.nom === 'reglages' ? new Set(serveur.map(r => r.cle)) : null;
    for (const o of locaux) if (!aRemplacer || aRemplacer.has(o.cle)) await supprimer(t.nom, t.cleLocale(o));
    locaux = aRemplacer ? locaux.filter(o => !aRemplacer.has(o.cle)) : [];
  }
  if (t.nom === 'tentatives') {
    for (const o of locaux) if (!o.uid) { o.uid = crypto.randomUUID(); await enregistrer(t.nom, o); }
    // Notes importées en double sur deux appareils : on garde celle du serveur
    const connues = new Set(serveur.map(r => r.id));
    const importees = new Set(serveur.filter(r => r.importee).map(r => r.station_id));
    for (const o of [...locaux]) if (o.importee && !connues.has(o.uid) && importees.has(o.stationId)) {
      await supprimer(t.nom, o.id);
      locaux.splice(locaux.indexOf(o), 1);
    }
  }
  if (t.nom === 'reglages') return synchroniserReglages(t, base, locaux, serveur);
  const parCle = new Map(locaux.map(o => [t.cle(t.versLigne(o)), o]));
  const r = fusionner(new Map([...parCle].map(([k, o]) => [k, t.versLigne(o)])),
    new Map(serveur.map(x => [t.cle(x), x])), base || {});

  for (const p of paquets(r.envoyer, 500)) verifier(await client.from(t.nom).upsert(p));
  if (t.nom === 'affectations') {
    for (const date of new Set(r.effacer.map(x => x.date)))
      verifier(await client.from(t.nom).delete().eq('date', date)
        .in('station_id', r.effacer.filter(x => x.date === date).map(x => x.station_id)));
  } else {
    const colonne = t.nom === 'reglages' ? 'cle' : 'id';
    for (const p of paquets(r.effacer.map(t.cle), 100)) verifier(await client.from(t.nom).delete().in(colonne, p));
  }
  for (const x of r.ecrire) await enregistrer(t.nom, t.versLocal(x, parCle.get(t.cle(x))));
  for (const x of r.retirer) await supprimer(t.nom, t.cleLocale(parCle.get(t.cle(x))));
  return { base: r.base, change: r.ecrire.length + r.retirer.length > 0 };
}

// Dernier compte connecté sur cet appareil ({ id, email }) : sert à l'affichage et à protéger les données locales
const lireCompte = () => { try { return JSON.parse(localStorage.getItem('ecos-compte')) || {}; } catch { return {}; } };
const CLE_SESSION = 'sb-wvoqenrhhfnlanhchidd-auth-token';
// La session enregistrée reste là hors ligne, même quand son jeton d'accès a expiré
export function etatCompte() {
  try { return { email: JSON.parse(localStorage.getItem(CLE_SESSION))?.user?.email || '' }; } catch { return { email: '' }; }
}
let quitte = false; // déconnexion en cours : une réponse reçue sans session ne doit rien effacer ici
const delai = (promesse, ms) => Promise.race([promesse, new Promise(ok => setTimeout(() => ok(false), ms))]);

function marquer(statut) {
  document.documentElement.dataset.sync = statut;
  const texte = document.querySelector('#sync-statut-texte');
  if (texte) texte.textContent = { ok: 'À jour', cours: 'Synchronisation…', erreur: 'Erreur' }[statut];
}

export async function brancherSync(rafraichir) {
  const zone = document.querySelector('#sync');
  const etat = zone.querySelector('span'), bouton = zone.querySelector('button');
  let session, enCours, minuteur, deconnexion = false;

  const accueil = document.querySelector('#accueil');
  const connecter = async () => {
    if (!navigator.onLine) {
      accueil.querySelector('#accueil-info').textContent = etat.textContent = 'Pas de connexion internet. Réessaie une fois en ligne.';
      return;
    }
    const { error } = await client.auth.signInWithOAuth({ provider: 'google',
      options: { redirectTo: location.origin + location.pathname } });
    if (error) accueil.querySelector('#accueil-info').textContent = etat.textContent = error.message;
  };
  accueil.querySelector('#google').addEventListener('click', connecter);

  // Renvoie true si tout a été synchronisé
  function synchroniser() {
    if (!session) return Promise.resolve(false);
    return enCours ||= executer().finally(() => { enCours = null; });
  }
  async function executer() {
    etat.textContent = 'Synchronisation…';
    marquer('cours');
    try {
      if (!verifier(await client.rpc('is_allowed'))) {
        await client.auth.signOut();
        session = null;
        localStorage.removeItem('ecos-connecte');
        accueil.hidden = false;
        bouton.textContent = 'Se connecter avec Google';
        accueil.querySelector('#accueil-info').textContent = 'Ce compte n’est pas autorisé. Choisis-en un autre.';
        throw new Error('Ce compte n’est pas autorisé.');
      }
      // Un autre compte mélangerait ou effacerait les données de l'appareil : on refuse
      const connu = lireCompte();
      if (connu.id && connu.id !== session.user.id) {
        await client.auth.signOut({ scope: 'local' });
        session = null;
        localStorage.removeItem('ecos-connecte');
        accueil.hidden = false;
        bouton.textContent = 'Se connecter avec Google';
        const message = `Cet appareil contient les données de ${connu.email}. Connecte-toi avec ce compte.`;
        accueil.querySelector('#accueil-info').textContent = message;
        throw new Error(message);
      }
      localStorage.setItem('ecos-compte', JSON.stringify({ id: session.user.id, email: session.user.email }));
      const memoire = JSON.parse(localStorage.getItem('ecos-sync') || '{}');
      let change = false;
      for (const t of TABLES) {
        const r = await synchroniserTable(t, memoire[t.nom]);
        memoire[t.nom] = r.base;
        localStorage.setItem('ecos-sync', JSON.stringify(memoire));
        change ||= r.change;
      }
      etat.textContent = 'Synchronisé';
      zone.hidden = true;
      marquer('ok');
      if (change && !document.querySelector('dialog[open]')) await rafraichir();
      return true;
    } catch (e) {
      console.error(e);
      zone.hidden = !!session;
      marquer('erreur');
      etat.textContent = `Non synchronisé : ${e.message}`;
      return false;
    }
  }
  const bientot = () => { clearTimeout(minuteur); if (!deconnexion) minuteur = setTimeout(synchroniser, 3000); };

  // Déconnexion : confirmation, synchronisation, puis retour à l'accueil. Les données locales restent.
  const boite = document.querySelector('#deconnexion');
  const texte = boite.querySelector('p'), oui = boite.querySelector('#deconnexion-oui'), non = boite.querySelector('#deconnexion-non');
  let forcer = false, tentative = 0;
  document.addEventListener('click', e => {
    if (e.target.id !== 'se-deconnecter') return;
    forcer = false;
    texte.textContent = 'Tes données restent sur cet appareil. Il faudra internet pour te reconnecter et les retrouver.';
    oui.textContent = 'Se déconnecter';
    oui.disabled = false;
    boite.showModal();
  });
  non.addEventListener('click', () => boite.close());
  boite.addEventListener('close', () => { tentative++; deconnexion = false; });
  boite.addEventListener('cancel', e => quitte && e.preventDefault());
  oui.addEventListener('click', async () => {
    const numero = ++tentative;
    deconnexion = true;
    clearTimeout(minuteur);
    oui.disabled = true;
    if (!forcer) {
      texte.textContent = 'Synchronisation avant la déconnexion…';
      const reussi = navigator.onLine && await delai((async () => {
        await enCours; // une synchro déjà lancée peut avoir manqué les derniers changements
        session ||= (await client.auth.getSession()).data.session;
        return synchroniser();
      })(), 15000);
      if (numero !== tentative) return; // annulé entre-temps
      if (!reussi) {
        forcer = true;
        texte.textContent = `${navigator.onLine ? 'La synchronisation a échoué.' : 'Tu es hors ligne.'} Tes derniers changements ne sont peut-être pas sauvegardés en ligne. Si tu te déconnectes, ils restent sur cet appareil, mais tu ne pourras plus ouvrir l’application avant de te reconnecter avec internet.`;
        oui.textContent = 'Se déconnecter quand même';
        oui.disabled = false;
        return;
      }
    }
    non.disabled = true;
    quitte = true;
    try { await delai(client.auth.signOut({ scope: 'local' }), 4000); } catch (e) { console.error(e); }
    // Hors ligne, Supabase peut garder la session : on l'enlève nous-mêmes
    localStorage.removeItem(CLE_SESSION);
    localStorage.removeItem('ecos-connecte');
    location.hash = '';
    location.reload();
  });

  bouton.addEventListener('click', async () => {
    return session ? synchroniser() : connecter();
  });
  addEventListener('online', synchroniser);
  document.addEventListener('visibilitychange', bientot);
  for (const type of ['click', 'change']) document.addEventListener(type, e => zone.contains(e.target) || bientot());

  session = (await client.auth.getSession()).data.session;
  zone.hidden = !!session;
  if (location.hash === '#reglages') await rafraichir();
  if (session) { localStorage.setItem('ecos-connecte', '1'); accueil.hidden = true; }
  bouton.textContent = session ? 'Synchroniser' : 'Se connecter avec Google';
  await synchroniser();
}
