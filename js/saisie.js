// Saisie d'une note : toucher la station, puis la note
import { ajouter, supprimer, lire, tout } from './db.js';
import { jour } from './seed.js';

export function brancherSaisie(vue, rafraichir, apres) {
  const boite = document.querySelector('#saisie');
  const info = document.querySelector('#info');
  let stationId, derniere, minuteur;

  vue.addEventListener('click', async e => {
    const bouton = e.target.closest('.saisir');
    if (!bouton) return;
    stationId = bouton.dataset.id;
    const s = await lire('stations', stationId);
    boite.querySelector('h2').textContent = s.titre;
    boite.querySelector('form').reset();
    boite.showModal();
  });

  boite.addEventListener('click', async e => {
    const { note } = e.target.dataset;
    if (e.target.id === 'fermer') boite.close();
    if (note === undefined || !boite.open) return;
    const demi = boite.querySelector('#demi').checked && +note < 20;
    const maintenant = new Date(); // date et heure de l'appareil
    boite.close();
    try {
      const premiere = !(await tout('tentatives')).some(t => t.stationId === stationId);
      derniere = await ajouter('tentatives', {
        stationId, date: jour(maintenant),
        heure: maintenant.toTimeString().slice(0, 5),
        note: +note + (demi ? 0.5 : 0),
        commentaire: boite.querySelector('#commentaire').value.trim(), importee: false
      });
      await rafraichir();
      await apres(stationId);
      const gain = 10 + Math.round(+note + (demi ? 0.5 : 0)) + (premiere ? 15 : 0);
      navigator.vibrate?.(25);
      info.querySelector('span').textContent = `Note enregistrée : ${String(+note + (demi ? 0.5 : 0)).replace('.', ',')}/20 · +${gain} XP`;
      info.hidden = false;
      clearTimeout(minuteur);
      minuteur = setTimeout(() => info.hidden = true, 8000);
    } catch (err) {
      console.error(err);
      alert('La note n’a pas pu être enregistrée.');
    }
  });

  info.querySelector('button').addEventListener('click', async () => {
    info.hidden = true;
    await supprimer('tentatives', derniere);
    await rafraichir();
  });
}
