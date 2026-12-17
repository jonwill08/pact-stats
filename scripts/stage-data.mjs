// Copy pipeline output into the Vite public folder. Never edit those JSON files by hand.
import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web/public/data');
mkdirSync(out, { recursive: true });

const map = {
  'data2.json': 's1.json',
  'data_s2.json': 's2.json',
  'data_s3.json': 's3.json',
  'data_s4.json': 's4.json',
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
