import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hofFloor, nextHofFloor } from './eras.ts';
import { awardPoints, compareLegacy, eraRace, LEGACY_WEIGHTS, scopeLegacy, scoreLegacy, type LegacyGame, type LegacyInput, type LegacyPlayer } from './legacy.ts';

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

test('an era only counts its own seasons', () => {
  const full = {
    champs: [{ season: 's1', players: ['Ace'] }, { season: 's2', players: ['Bo'] }],
    awards: [{ season: 's2', name: 'MVP', players: ['Bo'] }],
    games: [
      game('s1', [player('Ace', 12)]),
      game('s2', [player('Ace', 40), player('Bo', 15)]),
    ],
    runs: [{ player: 'Bo', season: 's2', gs: 20 }],
    qualifyMin: { s1: 1, s2: 1 },
    marks: MARKS,
  };
  const both = scoreLegacy(full);
  const early = scoreLegacy(scopeLegacy(full, ['s1']));
  const aceBoth = both.find((r) => r.player === 'Ace');
  const aceEarly = early.find((r) => r.player === 'Ace');
  assert.ok(aceBoth && aceEarly);
  assert.ok(aceBoth.milestones > aceEarly.milestones);
  assert.equal(aceEarly.titles, 10);
  assert.equal(early.some((r) => r.player === 'Bo'), false);
  assert.equal(early.some((r) => r.lines.some((l) => l.label.includes('s2') || l.label.startsWith('S2'))), false);
});

test('a frozen class stays put when someone else later scores more', () => {
  const rows = [
    { player: 'Newcomer', total: 40 },
    { player: 'Old', total: 10 },
  ];
  const race = eraRace(rows, { name: 'Pact 1', closed: true, inducted: ['Old'] });
  assert.deepEqual(race.names, ['Old']);
  assert.equal(race.status, 'inducted');
  assert.equal(race.label, 'Pact 1 Hall of Fame');
  assert.equal(race.computed, false);
});

test('a closed era with no stored class is computed and marked as such', () => {
  const rows = [{ player: 'Ace', total: 5 }, { player: 'Bo', total: 4 }];
  const race = eraRace(rows, { name: 'Pact 1', closed: true });
  assert.deepEqual(race.names, ['Ace', 'Bo']);
  assert.equal(race.computed, true);
});

test('an open era is a live race, with the 10th score as the line to beat', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ player: `P${i + 1}`, total: 30 - i }));
  const race = eraRace(rows, { name: 'Pact 1', closed: false });
  assert.equal(race.status, 'live');
  assert.equal(race.label, 'On track for the Pact 1 Hall of Fame');
  assert.equal(race.names.length, 10);
  assert.equal(race.names[9], 'P10');
  assert.equal(race.line, 21);
  assert.deepEqual(race.behind.map((c) => [c.player, c.rank, c.gap]), [
    ['P11', 11, 1],
    ['P12', 12, 2],
  ]);
});

test('the floor stays 21 through season 3, then climbs by 10 from season 4', () => {
  assert.equal(hofFloor(1), 21);
  assert.equal(hofFloor(2), 21);
  assert.equal(hofFloor(3), 21);
  assert.equal(hofFloor(4), 31);
  assert.equal(hofFloor(5), 41);
  assert.equal(nextHofFloor(3), 31);
  assert.equal(nextHofFloor(5), 51);
});

test('at a tie on the floor, individual points then career Game Score decide who is left out', () => {
  const rows = [
    ...Array.from({ length: 6 }, (_, i) => ({ player: `High${i}`, total: 40 - i, individual: 40 - i, careerGs: 10 })),
    { player: 'DreLimitz-', total: 21, individual: 21, careerGs: 17.77 },
    { player: 'Sam_iwnl1', total: 21, individual: 11, careerGs: 12.92 },
    { player: 'Symmph', total: 21, individual: 11, careerGs: 12.6 },
    { player: 'CashoutAC', total: 21, individual: 11, careerGs: 11.83 },
    { player: 'vNard0_', total: 21, individual: 11, careerGs: 8.08 },
  ].sort(compareLegacy);
  const race = eraRace(rows, { name: 'Pact 1', closed: false }, hofFloor(3));
  assert.equal(race.names.length, 10);
  assert.equal(race.names.includes('DreLimitz-'), true);
  assert.equal(race.names.includes('CashoutAC'), true);
  assert.equal(race.names.includes('vNard0_'), false);
  assert.equal(race.line, 21);
  assert.equal(race.behind[0].player, 'vNard0_');
  assert.equal(race.behind[0].gap, 0);
});

test('a score under the floor is not on track', () => {
  const race = eraRace(
    [{ player: 'Ace', total: 25 }, { player: 'Bo', total: 20 }],
    { name: 'Pact 1', closed: false },
    21,
  );
  assert.deepEqual(race.names, ['Ace']);
  assert.equal(race.line, 21);
  assert.equal(race.behind[0].gap, 1);
});

test('tab records score field goals, 3s, playoff highs, double-doubles and efficiency', () => {
  const a = player('A', 30, { fg: '12/20', tp: '4/8', ft: '2/2', reb: 10, ast: 2, to: 1 });
  const b = player('B', 20, { fg: '8/20', tp: '1/6', ft: '3/4', reb: 4, ast: 9, to: 1, blk: 3 });
  const games = [
    game('s1', [a, b]),
    game('s1', [{ ...a, pts: 12, reb: 11, fg: '5/9', tp: '2/3' }, b]),
    game('s1', [a, { ...b, fg: '9/15', tp: '5/7', pts: 23 }], { playoff: true }),
    game('s1', [{ ...a, ast: 10 }, b], { playoff: true }),
  ];
  const on = board({ games, tabRecords: true, teamGames: { s1: 2 } });
  const off = board({ games });
  const labels = (rows: ReturnType<typeof board>, name: string) =>
    rows.find((r) => r.player === name)?.lines.filter((l) => l.source === 'record').map((l) => l.label) ?? [];
  assert.ok(labels(on, 'A').includes('Single-game field goals made record, 12'));
  assert.ok(labels(on, 'B').includes('Single-game 3s made record, 5') === false, 'playoff 3s are not regular-season 3s');
  assert.ok(labels(on, 'B').includes('Playoff single-game 3s made record, 5'));
  assert.ok(labels(on, 'A').includes('Most double-doubles, 2'));
  assert.ok(labels(on, 'A').includes('Most playoff double-doubles, 2'));
  assert.ok(labels(on, 'B').some((l) => l.startsWith('Best assist-to-turnover')));
  // Turnovers never score, and nothing new scores unless the flag is on.
  assert.ok(!labels(on, 'A').some((l) => l.includes('turnovers record')));
  assert.equal(labels(off, 'A').some((l) => l.includes('field goals made')), false);
  const total = (rows: ReturnType<typeof board>, name: string) => rows.find((r) => r.player === name)?.total ?? 0;
  assert.ok(total(on, 'A') > total(off, 'A'));
});
