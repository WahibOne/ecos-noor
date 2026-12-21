import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';

// Un fichier oublié dans sw.js ne serait pas disponible hors ligne
test('sw.js liste tous les fichiers js, css et icônes', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const dossiers = { js: '.js', 'js/vendor': '.js', css: '.css', icons: '.png' };
  for (const [d, ext] of Object.entries(dossiers))
    for (const f of readdirSync(new URL(`../${d}/`, import.meta.url)).filter(n => n.endsWith(ext)))
      assert.ok(sw.includes(`./${d}/${f}`), `${d}/${f} absent de sw.js`);
});
