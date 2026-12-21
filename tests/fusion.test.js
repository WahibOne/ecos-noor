import { test } from 'node:test';
import assert from 'node:assert';
import { fusionner, canon } from '../js/fusion.js';

test('ajouts, suppressions, appareil vidé', () => {
  const a = { n: 1 }, b = { n: 2 };
  assert.equal(fusionner(new Map([['a', a]]), new Map(), {}).envoyer.length, 1);
  const s = fusionner(new Map([['a', a]]), new Map([['a', a], ['b', b]]), { a: canon(a), b: canon(b) });
  assert.deepEqual(s.effacer, [b]);
  const vide = fusionner(new Map(), new Map([['a', a]]), { a: canon(a) });
  assert.equal(vide.effacer.length, 0);
  assert.equal(vide.ecrire.length, 1);
});
