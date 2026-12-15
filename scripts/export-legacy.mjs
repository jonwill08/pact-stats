// Writes legacy.json: every player's Legacy score and the Hall of Fame race, computed by the
// site's own TypeScript (web/src/lib/legacyExport.ts) so the page and PactBot never disagree.
// Usage: node scripts/export-legacy.mjs OUTFILE   (run after compute2.py and extract.js; needs web/node_modules)
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2];
if (!out) {
  console.error('usage: node scripts/export-legacy.mjs OUTFILE');
  process.exit(1);
}
const { buildSync } = createRequire(join(root, 'web', 'package.json'))('esbuild');

const tmp = mkdtempSync(join(tmpdir(), 'legacy-'));
try {
  const bundle = join(tmp, 'legacyExport.mjs');
  buildSync({
    entryPoints: [join(root, 'web/src/lib/legacyExport.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundle,
    logLevel: 'warning',
  });
  const { buildLegacyExport } = await import(pathToFileURL(bundle).href);
  const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
  const raw = read('tplconsts.json');
  const arr = (v) => (Array.isArray(v) ? v : []);
  const consts = {
    AW: arr(raw.AW),
    AW2O: arr(raw.AW2O),
    AW3O: arr(raw.AW3O),
    S1CHAMPS: arr(raw.S1CHAMPS),
    S2CHAMPS: arr(raw.S2CHAMPS),
    HIDDEN: raw.HIDDEN && typeof raw.HIDDEN === 'object' && !Array.isArray(raw.HIDDEN) ? raw.HIDDEN : {},
  };
  const seasons = { s1: read('data2.json'), s2: read('data_s2.json'), s3: read('data_s3.json') };
  const doc = buildLegacyExport(seasons, consts);
  writeFileSync(out, JSON.stringify(doc));
  console.log('wrote', out, doc.eras.map((e) => `${e.name}: ${e.players.length} players`).join(', '));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
