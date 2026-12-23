import { test } from 'node:test';
import assert from 'node:assert';
import { dernierEssai, corrigerParDefaut } from '../js/essais.js';

const e = (id, date, heure, stationId = 'x') => ({ id, date, heure, stationId, note: 12 });

test('« Modifier la note » : corriger d’office seulement si le dernier essai date d’aujourd’hui', () => {
  assert.equal(corrigerParDefaut(e(1, '2027-01-02'), '2027-01-04'), false); // avant-hier : nouvel essai
  assert.equal(corrigerParDefaut(e(1, '2027-01-03'), '2027-01-04'), false);
  assert.equal(corrigerParDefaut(e(1, '2027-01-04'), '2027-01-04'), true);
  assert.equal(corrigerParDefaut(undefined, '2027-01-04'), false);
});
test('dernier essai : date, puis heure, même si la synchro a changé l’ordre des identifiants', () => {
  const essais = [e(3, '2027-01-04', '09:00'), e(2, '2027-01-04', '20:00'), e(4, '2027-01-04'),
    e(9, '2027-01-01', '23:00'), e(10, '2027-01-05', '08:00', 'autre')];
  assert.equal(dernierEssai(essais, 'x').id, 2);
  assert.equal(dernierEssai(essais, 'absente'), undefined);
});
