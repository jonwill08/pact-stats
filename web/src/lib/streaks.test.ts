import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gameScore } from './format.ts';
import {
  MIN_SHOW,
  MIN_SHOW_COLD,
  STREAK_TYPES,
  activeStreaks,
  computeStreaks,
  recordStreaks,
  type StreakGame,
  type StreakGroup,
} from './streaks.ts';
import type { BoxPlayer, SeasonKey } from '../types.ts';

function line(p: string, pts: number, extra: Partial<BoxPlayer> = {}): BoxPlayer {
  return { p, g: 'B', pts, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fg: '0/0', tp: '0/0', ft: '0/0', ...extra };
}

/** One game: side A (team a, score sa) vs side B (team b, score sb). */
function game(key: string, a: BoxPlayer[], b: BoxPlayer[] = [], sa = 10, sb = 5, teams: [string, string] = ['Team A', 'Team B']): StreakGame {
  return { key, label: key.toUpperCase(), sides: [{ team: teams[0], pts: sa, players: a }, { team: teams[1], pts: sb, players: b }] };
}

const grp = (season: SeasonKey, games: StreakGame[]): StreakGroup => ({ season, games });
const find = (all: ReturnType<typeof computeStreaks>, type: string, who: string) => all.filter((s) => s.type === type && s.who === who);

test('exactly the 8 streak types', () => {
  assert.deepEqual(STREAK_TYPES.map((t) => t.id), ['pts15', 'dd', 'ast10', 'reb10', 'gs15', 'low8', 'win', 'loss']);
});

test('a run is counted, a miss ends it, and the snapping game is recorded', () => {
  const all = computeStreaks([grp('s3', [
    game('g1', [line('Ace', 20)]),
    game('g2', [line('Ace', 15)]),
    game('g3', [line('Ace', 14)]),
    game('g4', [line('Ace', 30)]),
  ])]);
  const runs = find(all, 'pts15', 'Ace').sort((a, b) => a.order - b.order);
  assert.deepEqual(runs.map((s) => s.length), [2, 1]);
  assert.equal(runs[0].start.key, 'g1');
  assert.equal(runs[0].end.key, 'g2');
  assert.equal(runs[0].snappedIn?.key, 'g3');
  assert.equal(runs[0].active, false);
  assert.equal(runs[1].active, true);
  assert.equal(runs[1].snappedIn, null);
});

test('graded-out lines neither extend nor break a player streak, and do not touch team results', () => {
  const graded = line('Ace', 0, { note: 'Graded out', g: 'F' });
  const all = computeStreaks([grp('s3', [
    game('g1', [line('Ace', 20)]),
    game('g2', [graded]),
    game('g3', [line('Ace', 20)]),
  ])]);
  const pts = find(all, 'pts15', 'Ace');
  assert.equal(pts.length, 1);
  assert.equal(pts[0].length, 2);
  // 0 pts would have extended a "under 8" run; the graded-out game must not.
  const low = find(all, 'low8', 'Ace');
  assert.equal(low.length, 0);
  // Team A still won all three.
  assert.equal(find(all, 'win', 'Team A')[0].length, 3);
});

test('player streaks chain across seasons; team streaks reset each season', () => {
  const all = computeStreaks([
    grp('s2', [game('g1', [line('Ace', 20)]), game('g2', [line('Ace', 20)])]),
    grp('s3', [game('g1', [line('Ace', 20)])]),
  ], { scope: 'all' });
  const pts = find(all, 'pts15', 'Ace');
  assert.equal(pts.length, 1);
  assert.equal(pts[0].length, 3);
  assert.equal(pts[0].startSeason, 's2');
  assert.equal(pts[0].endSeason, 's3');
  const wins = find(all, 'win', 'Team A').sort((a, b) => a.order - b.order);
  assert.deepEqual(wins.map((s) => [s.startSeason, s.length]), [['s2', 2], ['s3', 1]]);
});

test('active needs an open streak and a game in the current season', () => {
  const all = computeStreaks([
    grp('s2', [game('g1', [line('Old', 20), line('Gone', 20)]), game('g2', [line('Old', 20)])]),
    grp('s3', [game('g1', [line('Gone', 5)]), game('g2', [line('Gone', 5)])]),
  ]);
  // Old's streak is open but he never played in s3.
  assert.equal(find(all, 'pts15', 'Old')[0].active, false);
  // Team A's s2 win streak is also finished business; s3 one is active.
  const wins = find(all, 'win', 'Team A');
  assert.deepEqual(wins.map((s) => s.active).sort(), [false, true]);
  assert.equal(activeStreaks(all).some((s) => s.who === 'Old'), false);
  // A viewed-only season (not current) has nothing active.
  const s2only = computeStreaks([grp('s2', [game('g1', [line('Old', 20)]), game('g2', [line('Old', 20)])])], { scope: 'season' });
  assert.equal(s2only.some((s) => s.active), false);
});

test('ties break both win and loss streaks and extend neither', () => {
  const all = computeStreaks([grp('s3', [
    game('g1', [], [], 10, 5),
    game('g2', [], [], 7, 7),
    game('g3', [], [], 10, 5),
  ])]);
  const wins = find(all, 'win', 'Team A');
  assert.deepEqual(wins.map((s) => s.length), [1, 1]);
  assert.equal(find(all, 'loss', 'Team A').length, 0);
  // Team B lost g1 and g3; the tie in between split them into two runs of 1.
  assert.deepEqual(find(all, 'loss', 'Team B').map((s) => s.length), [1, 1]);
});

test('team streaks record the opponent that snapped them', () => {
  const all = computeStreaks([grp('s3', [
    game('g1', [], [], 10, 5),
    game('g2', [], [], 10, 5),
    game('g3', [], [], 5, 10),
  ])]);
  const w = find(all, 'win', 'Team A')[0];
  assert.equal(w.length, 2);
  assert.equal(w.snappedBy, 'Team B');
  assert.equal(w.snappedIn?.key, 'g3');
});

test('double-double needs two categories at 10+', () => {
  const all = computeStreaks([grp('s3', [
    game('g1', [line('Ace', 10, { reb: 10 })]),
    game('g2', [line('Ace', 12, { reb: 9, ast: 10 })]),
    game('g3', [line('Ace', 30, { reb: 9, ast: 9 })]),
  ])]);
  const dd = find(all, 'dd', 'Ace');
  assert.equal(dd.length, 1);
  assert.equal(dd[0].length, 2);
});

test('Game Score 15 uses format.gameScore at the boundary', () => {
  // 12 pts, 5/10 FG, 2/2 FT, 3 reb, 5 ast, 3 stl, 0 blk, 0 TO = exactly 15.0.
  const on = line('On', 12, { fg: '5/10', ft: '2/2', reb: 3, ast: 5, stl: 3, to: 0 });
  const off = { ...on, p: 'Off', to: 1 };
  assert.ok(Math.abs(gameScore(on) - 15.0) < 1e-9, String(gameScore(on)));
  assert.ok(gameScore(off) < 15);
  const all = computeStreaks([grp('s3', [game('g1', [on, off])])]);
  assert.equal(find(all, 'gs15', 'On').length, 1);
  assert.equal(find(all, 'gs15', 'Off').length, 0);
});

test('games with full === false are skipped', () => {
  const skipped = { ...game('g2', [line('Ace', 0)]), full: false };
  const all = computeStreaks([grp('s3', [game('g1', [line('Ace', 20)]), skipped, game('g3', [line('Ace', 20)])])]);
  assert.equal(find(all, 'pts15', 'Ace')[0].length, 2);
});

test('active display thresholds and record ordering', () => {
  assert.equal(MIN_SHOW, 2);
  assert.equal(MIN_SHOW_COLD, 3);
  const all = computeStreaks([grp('s3', [
    game('g1', [line('Hot', 20), line('Cold', 2), line('One', 20)]),
    game('g2', [line('Hot', 20), line('Cold', 2), line('One', 2)]),
  ])]);
  const act = activeStreaks(all);
  // Hot has 2 hot games (shown), Cold has 2 low games (hidden, needs 3), One has 1 (hidden).
  assert.ok(act.some((s) => s.who === 'Hot' && s.type === 'pts15'));
  assert.equal(act.some((s) => s.who === 'Cold'), false);
  assert.equal(act.some((s) => s.who === 'One' && s.type === 'pts15'), false);
  assert.ok(activeStreaks(all, { minLength: 1 }).some((s) => s.who === 'One' && s.type === 'low8'));
  const rec = recordStreaks(all, 1);
  assert.equal(rec.pts15.length, 1);
  assert.equal(rec.pts15[0].length, 2);
});

const DATA = new URL('../../public/data/s3.json', import.meta.url);
test('real data: nobody has a streak longer than their games played', { skip: !existsSync(DATA) }, () => {
  const groups: StreakGroup[] = (['s1', 's2', 's3'] as SeasonKey[]).map((season) => {
    const file = new URL(`../../public/data/${season}.json`, import.meta.url);
    return { season, games: JSON.parse(readFileSync(file, 'utf8')).games as StreakGame[] };
  });
  const gp = new Map<string, number>();
  const teamGp = new Map<string, number>();
  for (const g of groups) {
    for (const game of g.games) {
      if (game.full === false) continue;
      for (const s of game.sides) {
        const tk = `${g.season}|${s.team}`;
        teamGp.set(tk, (teamGp.get(tk) ?? 0) + 1);
        for (const p of s.players) if (p.note !== 'Graded out') gp.set(p.p, (gp.get(p.p) ?? 0) + 1);
      }
    }
  }
  const all = computeStreaks(groups, { scope: 'all' });
  assert.ok(all.length > 0);
  for (const s of all) {
    const max = s.kind === 'player' ? gp.get(s.who) : teamGp.get(`${s.startSeason}|${s.who}`);
    assert.ok(max !== undefined && s.length >= 1 && s.length <= max, `${s.who} ${s.type} ${s.length} > ${max}`);
    if (s.kind === 'team') assert.equal(s.startSeason, s.endSeason);
  }
});
