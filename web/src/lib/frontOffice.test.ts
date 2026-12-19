import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeSeason } from '../data/load.ts';
import type { Consts, Game, PlayerAvg, SeasonData, SeasonKey } from '../types.ts';
import {
  METHODOLOGY,
  MIN_CATEGORIES_FOR_RANK,
  VALUE_MIN_GP,
  buildFrontOffice,
  cardForTeam,
  playerContractValue,
  publishedOffice,
} from './frontOffice.ts';

function emptyConsts(over: Partial<Consts> = {}): Consts {
  return {
    AW: [], AW2O: [], AW3O: [], CAPT3: {}, CAPTAINS: {}, FORMER: {}, NICK: {}, HIDDEN: {},
    CONTRACTS: [], CONTRACTS3: [], CONTRACTS4: [], FREE_AGENTS: [], FREE_AGENTS_NOTE: '',
    TX: [], CRULES: [], TAGS: {}, S1CHAMPS: [], S2CHAMPS: [], S3CHAMPS: [], DRAFT: {}, CAREER: {},
    ...over,
  };
}

function player(name: string, team: string, gs: number, gp: number): PlayerAvg {
  return {
    player: name, team, teams: { [team]: gp }, gp, w: 0, pts: gs, reb: 0, ast: 0, stl: 0, blk: 0, to: 0,
    fg: null, tp: null, ft: null, fgma: '', tpma: '', ftma: '', opp: 0, net: 0, ofg: null, ofgma: '',
    grd: 'B', partial: false, gs, pie: null, piep: null, drtg: null, drp: null, mpm: null, mraw: null,
    mgsd: null, msum: 0, mn: 0, mlog: [], gsp: null, ts: null, tsp: null,
  };
}

function league(partial: Partial<Record<SeasonKey, Partial<SeasonData>>> = {}): Record<SeasonKey, SeasonData> {
  const one = (k: SeasonKey) => normalizeSeason(partial[k] ?? {});
  return { s1: one('s1'), s2: one('s2'), s3: one('s3'), s4: one('s4') };
}

function row(display: string, tag: string | null, years: number | null, extra = ''): [string, string | null, string, string | null, string, string] {
  return [display, tag, extra || (years != null ? `${years} yrs` : ''), years != null ? `${years} yrs` : null, tag ? 'ok' : 'warn', tag ? '' : 'Gamertag needed.'];
}

function eightCaptains(): Record<string, string> {
  return {
    'Team EJ': 'wristfroze5379', 'Team Vee': 'LILVEEJR', 'Team Tone': 'ToneeSpinabenz', 'Team Ahmad': 'ahmadbratton',
    'Team Cut': 'cutcarter', 'Team Mace': 'SonSonder', 'Team Tre': 'szning', 'Team Algorithm': 'SLIMEMAL80',
  };
}

function sheet(team: string, rows: ReturnType<typeof row>[], used: number, cap: number) {
  return { team, used, cap, rows };
}

function filledBook(values: Record<string, ReturnType<typeof row>[]>, used: Record<string, number>, cap = 12) {
  return Object.entries(eightCaptains()).map(([team]) => sheet(team, values[team] ?? [
    row(team + 'A', team + 'A', 2), row(team + 'B', team + 'B', 1), row(team + 'C', team + 'C', 1), row(team + 'D', team + 'D', 1),
  ], used[team] ?? 5, cap));
}

test('methodology is documented and Season 4 does not invent performance ranks', () => {
  const caps = eightCaptains();
  const consts = emptyConsts({
    CAPT3: caps,
    CONTRACTS4: filledBook({}, {}),
    AW3O: [{ name: 'Captain/GM of the Year', w: ['SLIMEMAL80'] }],
  });
  const seasons = league();
  const board = buildFrontOffice('s4', seasons, consts);
  assert.match(METHODOLOGY, /Later seasons never enter/);
  assert.equal(board.gamesLogged, 0);
  assert.equal(board.available.includes('performance'), false);
  assert.ok(board.limitations.some((l) => /no logged games/i.test(l)));
  assert.equal(board.cards.every((c) => c.categories.find((x) => x.id === 'performance')?.raw == null), true);
  assert.equal(board.cards.length, 8);
});

test('historical reputation never uses a later season', () => {
  const caps = eightCaptains();
  const consts = emptyConsts({
    CAPT3: caps,
    CONTRACTS3: filledBook({}, {}),
    AW: [{ name: 'Coach / GM of the Year', players: [['ToneeSpinabenz', '']] }],
    AW2O: [{ name: 'Captain/GM of the Year', w: ['LILVEEJR'] }],
    AW3O: [{ name: 'Captain/GM of the Year', w: ['SLIMEMAL80'] }],
  });
  const s3 = buildFrontOffice('s3', league(), consts);
  const slime = cardForTeam(s3, 'Team Algorithm');
  const vee = cardForTeam(s3, 'Team Vee');
  assert.ok(slime);
  assert.equal(slime!.honors.some((h) => /Season 3/.test(h)), false);
  assert.ok(vee!.honors.some((h) => /Season 2 Captain\/GM/.test(h)));
  const s4 = buildFrontOffice('s4', league({ s4: {} }), { ...consts, CONTRACTS4: filledBook({}, {}) });
  const slime4 = cardForTeam(s4, 'Team Algorithm');
  assert.ok(slime4!.honors.some((h) => /Season 3 Captain\/GM/.test(h)));
});

test('unknown players, bench refunds, and unresolved deals are not graded', () => {
  const caps = eightCaptains();
  const ej = [
    row('DeRay', null, 2),
    row('Known', 'KnownStar', 1),
    row('Known2', 'KnownTwo', 1),
    row('Known3', 'KnownTre', 1),
    ['Benched', 'BenchGuy', 'benched', '2 yrs', 'ok', 'commissioner'],
  ] as Consts['CONTRACTS4'][number]['rows'];
  ej[4] = ['Benched', 'BenchGuy', '2 yrs', '2 yrs', 'ok', ''];
  const book = filledBook({ 'Team EJ': [
    row('DeRay', null, 2),
    row('Known', 'KnownStar', 1),
    row('Known2', 'KnownTwo', 1),
    row('Known3', 'KnownTre', 1),
    row('Known4', 'KnownFor', 1),
  ] }, { 'Team EJ': 6 });
  const seasons = league({
    s3: {
      players: [
        player('KnownStar', 'Team EJ', 12, 8),
        player('KnownTwo', 'Team EJ', 8, 8),
        player('KnownTre', 'Team EJ', 6, 8),
        player('KnownFor', 'Team EJ', 5, 8),
        player('BenchGuy', 'Team EJ', 20, 8),
      ],
    },
  });
  const consts = emptyConsts({ CAPT3: caps, CONTRACTS4: book });
  const board = buildFrontOffice('s4', seasons, consts);
  const card = cardForTeam(board, 'Team EJ')!;
  assert.equal(card.qualifiedValues.some((v) => v.player === 'DeRay'), false);
  assert.equal(playerContractValue('DeRay', 's4', seasons, consts), null);
  assert.ok(card.qualifiedValues.some((v) => v.player === 'KnownStar'));
});

test('small production samples are not graded', () => {
  const caps = eightCaptains();
  const seasons = league({
    s3: { players: [player('Tiny', 'Team Cut', 30, VALUE_MIN_GP - 1), player('OkA', 'Team Cut', 10, 8), player('OkB', 'Team Cut', 9, 8)] },
  });
  const book = filledBook({
    'Team Cut': [row('Tiny', 'Tiny', 1), row('OkA', 'OkA', 1), row('OkB', 'OkB', 1), row('OkC', 'OkC', 1)],
  }, {});
  const board = buildFrontOffice('s4', seasons, emptyConsts({ CAPT3: caps, CONTRACTS4: book }));
  const card = cardForTeam(board, 'Team Cut')!;
  assert.equal(card.qualifiedValues.some((v) => v.player === 'Tiny'), false);
});

test('incomplete years leave remaining tokens unknown', () => {
  const caps = eightCaptains();
  const book = filledBook({
    'Team Tre': [row('A', 'TreA', null), row('B', 'TreB', 1), row('C', 'TreC', 1), row('D', 'TreD', 1)],
  }, { 'Team Tre': 3 });
  const board = buildFrontOffice('s4', league({ s3: { players: [
    player('TreA', 'Team Tre', 10, 8), player('TreB', 'Team Tre', 9, 8), player('TreC', 'Team Tre', 8, 8), player('TreD', 'Team Tre', 7, 8),
  ] } }), emptyConsts({ CAPT3: caps, CONTRACTS4: book }));
  const card = cardForTeam(board, 'Team Tre')!;
  assert.equal(card.remaining, null);
  assert.equal(card.categories.find((c) => c.id === 'flexibility')?.raw, null);
});

test('captain change is listed from the log and not invented as a grade', () => {
  const caps = eightCaptains();
  const consts = emptyConsts({
    CAPT3: caps,
    CONTRACTS4: filledBook({}, {}),
    TX: [{ d: 'Dec 2', team: 'Team Cut', type: 'Ownership', who: ['bruisercarter', 'Mohskee420'], note: 'Season 4: cutcarter returned later.' }],
  });
  const board = buildFrontOffice('s4', league(), consts);
  const card = cardForTeam(board, 'Team Cut')!;
  assert.ok(card.notableMoves.some((m) => m.type === 'Ownership'));
  assert.equal(card.captain, 'cutcarter');
});

test('Yvng_co1725 is a posted Ahmad gamertag with box scores, not a placeholder', () => {
  const moves = JSON.parse(readFileSync(new URL('../../../league_moves.json', import.meta.url), 'utf8')) as {
    CONTRACTS4: Consts['CONTRACTS4'];
  };
  const aliases = JSON.parse(readFileSync(new URL('../../../knowledge/aliases.json', import.meta.url), 'utf8')) as {
    aliases: Record<string, string>;
    draft?: { Yvng_co1725?: unknown };
  };
  const ahmad = moves.CONTRACTS4.find((t) => t.team === 'Team Ahmad')!;
  const row = ahmad.rows.find((r) => r[1] === 'Yvng_co1725');
  assert.ok(row);
  assert.equal(row[4], 'ok');
  assert.equal(row[0], 'Pacers');
  assert.equal(aliases.aliases.Yvng, 'Yvng_co1725');
  assert.equal(aliases.aliases.Co, 'Yvng_co1725');
  const boxes = readFileSync(new URL('../../../games_s3.json', import.meta.url), 'utf8');
  assert.ok(boxes.includes('"p": "Yvng_co1725"'));
  const players: PlayerAvg[] = [];
  for (const sheet of moves.CONTRACTS4) {
    for (const r of sheet.rows) {
      if (r[1]) players.push(player(r[1], sheet.team, r[1] === 'Yvng_co1725' ? 6.1 : 12, 14));
    }
  }
  const board = buildFrontOffice('s4', league({ s3: { players } }), emptyConsts({
    CAPT3: { 'Team Ahmad': 'ahmadbratton' },
    CONTRACTS4: moves.CONTRACTS4,
  }));
  const card = cardForTeam(board, 'Team Ahmad')!;
  assert.ok(card.qualifiedValues.some((v) => v.player === 'Yvng_co1725'));
  assert.equal(card.qualifiedValues.some((v) => !v.player || v.player === 'san1052' || v.player === 'Pacers'), false);
  assert.equal(card.lowestValue?.player, 'Yvng_co1725');
});

test('Season 4 real sheets rank captains without fabricating games', () => {
  const moves = JSON.parse(readFileSync(new URL('../../../league_moves.json', import.meta.url), 'utf8')) as {
    CONTRACTS4: Consts['CONTRACTS4']; CAPT3: Record<string, string>; TX: Consts['TX'];
  };
  const players: PlayerAvg[] = [];
  for (const sheet of moves.CONTRACTS4) {
    for (const r of sheet.rows) {
      if (r[1]) players.push(player(r[1], sheet.team, 8 + (r[1].length % 5), 10));
    }
  }
  const seasons = league({ s3: { players } });
  const consts = emptyConsts({ CAPT3: moves.CAPT3, CONTRACTS4: moves.CONTRACTS4, TX: moves.TX, AW3O: [{ name: 'Captain/GM of the Year', w: ['SLIMEMAL80'] }] });
  const board = buildFrontOffice('s4', seasons, consts);
  assert.equal(board.available.includes('performance'), false);
  assert.ok(board.available.includes('efficiency'));
  assert.ok(board.available.includes('flexibility'));
  assert.ok(board.ranked.length >= MIN_CATEGORIES_FOR_RANK);
  assert.equal(board.ranked.every((c) => c.rank != null), true);
  assert.equal(new Set(board.ranked.map((c) => c.rank)).size, board.ranked.length);
  const ej = cardForTeam(board, 'Team EJ')!;
  assert.equal(ej.qualifiedValues.some((v) => !v.player), false);
  assert.ok(ej.limitations.length);
});

test('performance uses only the ranked season’s games', () => {
  const caps = eightCaptains();
  const g = (id: number, a: string, b: string, ap: number, bp: number): Game => ({
    id, full: true, playoff: false, label: 'G' + id, key: 'g' + id,
    sides: [
      { team: a, name: a, pts: ap, players: [] },
      { team: b, name: b, pts: bp, players: [] },
    ],
  });
  const s3games: Game[] = [];
  let id = 1;
  const teams = Object.keys(caps);
  for (let i = 0; i < teams.length; i++) {
    for (let n = 0; n < 3; n++) {
      const opp = teams[(i + 1 + n) % teams.length];
      const home = teams[i];
      const algoBoost = home === 'Team Algorithm' ? 20 : 0;
      const treDrop = home === 'Team Tre' ? -20 : 0;
      s3games.push(g(id++, home, opp, 60 + algoBoost + treDrop, 55));
    }
  }
  const s4games: Game[] = [g(99, 'Team Tre', 'Team Algorithm', 80, 50)];
  const book = filledBook({}, {});
  const s3 = buildFrontOffice('s3', league({ s3: { games: s3games } }), emptyConsts({ CAPT3: caps, CONTRACTS3: book }));
  assert.ok(s3.available.includes('performance'));
  const algo = cardForTeam(s3, 'Team Algorithm')!;
  const tre = cardForTeam(s3, 'Team Tre')!;
  assert.ok((algo.categories.find((c) => c.id === 'performance')?.raw ?? -1) > (tre.categories.find((c) => c.id === 'performance')?.raw ?? 1));
  const s3b = buildFrontOffice('s3', league({ s3: { games: s3games }, s4: { games: s4games } }), emptyConsts({ CAPT3: caps, CONTRACTS3: book }));
  assert.equal(
    cardForTeam(s3, 'Team Algorithm')!.categories.find((c) => c.id === 'performance')!.raw,
    cardForTeam(s3b, 'Team Algorithm')!.categories.find((c) => c.id === 'performance')!.raw,
  );
});

test('unranked when too few categories have data', () => {
  const consts = emptyConsts({
    CAPT3: { 'Team EJ': 'wristfroze5379' },
    CONTRACTS4: [{ team: 'Team EJ', used: null, cap: 13, rows: [row('Mystery', null, null)] }],
  });
  const board = buildFrontOffice('s4', league(), consts);
  const card = cardForTeam(board, 'Team EJ')!;
  assert.equal(card.eligible, false);
  assert.equal(card.rank, null);
});


test('Season 4 excludes earlier transactions and deduplicates arrivals', () => {
  const consts = emptyConsts({
    CAPT3: eightCaptains(), CONTRACTS4: filledBook({}, {}),
    TX: [
      { d: 'Nov 7', team: 'Team Cut', type: 'Signed', who: ['Earlier'] },
      { d: 'Dec 17', team: 'Team Cut', type: 'Signed', who: ['Current'], note: 'Season 4' },
      { d: 'Dec 17', team: 'Team Cut', type: 'Signed', who: ['Current'], note: 'Season 4' },
      { d: 'Dec 17', team: 'Team Cut', type: 'Released', who: ['Former'], note: 'Season 4' },
    ]
  });
  const seasons = league({ s3: { players: [player('Earlier', 'Team Cut', 100, 10), player('Current', 'Team Cut', 12, 10), player('Former', 'Team Cut', 7, 10)] } });
  const cut = cardForTeam(buildFrontOffice('s4', seasons, consts), 'Team Cut')!;
  assert.equal(cut.categories.find(c => c.id === 'transactions')?.raw, 5);
  assert.equal(cut.notableMoves.some(m => m.who === 'Earlier'), false);
});

test('published board never falls back to static Season 4 on live mode or missing version', () => {
  const board = buildFrontOffice('s4', league(), emptyConsts({ CAPT3: eightCaptains(), CONTRACTS4: filledBook({}, {}) }));
  const feed = { version: 1, boards: { s4: board } };
  assert.equal(publishedOffice('s4', feed), board);
  assert.equal(publishedOffice('s4', feed, true).ranked.length, 0);
  assert.match(publishedOffice('s4', feed, true).limitations[0], /same live database revision/);
  assert.equal(publishedOffice('s4', { ...feed, version: 999 }).cards.length, 0);
});
