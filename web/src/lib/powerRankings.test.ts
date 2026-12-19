import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { normalizeSeason } from '../data/load.ts';
import type { Game, SeasonData, SeasonKey } from '../types.ts';
import { buildPowerBoard, METHODOLOGY, standingsOrder } from './powerRankings.ts';
import { buildStockBoard, STOCK_MIN_GAMES } from './stock.ts';
import { buildFraudWatch, FRAUD_MIN_GAMES } from './fraudWatch.ts';
import { buildOutlook, displayedShareSum, sharePercents } from './outlook.ts';

function box(p: string, pts: number): Game['sides'][number]['players'][number] {
  const fgm = Math.max(1, Math.round(pts / 2));
  return { p, g: 'B', pts, reb: 5, ast: 4, stl: 1, blk: 0, to: 2, fg: `${fgm}/12`, tp: '1/4', ft: '2/2' };
}

function game(id: number, a: string, b: string, ap: number, bp: number, extra: Partial<Game> = {}): Game {
  return {
    id,
    full: true,
    date: 'Nov ' + ((id % 27) + 1),
    playoff: false,
    label: `Game ${id}`,
    key: `g${id}`,
    sides: [
      { team: a, name: a, pts: ap, players: [box(a + '1', Math.round(ap * 0.4)), box(a + '2', Math.round(ap * 0.3))] },
      { team: b, name: b, pts: bp, players: [box(b + '1', Math.round(bp * 0.4)), box(b + '2', Math.round(bp * 0.3))] },
    ],
    ...extra,
  };
}

const TEAMS = ['Team Ace', 'Team Bo', 'Team Cy', 'Team Di', 'Team Ed', 'Team Fi', 'Team Go', 'Team Hi'];

function league(partial: Partial<Record<SeasonKey, Game[]>>, extra: Partial<Record<SeasonKey, Partial<SeasonData>>> = {}): Record<SeasonKey, SeasonData> {
  const one = (k: SeasonKey) => {
    const games = partial[k] ?? [];
    return { ...normalizeSeason({ games, ...extra[k] }), games, ...extra[k] };
  };
  return { s1: one('s1'), s2: one('s2'), s3: one('s3'), s4: one('s4') };
}

/** Ace pads an unbeaten record against the bottom four. Cy beats the good teams by 30+. */
function mismatchGames(): Game[] {
  const g: Game[] = [];
  let id = 1;
  const weak = TEAMS.slice(4);
  for (const w of weak) {
    g.push(game(id++, 'Team Ace', w, 62, 61));
    g.push(game(id++, 'Team Ace', w, 61, 60));
  }
  g.push(game(id++, 'Team Cy', 'Team Ace', 98, 48));
  g.push(game(id++, 'Team Cy', 'Team Bo', 96, 50));
  g.push(game(id++, 'Team Cy', 'Team Di', 94, 52));
  g.push(game(id++, 'Team Bo', 'Team Di', 70, 65));
  g.push(game(id++, 'Team Bo', 'Team Fi', 72, 60));
  g.push(game(id++, 'Team Bo', 'Team Go', 68, 64));
  g.push(game(id++, 'Team Di', 'Team Ed', 70, 66));
  g.push(game(id++, 'Team Di', 'Team Fi', 71, 60));
  g.push(game(id++, 'Team Ed', 'Team Fi', 66, 64));
  g.push(game(id++, 'Team Ed', 'Team Go', 67, 60));
  g.push(game(id++, 'Team Fi', 'Team Go', 70, 62));
  g.push(game(id++, 'Team Fi', 'Team Hi', 69, 61));
  g.push(game(id++, 'Team Go', 'Team Hi', 70, 58));
  g.push(game(id++, 'Team Hi', 'Team Go', 64, 63));
  g.push(game(id++, 'Team Cy', 'Team Fi', 99, 40));
  g.push(game(id++, 'Team Cy', 'Team Go', 97, 42));
  g.push(game(id++, 'Team Bo', 'Team Ace', 80, 51));
  return g;
}

test('empty season does not invent rankings', () => {
  const board = buildPowerBoard('s4', league({}));
  assert.equal(board.started, false);
  assert.equal(board.rows.length, 0);
  assert.match(board.methodology, /logged regular-season game/);
  assert.match(METHODOLOGY, /Elo/);
});

test('playoff games do not move regular-season rankings', () => {
  const reg = [game(1, 'Team Ace', 'Team Bo', 80, 70)];
  const po = game(2, 'Team Ace', 'Team Bo', 99, 10, { playoff: true });
  const a = buildPowerBoard('s4', league({ s4: reg }));
  const b = buildPowerBoard('s4', league({ s4: [...reg, po] }));
  assert.equal(a.gamesLogged, b.gamesLogged);
  assert.equal(a.rows[0]?.team, b.rows[0]?.team);
});

test('rankings cover every team and disagree with standings', () => {
  const games = mismatchGames();
  const seasons = league({ s4: games });
  const board = buildPowerBoard('s4', seasons);
  assert.equal(board.started, true);
  assert.equal(board.rows.length, 8);
  assert.equal(board.source, 'reconstructed');
  const ranking = board.rows.map((r) => r.team);
  const table = standingsOrder(games, ranking);
  assert.notDeepEqual(ranking, table);
  assert.ok(board.rows.find((r) => r.team === 'Team Cy')!.rank < board.rows.find((r) => r.team === 'Team Ace')!.rank);
  assert.ok(board.rows[0].history.length >= 2);
  assert.ok(board.rows[0].analysis.length > 40);
  assert.ok(board.rows[0].strength.label);
  assert.ok(board.rows[0].concern.label);
});

test('movement follows the latest logged game, not a calendar', () => {
  const games = mismatchGames();
  const full = buildPowerBoard('s4', league({ s4: games }));
  const prev = buildPowerBoard('s4', league({ s4: games.slice(0, -1) }));
  const lastTeam = full.rows.find((r) => r.team === prev.rows[0].team);
  assert.ok(lastTeam);
  assert.equal(lastTeam.previousRank, prev.rows[0].rank);
});

test('stock ignores a one-game spike and waits for sample size', () => {
  const few = buildStockBoard('s4', league({ s4: mismatchGames().slice(0, 4) }));
  assert.equal(few.ready, false);
  assert.match(few.reason, new RegExp(String(STOCK_MIN_GAMES)));
  const ready = buildStockBoard('s4', league({ s4: mismatchGames() }));
  assert.equal(ready.ready, true);
  const names = [...ready.up, ...ready.down].map((e) => e.name + e.kind);
  assert.equal(new Set(names).size, names.length);
  const notes = [...ready.up, ...ready.down].map((e) => e.note);
  assert.equal(new Set(notes).size, notes.length);
  for (const e of [...ready.up, ...ready.down]) {
    assert.match(e.note, /moved|Game Score|points|scoring|rebounds|assists|net rating|point differential|reconstructed rank|ranking score/);
  }
});

test('fraud watch is opinion copy backed by sample size', () => {
  const empty = buildFraudWatch('s4', league({}));
  assert.equal(empty.ready, false);
  assert.match(empty.reason, new RegExp(String(FRAUD_MIN_GAMES)));
  assert.match(empty.disclaimer, /not an official rating/);
  const col = buildFraudWatch('s4', league({ s4: mismatchGames() }));
  assert.equal(col.ready, true);
  assert.equal(col.authorId, 'dax-bramble');
  assert.equal(col.source, 'calculated');
  assert.ok(col.paragraphs.some((p) => p.kind === 'opinion') || col.items.length === 0);
  const opinions = col.paragraphs.filter((p) => p.kind === 'opinion').map((p) => p.text);
  assert.ok(opinions.every((t) => !/Legacy|trophy/i.test(t)));
});

test('outlook defers without seeds or a closed regular season', () => {
  const s4 = buildOutlook('s4', league({}));
  assert.equal(s4.available, false);
  assert.match(s4.reason, /enough logged games|seeding/i);
  const open = buildOutlook('s4', league({ s4: mismatchGames() }, { s4: { seeds: TEAMS } }));
  assert.equal(open.available, false);
  const closed = buildOutlook('s4', league({ s4: mismatchGames() }, { s4: { seeds: TEAMS, final: true } }));
  assert.equal(closed.available, false);
  const games = TEAMS.flatMap((a, i) => TEAMS.slice(i+1).map((b, j) => game(i*8+j+1, a, b, 70, 60)));
  const series = [[0,7],[3,4],[1,6],[2,5]].map(([a,b]) => ({round: 'Round 1', a: TEAMS[a], b: TEAMS[b], wa:0, wb:0, keys:[]}));
  const confirmed = buildOutlook('s4', league({ s4: games }, { s4: { seeds: TEAMS, final: true, series } }));
  assert.equal(confirmed.available, true);
  assert.equal(Number(displayedShareSum(confirmed.rows.map((r) => r.pct)).toFixed(1)), 100);
  assert.equal(confirmed.rows.length, 8);
  assert.equal(confirmed.reconstructed, true);
});

test('displayed championship percents always sum to 100.0', () => {
  assert.deepEqual(sharePercents([1, 1, 1, 1, 1, 1, 1, 1]).reduce((a, b) => a + b, 0), 100);
  const odd = sharePercents([20000, 1, 1, 1, 1, 1, 1, 1]);
  assert.equal(Number(displayedShareSum(odd).toFixed(1)), 100);
  assert.equal(odd.every((p) => Number.isInteger(Math.round(p * 10))), true);
});

function loadSeasonFile(root: string, file: string): SeasonData {
  return JSON.parse(readFileSync(join(root, file), 'utf8')) as SeasonData;
}

test('Season 3 reconstructed board ranks eight clubs off the logged file', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
  const seasons = {
    s1: loadSeasonFile(root, 'data2.json'),
    s2: loadSeasonFile(root, 'data_s2.json'),
    s3: loadSeasonFile(root, 'data_s3.json'),
    s4: loadSeasonFile(root, 'data_s4.json'),
  } as Record<SeasonKey, SeasonData>;
  const board = buildPowerBoard('s3', seasons);
  assert.equal(board.started, true);
  assert.equal(board.rows.length, 8);
  assert.equal(board.historical, true);
  const concerns = board.rows.map((r) => r.concern.note);
  const strengths = board.rows.map((r) => r.strength.note);
  assert.equal(new Set(concerns).size, concerns.length);
  assert.equal(new Set(strengths).size, strengths.length);
  const leagueSos = board.rows.filter((r) => r.gp).reduce((a, r) => a + r.components.sos, 0)
    / board.rows.filter((r) => r.gp).length;
  const signed = (id: (typeof board.rows)[0]['strength']['id'], z: (typeof board.rows)[0]['z']) =>
    id === 'badLosses' ? -z[id] : z[id];
  for (const row of board.rows) {
    assert.ok(row.strength.note.split(' ').length >= 8);
    assert.ok(row.concern.note.split(' ').length >= 8);
    assert.doesNotMatch(row.strength.note, /\bMay\b/);
    assert.doesNotMatch(row.concern.note, /\bMay\b/);
    assert.doesNotMatch(row.strength.note, /last logged (against|vs)/i);
    assert.doesNotMatch(row.concern.note, /last logged (against|vs)/i);
    assert.doesNotMatch(row.strength.note, /biggest strength is/);
    assert.doesNotMatch(row.concern.note, /biggest concern is/);
    assert.notEqual(row.strength.note, row.concern.note);
    const ids = Object.keys(row.z) as Array<keyof typeof row.z>;
    const strongest = ids.reduce((b, id) => (signed(id, row.z) > signed(b, row.z) ? id : b));
    const weakest = ids.filter((id) => id !== strongest).reduce((b, id) => (signed(id, row.z) < signed(b, row.z) ? id : b));
    assert.equal(row.strength.id, strongest);
    assert.equal(row.concern.id, weakest);
    if (row.concern.id === 'sos' && row.components.sos >= leagueSos) {
      assert.doesNotMatch(row.concern.note, /soft/i);
    }
    if (row.concern.id !== 'sos') {
      assert.doesNotMatch(row.concern.note, /soft logged slate/i);
    }
  }
  const table = standingsOrder(seasons.s3.games.filter((g) => !g.playoff), board.rows.map((r) => r.team));
  assert.notDeepEqual(board.rows.map((r) => r.team), table);
  const stock = buildStockBoard('s3', seasons);
  const stockNotes = [...stock.up, ...stock.down].map((e) => e.note);
  assert.equal(new Set(stockNotes).size, stockNotes.length);
  assert.ok(stockNotes.some((n) => /points|rebounds|assists|reconstructed rank|ranking score|net rating|point differential/.test(n)));
  const outlook = buildOutlook('s3', seasons);
  assert.equal(outlook.available, true);
  assert.equal(outlook.rows.length, 8);
  assert.equal(Number(displayedShareSum(outlook.rows.map((r) => r.pct)).toFixed(1)), 100);
});

test('stock compares each subject’s own three games and rejects a one-game spike', () => {
  const games = [60,60,60,60,60,100].map((pts,i) => game(i+1, 'Team A', 'Team B', pts, 50));
  const col = buildStockBoard('s4', league({s4: games}));
  assert.equal(col.up.some(x => x.name === 'Team A'), false);
  const steady = [60,60,60,80,80,80].map((pts,i) => game(i+1, 'Team A', 'Team B', pts, 50));
  const board = buildStockBoard('s4', league({s4:steady}));
  assert.ok(board.up.some(x => x.name === 'Team A'));
  assert.ok(board.down.some(x => x.name === 'Team B'));
});
test('fraud watch flags worse power rank, never better', () => {
  const games = mismatchGames();
  const seasons = league({s4:games});
  const power = buildPowerBoard('s4',seasons);
  const ordered = standingsOrder(games,power.rows.map(r=>r.team));
  for (const item of buildFraudWatch('s4',seasons,power).items) {
    if (item.charge === 'Record is doing some heavy lifting') {
      assert.ok(power.rows.find(r=>r.team===item.subject)!.rank > ordered.indexOf(item.subject)+1);
    }
  }
});
