import { test } from 'node:test';
import assert from 'node:assert';
import { fusionner, fusionnerObjets, canon } from '../js/fusion.js';

test('ajouts, suppressions, appareil vidé', () => {
  const a = { n: 1 }, b = { n: 2 };
  assert.equal(fusionner(new Map([['a', a]]), new Map(), {}).envoyer.length, 1);
  const s = fusionner(new Map([['a', a]]), new Map([['a', a], ['b', b]]), { a: canon(a), b: canon(b) });
  assert.deepEqual(s.effacer, [b]);
  const vide = fusionner(new Map(), new Map([['a', a]]), { a: canon(a) });
  assert.equal(vide.effacer.length, 0);
  assert.equal(vide.ecrire.length, 1);
});

test('réglages : deux appareils qui changent des champs différents ne s’écrasent pas', () => {
  const avant = { dateEcos: '2027-05-19', stationsParSoir: 4, extras: { '2027-01-05': 1 } };
  const local = { ...avant, stationsParSoir: 5 };                              // téléphone
  const distant = { ...avant, dateEcos: '2027-05-20', extras: { '2027-01-05': 1, '2027-01-06': 2 } }; // ordinateur
  assert.deepEqual(fusionnerObjets(local, distant, avant),
    { dateEcos: '2027-05-20', stationsParSoir: 5, extras: { '2027-01-05': 1, '2027-01-06': 2 } });
});
test('réglages : même champ modifié des deux côtés, le serveur gagne ; suppression locale conservée', () => {
  const avant = { a: 1, b: 2 };
  assert.deepEqual(fusionnerObjets({ a: 3, b: 2 }, { a: 4, b: 2 }, avant), { a: 4, b: 2 });
  assert.deepEqual(fusionnerObjets({ a: 1 }, { a: 1, b: 2 }, avant), { a: 1 });
  assert.deepEqual(fusionnerObjets({ a: 1, b: 2 }, { a: 1, b: 2, c: 3 }, avant), { a: 1, b: 2, c: 3 });
  assert.deepEqual(fusionnerObjets({ x: 1 }, { y: 2 }, undefined), { x: 1, y: 2 }); // pas d'historique : on réunit
});
