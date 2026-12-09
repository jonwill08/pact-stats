import assert from 'node:assert/strict';
import { test } from 'node:test';
import { awardPoints, LEGACY_WEIGHTS, scoreLegacy, type LegacyGame, type LegacyInput, type LegacyPlayer } from './legacy.ts';

const MARKS: LegacyInput['marks'] = [
  { stat: 'pts', marks: [10, 20] },
  { stat: 'reb', marks: [5] },
  { stat: 'ast', marks: [100, 200, 250] },
  { stat: 'stl', marks: [25, 50, 100] },
  { stat: 'blk', marks: [25, 50, 75] },
];

function player(name: string, pts: number, extra: Partial<LegacyPlayer> = {}): LegacyPlayer {
  return { p: name, pts, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fg: '0/0', ft: '0/0', ...extra };
}

function game(season: string, players: LegacyPlayer[], extra: Partial<LegacyGame> = {}): LegacyGame {
  return { season, playoff: false, full: true, sides: [{ players }, { players: [player('Opp', 0)] }], ...extra };
}

function board(partial: Partial<LegacyInput> & { games: LegacyGame[] }) {
  return scoreLegacy({
    champs: [],
    awards: [],
    runs: [],
    qualifyMin: { s1: 1, s2: 1, s3: 1 },
    marks: MARKS,
    ...partial,
  });
}

test('award names pay the voted amounts and skip the team championship', () => {
  assert.equal(awardPoints('MVP'), 12);
  assert.equal(awardPoints('Finals MVP'), 8);
  assert.equal(awardPoints('Defensive Player of the Year'), 6);
  assert.equal(awardPoints('All-Pact 1st Team'), 5);
  assert.equal(awardPoints('All-Pact 1st Team Defense'), 2);
  assert.equal(awardPoints('All-Pact 2nd Team'), 2);
  assert.equal(awardPoints('Newcomer of the Year'), 3);
  assert.equal(awardPoints('Most Improved'), 3);
  assert.equal(awardPoints('Coach / GM of the Year'), 2);
  assert.equal(awardPoints('Captain/GM of the Year'), 2);
  assert.equal(awardPoints('Champions'), null);
});

test('co-winners each get the full award, and a title is 10', () => {
  const rows = board({
    games: [game('s1', [player('Ace', 1)]), game('s2', [player('Bo', 1)])],
    champs: [{ season: 's1', players: ['Ace'] }],
    awards: [{ season: 's2', name: 'Most Improved', players: ['Ace', 'Bo'] }],
  });
  const ace = rows.find((r) => r.player === 'Ace');
  const bo = rows.find((r) => r.player === 'Bo');
  assert.ok(ace && bo);
  assert.equal(ace.titles, 10);
  assert.equal(ace.awards, 3);
  assert.equal(bo.awards, 3);
  assert.equal(ace.individual, ace.total - 10);
});

test('graded-out lines are ignored and a tied record is split', () => {
  const rows = board({
    games: [
      game('s1', [player('Ace', 8), player('Ghost', 40, { note: 'Graded out' })]),
      game('s1', [player('Bo', 8)]),
      game('s2', [player('Cy', 3, { blk: 33 })]),
      game('s2', [player('Dee', 3, { blk: 33 })]),
      game('s3', [player('Ed', 3, { blk: 33 })]),
    ],
  });
  const ace = rows.find((r) => r.player === 'Ace');
  assert.ok(ace);
  const gameRecord = ace.lines.find((l) => l.label.startsWith('Single-game points'));
  assert.ok(gameRecord);
  assert.equal(gameRecord.points, 1.5);
  assert.equal(gameRecord.label.includes('split 2 ways'), true);
  assert.equal(rows.some((r) => r.player === 'Ghost'), false);
  for (const name of ['Cy', 'Dee', 'Ed']) {
    const row = rows.find((r) => r.player === name);
    const line = row?.lines.find((l) => l.label.startsWith('Single-season blocks'));
    assert.ok(line, name);
    assert.ok(Math.abs(line.points - 4 / 3) < 1e-9);
  }
});

test('milestone rungs are cumulative', () => {
  const rows = board({
    games: [game('s1', [player('Ace', 20)]), game('s1', [player('Ace', 5)])],
  });
  const ace = rows.find((r) => r.player === 'Ace');
  assert.ok(ace);
  const marks = ace.lines.filter((l) => l.source === 'milestone');
  assert.deepEqual(marks.map((l) => l.points).sort((a, b) => a - b), [1, 2]);
  assert.equal(ace.milestones, 3);
});

test('each top-10 playoff run scores, and an unqualified season does not', () => {
  const rows = board({
    games: [
      game('s1', [player('Ace', 10, { fg: '4/8', ft: '2/2' })]),
      game('s1', [player('Bo', 30, { fg: '10/12', ft: '4/4' })]),
    ],
    qualifyMin: { s1: 2 },
    runs: [
      { player: 'Ace', season: 's2', gs: 20 },
      { player: 'Ace', season: 's1', gs: 10 },
      { player: 'Bo', season: 's1', gs: 15 },
    ],
  });
  const ace = rows.find((r) => r.player === 'Ace');
  assert.ok(ace);
  assert.equal(ace.playoffs, LEGACY_WEIGHTS.playoffRun[0] + LEGACY_WEIGHTS.playoffRun[2]);
  assert.equal(ace.sustained, 0);
  const bo = rows.find((r) => r.player === 'Bo');
  assert.equal(bo?.sustained, 0);
});

test('individual points break a total tie, then career Game Score', () => {
  const rows = board({
    champs: [{ season: 's1', players: ['Champ'] }],
    awards: [{ season: 's1', name: 'MVP', players: ['Star', 'Scorer'] }],
    games: [
      game('s1', [player('Champ', 1, { fg: '0/2', ft: '0/0' })]),
      game('s1', [player('Star', 1, { fg: '0/4', ft: '0/0' })]),
      game('s1', [player('Scorer', 1, { fg: '1/1', ft: '0/0' })]),
    ],
    qualifyMin: { s1: 5 },
  });
  const order = rows.map((r) => r.player);
  assert.deepEqual(order.slice(0, 3), ['Scorer', 'Star', 'Champ']);
  assert.equal(rows[0].total, rows[1].total);
  assert.equal(rows[0].individual, rows[1].individual);
  assert.ok((rows[0].careerGs ?? 0) > (rows[1].careerGs ?? 0));
  assert.ok(rows[1].individual > rows[2].individual);
  assert.equal(rows[2].titles, 10);
  assert.equal(rows[2].individual, rows[2].total - 10);
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].hof, true);
});
