import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoxPlayer, Game, SeasonData, SeasonKey } from '../types.ts';
import { averageMin, seasonRecords } from './seasonRecords.ts';

const line = (p: string, x: Partial<BoxPlayer> = {}): BoxPlayer => ({
  p, g: 'B', pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fg: '0/0', tp: '0/0', ft: '0/0', ...x,
});
let id = 0;
const game = (a: BoxPlayer[], b: BoxPlayer[] = [], x: Partial<Game> = {}, team = 'Team A'): Game => ({
  id: ++id, key: `g${id}`, label: `Game ${id}`, full: true, playoff: false,
  sides: [{ team, name: '', pts: 1, players: a }, { team: 'Team B', name: '', pts: 0, players: b }], ...x,
});
const league = (x: Partial<Record<SeasonKey, Game[]>>) =>
  Object.fromEntries((['s1', 's2', 's3', 's4'] as const).map((s) => [s, { games: x[s] ?? [] } as unknown as SeasonData])) as Record<SeasonKey, SeasonData>;
const times = (n: number, f: () => Game) => Array.from({ length: n }, f);
const card = (cards: ReturnType<typeof seasonRecords>, id: string) => cards.find((c) => c.id === id)!;

test('totals stay inside one season, and the playoffs are counted apart', () => {
  const seasons = league({
    s1: [game([line('Ace', { pts: 30 })]), game([line('Ace', { pts: 40 })], [], { playoff: true })],
    s2: [game([line('Ace', { pts: 20 })]), game([line('Ace', { pts: 25 })])],
  });
  const pts = (playoff: boolean) => card(seasonRecords(seasons, { playoff, mode: 'total' }), 'pts').rows.map((r) => [r.season, r.value, r.gp]);
  assert.deepEqual(pts(false), [['s2', 45, 2], ['s1', 30, 1]]);
  assert.deepEqual(pts(true), [['s1', 40, 1]]);
});

test('ties share a rank and are never cut off at the limit', () => {
  const seasons = league({ s1: [game([line('A', { pts: 9 }), line('B', { pts: 5 }), line('C', { pts: 5 }), line('D', { pts: 4 })])] });
  const rows = card(seasonRecords(seasons, { playoff: false, mode: 'total', limit: 2 }), 'pts').rows;
  assert.deepEqual(rows.map((r) => [r.rank, r.player]), [[1, 'A'], [2, 'B'], [2, 'C']]);
});

test('a hot start to a new season cannot take an average record', () => {
  const seasons = league({
    s3: times(5, () => game([line('Vet', { pts: 20 })])),
    s4: times(4, () => game([line('Hot', { pts: 50 })])),
  });
  assert.equal(averageMin(seasons.s4, false), 5);
  assert.deepEqual(card(seasonRecords(seasons, { playoff: false, mode: 'avg' }), 'pts').rows.map((r) => r.player), ['Vet']);
  assert.equal(card(seasonRecords(seasons, { playoff: false, mode: 'total' }), 'pts').rows[0].player, 'Hot');
});

test('shooting records need enough attempts', () => {
  const seasons = league({ s1: times(5, () => game([line('Volume', { fg: '6/10' }), line('Perfect', { fg: '1/1' })])) });
  const rows = card(seasonRecords(seasons, { playoff: false, mode: 'avg' }), 'fg').rows;
  assert.deepEqual(rows.map((r) => [r.player, r.value, r.shots]), [['Volume', 60, '30/50']]);
});

test('a traded player is listed once, with the team he played most for', () => {
  const p = () => [line('Ace', { pts: 10 })];
  const seasons = league({ s1: [game(p(), [], {}, 'Team Old'), game(p(), [], {}, 'Team New'), game(p(), [], {}, 'Team New')] });
  const rows = card(seasonRecords(seasons, { playoff: false, mode: 'total' }), 'pts').rows;
  assert.deepEqual(rows.map((r) => [r.team, r.gp, r.value]), [['Team New', 3, 30]]);
});

test('no games means no cards', () => {
  assert.deepEqual(seasonRecords(league({}), { playoff: true, mode: 'avg' }), []);
});
