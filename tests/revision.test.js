import test from 'node:test';
import assert from 'node:assert/strict';
import { cartes, nomIcone, ancienEssentiel, ordonnerErreurs, fusionnerQuestions, paginerThemes } from '../js/fiche.js';
import { lireReponse, choisirQuestions, repondre, ratee, historique, melanger } from '../js/revision.js';

test('réponse entourée de texte, questions invalides écartées', () => {
  const f = lireReponse('Voici :\n```json\n{"essentiel":["a"],"questions":[{"q":"x","choix":["1","2"],"bonne":1},{"q":"y","choix":["1"],"bonne":3}]}\n```');
  assert.equal(f.questions.length, 1);
  assert.throws(() => lireReponse('rien'));
});

test('ratées d’abord, limite de 20 par jour', () => {
  const q = (o = {}) => ({ q: 'x', boite: 0, ...o });
  const f = [{ cle: 'fiche:a', questions: [...Array(30)].map(() => q()).concat(q({ vu: '2026-01-01', du: '2026-01-02' })) }];
  const l = choisirQuestions(f, '2026-01-05');
  assert.equal(l.length, 20);
  assert.equal(l[0].i, 30);
});

test('une réponse enregistre le choix, la date et fait avancer la répétition', () => {
  const q = { q: 'x', choix: ['a', 'b'], bonne: 1, boite: 0 };
  repondre(q, 0, '2026-01-05');
  assert.deepEqual([q.choisie, q.vu, q.du, q.boite, ratee(q)], [0, '2026-01-05', '2026-01-06', 0, true]);
  repondre(q, 1, '2026-01-06');
  assert.deepEqual([q.choisie, q.du, q.boite, ratee(q)], [1, '2026-01-07', 1, false]);
});

test('historique : les questions faites, les plus récentes d’abord', () => {
  const f = [{ cle: 'fiche:a', titre: 'A', questions: [{ q: '1', boite: 1, vu: '2026-01-01' }, { q: '2', boite: 0 }, { q: '3', boite: 0, vu: '2026-01-03' }] }];
  assert.deepEqual(historique(f).map(q => q.q), ['3', '1']);
});

test('le mélange garde tous les choix sans toucher à l’original', () => {
  const l = [0, 1, 2, 3], m = melanger(l, () => 0);
  assert.deepEqual(l, [0, 1, 2, 3]);
  assert.notDeepEqual(m, l);
  assert.deepEqual([...m].sort(), l);
});

const NOUVELLE = { version: 2, patient: { qui: 'M. X', motif: 'douleur', chiffres: [{ valeur: '52 ans', legende: 'âge' }] }, mission: 'Explorer.',
  retenir: ['a', 'b', 'c'], themes: [{ titre: 'Contexte', icone: 'inconnue', motsCles: ['travail'], detail: 'd', horsGrille: true }],
  erreurs: [{ oubli: 'Demander l’accord', phrase: 'Êtes-vous d’accord ?' }], pieges: [], aVerifier: ['seuil'], memo: '',
  questions: [{ q: 'Q1 ?', choix: ['a', 'b'], bonne: 0, explication: 'e' }] };
const noms = f => cartes(f, { titre: 'S', matiere: 'Cardiologie' }).cartes.map(c => c.nom);

test('nouveau format : une carte par rubrique remplie, icône inconnue remplacée', () => {
  const f = lireReponse(JSON.stringify(NOUVELLE));
  assert.equal(f.version, 2);
  assert.deepEqual(noms(f), ['Patient', 'À retenir', 'Mon plan', 'Mes erreurs', 'À vérifier', 'Pour finir']);
  assert.equal(nomIcone('inconnue'), 'stethoscope');
  assert.match(cartes(f, { titre: 'S' }).cartes[2].html, /hors grille/);
});

test('ancien format : préfixes en tuiles, erreurs conservées', () => {
  const f = lireReponse('{"essentiel":["Alimentation : sodas, grignotage (soir, nuit)","Toujours demander l’accord"],"erreurs":["Oubli du sommeil"],"pieges":["p"],"aVerifier":[],"questions":[]}');
  assert.equal(f.version, undefined);
  assert.deepEqual(noms(f), ['À retenir', 'Mon plan', 'Mes erreurs', 'Pièges']);
  const [t] = ancienEssentiel(f.essentiel).themes;
  assert.deepEqual([t.titre, t.icone, t.motsCles], ['Alimentation', 'assiette', ['sodas', 'grignotage (soir, nuit)']]);
});

test('les « À revoir » passent en premier', () => {
  const l = ordonnerErreurs(['un', 'deux', 'trois'], { un: 'su', trois: 'revoir' });
  assert.deepEqual(l.map(e => e.oubli), ['trois', 'deux', 'un']);
});

test('refaire la fiche : questions et progression gardées, sans doublon', () => {
  const l = fusionnerQuestions([{ q: 'Quel examen ?', boite: 3, vu: '2026-01-01' }], [{ q: 'quel  examen', boite: 0 }, { q: 'Autre ?', boite: 0 }, { q: 'autre', boite: 0 }]);
  assert.deepEqual(l.map(q => [q.q, q.boite]), [['Quel examen ?', 3], ['Autre ?', 0]]);
});

test('plan : trois tuiles au plus par carte, moins si elles sont chargées', () => {
  const t = mots => ({ titre: 't', motsCles: mots });
  assert.deepEqual(paginerThemes(Array(6).fill(t(['a', 'b']))).map(p => p.length), [3, 3]);
  const charge = t(Array(6).fill('quatre mots assez longs ici'));
  assert.ok(paginerThemes(Array(6).fill(charge)).every(p => p.length <= 2));
});
