// Copy pipeline output into the Vite public folder. Never edit those JSON files by hand.
import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web/public/data');
mkdirSync(out, { recursive: true });

const map = {
  'data2.json': 's1.json',
  'data_s2.json': 's2.json',
  'data_s3.json': 's3.json',
  'tplconsts.json': 'consts.json',
};

for (const [src, dest] of Object.entries(map)) {
  const from = join(root, src);
  if (!existsSync(from)) {
    console.error(`missing ${src} — run compute2.py (and node extract.js for tplconsts.json) first`);
    process.exit(1);
  }
  copyFileSync(from, join(out, dest));
}
console.log('staged', Object.values(map).join(', '), '→ web/public/data');

// legacy.json for PactBot: every player's Legacy score and the Hall of Fame race, from the same
// code the Legacy page runs. It lands in web/public/data, so it is published at
// <site>/data/legacy.json on deploy and never committed. A failure here warns but does not stop
// the site build.
try {
  execFileSync(process.execPath, [join(root, 'scripts/export-legacy.mjs'), join(out, 'legacy.json')], { stdio: 'inherit' });
} catch (e) {
  console.warn('WARNING: legacy.json was not written; PactBot will not see Legacy scores.', e.message);
}
