// Saisie d'une note : taper la note, toucher la grille, ou retirer la note
import { ajouter, enregistrer, supprimer, lire, tout } from './db.js';
import { jour } from './seed.js';
import { baremeDe, gainXp } from './stats.js';
import { dernierEssai, corrigerParDefaut } from './essais.js';

export function brancherSaisie(vue, rafraichir, apres) {
  const boite = document.querySelector('#saisie');
  const info = document.querySelector('#info');
  const champNote = boite.querySelector('#note-saisie');
  const btnRetirer = boite.querySelector('#retirer-note');
  let stationId, derniere, ancienne, avantCorrection, retiree;
  const confirmation = boite.querySelector('#confirmer-retrait');
  const champCommentaire = boite.querySelector('#commentaire');
  const annoncer = (mode, message, annulable = true) => {
    info.dataset.mode = mode;
    info.querySelector('span').textContent = message;
    info.querySelector('button').hidden = !annulable;
    info.hidden = false;
    clearTimeout(info._timer);
    info._timer = setTimeout(() => info.hidden = true, 8000);
  };

  async function enregistrerNote(valeur) {
    const note = Math.min(20, Math.max(0, Math.round(valeur * 100) / 100)); // deux décimales, comme DocECOS
    const maintenant = new Date(); // date et heure de l'appareil
    boite.close();
    try {
      const premiere = !(await tout('tentatives')).some(t => t.stationId === stationId);
      const corriger = ancienne && boite.querySelector('#corriger').checked;
      avantCorrection = corriger ? ancienne : null;
      if (corriger) {
        await enregistrer('tentatives', { ...ancienne, note, commentaire: boite.querySelector('#commentaire').value.trim(), importee: false });
        derniere = ancienne.id;
      } else derniere = await ajouter('tentatives', {
        stationId, date: jour(maintenant),
        heure: maintenant.toTimeString().slice(0, 5),
        note,
        commentaire: boite.querySelector('#commentaire').value.trim(), importee: false
      });
      await rafraichir();
      await apres(stationId);
      const bareme = baremeDe(await lire('reglages', 'principal'));
      const gain = corriger ? null : gainXp(note, premiere, bareme);
      navigator.vibrate?.(25);
      annoncer('note', `Note enregistrée : ${String(note).replace('.', ',')}/20${gain == null ? ' (corrigée)' : ` · +${gain} XP`}`);
    } catch (err) {
      console.error(err);
      alert('La note n’a pas pu être enregistrée.');
    }
  }

  vue.addEventListener('click', async e => {
    const bouton = e.target.closest('.saisir');
    if (!bouton) return;
    stationId = bouton.dataset.id;
    const [s, toutes] = await Promise.all([lire('stations', stationId), tout('tentatives')]);
    const existantes = toutes.filter(t => t.stationId === stationId);
    boite.querySelector('h2').textContent = s.titre;
    boite.querySelector('form').reset();
    if (btnRetirer) btnRetirer.hidden = existantes.length === 0;
    ancienne = dernierEssai(existantes, stationId);
    boite.querySelector('#zone-corriger').hidden = !ancienne;
    const corrige = !!bouton.dataset.modif && corrigerParDefaut(ancienne, jour());
    boite.querySelector('#corriger').checked = corrige;
    if (corrige) champCommentaire.value = ancienne.commentaire || '';
    demanderConfirmation(false);
    boite.showModal();
  });

  // Cocher « Corriger » à la main reprend l'ancien commentaire (sinon il serait effacé)
  boite.querySelector('#corriger').addEventListener('change', e => {
    const texte = ancienne?.commentaire || '';
    if (e.target.checked && !champCommentaire.value) champCommentaire.value = texte;
    else if (!e.target.checked && champCommentaire.value === texte) champCommentaire.value = '';
  });

  function demanderConfirmation(oui) {
    btnRetirer.textContent = oui ? 'Confirmer le retrait' : 'Retirer la note';
    confirmation.hidden = !oui;
    if (oui) confirmation.textContent = `Retirer uniquement le dernier essai (${ancienne.date.split('-').reverse().join('/')} : ${String(ancienne.note).replace('.', ',')}/20) ? Les essais plus anciens sont conservés.`;
    if (oui) btnRetirer.scrollIntoView({ block: 'nearest' }); // bouton visible sur téléphone
  }

  boite.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const raw = (champNote?.value || '').replace(',', '.').trim();
    if (!raw) return;
    const val = Number(raw);
    if (Number.isNaN(val) || val < 0 || val > 20) {
      champNote?.focus();
      return;
    }
    enregistrerNote(val);
  });

  boite.addEventListener('click', async e => {
    if (e.target.id === 'fermer') { boite.close(); return; }
    if (e.target.id === 'valider-note') {
      const raw = (champNote?.value || '').replace(',', '.').trim();
      const val = Number(raw);
      if (!raw || Number.isNaN(val) || val < 0 || val > 20) {
        champNote?.focus();
        return;
      }
      await enregistrerNote(val);
      return;
    }
    if (e.target.id === 'retirer-note') {
      if (confirmation.hidden) { demanderConfirmation(true); return; }
      boite.close();
      try {
        const dernier = dernierEssai(await tout('tentatives'), stationId);
        if (!dernier) return;
        await supprimer('tentatives', dernier.id);
        retiree = dernier;
        await rafraichir();
        const reste = dernierEssai(await tout('tentatives'), stationId);
        annoncer('retrait-note', reste ? 'Dernier essai retiré : le précédent compte à nouveau.' : 'Note retirée : station remise à faire.');
      } catch (err) {
        console.error(err);
        alert('Impossible de retirer la note.');
      }
      return;
    }
    const { note } = e.target.dataset;
    if (note === undefined || !boite.open) return;
    const demi = boite.querySelector('#demi').checked && +note < 20;
    await enregistrerNote(+note + (demi ? 0.5 : 0));
  });

  info.querySelector('button').addEventListener('click', async () => {
    const { mode } = info.dataset;
    if (mode !== 'note' && mode !== 'retrait-note') return;
    info.hidden = true;
    clearTimeout(info._timer);
    if (mode === 'retrait-note') {
      if (!retiree) return;
      const essai = retiree;
      retiree = null;
      await enregistrer('tentatives', essai); // même identifiant : la synchro retrouve le même essai
      await rafraichir();
    } else if (derniere != null) {
      if (avantCorrection) await enregistrer('tentatives', avantCorrection);
      else await supprimer('tentatives', derniere);
      derniere = null;
      await rafraichir();
    }
  });
}
