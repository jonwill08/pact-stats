// Single canonical front-office calculation for the static site and PactBot.
// Inputs are staged by the existing pipeline; both public outputs use the exact same board.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SEASONS } from '../web/src/types.ts';
import { normalizeSeason } from '../web/src/data/load.ts';
import { buildFrontOffice } from '../web/src/lib/frontOffice.ts';

const root = resolve(process.argv[2] || '.');
const read = file => JSON.parse(readFileSync(resolve(root, file), 'utf8'));
const write = (file, value) => writeFileSync(resolve(root, file), JSON.stringify(value) + '\n');
const constsPath = 'web/public/data/consts.json';
const consts = read(constsPath);
const seasons = Object.fromEntries(SEASONS.map(s => [s, normalizeSeason(read('web/public/data/' + s + '.json'))]));
// The database writer may advance without a Pages build. Never publish a static
// current-season GM board as if it described that live revision.
const live = process.env.VITE_PACT_LIVE === '1';
const publishedSeasons = SEASONS.filter(s => !(live && s === 's4'));
const boards = Object.fromEntries(publishedSeasons.map(s => [s, buildFrontOffice(s, seasons, consts)]));
const front_office = { version: 1, boards };
write(constsPath, { ...consts, front_office });
const league = read('league.json');
write('league.json', { ...league, front_office });
console.log('Exported canonical front-office boards for', publishedSeasons.join(', '));
