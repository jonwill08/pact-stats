import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SeasonData, SeasonKey, TaggedGame } from '../types.ts';
import {
  careerHighs,
  careerSplit,
  careerTimeline,
  playerCareer,
  seasonProgression,
  standoutGames,
  teamHistory,
} from './career.ts';

const line = (p: string, pts: number, extra: Record<string, unknown> = {}) =>
  ({ p, g: 'B', pts, reb: 2, ast: 1, stl: 0, blk: 0, to: 1, fg: '4/8', tp: '1/3', ft: '1/2', ...extra });

function game(
  id: number,
  season: SeasonKey,
  a: string,
  b: string,
  aLines: ReturnType<typeof line>[],
  bLines: ReturnType<typeof line>[] = [],
  extra: Partial<TaggedGame> = {},
): TaggedGame {
  return {
    id, season, full: true, playoff: false, label: `G${id}`, key: `g${id}`,
    sides: [
      { team: a, name: a, pts: 50, players: aLines },
      { team: b, name: b, pts: 40, players: bLines },
    ],
    ...extra,
  };
}

const games: TaggedGame[] = [
  game(1, 's1', 'Team Tone', 'Team EJ', [line('Sam', 12, { reb: 8, ast: 2 })]),
  game(2, 's1', 'Team Tone', 'Team Vee', [line('Sam', 20, { reb: 3, ast: 7 })]),
  game(3, 's2', 'Team EJ', 'Team Tone', [line('Sam', 16, { reb: 4, ast: 4 })]),
  game(4, 's2', 'Team EJ', 'Team Cut', [line('Sam', 8, { note: 'Graded out', reb: 0, ast: 0, pts: 0, fg: '0/0' })]),
  game(5, 's3', 'Team Algorithm', 'Team EJ', [line('Sam', 28, { reb: 6, ast: 5 })], [], { playoff: true, label: 'Finals G1' }),
];

test('verified team history follows box scores, including a mid-career team change', () => {
  const stints = teamHistory(games, 'Sam');
  assert.deepEqual(stints.map((s) => `${s.season}:${s.team}:${s.gp}`), [
    's1:Team Tone:2',
    's2:Team EJ:2',
    's3:Team Algorithm:1',
  ]);
});

test('season progression is regular-season only and reports Game Score change', () => {
  const rows = seasonProgression(games, 'Sam');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].season, 's1');
  assert.equal(rows[0].gp, 2);
  assert.equal(rows[0].gsDelta, null);
  assert.equal(rows[1].season, 's2');
  assert.ok(rows[1].gsDelta != null);
});

test('career highs skip graded-out lines and keep playoff games', () => {
  const highs = careerHighs(games, 'Sam');
  const pts = highs.find((h) => h.stat === 'pts');
  assert.equal(pts?.value, 28);
  assert.equal(pts?.playoff, true);
  assert.equal(pts?.gameKey, 'g5');
});

test('standout games rank by Game Score', () => {
  const top = standoutGames(games, 'Sam', 2);
  assert.equal(top[0].gameKey, 'g5');
  assert.equal(top[0].opponent, 'Team EJ');
});

test('regular-season vs playoff split keeps both samples', () => {
  const split = careerSplit(games, 'Sam');
  assert.equal(split.regular?.gp, 4);
  assert.equal(split.playoffs?.gp, 1);
  assert.equal(split.playoffs?.pts, 28);
});

test('timeline records team changes and championship marks from verified lists', () => {
  const events = careerTimeline(games, 'Sam', {
    CAREER: { Sam: [['u', 'Un-retired', 'Season 3']] },
    S1CHAMPS: ['Sam'],
    S2CHAMPS: [],
    S3CHAMPS: ['Sam'],
  });
  assert.ok(events.some((e) => e.kind === 'team' && e.title.includes('Team Tone')));
  assert.ok(events.some((e) => e.kind === 'team' && e.title.includes('Team EJ')));
  assert.ok(events.some((e) => e.title === 'Season 1 champion'));
  assert.ok(events.some((e) => e.title === 'Un-retired'));
});

test('playerCareer is empty when the name has no box scores', () => {
  const seasons = Object.fromEntries(['s1', 's2', 's3', 's4'].map((s) => [s, { games: [] }])) as Record<SeasonKey, SeasonData>;
  const card = playerCareer('Nobody', seasons);
  assert.equal(card.teams.length, 0);
  assert.equal(card.highs.length, 0);
  assert.equal(card.split.regular, null);
});


test('unseasoned career notes do not infer a season from a calendar day', () => {
  const events = careerTimeline(games, 'Sam', { CAREER: { Sam: [['r', 'Retired', 'Nov 10']] }, S1CHAMPS: [], S2CHAMPS: [], S3CHAMPS: [] });
  assert.equal(events.find(e => e.title === 'Retired')?.season, null);
});
