import assert from 'node:assert/strict';
import { test } from 'node:test';
import { careerMilestones, gamesAtPace, orderedGames, type MilestoneGame, type MilestoneMark } from './milestones.ts';

const MARKS: MilestoneMark[] = [
  { stat: 'pts', label: 'points', marks: [10, 20] },
  { stat: 'reb', label: 'rebounds', marks: [5] },
];

function box(name: string, pts: number, extra: Partial<MilestoneGame['sides'][0]['players'][0]> = {}) {
  return { p: name, pts, reb: 0, ast: 0, stl: 0, blk: 0, ...extra };
}

function game(key: string, players: ReturnType<typeof box>[], extra: Partial<MilestoneGame> = {}): MilestoneGame {
  return { key, label: key, playoff: false, sides: [{ players }], ...extra };
}

test('a threshold is credited to the game that crosses it, and graded-out lines do not count', () => {
  const groups = [{
    season: 's1' as const,
    games: [
      game('g1', [box('Ace', 6), box('Ace', 0, { note: 'Graded out', pts: 50 })]),
      game('g2', [box('Ace', 5)]),
      game('g3', [box('Ace', 12)]),
    ],
  }];
  const board = careerMilestones(groups, false, MARKS);
  const ace = board.log.filter((c) => c.player === 'Ace');
  assert.deepEqual(ace.map((c) => [c.mark, c.gameKey, c.total]), [[20, 'g3', 23], [10, 'g2', 11]]);
});

test('playoff games count unless the board is regular season only', () => {
  const groups = [{
    season: 's2' as const,
    games: [
      game('g1', [box('Ace', 8)]),
      game('p1', [box('Ace', 4)], { playoff: true, label: 'Final G1' }),
    ],
  }];
  const both = careerMilestones(groups, false, MARKS);
  const reg = careerMilestones(groups, true, MARKS);
  assert.equal(both.log.some((c) => c.mark === 10 && c.gameKey === 'p1'), true);
  assert.equal(reg.log.some((c) => c.mark === 10), false);
});

test('closing in is within 10 percent, sorted by the gap, with games at the career pace', () => {
  const groups = [{
    season: 's3' as const,
    games: [
      game('g1', [box('Near', 9), box('Far', 4), box('Zero', 0, { reb: 0 })]),
      game('g2', [box('Near', 9), box('Far', 4)]),
    ],
  }];
  const board = careerMilestones(groups, false, MARKS);
  assert.deepEqual(board.closing.map((c) => c.player), ['Near']);
  const near = board.closing[0];
  assert.equal(near.mark, 20);
  assert.equal(near.total, 18);
  assert.equal(near.gap, 0.1);
  assert.equal(gamesAtPace(18, 2, 20), near.games);
  assert.ok(Math.abs(near.games - (2 / 18) * 2) < 1e-9);
});

test('dated games are ordered by the slate, not by the order they were logged', () => {
  const groups = [{
    season: 's2' as const,
    games: [
      game('late', [box('Ace', 6)], { date: 'Nov 16' }),
      game('early', [box('Ace', 6)], { date: 'Nov 8' }),
    ],
  }];
  const ordered = orderedGames(groups, false);
  assert.deepEqual(ordered.map((g) => g.key), ['early', 'late']);
  const board = careerMilestones(groups, false, MARKS);
  assert.equal(board.log[0].gameKey, 'late');
  assert.equal(board.log[0].date, 'Nov 16');
});
