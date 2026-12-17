import assert from 'node:assert/strict';
import { test } from 'node:test';
import { averages, freeAgentRows, hardware } from './freeAgents.ts';
import type { TaggedGame } from '../types.ts';

const line = (p: string, pts: number, fg: string, extra: Record<string, unknown> = {}) =>
  ({ p, g: 'B', pts, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fg, tp: '0/0', ft: '0/0', ...extra });

function game(id: number, season: 's1' | 's2' | 's3', a: string, b: string, aLines: unknown[], bLines: unknown[], playoff = false): TaggedGame {
  return {
    id, season, full: true, playoff, label: `G${id}`, key: String(id),
    sides: [{ team: a, name: a, pts: 50, players: aLines }, { team: b, name: b, pts: 40, players: bLines }],
  } as unknown as TaggedGame;
}

test('free agents: career, per-season and playoff lines, last team, and who has never played', () => {
  const games = [
    game(4, 's3', 'Team C', 'Team B', [line('Sam', 40, '16/20')], [], true),
    game(2, 's3', 'Team C', 'Team B', [line('Sam', 10, '4/8', { reb: 4 })], [line('Other', 30, '12/20')]),
    game(1, 's1', 'Team A', 'Team B', [line('Sam', 20, '8/16', { reb: 6, tp: '2/5', ft: '2/4' })], [line('Other', 10, '4/10')]),
    game(3, 's3', 'Team C', 'Team B', [line('Sam', 0, '0/0', { note: 'Graded out' })], []),
    game(5, 's3', 'Team D', 'Team B', [line('Sam', 9, '3/?')], [line('Other', 30, '12/20')]),
  ];
  const rows = freeAgentRows([['Sam THE SPECIALIST', 'Sam', 'deal ended'], ['Rookie', null, ''], ['Signed', 'Signed', '']], games, ['s1', 's2', 's3']);
  const [sam, rookie, signed] = rows;
  assert.equal(sam.played, true);
  assert.deepEqual(sam.seasons, ['s1', 's3']);
  // Last game by id within the newest season, whatever order the games came in.
  assert.equal(sam.lastTeam, 'Team D');
  assert.equal(sam.lastSeason, 's3');
  // Playoff game 4 stays out of career; the graded-out game counts as a game with zeros.
  assert.equal(sam.career.gp, 4);
  assert.equal(sam.career.pts, 39);
  assert.equal(sam.playoffs.gp, 1);
  assert.equal(sam.bySeason.s3?.gp, 3);
  const a = averages(sam.career)!;
  assert.equal(a.pts, 39 / 4);
  // 3/? has no known attempts, so it stays out of FG%.
  assert.equal(a.fgma, '12/24');
  assert.equal(a.fg, 50);
  assert.equal(averages(sam.bySeason.s2), null);
  assert.equal(rookie.played, false);
  assert.equal(signed.played, false);
});

test('free agents: hardware lists titles and awards by season, skipping pending awards and team awards', () => {
  const consts = {
    S1CHAMPS: ['Sam'], S2CHAMPS: [], S3CHAMPS: [],
    AW: [{ name: 'All-Pact 1st Team Defense', players: [['Sam', 'Sam']] as [string, string][] }, { name: 'Team of the Year', team: 'X', players: [['Sam', 'Sam']] as [string, string][] }],
    AW2O: [{ name: 'MVP', w: ['Other'] }],
    AW3O: [{ name: 'Defensive Player of the Year', w: ['Sam'] }, { name: 'MVP', w: ['Sam'], pending: true }],
  };
  assert.deepEqual(hardware(consts, 'Sam').map((h) => `${h.s} ${h.t}`), ['S1 Champion', 'S1 All-Defense 1st', 'S3 DPOY']);
  assert.deepEqual(hardware(consts, null), []);
});
