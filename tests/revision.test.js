import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReponse, choisirQuestions } from '../js/revision.js';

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
