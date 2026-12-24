import test from 'node:test';
import assert from 'node:assert/strict';
import { pageFiche, fusionnerQuestions } from '../js/fiche.js';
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

test('fiche d’une page : chaque erreur avec sa phrase et le pourquoi', () => {
  const f = lireReponse('{"erreurs":[{"oubli":"Demander l’accord","phrase":"« D’accord ? »","pourquoi":"Communication.","horsGrille":true}],"aVerifier":["seuil"],"questions":[]}');
  const html = pageFiche(f);
  for (const t of ['Pourquoi c’est noté', 'Communication.', 'hors grille', 'À vérifier']) assert.ok(html.includes(t), t);
  assert.ok(!html.includes('« «'));
});

test('anciennes fiches : erreurs en texte simple toujours affichées', () => {
  const html = pageFiche({ erreurs: ['Oubli du sommeil'], essentiel: ['x'], questions: [] });
  assert.ok(html.includes('Oubli du sommeil') && html.includes('Ancienne fiche'));
  assert.ok(pageFiche({ essentiel: ['Contexte : travail'], erreurs: [] }).includes('Contexte : travail'));
});

test('refaire la fiche : questions et progression gardées, sans doublon', () => {
  const l = fusionnerQuestions([{ q: 'Quel examen ?', boite: 3, vu: '2026-01-01' }], [{ q: 'quel  examen', boite: 0 }, { q: 'Autre ?', boite: 0 }, { q: 'autre', boite: 0 }]);
  assert.deepEqual(l.map(q => [q.q, q.boite]), [['Quel examen ?', 3], ['Autre ?', 0]]);
});
