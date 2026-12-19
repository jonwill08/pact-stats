import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game, PlayerAvg } from '../types.ts';
import { archetype, rivalries, scoutReport } from './profiles.ts';

function avg(player: string, extra: Partial<PlayerAvg> = {}): PlayerAvg {
  return {
    player, team: 'Team EJ', teams: {}, gp: 8, w: 4, pts: 10, reb: 4, ast: 3, stl: 1, blk: 0.4, to: 2,
    fg: 45, tp: 30, ft: 70, fgma: '4/9', tpma: '1/3', ftma: '2/3', opp: 10, net: 0, ofg: 45, ofgma: '4/9',
    grd: 'B', partial: false, gs: 10, pie: 10, ...extra,
  };
}

test('a high scorer with defense gets the two-way archetype', () => {
  const pool = [
    avg('Star', { pts: 22, stl: 2.4, blk: 1.6 }),
    avg('A', { pts: 12 }),
    avg('B', { pts: 11 }),
    avg('C', { pts: 9 }),
    avg('D', { pts: 8 }),
  ];
  assert.equal(archetype(pool[0], pool)?.name, 'Two-way scorer');
});

test('the scout report names a top rank and a weak rank', () => {
  const pool = [
    avg('Star', { pts: 24, reb: 2, ast: 2, stl: 0.4, blk: 0.1, to: 4, fg: 40, tp: 20 }),
    avg('A', { pts: 12, reb: 8 }),
    avg('B', { pts: 11, reb: 7 }),
    avg('C', { pts: 9, reb: 6 }),
  ];
  const notes = scoutReport(pool[0], pool);
  assert.ok(notes.some((note) => note.label === 'Strength · scoring'));
  assert.ok(notes.some((note) => note.label.startsWith('Watch ·')));
});

test('rivalries count games on opposite sides', () => {
  const game = (id: number, mine: number, theirs: number): Game => ({
    id, full: true, playoff: false, label: `G${id}`, key: `g${id}`,
    sides: [
      { team: 'Team EJ', name: 'EJ', pts: mine, players: [{ p: 'Jonny', g: 'A', pts: 16, reb: 4, ast: 3, stl: 1, blk: 0, to: 2, fg: '6/12', tp: '1/3', ft: '3/4' }] },
      { team: 'Team Vee', name: 'Vee', pts: theirs, players: [{ p: 'Flight', g: 'A', pts: 18, reb: 3, ast: 5, stl: 1, blk: 0, to: 2, fg: '7/14', tp: '2/5', ft: '2/2' }] },
    ],
  });
  const rows = rivalries([
    { season: 's3', game: game(1, 50, 40) },
    { season: 's3', game: game(2, 41, 48) },
    { season: 's3', game: game(3, 55, 50) },
  ], 'Jonny');
  assert.equal(rows[0]?.player, 'Flight');
  assert.equal(rows[0]?.games, 3);
  assert.equal(rows[0]?.wins, 2);
  assert.equal(rows[0]?.losses, 1);
  assert.equal(rows[0]?.pts, 18);
});
