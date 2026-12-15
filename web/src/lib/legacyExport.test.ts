import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ERAS, hofFloor } from './eras.ts';
import { buildLegacyExport, eraViews, legacyInput } from './legacyExport.ts';
import { eraRace, scopeLegacy, scoreLegacy } from './legacy.ts';
import { MILESTONE_MARKS } from './milestones.ts';

// A tiny league: two seasons of box scores, one title roster, one award, one hidden player.
function line(p: string, pts: number, extra: Record<string, unknown> = {}) {
  return { p, g: 'B', pts, reb: 4, ast: 3, stl: 1, blk: 0, to: 1, fg: `${Math.ceil(pts / 2)}/${Math.ceil(pts / 2) + 3}`, tp: '0/0', ft: '0/0', ...extra };
}
function game(id: number, a: string[], b: string[], pts: number, playoff = false) {
  const side = (team: string, names: string[]) => ({ team, name: team, pts, players: names.map((n, i) => line(n, pts - i * 3)) });
  return { id, full: true, playoff, label: `Game ${id}`, key: `g${id}`, sides: [side('Team A', a), side('Team B', b)] };
}
const A = ['Ace', 'Bo', 'Cy', 'Dee', 'Hid'];
const B = ['Eli', 'Fox', 'Gus', 'Hal', 'Ian'];
const season = (games: ReturnType<typeof game>[], runs: unknown[] = []) =>
  ({ players: [], po_players: [], by_pos: {}, po_by_pos: {}, games, standings: [], series: [], playoff_runs: runs }) as never;
const seasons = {
  s1: season([game(1, A, B, 30), game(2, A, B, 22), game(3, B, A, 18)], [{ player: 'Ace', season: 's1', gs: 20 }]),
  s2: season([game(1, A, B, 25), game(2, B, A, 28)]),
  s3: season([game(1, A, B, 20)]),
};
const consts = {
  AW: [{ name: 'MVP', players: [['Ace', '']] }, { name: 'Champions', team: 'Team A', players: [] }],
  AW2O: [{ name: 'MVP', w: ['Bo'] }],
  AW3O: [{ name: 'DPOY', w: ['Cy'] }],
  S1CHAMPS: ['Ace', 'Hid'],
  S2CHAMPS: ['Eli'],
  HIDDEN: { Hid: 'SECRET' } as Record<string, string>,
} as never as Parameters<typeof buildLegacyExport>[1];

test('the export carries the same scores and race the Legacy page computes', () => {
  const doc = buildLegacyExport(seasons, consts);
  // The page's own recipe, spelled out by hand, so a drift in eraViews shows up here.
  const rows = scoreLegacy(scopeLegacy(legacyInput(seasons, consts), ERAS[0].seasons));
  const race = eraRace(rows, ERAS[0], hofFloor(3));
  const era = doc.eras[0];
  const visible = rows.filter((r) => r.player !== 'Hid');
  assert.deepEqual(era.players.map((p) => p.player), visible.map((r) => r.player));
  for (const out of era.players) {
    const r = rows.find((x) => x.player === out.player)!;
    for (const k of ['rank', 'total', 'titles', 'awards', 'records', 'milestones', 'playoffs', 'sustained', 'individual', 'careerGs', 'hof'] as const) {
      assert.equal(out[k], r[k], `${out.player} ${k}`);
    }
    assert.deepEqual(out.lines, r.lines);
  }
  assert.equal(era.floor, hofFloor(3));
  assert.equal(era.race.label, race.label);
  assert.equal(era.race.line, race.line);
  assert.deepEqual(era.race.onTrack.map((r) => r.player), race.names.filter((n) => n !== 'Hid'));
  assert.deepEqual(era.race.nextOut.map((r) => r.player), race.behind.map((r) => r.player).filter((n) => n !== 'Hid'));
});

test('eraViews is what the page renders, one view per era', () => {
  const views = eraViews(seasons, consts);
  assert.equal(views.length, ERAS.length);
  assert.equal(views[0].rows[0].rank, 1);
});

test('hidden players are left out of the tables, race and title rosters, and ranks stay as the site shows them', () => {
  const doc = buildLegacyExport(seasons, consts);
  const era = doc.eras[0];
  assert.ok(!era.players.some((p) => p.player === 'Hid'));
  assert.ok(!era.race.onTrack.some((p) => p.player === 'Hid'));
  assert.ok(!doc.titles.some((t) => t.players.includes('Hid')));
  assert.ok(!JSON.stringify(doc).includes('Hid"'));
  assert.ok(!JSON.stringify(doc).includes('SECRET'));
  const full = eraViews(seasons, consts)[0].rows;
  assert.ok(full.some((r) => r.player === 'Hid'), 'fixture should score the hidden player on the page');
  for (const p of era.players) assert.equal(p.rank, full.find((r) => r.player === p.player)!.rank);
});

test('tiebreak inputs are present on every on-track and next-out row', () => {
  const doc = buildLegacyExport(seasons, consts);
  for (const r of [...doc.eras[0].race.onTrack, ...doc.eras[0].race.nextOut]) {
    assert.equal(typeof r.individual, 'number');
    assert.ok(r.careerGs === null || typeof r.careerGs === 'number');
  }
  const ace = doc.eras[0].players.find((p) => p.player === 'Ace')!;
  assert.equal(ace.individual, ace.total - ace.titles);
});

test('the export is plain JSON and lists the weights and the title rosters', () => {
  const doc = buildLegacyExport(seasons, consts);
  assert.deepEqual(JSON.parse(JSON.stringify(doc)), doc);
  assert.equal(doc.weights.title, 10);
  assert.equal(doc.version, 1);
  assert.deepEqual(doc.titles, [{ season: 's1', players: ['Ace'] }, { season: 's2', players: ['Eli'] }]);
  assert.ok(MILESTONE_MARKS.length > 0);
});

// Real data: only when the Python pipeline has run (compute2.py, extract.js).
const root = new URL('../../../', import.meta.url);
const haveData = ['data2.json', 'data_s2.json', 'data_s3.json', 'tplconsts.json'].every((f) => existsSync(new URL(f, root)));
test('real league data: export matches the page and nobody in the race is out of order', { skip: !haveData }, () => {
  const read = (f: string) => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
  const raw = read('tplconsts.json');
  const real = { s1: read('data2.json'), s2: read('data_s2.json'), s3: read('data_s3.json') };
  const c = { AW: raw.AW, AW2O: raw.AW2O, AW3O: raw.AW3O || [], S1CHAMPS: raw.S1CHAMPS, S2CHAMPS: raw.S2CHAMPS, HIDDEN: raw.HIDDEN || {} };
  const doc = buildLegacyExport(real, c);
  const view = eraViews(real, c)[0];
  const hide = (n: string) => !c.HIDDEN[n];
  assert.deepEqual(doc.eras[0].players.map((p) => [p.player, p.total]), view.rows.filter((r) => hide(r.player)).map((r) => [r.player, r.total]));
  const totals = doc.eras[0].players.map((p) => p.total);
  assert.deepEqual(totals, [...totals].sort((a, b) => b - a));
  assert.deepEqual(doc.eras[0].race.onTrack.map((r) => r.player), view.race.names.filter(hide));
});
