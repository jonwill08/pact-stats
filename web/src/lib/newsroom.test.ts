import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildNewsroom, filterStories, parseLooseDate, seasonForTx, storyMentionsUpcoming, txKind } from './newsroom.ts';
import { normalizeSeason } from '../data/load.ts';
import type { Consts, Game, SeasonData, SeasonKey, Tx } from '../types.ts';

const emptyConsts = { AW: [], AW2O: [], AW3O: [] } as Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>;

function player(p: string, pts: number, extra: Partial<{ reb: number; ast: number; stl: number; blk: number }> = {}) {
  return { p, g: 'B', pts, reb: extra.reb ?? 3, ast: extra.ast ?? 2, stl: extra.stl ?? 1, blk: extra.blk ?? 0, to: 1, fg: '8/16', tp: '1/4', ft: '2/2' };
}

function game(id: number, date: string | undefined, a: string, b: string, ap: number, bp: number, playersA: ReturnType<typeof player>[], playersB: ReturnType<typeof player>[], extra: Partial<Game> = {}): Game {
  return {
    id, full: true, date, playoff: false, label: `Game ${id}`, key: `g${id}`,
    sides: [
      { team: a, name: a, pts: ap, players: playersA },
      { team: b, name: b, pts: bp, players: playersB },
    ],
    ...extra,
  };
}

function season(games: Game[]): SeasonData {
  return normalizeSeason({ games });
}

function league( partial: Partial<Record<SeasonKey, Game[]>> ): Record<SeasonKey, SeasonData> {
  return {
    s1: season(partial.s1 ?? []),
    s2: season(partial.s2 ?? []),
    s3: season(partial.s3 ?? []),
    s4: season(partial.s4 ?? []),
  };
}

test('transaction kinds treat signings and trades as moves', () => {
  assert.equal(txKind('Signed'), 'move');
  assert.equal(txKind('Trade'), 'move');
  assert.equal(txKind('sign'), 'move');
  assert.equal(txKind('Waived'), 'note');
});

test('loose dates parse posted transaction labels', () => {
  assert.deepEqual(parseLooseDate('Dec 17 · 1:58 PM'), { month: 11, day: 17 });
  assert.deepEqual(parseLooseDate('Dec 10–11'), { month: 11, day: 11 });
  assert.deepEqual(parseLooseDate('Since Dec 10'), { month: 11, day: 10 });
  assert.deepEqual(parseLooseDate('2026-12-19'), { month: 11, day: 19 });
});

test('Season 4 transactions stay on Season 4 when that season has no games', () => {
  const seasons = league({
    s2: [game(1, 'Nov 8', 'Team EJ', 'Team Vee', 50, 40, [player('A', 12)], [player('B', 10)]), game(4, 'Nov 26', 'Team EJ', 'Team Vee', 52, 41, [player('A', 11)], [player('B', 9)])],
    s3: [game(2, 'Nov 29', 'Team EJ', 'Team Vee', 51, 44, [player('A', 14)], [player('B', 11)]), game(3, 'Dec 15', 'Team EJ', 'Team Vee', 48, 47, [player('A', 13)], [player('B', 12)])],
  });
  const s4: Tx = { d: 'Dec 17 · 12:12 PM', team: 'Team Ahmad', type: 'Signed', who: ['san1052'], note: 'Ahmad signs san1052.' };
  const s3: Tx = { d: 'Dec 2 · 1:12 PM', team: 'Team Cut', type: 'Trade', who: ['BLACKMIGO141', 'jolo117'], note: 'Cam for jolo.' };
  const offseason: Tx = { d: 'Nov 27 · 12:26 PM', team: 'Team EJ', type: 'Signed', who: ['Snacks PF/SF'], note: '3-year deal.' };
  const labeled: Tx = { d: 'Dec 17', team: 'Team EJ', type: 'Trade', who: ['IvFlight'], note: "Shown in both teams' Pre-Season 4 updates." };
  assert.equal(seasonForTx(s4, seasons), 's4');
  assert.equal(seasonForTx(s3, seasons), 's3');
  assert.equal(seasonForTx(offseason, seasons), 's3');
  assert.equal(seasonForTx(labeled, seasons), 's4');
});

test('empty Season 4 feed uses transactions and earlier seasons, never upcoming games', () => {
  const seasons = league({
    s3: [game(10, 'Dec 15', 'Team Algorithm', 'Team EJ', 60, 50, [player('JohnnyNoHands', 28, { reb: 11, ast: 4 })], [player('StayPaidTwan', 18)])],
  });
  seasons.s3.final = true;
  const tx: Tx[] = [
    { d: 'Dec 2', team: 'Team Cut', type: 'Trade', who: ['Cam'], note: 'Season 3 trade.' },
    { d: 'Dec 17 · 12:42 PM', team: 'Team EJ', type: 'Signed', who: ['DeRay'], note: 'EJ signs DeRay to 2 years. New to the league.' },
    { d: 'Dec 17', team: 'Team EJ', type: 'Trade', who: ['IvFlight', 'IICertifiedII'], note: "Pre-Season 4 trade." },
  ];
  const feed = buildNewsroom('s4', seasons, tx, emptyConsts);
  assert.equal(feed.emptyGames, true);
  assert.equal(feed.gamesLogged, 0);
  assert.ok(feed.stories.some((s) => s.kind === 'move' && /DeRay/.test(s.title)));
  assert.ok(feed.stories.some((s) => s.kind === 'move' && /Trade/.test(s.kicker)));
  assert.equal(feed.stories.some((s) => s.kind === 'performance' || s.gameKey), false);
  assert.ok(feed.earlier.some((s) => s.season === 's3'));
  for (const story of [...feed.stories, ...feed.earlier]) assert.equal(storyMentionsUpcoming(story), false);
});

test('records break only after a later logged game beats the previous high', () => {
  const seasons = league({
    s2: [game(1, 'Nov 8', 'Team EJ', 'Team Vee', 50, 40, [player('Ace', 20)], [player('B', 10)])],
    s3: [
      game(2, 'Nov 29', 'Team EJ', 'Team Vee', 55, 40, [player('Ace', 22)], [player('B', 11)]),
      game(3, 'Nov 30', 'Team EJ', 'Team Vee', 70, 40, [player('Ace', 31)], [player('B', 12)]),
    ],
  });
  const feed = buildNewsroom('s3', seasons, [], emptyConsts);
  const records = feed.stories.filter((s) => s.kind === 'record' && /Ace set the points record/.test(s.title));
  assert.deepEqual(records.map((s) => s.title), [
    'Ace set the points record with 31',
    'Ace set the points record with 22',
  ]);
  const firstSeason = buildNewsroom('s2', seasons, [], emptyConsts);
  assert.equal(firstSeason.stories.some((s) => s.kind === 'record' && /Ace set the points record with 20/.test(s.title)), false);
});

test('standout performances come from logged games only', () => {
  const seasons = league({
    s3: [game(4, 'Dec 1', 'Team Tone', 'Team Cut', 66, 50, [player('Star', 30, { reb: 12, ast: 11 })], [player('Quiet', 6)])],
  });
  const feed = buildNewsroom('s3', seasons, [], emptyConsts);
  const perfs = filterStories(feed.stories, 'performance');
  assert.equal(perfs.length, 1);
  assert.equal(perfs[0].player, 'Star');
  assert.ok(feed.stories.some((s) => s.kind === 'result' && s.gameKey === 'g4'));
  assert.equal(feed.stories.some((s) => s.player === 'Quiet' && s.kind === 'performance'), false);
});

test('real Season 4 transaction log fills the empty-season newsroom', () => {
  const root = new URL('../../../', import.meta.url);
  const moves = JSON.parse(readFileSync(new URL('league_moves.json', root), 'utf8')) as { TX: Tx[] };
  const seasons = league({
    s2: [game(1, 'Nov 8', 'Team EJ', 'Team Vee', 50, 40, [player('A', 12)], [player('B', 10)])],
    s3: [game(2, 'Nov 29', 'Team Algorithm', 'Team EJ', 61, 50, [player('JohnnyNoHands', 20)], [player('B', 11)]), game(3, 'Dec 15', 'Team Algorithm', 'Team Vee', 55, 50, [player('JohnnyNoHands', 18)], [player('C', 12)])],
  });
  const feed = buildNewsroom('s4', seasons, moves.TX, emptyConsts);
  assert.ok(feed.stories.length >= 8);
  assert.ok(feed.stories.some((s) => /DeRay|StayPaidTwan|IvFlight|san1052/.test(s.title + s.body)));
  assert.ok(feed.stories.every((s) => s.season === 's4'));
  assert.equal(feed.stories.some((s) => s.gameKey), false);
});
