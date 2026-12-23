import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { normalizeSeason } from '../data/load.ts';
import type { Consts, Game, SeasonData, SeasonKey } from '../types.ts';
import { awardPoints, scoreLegacy, type LegacyGame, type LegacyInput, type LegacyPlayer } from './legacy.ts';
import {
  buildSeasonRaces,
  defaultAwardTab,
  awardHonorLeaders,
  gamesBeforeLast,
  headlineWinners,
  officialAwardsOf,
  playerRaceLines,
  priorPlayersOf,
  raceFrontrunners,
  regularSeasonGames,
  RACE_DISCLAIMER,
} from './awardRaces.ts';
import { gamesBeforeWeek, snapshotSeason } from './awards.ts';

function box(p: string, pts: number, extra: Partial<{ reb: number; ast: number; stl: number; blk: number; to: number }> = {}) {
  return {
    p,
    g: 'A',
    pts,
    reb: extra.reb ?? 4,
    ast: extra.ast ?? 3,
    stl: extra.stl ?? 1,
    blk: extra.blk ?? 0,
    to: extra.to ?? 1,
    fg: `${Math.max(1, Math.round(pts / 2))}/10`,
    tp: '1/3',
    ft: '2/2',
  };
}

function game(id: number, date: string, aTeam: string, bTeam: string, aPts: number, bPts: number, aPlayers: ReturnType<typeof box>[], bPlayers: ReturnType<typeof box>[], extra: Partial<Game> = {}): Game {
  return {
    id,
    full: true,
    date,
    playoff: false,
    label: `Game ${id}`,
    key: `g${id}`,
    sides: [
      { team: aTeam, name: aTeam, pts: aPts, players: aPlayers },
      { team: bTeam, name: bTeam, pts: bPts, players: bPlayers },
    ],
    ...extra,
  };
}

function season(games: Game[]): SeasonData {
  return normalizeSeason({ games });
}

function league(partial: Partial<Record<SeasonKey, Game[]>>): Record<SeasonKey, SeasonData> {
  return {
    s1: season(partial.s1 ?? []),
    s2: season(partial.s2 ?? []),
    s3: season(partial.s3 ?? []),
    s4: season(partial.s4 ?? []),
  };
}

const g1 = game(1, 'Nov 1', 'Team Ace', 'Team Bo', 80, 70, [box('Star', 30, { ast: 8 }), box('Big', 12, { reb: 14, blk: 4 })], [box('Guard', 18)]);
const g2 = game(2, 'Nov 20', 'Team Ace', 'Team Bo', 90, 88, [box('Star', 40, { ast: 10 }), box('Big', 10, { reb: 12, blk: 3 })], [box('Guard', 22, { stl: 4 })]);
const g3 = game(3, 'Dec 10', 'Team Ace', 'Team Bo', 77, 81, [box('Star', 22), box('Big', 8, { reb: 10, blk: 2 })], [box('Guard', 28, { stl: 5 }), box('Kid', 16)]);

test('a season with no logged games has not started a race', () => {
  const races = buildSeasonRaces('s4', league({}));
  assert.equal(races.started, false);
  assert.equal(races.gamesLogged, 0);
  assert.deepEqual(races.boards, []);
  assert.deepEqual(races.eligibility, []);
  assert.match(races.disclaimer, /never decide winners/);
});

test('playoff games do not start or move a race', () => {
  const po = game(9, 'Dec 20', 'Team Ace', 'Team Bo', 100, 90, [box('Star', 50)], [box('Guard', 20)], { playoff: true });
  const races = buildSeasonRaces('s4', league({ s4: [po] }));
  assert.equal(races.started, false);
  assert.equal(regularSeasonGames([po]).length, 0);
});

test('previous ranking uses the last logged game, not a calendar week', () => {
  const close = [
    game(1, 'Dec 8', 'Team Ace', 'Team Bo', 80, 70, [box('Star', 30)], [box('Guard', 18)]),
    game(2, 'Dec 9', 'Team Ace', 'Team Bo', 82, 75, [box('Star', 28)], [box('Guard', 20)]),
    game(3, 'Dec 10', 'Team Ace', 'Team Bo', 77, 81, [box('Star', 22)], [box('Guard', 28)]),
  ];
  const beforeLast = gamesBeforeLast(close);
  assert.deepEqual(beforeLast.map((g) => g.id), [1, 2]);
  const weekCut = gamesBeforeWeek(close);
  assert.deepEqual(weekCut.map((g) => g.id), []);
  assert.notDeepEqual(beforeLast.map((g) => g.id), weekCut.map((g) => g.id));
});

test('one logged game marks every published row as new', () => {
  const races = buildSeasonRaces('s3', league({ s3: [g1] }));
  assert.equal(races.started, true);
  assert.equal(races.gamesLogged, 1);
  assert.equal(races.previousGamesLogged, 0);
  const mvp = races.boards.find((b) => b.id === 'mvp');
  assert.ok(mvp && mvp.rows.length > 0);
  assert.equal(mvp.rows[0].name, 'Star');
  assert.equal(mvp.rows[0].move.kind, 'new');
  assert.equal(mvp.rows[0].previousRank, null);
});

test('a later logged game can move a player up the ladder', () => {
  const races = buildSeasonRaces('s3', league({ s3: [g1, g2, g3] }));
  const mvp = races.boards.find((b) => b.id === 'mvp')!;
  assert.equal(mvp.rows[0].name, 'Star');
  const dpoy = races.boards.find((b) => b.id === 'dpoy')!;
  const names = dpoy.field.map((r) => r.name);
  assert.ok(names.includes('Big'));
  const guard = dpoy.field.find((r) => r.name === 'Guard');
  assert.ok(guard);
  assert.equal(guard.history.length, 3);
  assert.ok(guard.history.every((r) => r == null || r >= 1));
  assert.ok(guard.history[2] != null);
});

test('eligibility keeps unqualified players off the published ladder', () => {
  const padded: Game[] = [];
  for (let i = 1; i <= 6; i++) {
    padded.push(
      game(
        i,
        `Nov ${i}`,
        'Team Ace',
        'Team Bo',
        80,
        70,
        [box('Star', 30), box('Big', 10, { reb: 12, blk: 3 })],
        i <= 2 ? [box('Spark', 25, { stl: 6 })] : [box('Guard', 12)],
      ),
    );
  }
  const races = buildSeasonRaces('s3', league({ s3: padded }));
  assert.ok(races.qualifyMin >= 2);
  const spark = races.eligibility.find((e) => e.name === 'Spark');
  assert.ok(spark);
  assert.equal(spark.qualified, false);
  assert.match(spark.note, /more logged game/);
  const mvpNames = races.boards.find((b) => b.id === 'mvp')!.field.map((r) => r.name);
  assert.equal(mvpNames.includes('Spark'), false);
  const emerging = races.boards.flatMap((b) => b.emerging.map((e) => e.name));
  assert.ok(emerging.includes('Spark'));
});

test('newcomer eligibility requires no prior-season logged games', () => {
  const prior = [game(1, 'Oct 1', 'Team Ace', 'Team Bo', 70, 60, [box('Vet', 20)], [box('Guard', 10)])];
  const now = [
    game(1, 'Nov 1', 'Team Ace', 'Team Bo', 80, 70, [box('Vet', 22), box('Rook', 24)], [box('Guard', 11)]),
    game(2, 'Nov 2', 'Team Ace', 'Team Bo', 80, 70, [box('Vet', 18), box('Rook', 20)], [box('Guard', 9)]),
  ];
  const seasons = league({ s2: prior, s3: now });
  assert.equal(priorPlayersOf(seasons, 's3').has('Vet'), true);
  assert.equal(priorPlayersOf(seasons, 's3').has('Rook'), false);
  const races = buildSeasonRaces('s3', seasons);
  const names = races.boards.find((b) => b.id === 'newcomer')!.field.map((r) => r.name);
  assert.deepEqual(names, ['Rook']);
  const vet = playerRaceLines(races, 'Vet').find((l) => l.id === 'newcomer')!;
  assert.equal(vet.eligible, false);
  assert.match(vet.eligibilityNote, /Not a newcomer/);
});

test('award races do not change official winners or Legacy scores', () => {
  const official = [{ name: 'MVP', winners: ['Voted'] }];
  const races = buildSeasonRaces('s3', league({ s3: [g1, g2] }), official);
  const mvpBoard = races.boards.find((b) => b.id === 'mvp')!;
  assert.notEqual(mvpBoard.rows[0].name, 'Voted');
  assert.deepEqual(mvpBoard.officialWinners, ['Voted']);
  assert.equal(officialAwardsOf('s3', { AW: [], AW2O: [], AW3O: [{ name: 'MVP', w: ['Voted'] }] })[0].winners[0], 'Voted');
  assert.equal(awardPoints('MVP'), 12);

  const player = (name: string, pts: number): LegacyPlayer => ({
    p: name, pts, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fg: '0/0', ft: '0/0',
  });
  const lg: LegacyGame = {
    season: 's3',
    playoff: false,
    full: true,
    sides: [{ players: [player('Star', 1)] }, { players: [player('Voted', 1)] }],
  };
  const input: LegacyInput = {
    champs: [],
    awards: [{ season: 's3', name: 'MVP', players: ['Voted'] }],
    games: [lg],
    runs: [],
    qualifyMin: { s3: 1 },
    marks: [
      { stat: 'pts', marks: [999] },
      { stat: 'reb', marks: [999] },
      { stat: 'ast', marks: [999] },
      { stat: 'stl', marks: [999] },
      { stat: 'blk', marks: [999] },
    ],
  };
  const rows = scoreLegacy(input);
  const voted = rows.find((r) => r.player === 'Voted');
  const star = rows.find((r) => r.player === 'Star');
  assert.equal(voted?.awards, 12);
  assert.equal(star?.awards ?? 0, 0);
  assert.match(RACE_DISCLAIMER, /Legacy/);
});

test('the latest logged game can change published order', () => {
  const first = game(1, 'Nov 1', 'Team Ace', 'Team Bo', 90, 70, [box('Star', 40)], [box('Chaser', 12)]);
  const second = game(2, 'Nov 2', 'Team Ace', 'Team Bo', 60, 95, [box('Star', 8)], [box('Chaser', 45, { ast: 12, reb: 10 })]);
  const races = buildSeasonRaces('s3', league({ s3: [first, second] }));
  const mvp = races.boards.find((b) => b.id === 'mvp')!;
  assert.equal(mvp.rows[0].name, 'Chaser');
  const chaser = mvp.field.find((r) => r.name === 'Chaser')!;
  assert.equal(chaser.move.kind, 'up');
  assert.equal(chaser.history[0]! > chaser.history[1]!, true);
});

test('honorable mentions move on the full ladder, not as NEW in the published window', () => {
  const games = [
    game(1, 'Nov 1', 'Team Ace', 'Team Bo', 90, 70, [box('A', 40), box('B', 30), box('C', 20), box('D', 18), box('E', 16), box('F', 8)], [box('G', 12)]),
    game(2, 'Nov 2', 'Team Ace', 'Team Bo', 70, 88, [box('A', 10), box('B', 12), box('C', 14), box('D', 16), box('E', 18), box('F', 36, { ast: 10 })], [box('G', 22)]),
  ];
  const races = buildSeasonRaces('s3', league({ s3: games }));
  const mvp = races.boards.find((b) => b.id === 'mvp')!;
  assert.ok(mvp.honorable.length > 0);
  for (const row of [...mvp.rows, ...mvp.honorable]) {
    if (row.previousRank != null) assert.notEqual(row.move.kind, 'new');
  }
  const f = mvp.field.find((r) => r.name === 'F')!;
  assert.ok(f.previousRank != null && f.rank < f.previousRank);
  assert.equal(f.move.kind, 'up');
});

test('frontrunners are the current leaders of the headline races', () => {
  const races = buildSeasonRaces('s3', league({ s3: [g1, g2] }));
  const leads = raceFrontrunners(races);
  assert.ok(leads.length >= 1);
  assert.equal(leads[0].name, races.boards.find((b) => b.id === 'mvp')!.rows[0].name);
});

test('awards default to official results in offseason or completed seasons, races during play', () => {
  assert.equal(defaultAwardTab('s3', season([g1])), 'official');
  assert.equal(defaultAwardTab('s4', season([])), 'official');
  assert.equal(defaultAwardTab('s4', season([g1])), 'races');
});

test('a missing newcomer does not relabel the MIP frontrunner', () => {
  const races = buildSeasonRaces('s3', league({ s2: [g1], s3: [g1, g2] }));
  const leads = raceFrontrunners(races);
  assert.equal(leads.some(l => l.raceId === 'newcomer'), false);
  assert.equal(leads.find(l => l.raceId === 'mip')?.raceTitle, 'Most Improved');
});

test('player cannot be projected on both All-Pact teams', () => {
  const races = buildSeasonRaces('s3', league({ s3: [g1] }));
  const lines = playerRaceLines(races, 'Star');
  assert.ok(lines.find(l => l.id === 'all-pact-1')?.rank);
  assert.equal(lines.find(l => l.id === 'all-pact-2')?.rank, null);
});

test('career award leaders count official honors once, excluding titles and pending awards', () => {
  const c = {
    S1CHAMPS: ['Star'], S2CHAMPS: [], S3CHAMPS: [],
    AW: [{ name: 'MVP', final: true, players: [['Star', '']] }, { name: 'DPOY', final: false, players: [['Future', '']] }],
    AW2O: [{ name: 'MVP', w: ['Star'] }, { name: 'MVP', w: ['Star'] }, { name: 'Most Improved', w: ['Future'], pending: true }],
    AW3O: [{ name: 'All-Pact 1st Team', w: ['Star', 'Guard'] }],
  } as unknown as Consts;
  assert.deepEqual(awardHonorLeaders(c).map(r => [r.player, r.total]), [['Star', 3], ['Guard', 1]]);
});

test('headline winners come from the vote, in order, and stay empty until recorded', () => {
  const official = [
    { name: 'Most Improved', winners: ['Riser'] },
    { name: 'Finals MVP', winners: ['Closer'] },
    { name: 'MVP', winners: ['Voted'] },
    { name: 'Newcomer of the Year', winners: [] },
  ];
  assert.deepEqual(headlineWinners(official).map((a) => a.winners[0]), ['Voted', 'Riser']);
  assert.deepEqual(headlineWinners([]), []);
});

const S3 = new URL('../../public/data/s3.json', import.meta.url);
test('real data: races and player pages show the same Matchup +/−', { skip: !existsSync(S3) }, () => {
  for (const season of ['s1', 's2', 's3']) {
    const data = normalizeSeason(JSON.parse(readFileSync(new URL(`../../public/data/${season}.json`, import.meta.url), 'utf8')));
    const races = new Map(snapshotSeason(data.games, data.matchup_rules).players.map((p) => [p.player, p.mpm]));
    for (const p of data.players) assert.equal(races.get(p.player), p.mpm, `${season} ${p.player}`);
  }
});

test('a reported matchup only applies in the season that lists it', () => {
  const night = (id: number, second: string, b0: number) =>
    game(id, 'Dec 1', 'Team A', 'Team B', 20, 20, [box('a0', 10), box(second, 10)], [box('b0', b0), box('b1', 2)]);
  const games = [night(1, 'a1', 30), night(2, 'a2', 10), night(3, 'a2', 10)];
  const mpm = (rules?: Record<string, number>) => snapshotSeason(games, rules).players.find((p) => p.player === 'a1')?.mpm;
  assert.equal(mpm(), 0); // his own slot: b1 scored his usual 2
  assert.equal(mpm({ a1: 0 }), 5); // reported on b0: 20 over his usual 10, over 1 game + 3
});
