// Vérifie que chaque URL jsDelivr de @vaaal/webflow-utils citée dans la doc répond en 200.
//   npm run check:cdn   (à lancer après chaque publication)
import fs from 'node:fs';
import path from 'node:path';

const FILES = ['README.md', 'MIGRATION.md', 'src/wu.js'];
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : [];
});
FILES.push(...walk('docs'));

const RE = /https:\/\/cdn\.jsdelivr\.net\/npm\/@vaaal\/webflow-utils@[^\s"'`)<>]+/g;
const urls = [...new Set(FILES.flatMap(f => fs.readFileSync(f, 'utf8').match(RE) || []))];

let failed = 0;
for (const url of urls) {
  let status;
  try {
    status = (await fetch(url, { method: 'HEAD', redirect: 'follow' })).status;
  } catch (err) {
    status = err.message;
  }
  const ok = status === 200;
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${status}  ${url}`);
}

console.log(`\n${urls.length - failed}/${urls.length} URL OK`);
process.exit(failed ? 1 : 0);
