// Copy pipeline output into the Vite public folder. Never edit those JSON files by hand.
import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web/public/data');
mkdirSync(out, { recursive: true });

// Season 4 and later are computed here, so the deploy workflow needs no change (and no workflow-scope token).
import { execFileSync } from 'child_process';
for (const s of ['s4']) execFileSync('python3', ['compute2.py', s], { cwd: root, stdio: 'inherit' });
// Offseason projection (Season 3 -> 4), computed from league_moves.json by offseason.py.
execFileSync('python3', ['offseason.py', 'web/public/data/offseason.json'], { cwd: root, stdio: 'inherit' });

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

try {
  execFileSync('python3', ['-m', 'graphics', '--site', '--out', 'web/public/graphics'], { cwd: root, stdio: 'inherit' });
} catch {
  if (process.env.CI) throw new Error('Graphics generation failed');
  console.warn('graphics render skipped (install Pillow via requirements-graphics.txt to generate images)');
}

// Publish the same calculated GM boards to the site and bot feed. Never hand edit them.
execFileSync(process.execPath, ['--experimental-strip-types', 'scripts/export-front-office.mjs'], { cwd: root, stdio: 'inherit' });
