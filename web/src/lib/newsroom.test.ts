import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildNewsroom,
  newsroomMoves,
  cleanPublicNote,
  dealFromNote,
  extraBody,
  dedupeTx,
  eventSortTime,
  filterStories,
  layoutNewsroom,
  mergeEditorial,
  parseLooseDate,
  seasonForTx,
  sortStories,
  storyMentionsUpcoming,
  txDedupeKey,
  txHeadline,
  type Story,
} from './newsroom.ts';
import { normalizeSeason } from '../data/load.ts';
import { parseSnapshot } from '../data/leagueSnapshot.ts';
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

function league(partial: Partial<Record<SeasonKey, Game[]>>): Record<SeasonKey, SeasonData> {
  return {
    s1: season(partial.s1 ?? []),
    s2: season(partial.s2 ?? []),
    s3: season(partial.s3 ?? []),
    s4: season(partial.s4 ?? []),
  };
}

test('transaction headlines use natural basketball language', () => {
  const cut: Tx = { d: 'Dec 17 · 12:43 PM', team: 'Team Cut', type: 'Signed', who: ['CashoutAC'], note: 'Cut signs CashoutAC to 2 years + a player option.' };
  assert.equal(txHeadline(cut), 'Cut lands CashoutAC on a two-year deal.');
  assert.equal(dealFromNote(cut.note)?.years, 2);
  const waive: Tx = { d: 'Dec 14', team: 'Team Vee', type: 'Cut', who: ['Leek 2wavey'], note: 'Vee cuts Leek.' };
  assert.equal(txHeadline(waive), 'Vee cuts Leek 2wavey.');
  const trade: Tx = { d: 'Nov 7', team: 'Team Mace', type: 'Trade', who: ['CashoutAC', 'B Evans 4', 'SLIMEMAL80'], note: 'Mace sends CashoutAC to Team Vee for Casper (B Evans 4) and SLIMEMAL80.' };
  assert.equal(txHeadline(trade), 'Mace completes a trade involving CashoutAC, B Evans 4, and SLIMEMAL80.');
  assert.equal(txHeadline({d:'Nov 7',team:'Team Cut',type:'Trade',who:['BLACKMIGO141','jolo117'],note:'Blockbuster swap: Cam goes to Mace, jolo117 to Cut.'}), 'Cut completes a trade involving BLACKMIGO141 and jolo117.');
  assert.equal(/CUT SIGN|SIGNED CASHOUTAC/i.test(txHeadline(cut)), false);
  assert.match(txHeadline({ d: 'Dec 17', team: 'Team Algorithm', type: 'Trade', who: ['B Evans 4'], note: 'Casper joins.' }), /Algorithm completes a trade/);
  assert.equal(txHeadline({ d: 'Dec 16', team: 'Team Mace', type: 'Extension', who: ['GGucci187'], note: 'Mace extends GGucci187 for 2 years.' }), 'Mace extends GGucci187 on a two-year deal.');
  assert.match(txHeadline({ d: 'Dec 17', team: 'Team Algorithm', type: 'Signed', who: ['JohnnyNoHands', 'VenmoNote'], note: 'Roster post.' }), /Algorithm signs/);
  assert.equal(txHeadline({ d: 'Dec 10', team: 'Team Tre', type: 'Option', who: ['EmanDaGawd2140'], note: 'Mr. 2ndHalf opts into his player option.' }), 'EmanDaGawd2140 stays on Tre via option.');
});

test('public summaries drop Discord posting tails without inventing facts', () => {
  const note = 'EJ signs StayPaidTwan (Twan) to 2 years. Shown on Vee\'s 1:44 PM update.';
  assert.equal(cleanPublicNote(note), 'EJ signs StayPaidTwan (Twan) to 2 years.');
  assert.equal(cleanPublicNote('Casper joins. Date not given.'), 'Casper joins. Date not given.');
  assert.equal(cleanPublicNote('Trade recorded. Exact date not given (after Dec 8, before Dec 11).'), 'Trade recorded. Exact date not given (after Dec 8, before Dec 11).');
  assert.equal(cleanPublicNote('Trade recorded. Shown on the old sheet. The date remains disputed.'), 'Trade recorded. Shown on the old sheet. The date remains disputed.');
  assert.equal(extraBody('A recap.', 'A recap. Star had 30 points.'), 'Star had 30 points.');
  assert.equal(extraBody('Same.', 'Same.'), '');
});

test('loose dates parse posted transaction labels', () => {
  assert.deepEqual(parseLooseDate('Dec 17 · 1:58 PM'), { month: 11, day: 17 });
  assert.deepEqual(parseLooseDate('Dec 10–11'), { month: 11, day: 11 });
  assert.deepEqual(parseLooseDate('Since Dec 10'), { month: 11, day: 10 });
  assert.deepEqual(parseLooseDate('2026-12-19'), { month: 11, day: 19 });
});

test('event timestamps stay unset when the source date is missing or a bound', () => {
  assert.equal(eventSortTime('Dec 17 · 12:43 PM') != null, true);
  assert.equal(eventSortTime('Dec 17') != null, true);
  assert.equal(eventSortTime('Before Dec 14'), undefined);
  assert.equal(eventSortTime('Since Dec 10'), undefined);
  assert.equal(eventSortTime('Dec 10–11'), undefined);
  assert.equal(eventSortTime(''), undefined);
  assert.equal(eventSortTime(undefined), undefined);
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

test('duplicate transactions collapse to one story', () => {
  const a: Tx = { d: 'Dec 17 · 12:43 PM', team: 'Team Cut', type: 'Signed', who: ['CashoutAC'], note: '' };
  const b: Tx = { d: 'Dec 17 · 12:43 PM', team: 'Team Cut', type: 'Signed', who: ['CashoutAC'], note: 'Cut signs CashoutAC to 2 years + a player option.' };
  assert.equal(txDedupeKey(a), txDedupeKey(b));
  const kept = dedupeTx([a, b]);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].note, b.note);
  assert.equal(dedupeTx([a, {...b, d: 'Dec 17 · 1:00 PM'}]).length, 2);
  const seasons = league({
    s3: [game(2, 'Nov 29', 'Team Algorithm', 'Team EJ', 61, 50, [player('A', 20)], [player('B', 11)]), game(3, 'Dec 15', 'Team Algorithm', 'Team Vee', 55, 50, [player('A', 18)], [player('C', 12)])],
  });
  const feed = buildNewsroom('s4', seasons, [a, b, { ...b, d: 'Dec 17 · 12:43 PM' }], emptyConsts);
  const hits = feed.stories.filter((s) => /CashoutAC/.test(s.headline));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].headline, 'Cut lands CashoutAC on a two-year deal.');
});

test('stories sort by recorded timestamps and leave undated items after dated ones', () => {
  const stories: Story[] = [
    { id: 'b', headline: 'B', summary: '', body: '', category: 'transaction', season: 's4', relatedPlayers: [], relatedTeams: [], relatedGames: [], supporting: {}, sortTime: eventSortTime('Dec 17 · 12:12 PM') },
    { id: 'u', headline: 'Undated', summary: '', body: '', category: 'transaction', season: 's4', relatedPlayers: [], relatedTeams: [], relatedGames: [], supporting: {} },
    { id: 'a', headline: 'A', summary: '', body: '', category: 'transaction', season: 's4', relatedPlayers: [], relatedTeams: [], relatedGames: [], supporting: {}, sortTime: eventSortTime('Dec 17 · 1:58 PM') },
  ];
  assert.deepEqual(sortStories(stories).map((s) => s.id), ['a', 'b', 'u']);
  const seasons = league({
    s3: [game(2, 'Nov 29', 'Team Algorithm', 'Team EJ', 61, 50, [player('A', 20)], [player('B', 11)]), game(3, 'Dec 15', 'Team Algorithm', 'Team Vee', 55, 50, [player('A', 18)], [player('C', 12)])],
  });
  const feed = buildNewsroom('s4', seasons, [
    { d: 'Before Dec 14', team: 'Team Algorithm', type: 'Signed', who: ['VenmoNote'], note: 'Season 4 signing. Date not given.' },
    { d: 'Dec 17 · 1:58 PM', team: 'Team Tre', type: 'Signed', who: ['X-iEatBots-X'], note: 'Tre signs X-iEatBots-X (Leek 2wavey) to 1 year.' },
    { d: 'Dec 17 · 12:43 PM', team: 'Team Cut', type: 'Signed', who: ['CashoutAC'], note: 'Cut signs CashoutAC to 2 years + a player option.' },
  ], emptyConsts);
  assert.match(feed.stories[0].headline, /X-iEatBots-X/);
  assert.match(feed.stories[1].headline, /CashoutAC/);
  const undated = feed.stories.find((s) => /VenmoNote/.test(s.headline));
  assert.ok(undated);
  assert.equal(undated?.publishedAt, undefined);
  assert.equal(undated?.sortTime, undefined);
  assert.equal(feed.stories.at(-1)?.id, undated?.id);
});

test('season filtering keeps Season 4 stories on Season 4', () => {
  const seasons = league({
    s3: [game(2, 'Nov 29', 'Team Algorithm', 'Team EJ', 61, 50, [player('JohnnyNoHands', 20)], [player('B', 11)]), game(3, 'Dec 15', 'Team Algorithm', 'Team Vee', 55, 50, [player('JohnnyNoHands', 18)], [player('C', 12)])],
  });
  const tx: Tx[] = [
    { d: 'Dec 2', team: 'Team Cut', type: 'Trade', who: ['Cam'], note: 'Season 3 trade.' },
    { d: 'Dec 17 · 12:42 PM', team: 'Team EJ', type: 'Signed', who: ['DeRay'], note: 'EJ signs DeRay to 2 years. New to the league.' },
  ];
  const s4 = buildNewsroom('s4', seasons, tx, emptyConsts);
  const s3 = buildNewsroom('s3', seasons, tx, emptyConsts);
  assert.ok(s4.stories.every((s) => s.season === 's4'));
  assert.ok(s4.stories.some((s) => /DeRay/.test(s.headline)));
  assert.equal(s4.stories.some((s) => /Cam/.test(s.headline) && s.category === 'transaction'), false);
  assert.ok(s3.stories.some((s) => /Cam/.test(s.headline)));
  assert.equal(filterStories(s4.stories, 'game').length, 0);
  assert.ok(filterStories(s3.stories, 'game').length >= 1);
});

test('empty Season 4 feed uses transactions and earlier seasons, never upcoming games', () => {
  const seasons = league({
    s3: [game(10, 'Dec 15', 'Team Algorithm', 'Team EJ', 60, 50, [player('JohnnyNoHands', 28, { reb: 11, ast: 4 })], [player('StayPaidTwan', 18)])],
  });
  seasons.s3.final = true;
  const tx: Tx[] = [
    { d: 'Dec 2', team: 'Team Cut', type: 'Trade', who: ['Cam'], note: 'Season 3 trade.' },
    { d: 'Dec 17 · 12:42 PM', team: 'Team EJ', type: 'Signed', who: ['DeRay'], note: 'EJ signs DeRay to 2 years. New to the league.' },
    { d: 'Dec 17', team: 'Team EJ', type: 'Trade', who: ['IvFlight', 'IICertifiedII'], note: 'Pre-Season 4 trade.' },
  ];
  const feed = buildNewsroom('s4', seasons, tx, emptyConsts);
  assert.equal(feed.emptyGames, true);
  assert.equal(feed.gamesLogged, 0);
  assert.equal(feed.phase, 'offseason');
  assert.ok(feed.stories.some((s) => s.category === 'transaction' && /DeRay/.test(s.headline)));
  assert.ok(feed.stories.some((s) => s.category === 'transaction' && /IvFlight|trade/i.test(s.headline)));
  assert.equal(feed.stories.some((s) => s.category === 'game' || s.relatedGames.length), false);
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
  const records = feed.stories.filter((s) => s.category === 'record' && /Ace set the all-time regular-season points record/.test(s.headline));
  assert.deepEqual(records.map((s) => s.headline), [
    'Ace set the all-time regular-season points record with 31.',
    'Ace set the all-time regular-season points record with 22.',
  ]);
  const firstSeason = buildNewsroom('s2', seasons, [], emptyConsts);
  assert.equal(firstSeason.stories.some((s) => s.category === 'record' && /Ace set the all-time regular-season points record with 20/.test(s.headline)), false);
});

test('logged games become game stories with standout facts in the body, not extra cards', () => {
  const seasons = league({
    s3: [game(4, 'Dec 1', 'Team Tone', 'Team Cut', 66, 50, [player('Star', 30, { reb: 12, ast: 11 })], [player('Quiet', 6)])],
  });
  const feed = buildNewsroom('s3', seasons, [], emptyConsts);
  const games = filterStories(feed.stories, 'game');
  assert.equal(games.length, 1);
  assert.equal(games[0].relatedGames[0], 'g4');
  assert.ok(games[0].relatedPlayers.includes('Star'));
  assert.match(games[0].headline, /Tone beat Cut/);
  assert.match(games[0].body, /Star had 30 points/);
  assert.equal(games[0].body.includes(games[0].summary) && games[0].summary === games[0].body, false);
  assert.equal(feed.stories.some((s) => s.relatedPlayers.includes('Quiet') && s.category === 'game' && s.relatedPlayers.length === 1 && s.relatedPlayers[0] === 'Quiet'), false);
});

test('playoff seasons put the champion story on top even without a finals date', () => {
  const finals = game(9, undefined, 'Team Algorithm', 'Team EJ', 70, 50, [player('JohnnyNoHands', 28)], [player('StayPaidTwan', 18)], { playoff: true, label: 'Finals G1', recap: 'Algorithm closes it out.' });
  const semi = game(8, 'Dec 14', 'Team Algorithm', 'Team Cut', 60, 50, [player('JohnnyNoHands', 22)], [player('Cam', 12)], { playoff: true, label: 'Semifinals G2' });
  const seasons = league({ s3: [semi, finals] });
  const feed = buildNewsroom('s3', seasons, [], emptyConsts);
  assert.equal(feed.phase, 'playoffs');
  const layout = layoutNewsroom(feed.stories, feed.phase);
  assert.ok(layout.top);
  assert.match(layout.top!.headline, /Algorithm won Season 3/);
  const playoffGame = feed.stories.find((s) => s.category === 'game' && s.relatedGames[0] === 'g9');
  assert.match(playoffGame!.headline, /Algorithm beat EJ, 70–50 in Finals G1/);
});

test('stories with only a headline and summary still have the required fields', () => {
  const seasons = league({
    s3: [game(2, 'Nov 29', 'Team Algorithm', 'Team EJ', 61, 50, [player('A', 20)], [player('B', 11)]), game(3, 'Dec 15', 'Team Algorithm', 'Team Vee', 55, 50, [player('A', 18)], [player('C', 12)])],
  });
  const feed = buildNewsroom('s4', seasons, [{ d: 'Dec 17', team: 'Team Cut', type: 'Signed', who: ['CashoutAC'] }], emptyConsts);
  const story = feed.stories[0];
  assert.ok(story.id);
  assert.ok(story.headline);
  assert.ok(story.summary);
  assert.equal(story.body, '');
  assert.equal(story.category, 'transaction');
  assert.equal(story.season, 's4');
  assert.ok(Array.isArray(story.relatedPlayers));
  assert.ok(Array.isArray(story.relatedTeams));
  assert.ok(Array.isArray(story.relatedGames));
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
  assert.ok(feed.stories.some((s) => /DeRay|StayPaidTwan|IvFlight|san1052|CashoutAC/.test(s.headline + s.summary)));
  assert.ok(feed.stories.every((s) => s.season === 's4'));
  assert.equal(feed.stories.some((s) => s.relatedGames.length), false);
  const ids = feed.stories.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  const cash = feed.stories.find((s) => /CashoutAC/.test(s.headline));
  assert.equal(cash?.headline, 'Cut lands CashoutAC on a two-year deal.');
  assert.ok(cash?.relatedPlayers.includes('CashoutAC'));
  assert.deepEqual(cash?.relatedTeams, ['Team Cut']);
  assert.equal(feed.stories.some((s) => /Shown on|Shown in/i.test(s.summary)), false);
  assert.ok(feed.stories.some((s) => /Shown on|Shown in/i.test(s.body)));
  assert.equal(filterStories(feed.stories, 'game').length, 0);
  assert.ok(feed.earlier.every((s) => s.season !== 's4'));
});

test('actual public snapshot display labels produce the same headlines and shareable IDs as GitHub rows', () => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/league_snapshot_s4.json', import.meta.url), 'utf8'));
  raw.teams = [
    {...raw.teams[0], id:'team-tone', name:'Team Tone'},
    {...raw.teams[0], id:'team-cut', name:'Team Cut'},
    {...raw.teams[0], id:'team-vee', name:'Team Vee'},
  ];
  raw.contracts = [{...raw.contracts[0], player_id:'p7065ad367fe8c829', gamertag:'CashoutAC', team_id:'team-cut'}];
  raw.transactions = [
    {id:'tx001', date:'2026-11-06', display_date:'Nov 6 · 11:50 PM', kind:'release', team_id:'team-tone', display:'Team Tone Waived CashoutAC', player_id:'p7065ad367fe8c829', note:'Tone waives AC.', unresolved:[]},
    {id:'tx095', date:'2026-12-17', display_date:'Dec 17 · 12:43 PM', kind:'sign', team_id:'team-cut', display:'Team Cut Signed CashoutAC', player_id:'p7065ad367fe8c829', note:'Cut signs CashoutAC to 2 years + a player option.', unresolved:[]},
    {id:'tx092', date:'2026-12-17', display_date:'Dec 17 · 1:07 PM', kind:'contract_change', team_id:'team-vee', display:'Team Vee Re-signed Sam_iwnl1', player_id:'pb464ea69f9245f85', note:'Vee re-signs Sam_iwnl1 for 2 years, guaranteed starter.', unresolved:[]},
    {id:'tx098', date:'2027-01-02', display_date:'2027-01-02', kind:'contract_change', team_id:'team-cut', display:'Cut extends CashoutAC, 1 yr', player_id:'p7065ad367fe8c829', note:null, unresolved:[]},
  ];
  const rows = newsroomMoves([], parseSnapshot([raw]));
  const seasons = league({
    s2: [game(1,'Nov 8','Team Tone','Team Vee',55,45,[],[]),game(2,'Nov 26','Team Tone','Team Vee',50,48,[],[])],
    s3: [game(3,'Nov 29','Team Cut','Team Tone',55,50,[],[]),game(4,'Dec 15','Team Cut','Team Vee',55,50,[],[])],
  });
  const feed = buildNewsroom('s4', seasons, rows, emptyConsts);
  assert.equal(feed.stories.length, 3);
  assert.equal(feed.stories[0].headline, 'Cut extends CashoutAC, 1 yr.');
  assert.deepEqual(feed.stories[0].relatedPlayers, ['CashoutAC']);
  assert.equal(feed.stories[1].headline, 'Vee re-signs Sam_iwnl1 on a two-year deal.');
  const cash = feed.stories.find(story => story.headline === 'Cut lands CashoutAC on a two-year deal.');
  assert.ok(cash);
  assert.deepEqual(cash.relatedPlayers, ['CashoutAC']);
  assert.equal(buildNewsroom('s2', seasons, rows, emptyConsts).stories.some(story => story.headline === 'Tone waives CashoutAC.'), true);
  const archived = buildNewsroom('s4', seasons, [{d:'Dec 17 · 12:43 PM',team:'Team Cut',type:'Signed',who:['CashoutAC'],note:'Cut signs CashoutAC to 2 years + a player option.'}], emptyConsts);
  assert.equal(cash.id, archived.stories[0].id);
});

test('ISO dates retain the recorded year and approximate dates stay undated', () => {
  assert.equal(eventSortTime('2028-01-02'), Date.UTC(2028,0,2));
  assert.equal(eventSortTime('Jan 2 · 3:00 PM','2028-01-02'), Date.UTC(2028,0,2,15));
  assert.equal(eventSortTime('Before Dec 14','2026-12-14'), undefined);
});

test('regular season and playoff records are evaluated separately', () => {
  const seasons = league({s3: [
    game(1,'Dec 1','Team Cut','Team Vee',65,50,[player('Ace',36)],[player('B',8)]),
    game(2,'Dec 14','Team Cut','Team Vee',55,45,[player('Ace',20)],[player('B',8)],{playoff:true}),
    game(3,'Dec 15','Team Cut','Team Vee',60,45,[player('Ace',25)],[player('B',8)],{playoff:true}),
  ]});
  const records = buildNewsroom('s3', seasons, [], emptyConsts).stories.filter(s => s.category === 'record');
  assert.ok(records.some(s => s.headline === 'Ace set the all-time playoff points record with 25.'));
  assert.ok(!records.some(s => s.headline === 'Ace set the all-time regular-season points record with 25.'));
});

test('a record story names the actual highest performance in a game', () => {
  const seasons = league({s3: [
    game(1,'Dec 1','Team Cut','Team Vee',60,51,[player('Ace',26)],[player('B',10)]),
    game(2,'Dec 2','Team Cut','Team Vee',70,75,[player('Ace',29)],[player('B',32)]),
  ]});
  const records = buildNewsroom('s3', seasons, [], emptyConsts).stories.filter(s => s.category === 'record');
  assert.ok(records.some(s => s.headline === 'B set the all-time regular-season points record with 32.'));
  assert.ok(!records.some(s => s.headline === 'Ace set the all-time regular-season points record with 29.'));
  assert.ok(!records.some(s => s.headline === 'Cut set the all-time regular-season team scoring record with 70 points.'));
});

test('editorial columns merge into the newsroom and wire stories survive an empty editorial feed', () => {
  const seasons = league({
    s4: [],
    s3: [game(2, 'Nov 29', 'Team Algorithm', 'Team EJ', 61, 50, [player('JohnnyNoHands', 20)], [player('B', 11)])],
  });
  const tx: Tx[] = [{ d: 'Dec 17', team: 'Team EJ', type: 'Trade', who: ['IvFlight'], note: 'Posted trade.' }];
  const wire = buildNewsroom('s4', seasons, tx, emptyConsts);
  assert.ok(wire.stories.length > 0);
  const column: Story = {
    id: 'ed-s4-reed-callaway-ivflight',
    headline: 'EJ and Vee complete the IvFlight trade.',
    summary: 'Posted trade.',
    body: 'Posted trade.',
    category: 'transaction',
    season: 's4',
    relatedPlayers: ['IvFlight'],
    relatedTeams: ['Team EJ', 'Team Vee'],
    relatedGames: [],
    supporting: { editorial: true },
    kind: 'editorial',
    author: 'Reed Callaway',
    authorId: 'reed-callaway',
    sortTime: Date.parse('2026-12-17T12:00:00-05:00'),
  };
  const merged = mergeEditorial(wire, [column]);
  assert.ok(merged.stories.some((s) => s.id === column.id));
  assert.ok(merged.stories.some((s) => s.kind !== 'editorial'));
  assert.equal(filterStories(merged.stories, 'editorial').every((s) => s.kind === 'editorial'), true);
  const layout = layoutNewsroom(merged.stories, 'offseason');
  assert.equal(layout.top?.id, column.id);
  assert.equal(mergeEditorial(wire, []).stories.length, wire.stories.length);
});
