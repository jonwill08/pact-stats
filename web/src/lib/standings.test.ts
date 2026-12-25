import test from 'node:test';
import assert from 'node:assert/strict';
import { sortedStandings } from './standings.ts';
import { CURRENT, type SeasonData, type Standing } from '../types.ts';

const row = (team: string, w: number, l: number, pf = 0, pa = 0) => ({ team, w, l, gp: w + l, pf, pa }) as Standing;
const order = (standings: Standing[], seeds?: string[]) =>
  sortedStandings({ standings, seeds } as unknown as SeasonData, CURRENT).map((s) => s.team);

test('the current season ranks by win %, then wins, then point difference', () => {
  assert.deepEqual(
    order([
      row('Winless', 0, 4),
      row('Half, fewer wins', 1, 1),
      row('Half, worse margin', 2, 2, 200, 210),
      row('More wins, lower %', 5, 2),
      row('Half, better margin', 2, 2, 210, 200),
      row('Best %', 3, 0),
    ]),
    ['Best %', 'More wins, lower %', 'Half, better margin', 'Half, worse margin', 'Half, fewer wins', 'Winless'],
  );
});

test("the commissioner's seeding beats the records", () => {
  assert.deepEqual(order([row('Better record', 9, 1), row('Top seed', 5, 5)], ['Top seed', 'Better record']), ['Top seed', 'Better record']);
});
