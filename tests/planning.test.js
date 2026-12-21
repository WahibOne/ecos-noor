import test from 'node:test';
import assert from 'node:assert/strict';
import { planifier, capacite, plus, migrerJoursLibres } from '../js/planning.js';

const R = { dateEcos: '2027-05-19', ordreMatieres: ['B', 'A'], joursLibres: [], stationsParSoir: 4, stationsParJourWeekend: 12 };
const st = (id, type = 'PS', ...m) => ({ id, titre: id, type, matieres: m.length ? m : ['A'] });
const essai = (stationId, date, note) => ({ stationId, date, note });
const lancer = o => planifier({ aujourdhui: '2027-01-04', stations: [], tentatives: [], affectations: [], reglages: R, ...o });
const ids = (p, date) => p.affectations.filter(a => !date || a.date === date).map(a => a.stationId);
const nombreux = n => Array.from({ length: n }, (_, i) => st(`s${String(i).padStart(3, '0')}`));

test('capacités, jours libres et stations supplémentaires', () => {
  assert.equal(capacite('2027-01-04', R), 4);
  assert.equal(capacite('2027-01-23', R), 12);
  assert.equal(capacite('2027-01-30', R), 12);
  const r = { ...R, joursLibres: ['2027-01-06', '2027-01-30'], extras: { '2027-01-04': 1, '2027-01-06': 1 } };
  assert.equal(capacite('2027-01-06', r), 1);
  assert.equal(capacite('2027-01-30', r), 0);
  assert.equal(capacite('2027-01-31', r), 12);
  assert.equal(capacite('2027-01-04', r), 5);
  assert.equal(ids(lancer({ stations: nombreux(30), reglages: r }), '2027-01-04').length, 5);
  assert.equal(ids(lancer({ stations: nombreux(30), reglages: r }), '2027-01-06').length, 1);
});
test('migration : ancien samedi libre du mois -> jours libres', () => {
  const j = migrerJoursLibres({ weekendsLibres: ['2027-01-09'] }, '2027-01-04', '2027-03-10');
  assert.deepEqual(j, ['2027-01-09', '2027-01-10', '2027-02-27', '2027-02-28', '2027-03-27', '2027-03-28'].filter(d => d >= '2027-01-04'));
});
test('ordre des matières et alternance des types', () => {
  const stations = [st('a1'), st('b1', 'PS', 'B'), st('b2', 'PS', 'B'), st('b3', 'SS', 'B'), st('ab', 'PSS', 'A', 'B'), st('z', 'PS', 'Z')];
  assert.deepEqual(ids(lancer({ stations }), '2027-01-04'), ['b1', 'b3', 'ab', 'b2']);
  assert.deepEqual(ids(lancer({ stations }), '2027-01-05'), ['a1', 'z']);
});
test('reprises : note, puis ancienneté, 7 jours minimum', () => {
  const p = lancer({ stations: [st('x'), st('y'), st('z'), st('r')],
    tentatives: [essai('x', '2026-12-01', 15), essai('y', '2026-11-01', 15), essai('z', '2026-12-01', 8), essai('r', '2027-01-01', 2)] });
  assert.deepEqual(ids(p, '2027-01-04'), ['z', 'y', 'x']);
  assert.deepEqual(ids(p, '2027-01-08'), ['r']);
  const dates = p.affectations.filter(a => a.stationId === 'z').map(a => a.date);
  dates.slice(1).forEach((d, i) => assert.ok(d >= plus(dates[i], 7)));
  assert.ok(dates.length > 5);
});
test('retards en tête, capacité respectée', () => {
  const p = lancer({ stations: nombreux(40), affectations: [{ date: '2027-01-01', stationId: 's030', ordre: 0 }] });
  assert.equal(ids(p, '2027-01-04')[0], 's030');
  p.jours.forEach(j => assert.ok(ids(p, j.date).length <= j.capacite));
});
test('liste du jour stable, sauf sans gel', () => {
  const affectations = [{ date: '2027-01-04', stationId: 's007', ordre: 0 }];
  assert.deepEqual(ids(lancer({ stations: nombreux(9), affectations, figer: true }), '2027-01-04'), ['s007']);
  assert.equal(ids(lancer({ stations: nombreux(9), affectations }), '2027-01-04').length, 4);
});
test('une station seulement importée ne reste pas dans la liste du jour', () => {
  const stations = nombreux(9);
  const affectations = [{ date: '2027-01-04', stationId: 's000', ordre: 0 }, { date: '2027-01-04', stationId: 's001', ordre: 1 }];
  const tentatives = [{ stationId: 's000', date: '2027-01-04', note: 12, importee: true }, { stationId: 's001', date: '2027-01-04', note: 14 }];
  for (const figer of [true, false]) {
    const jour = ids(lancer({ stations, affectations, tentatives, figer }), '2027-01-04');
    assert.ok(!jour.includes('s000'));
    assert.ok(jour.includes('s001'));
    assert.equal(jour.length, 4);
  }
});
test('alerte si le premier passage dépasse les ECOS', () => {
  const p = lancer({ stations: nombreux(30), reglages: { ...R, dateEcos: '2027-01-06' } });
  assert.equal(p.alerte, true);
  assert.ok(p.finPremierPassage >= '2027-01-06');
  assert.equal(lancer({ stations: nombreux(8) }).finPremierPassage, '2027-01-05');
});
