import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBracket, seedingNow, SERIES_WINS } from './bracket.ts';
import type { Game, SeasonData, Series, Standing } from '../types.ts';

let nextId = 1;
function game(key: string, a: string, pa: number, b: string, pb: number, playoff = true): Game {
  return {
    id: nextId++,
    full: true,
    playoff,
    label: key,
    key,
    date: '2026-01-01',
    sides: [
      { team: a, name: a, pts: pa, players: [] },
      { team: b, name: b, pts: pb, players: [] },
    ],
  };
}
const st = (team: string, w: number, l: number, gp = w + l): Standing => ({ team, crew: '', sw: 0, sl: 0, w, l, pf: w * 50, pa: l * 50, gp });
function series(round: string, keys: string[], a: string, b: string, wa = 0, wb = 0): Series {
  return { round, keys, a, b, wa, wb };
}
function data(games: Game[], standings: Standing[], ser: Series[]): SeasonData {
  return { games, standings, series: ser } as unknown as SeasonData;
}

const S1_ST = [st('Team Vee', 8, 0), st('Team Tone', 6, 2), st('Team EJ', 4, 4), st('Team Ahmad', 2, 6), st('Team Cut', 0, 8)];

function s1() {
  nextId = 1;
  const g = [
    game('p1', 'Team Ahmad', 50, 'Team Cut', 40),
    game('p2', 'Team Ahmad', 50, 'Team Cut', 41),
    game('p3', 'Team Tone', 60, 'Team EJ', 50),
    game('p4', 'Team EJ', 60, 'Team Tone', 50),
    game('p5', 'Team Tone', 60, 'Team EJ', 50),
    game('p6', 'Team Vee', 40, 'Team Ahmad', 50),
    game('p7', 'Team Vee', 40, 'Team Ahmad', 50),
    game('p8', 'Team Tone', 60, 'Team Ahmad', 50),
    game('p9', 'Team Tone', 60, 'Team Ahmad', 50),
  ];
  // Deliberately list Semifinal before the R1 series that feed it out of order.
  const ser = [
    series('Round 1 · #4 vs #5', ['p1', 'p2'], 'Team Ahmad', 'Team Cut'),
    series('Round 1 · #2 vs #3', ['p3', 'p4', 'p5'], 'Team Tone', 'Team EJ'),
    series('Semifinal · #1 vs #4', ['p6', 'p7'], 'Team Vee', 'Team Ahmad'),
    series('Finals · #2 vs #4', ['p8', 'p9'], 'Team Tone', 'Team Ahmad'),
  ];
  return data(g, S1_ST, ser);
}

test('S1 shape: seeds from standings, bye, rounds, champion', () => {
  const b = buildBracket(s1())!;
  assert.equal(SERIES_WINS, 2);
  assert.deepEqual(b.rounds.map((r) => r.name), ['Round 1', 'Semifinal', 'Finals']);
  assert.deepEqual(b.byes, [{ team: 'Team Vee', seed: 1 }]);
  const r1 = b.rounds[0].series;
  // Tone/EJ... Ahmad feeds the Semifinal, Tone feeds the Finals only: Ahmad series first.
  assert.equal(r1[0].a.team, 'Team Ahmad');
  assert.equal(r1[0].a.seed, 4);
  assert.equal(r1[0].b.seed, 5);
  assert.equal(r1[1].a.seed, 2);
  assert.equal(r1[1].summary, 'Team Tone 2–1');
  assert.equal(b.champion, 'Team Tone');
});

test('wins recomputed from games, not wa/wb', () => {
  const d = s1();
  d.series[0].wa = 0;
  d.series[0].wb = 2;
  const s = buildBracket(d)!.rounds[0].series.find((x) => x.a.team === 'Team Ahmad')!;
  assert.equal(s.a.wins, 2);
  assert.equal(s.winner, 'Team Ahmad');
  assert.equal(s.status, 'final');
  assert.equal(s.games[0].aPts, 50);
});

function s2() {
  nextId = 1;
  const stand = [st('Team Vee', 10, 2), st('Team Tone', 9, 3), st('Team EJ', 8, 4), st('Team Ahmad', 6, 6), st('Team Cut', 5, 7), st('Team Tre', 4, 8), st('Team Z', 0, 12)];
  const g = [
    game('p1', 'Team Cut', 50, 'Team Tre', 40),
    game('p2', 'Team Cut', 50, 'Team Tre', 40),
    game('p3', 'Team Ahmad', 50, 'Team Z', 40),
    game('p4', 'Team Z', 50, 'Team Ahmad', 40),
    game('p5', 'Team Ahmad', 50, 'Team Z', 40),
    game('p6', 'Team Vee', 50, 'Team Cut', 40),
    game('p7', 'Team Vee', 50, 'Team Cut', 40),
  ];
  const ser = [
    series('Round 1 · #4 Cut vs #5 Tre', ['p1', 'p2'], 'Team Cut', 'Team Tre'),
    series('Round 1 · #3 Ahmad vs #6 Z', ['p3', 'p4', 'p5'], 'Team Ahmad', 'Team Z'),
    series('Round 2 · #1 Vee vs #4 Cut', ['p6', 'p7'], 'Team Vee', 'Team Cut'),
    series('Round 2 · #2 Tone vs #3 Ahmad', [], 'Team Tone', 'Team Ahmad'),
    series('Final · #1 Vee vs #2 Tone', [], 'Team Vee', 'Team Tone'),
  ];
  return data(g, stand, ser);
}

test('S2 shape: seeds from text, two byes, 2-1 and 2-0', () => {
  const b = buildBracket(s2())!;
  const all = b.rounds.flatMap((r) => r.series);
  const seedOf = (t: string) => all.flatMap((s) => [s.a, s.b]).find((x) => x.team === t)!.seed;
  assert.equal(seedOf('Team Cut'), 4);
  assert.equal(seedOf('Team Tre'), 5);
  assert.equal(seedOf('Team Ahmad'), 3);
  assert.equal(seedOf('Team Z'), 6);
  assert.deepEqual(b.byes.map((x) => x.team), ['Team Vee', 'Team Tone']);
  assert.equal(b.rounds[0].series.find((s) => s.a.team === 'Team Cut')!.summary, 'Team Cut 2–0');
  assert.equal(b.rounds[0].series.find((s) => s.a.team === 'Team Ahmad')!.summary, 'Team Ahmad 2–1');
  assert.equal(b.champion, null); // final has no games
});

test('text seeds win over standings order (Ahmad #6 although 4th)', () => {
  const d = s2();
  d.series[1] = series('Round 1 · #3 Z vs #6 Ahmad', ['p3', 'p4', 'p5'], 'Team Ahmad', 'Team Z');
  d.series[3] = series('Round 2 · #2 Tone vs #3 Z', [], 'Team Tone', 'Team Z');
  const b = buildBracket(d)!;
  const ahmad = b.rounds[0].series.flatMap((s) => [s.a, s.b]).find((x) => x.team === 'Team Ahmad')!;
  assert.equal(ahmad.seed, 6);
});

test('round order and feeder order', () => {
  const b = buildBracket(s2())!;
  assert.deepEqual(b.rounds.map((r) => r.name), ['Round 1', 'Round 2', 'Final']);
  // Cut/Tre feeds Vee-Cut (index 0), Ahmad/Z feeds Tone-Ahmad (index 1)
  assert.deepEqual(b.rounds[0].series.map((s) => s.a.team), ['Team Cut', 'Team Ahmad']);
  const swapped = s2();
  swapped.series.splice(0, 2, swapped.series[1], swapped.series[0]);
  assert.deepEqual(buildBracket(swapped)!.rounds[0].series.map((s) => s.a.team), ['Team Cut', 'Team Ahmad']);
});

test('live series with one game; champion null when final undecided', () => {
  nextId = 1;
  const g = [game('p1', 'Team A', 50, 'Team B', 40)];
  const d = data(g, [st('Team A', 2, 0), st('Team B', 0, 2)], [series('Final · #1 vs #2', ['p1'], 'Team A', 'Team B')]);
  const b = buildBracket(d)!;
  const s = b.rounds[0].series[0];
  assert.equal(s.status, 'live');
  assert.equal(s.winner, null);
  assert.equal(s.a.wins, 1);
  assert.equal(b.champion, null);
  assert.equal(s.summary, 'Team A leads 1–0');
});

test('no playoffs -> null; seedingNow order and games left', () => {
  nextId = 1;
  const reg = [game('g1', 'Team A', 50, 'Team B', 40, false)];
  const d = data(reg, [st('Team A', 1, 3), st('Team B', 3, 1), st('Team C', 0, 0)], []);
  assert.equal(buildBracket(d), null);
  const rows = seedingNow(d, 's3');
  assert.deepEqual(rows.map((r) => r.team), ['Team B', 'Team A', 'Team C']);
  assert.deepEqual(rows.map((r) => r.seed), [1, 2, 3]);
  assert.deepEqual(rows.map((r) => r.left), [0, 0, 4]);
});

test('orphan playoff games grouped into a Playoffs series', () => {
  nextId = 1;
  const g = [game('p1', 'Team A', 50, 'Team B', 40), game('p2', 'Team B', 50, 'Team A', 40), game('p3', 'Team C', 50, 'Team A', 40)];
  const d = data(g, [st('Team A', 3, 0), st('Team B', 2, 1), st('Team C', 1, 2)], []);
  const b = buildBracket(d)!;
  assert.equal(b.rounds.length, 1);
  assert.equal(b.rounds[0].name, 'Playoffs');
  assert.equal(b.rounds[0].series.length, 2);
  assert.equal(b.rounds[0].series[0].games.length, 2);
  assert.equal(b.champion, null);
});

test('games keep the order season_meta lists them even when ids are out of order (S1 round 1)', () => {
  nextId = 1;
  // File/id order is G3, G1, G2 but the series lists G1, G2, G3 by label.
  const g3 = { ...game('p19', 'Team B', 62, 'Team A', 63), label: 'Round 1 G3' };
  const g1 = { ...game('p25', 'Team A', 55, 'Team B', 43), label: 'Round 1 G1' };
  const g2 = { ...game('p26', 'Team A', 45, 'Team B', 56), label: 'Round 1 G2' };
  const d = data([g3, g1, g2], [st('Team A', 2, 0), st('Team B', 1, 1)], [series('Round 1 · #1 vs #2', ['p25', 'p26', 'p19'], 'Team A', 'Team B')]);
  const s = buildBracket(d)!.rounds[0].series[0];
  assert.deepEqual(s.games.map((x) => x.short), ['G1', 'G2', 'G3']);
  assert.deepEqual(s.games.map((x) => [x.aPts, x.bPts]), [[55, 43], [45, 56], [63, 62]]);
  assert.equal(s.a.wins, 2);
});

test('final season: commissioner seeds win over records, nothing left to play', () => {
  const st = (team: string, w: number, l: number) => ({ team, crew: '', sw: 0, sl: 0, w, l, pf: 50 * (w + l), pa: 50 * (w + l), gp: w + l });
  const d = {
    players: [], po_players: [], by_pos: {}, po_by_pos: {}, games: [],
    standings: [st('Team EJ', 9, 1), st('Team Algorithm', 10, 4), st('Team Vee', 9, 5)],
    series: [], final: true, seeds: ['Team Algorithm', 'Team Vee', 'Team EJ'],
  } as unknown as Parameters<typeof seedingNow>[0];
  const rows = seedingNow(d, 's3');
  assert.deepEqual(rows.map((r) => r.team), ['Team Algorithm', 'Team Vee', 'Team EJ']);
  assert.ok(rows.every((r) => r.left === 0));
});
