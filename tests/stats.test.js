import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliser, places, serie } from '../js/stats.js';

const t = (stationId, date, note = 12) => ({ stationId, date, note });

test('recherche sans accents', () => assert.equal(normaliser('Œdème à l’hôpital'), "oedeme a l'hopital"));
test('places : meilleure note par station', () => assert.equal(
  places([t('a', 'x', 8), t('a', 'x', 19), t('b', 'x', 18), t('c', 'x', 15), t('d', 'x', 10)], 7000), 6991));
test('série : le week-end libre ne casse pas', () => {
  const r = { weekendsLibres: [], stationsParSoir: 4, stationsParJourWeekend: 12 };
  const jours = ['2027-01-29', '2027-02-01'];
  const affectations = jours.map(date => ({ date, stationId: date }));
  assert.equal(serie('2027-02-01', affectations, jours.map(d => t(d, d)), r), 2);
  assert.equal(serie('2027-02-02', affectations, jours.map(d => t(d, d)), r), 2);
});
