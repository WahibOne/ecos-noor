// Met à jour tout seul la version du cache de sw.js : elle dépend du contenu des fichiers de l'application.
//   node scripts/version.js              écrit la nouvelle version dans sw.js (à lancer avant chaque mise en ligne)
//   node scripts/version.js --verifier   échoue si sw.js n'est pas à jour ou s'il oublie un fichier
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const chemin = join(racine, 'sw.js');
const sw = readFileSync(chemin, 'utf8');

const bloc = sw.match(/const FICHIERS = \[([\s\S]*?)\];/);
if (!bloc) { console.error('Liste FICHIERS introuvable dans sw.js'); process.exit(1); }
const listes = [...bloc[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean); // './' (racine) ignoré

const parcourir = dossier => readdirSync(dossier).flatMap(n => {
  const p = join(dossier, n);
  return statSync(p).isDirectory() ? parcourir(p) : [relative(racine, p).split('\\').join('/')];
});
const attendus = ['css', 'icons', 'js'].flatMap(d => parcourir(join(racine, d)))
  .concat(['index.html', 'manifest.webmanifest']);

const manquants = attendus.filter(f => !listes.includes(f));
const inexistants = listes.filter(f => { try { statSync(join(racine, f)); return false; } catch { return true; } });
if (manquants.length) console.error('Fichiers absents de sw.js (hors ligne impossible) :', manquants.join(', '));
if (inexistants.length) console.error('Fichiers listés dans sw.js mais introuvables :', inexistants.join(', '));

const empreinte = createHash('sha1');
for (const f of [...listes].sort()) if (!inexistants.includes(f)) { empreinte.update(f); empreinte.update(readFileSync(join(racine, f))); }
const version = 'v' + empreinte.digest('hex').slice(0, 8);

const actuelle = sw.match(/const CACHE = PREFIXE \+ '([^']+)';/)?.[1];
if (process.argv.includes('--verifier')) {
  const ok = !manquants.length && !inexistants.length && actuelle === version;
  console.log(ok ? `sw.js à jour (${version})` : `sw.js à mettre à jour : ${actuelle} → ${version}. Lance : npm run version`);
  process.exit(ok ? 0 : 1);
}
if (manquants.length || inexistants.length) process.exit(1);
if (actuelle === version) console.log(`Version inchangée (${version})`);
else {
  writeFileSync(chemin, sw.replace(/const CACHE = PREFIXE \+ '[^']+';/, `const CACHE = PREFIXE + '${version}';`));
  console.log(`Cache mis à jour : ${actuelle} → ${version}`);
}
