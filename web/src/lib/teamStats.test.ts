import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ratings, teamStats, teamView } from './teamStats.ts';
import type { Game } from '../types.ts';

const line = (p: string, pts: number, fg: string, tp: string, ft: string, extra: Partial<{ reb: number; ast: number; stl: number; blk: number; to: number; note: string }> = {}) =>
  ({ p, g: 'B', pts, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fg, tp, ft, ...extra }) as unknown as Game['sides'][number]['players'][number];

function game(id: number, a: [string, number, Game['sides'][number]['players']], b: [string, number, Game['sides'][number]['players']], playoff = false): Game {
  return {
    id, full: true, playoff, label: `G${id}`, key: String(id),
    sides: [
      { team: a[0], name: a[0], pts: a[1], players: a[2] },
      { team: b[0], name: b[0], pts: b[1], players: b[2] },
    ],
  } as Game;
}

test('team totals, opponents, records and ratings', () => {
  const games = [
    game(1, ['A', 50, [line('a1', 30, '12/20', '2/6', '4/4', { reb: 8, ast: 3, to: 2 }), line('a2', 18, '9/15', '0/2', '0/0', { reb: 4, to: 1 }), line('a3', 0, '0/0', '0/0', '0/0', { note: 'Graded out' })]],
      ['B', 40, [line('b1', 40, '16/40', '4/12', '4/6', { reb: 10, stl: 2, blk: 1, to: 4 })]]),
    game(2, ['B', 45, [line('b1', 45, '20/30', '5/10', '0/0', { reb: 6, to: 3 })]],
      ['A', 44, [line('a1', 44, '20/35', '2/8', '2/2', { reb: 9, ast: 4, to: 1 })]]),
    game(3, ['A', 60, [line('a1', 60, '25/40', '6/10', '4/4')]], ['B', 30, [line('b1', 30, '12/30', '2/8', '4/4')]], true),
  ];
  const rows = teamStats(games, false);
  const A = rows.find((r) => r.team === 'A')!;
  const B = rows.find((r) => r.team === 'B')!;
  assert.equal(A.gp, 2);
  assert.deepEqual([A.w, A.l, B.w, B.l], [1, 1, 1, 1]);
  // Points are the team score: game 1 counts 50, though the listed players add to 48.
  assert.equal(A.own.pts, 94);
  assert.equal(A.opp.pts, 85);
  assert.equal(A.own.fgm, 41);
  assert.equal(A.own.fga, 70);
  assert.equal(B.opp.pts, A.own.pts);
  const v = teamView(A, 'own');
  assert.equal(v.pts, 47);
  assert.equal(v.fg?.toFixed(1), (100 * 41 / 70).toFixed(1));
  assert.equal(v.reb, 10.5);
  const o = teamView(A, 'opp');
  assert.equal(o.pts, 42.5);
  const r = ratings(A);
  assert.ok(r.off > r.def, 'A outscored its opponents');
  assert.equal(r.margin, 4.5);
  // Playoff games are kept apart.
  const po = teamStats(games, true);
  assert.equal(po.find((x) => x.team === 'A')?.w, 1);
  assert.equal(po.find((x) => x.team === 'A')?.gp, 1);
});
