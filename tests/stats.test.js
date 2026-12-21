import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliser, places, serie, xp, niveauXp, badges, atteint, meilleuresNotes, baremeDe, gainPlaces, gainXp, seuilNiveau, BAREME_DEFAUT } from '../js/stats.js';

const t = (stationId, date, ...reste) => ({ stationId, date, note: reste.length ? reste[0] : 12 });

test('recherche sans accents', () => assert.equal(normaliser('Œdème à l’hôpital'), "oedeme a l'hopital"));
test('places : meilleure note par station', () => assert.equal(
  places([t('a', 'x', 8), t('a', 'x', 19), t('b', 'x', 18), t('c', 'x', 15), t('d', 'x', 10)], 7000), 6991));
test('série : le week-end libre ne casse pas', () => {
  const r = { joursLibres: ['2027-01-30', '2027-01-31'], stationsParSoir: 4, stationsParJourWeekend: 12 };
  const jours = ['2027-01-29', '2027-02-01'];
  const affectations = jours.map(date => ({ date, stationId: date }));
  assert.equal(serie('2027-02-01', affectations, jours.map(d => t(d, d)), r), 2);
  assert.equal(serie('2027-02-02', affectations, jours.map(d => t(d, d)), r), 2);
});
test('série : dateDepart et stations retirées', () => {
  const r = { dateDepart: '2027-01-03', joursLibres: [], retirees: { '2027-01-04': ['s1'], '2027-01-05': ['a', 'b', 'c', 'd'] }, extras: { '2027-01-04': 1 }, stationsParSoir: 4, stationsParJourWeekend: 12 };
  const affectations = [
    { date: '2027-01-02', stationId: 'avant' },
    { date: '2027-01-03', stationId: 'j3' },
    { date: '2027-01-04', stationId: 'j4a' },
    { date: '2027-01-04', stationId: 'j4b' }
  ];
  assert.equal(serie('2027-01-06', affectations, [t('j3', '2027-01-03'), t('j4a', '2027-01-04'), t('j4b', '2027-01-04')], r), 2);
  assert.equal(serie('2027-01-06', affectations, [t('j3', '2027-01-03'), t('j4a', '2027-01-04')], r), 0);
});
test('objectif : une station supplémentaire est facultative', () => {
  const prevues = ['a', 'b', 'c'].map(stationId => ({ date: '2027-01-04', stationId }));
  const faites = ['a', 'b'].map(x => t(x, '2027-01-04'));
  assert.equal(atteint(prevues, faites), false);
  assert.equal(atteint(prevues, faites, undefined, 1), true);
  assert.equal(atteint(prevues.slice(0, 1), [], undefined, 1), false);
});
test('xp, niveaux et badges', () => {
  assert.equal(xp([t('a', 'x', 14), t('a', 'x', 16), t('b', 'x', 10)]), 100);
  assert.deepEqual(niveauXp(0), { n: 1, pct: 0, reste: 60 });
  assert.equal(niveauXp(60).n, 2);
  assert.equal(badges([t('a', 'x', 20)], 0).filter(b => b.ok).length, 2);
});
test('meilleuresNotes : garde le maximum par station y compris 0 et ignore null', () => {
  const m = meilleuresNotes([
    t('a', '2027-01-01', 12),
    t('a', '2027-01-02', 17.5),
    t('a', '2027-01-03', 14),
    t('b', '2027-01-01', 0),
    t('c', '2027-01-01', null),
    t('d', '2027-01-01', undefined)
  ]);
  assert.equal(m.get('a'), 17.5);
  assert.equal(m.get('b'), 0);
  assert.equal(m.has('c'), false);
  assert.equal(m.has('d'), false);
});

test('barème par défaut : paliers 10 / 15 / 18 → +1 / +3 / +5 (note strictement supérieure)', () => {
  const g = n => gainPlaces(n, BAREME_DEFAUT);
  assert.deepEqual([10, 10.01, 15, 15.2, 18, 18.01, 20].map(g), [0, 1, 1, 3, 3, 5, 5]);
});
test('la note n’est plus arrondie : 15,2 donne +3 places', () => {
  assert.equal(places([t('a', '2027-01-01', 15.2)], 7000), 6997);
});
test('barème personnalisé : paliers, XP et niveaux', () => {
  const b = baremeDe({ bareme: { paliers: [{ seuil: 12, gain: 2 }, { seuil: 8, gain: 1 }], xpTentative: 5, xpParPoint: 2, xpPremiere: 0, xpNiveau: 100 } });
  assert.deepEqual(b.paliers, [{ seuil: 8, gain: 1 }, { seuil: 12, gain: 2 }]); // trié par seuil
  assert.equal(places([t('a', '2027-01-01', 13), t('b', '2027-01-01', 9)], 100, b), 97);
  assert.equal(gainXp(14, true, b), 5 + 28);
  assert.equal(xp([t('a', '2027-01-01', 10), t('a', '2027-01-02', 10)], b), 25 + 25);
  assert.equal(seuilNiveau(3, b), 400);
  assert.equal(niveauXp(400, b).n, 3);
});
test('barème : valeurs absentes ou absurdes → valeurs par défaut, même résultat qu’avant', () => {
  assert.deepEqual(baremeDe({}), baremeDe({ bareme: { paliers: 'x', xpNiveau: 'abc' } }));
  assert.equal(xp([t('a', '2027-01-01', 14)]), 10 + 14 + 15);
  assert.equal(niveauXp(60).n, 2);
});
