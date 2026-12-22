// Saisie d'une note : taper la note, toucher la grille, ou retirer la note
import { ajouter, enregistrer, supprimer, lire, tout } from './db.js';
import { jour } from './seed.js';
import { baremeDe, gainXp } from './stats.js';

export function brancherSaisie(vue, rafraichir, apres) {
  const boite = document.querySelector('#saisie');
  const info = document.querySelector('#info');
  const champNote = boite.querySelector('#note-saisie');
  const btnRetirer = boite.querySelector('#retirer-note');
  let stationId, derniere, ancienne, avantCorrection;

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
      info.dataset.mode = 'note';
      info.querySelector('span').textContent = `Note enregistrée : ${String(note).replace('.', ',')}/20${gain == null ? ' (corrigée)' : ` · +${gain} XP`}`;
      info.querySelector('button').hidden = false;
      info.hidden = false;
      clearTimeout(info._timer);
      info._timer = setTimeout(() => info.hidden = true, 8000);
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
    ancienne = [...existantes].sort((a, b) => `${a.date} ${a.heure}`.localeCompare(`${b.date} ${b.heure}`)).at(-1);
    boite.querySelector('#zone-corriger').hidden = !ancienne;
    const corrige = !!(ancienne && bouton.dataset.modif);
    boite.querySelector('#corriger').checked = corrige;
    if (corrige) boite.querySelector('#commentaire').value = ancienne.commentaire || '';
    boite.showModal();
  });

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
      boite.close();
      try {
        const toutes = await tout('tentatives');
        const aRetirer = toutes.filter(t => t.stationId === stationId);
        for (const t of aRetirer) await supprimer('tentatives', t.id);
        await rafraichir();
        info.dataset.mode = 'note';
        info.querySelector('span').textContent = 'Note retirée : station remise à faire.';
        info.querySelector('button').hidden = true;
        info.hidden = false;
        clearTimeout(info._timer);
        info._timer = setTimeout(() => info.hidden = true, 5000);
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
    if (info.dataset.mode !== 'note') return;
    info.hidden = true;
    clearTimeout(info._timer);
    if (derniere != null) {
      if (avantCorrection) await enregistrer('tentatives', avantCorrection);
      else await supprimer('tentatives', derniere);
      derniere = null;
      await rafraichir();
    }
  });
}
