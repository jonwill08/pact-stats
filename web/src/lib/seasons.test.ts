import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURRENT, SEASONS, setCurrentSeason, seasonsThroughKey, prevSeason } from '../types.ts';
import { authorHash, awardsHash, gameHash, newsHash, parseRoute, playerHash, storyHash, teamHash, trophyHash, viewHash } from './hash.ts';
import { hofFloor } from './eras.ts';
import { defaultSeason, fetchSeason, normalizeSeason } from '../data/load.ts';
import { buildBracket } from './bracket.ts';

test('season list includes Season 4', () => {
  assert.deepEqual(SEASONS, ['s1', 's2', 's3', 's4']);
  assert.deepEqual(seasonsThroughKey('s4'), ['s1', 's2', 's3', 's4']);
  assert.equal(prevSeason('s4'), 's3');
  assert.equal(prevSeason('s1'), null);
});

test('s4 hashes route to Season 4, unknown seasons fall back to the current one', () => {
  setCurrentSeason('s3');
  assert.equal(parseRoute('#s4-home').season, 's4');
  assert.equal(parseRoute('#s4-games-bracket').season, 's4');
  assert.equal(parseRoute('#s4-league-news').view, 'league-news');
  assert.equal(parseRoute('#news').view, 'league-news');
  assert.equal(newsHash('s4', 'game'), '#s4-league-news/games');
  assert.equal(newsHash('s4', 'transaction'), '#s4-league-news/transactions');
  assert.equal(newsHash('s4', 'editorial'), '#s4-league-news/columns');
  assert.equal(newsHash('s4', 'rankings'), '#s4-league-news/rankings');
  assert.equal(newsHash('s4', 'office'), '#s4-league-news/front-office');
  assert.equal(newsHash('s3', 'analysis'), '#s3-league-news/analysis');
  const rankingFilter = parseRoute('#s3-league-news/rankings');
  const powerAlias = parseRoute('#s3-league-news/power-rankings');
  const fraudAlias = parseRoute('#s3-league-news/fraud-watch');
  const officeAlias = parseRoute('#s4-league-news/gm-rankings');
  assert.equal(rankingFilter.kind, 'view');
  if (rankingFilter.kind === 'view') assert.equal(rankingFilter.filter, 'rankings');
  assert.equal(powerAlias.kind, 'view');
  if (powerAlias.kind === 'view') assert.equal(powerAlias.filter, 'rankings');
  assert.equal(fraudAlias.kind, 'view');
  if (fraudAlias.kind === 'view') assert.equal(fraudAlias.filter, 'analysis');
  assert.equal(officeAlias.kind, 'view');
  if (officeAlias.kind === 'view') assert.equal(officeAlias.filter, 'office');
  const gamesFilter = parseRoute('#s4-league-news/games');
  assert.equal(gamesFilter.kind, 'view');
  if (gamesFilter.kind === 'view') {
    assert.equal(gamesFilter.view, 'league-news');
    assert.equal(gamesFilter.filter, 'game');
  }
  const columnsFilter = parseRoute('#s4-league-news/columns');
  assert.equal(columnsFilter.kind, 'view');
  if (columnsFilter.kind === 'view') assert.equal(columnsFilter.filter, 'editorial');
  assert.equal(parseRoute('#award-races').view, 'league-awards');
  assert.equal(parseRoute('#s4-network-races').view, 'league-awards');
  assert.equal(parseRoute('#s4-network-races').season, 's4');
  assert.equal(parseRoute('#s4-network-races').awardTab, 'races');
  assert.equal(parseRoute(awardsHash('s2', 'official')).awardTab, 'official');
  assert.equal(parseRoute(awardsHash('s4', 'all-time')).season, 's4');
  const story = parseRoute('#s4-story/tx-s4-team-cut-signed-cashoutac');
  assert.equal(story.kind, 'story');
  if (story.kind === 'story') {
    assert.equal(story.season, 's4');
    assert.equal(story.id, 'tx-s4-team-cut-signed-cashoutac');
  }
  assert.equal(storyHash('s4', 'tx-s4-team-cut-signed-cashoutac'), '#s4-story/tx-s4-team-cut-signed-cashoutac');
  const author = parseRoute('#s4-author/reed-callaway');
  assert.equal(author.kind, 'author');
  if (author.kind === 'author') assert.equal(author.id, 'reed-callaway');
  assert.equal(authorHash('s4', 'reed-callaway'), '#s4-author/reed-callaway');
  const p = parseRoute('#s4-p/VenmoNote');
  assert.equal(p.kind, 'player');
  assert.equal(p.season, 's4');
  assert.equal(parseRoute('#s2-home').season, 's2');
  assert.equal(parseRoute('#home').season, 's3');
  assert.equal(parseRoute('#s9-home').season, 's3');
  assert.equal(viewHash('s4', 'home'), '#s4-home');
  assert.equal(viewHash('s3', 'home'), '#home');
  // Once Season 4 is current, unprefixed hashes mean Season 4 and Season 3 gets its prefix.
  const shared = storyHash('s3', 'champ-s3');
  assert.equal(shared, '#s3-story/champ-s3');
  setCurrentSeason('s4');
  assert.equal(parseRoute(shared).season, 's3');
  assert.equal(CURRENT, 's4');
  assert.equal(parseRoute('#home').season, 's4');
  assert.equal(viewHash('s3', 'home'), '#s3-home');
  assert.equal(viewHash('s4', 'home'), '#home');
  setCurrentSeason('s3');
});

test('an empty or missing Season 4 file normalizes to empty lists', () => {
  for (const d of [undefined, null, {}, { games: [] }]) {
    const s = normalizeSeason(d as never);
    for (const k of ['players', 'po_players', 'games', 'standings', 'series', 'playoff_runs'] as const) assert.ok(Array.isArray(s[k]), k);
    assert.equal(buildBracket(s), null);
  }
});

test('links keep their season when Season 4 becomes current', () => {
  setCurrentSeason('s3');
  const made = [gameHash('s3', 'p365'), gameHash('s3', 'g5'), playerHash('s3', 'EXGKILLA'), teamHash('s3', 'Team EJ'), trophyHash('s3', 'EXGKILLA'), viewHash('s3', 'games-bracket')];
  // Shared before links named their season.
  const old = ['#game-p365', '#game-g5', '#p/EXGKILLA', '#t/Team%20EJ', '#trophy-case/EXGKILLA'];
  setCurrentSeason('s4');
  try {
    for (const link of [...made, ...old]) assert.equal(parseRoute(link).season, 's3', link);
    assert.equal(parseRoute(gameHash('s4', 'g5')).season, 's4');
    assert.equal(parseRoute('#game-center').season, 's4');
    for (const link of ['', '#home', '#my-pact', '#players-stats']) assert.equal(parseRoute(link).season, 's4', link);
  } finally {
    setCurrentSeason('s3');
  }
});

test('a season that fails to load is never mistaken for one with no games', async () => {
  const real = globalThis.fetch;
  const load = (reply: () => Response) => {
    globalThis.fetch = async () => reply();
    return fetchSeason('s4.json');
  };
  try {
    assert.equal(await load(() => { throw new TypeError('offline'); }), null);
    assert.equal(await load(() => new Response('', { status: 500 })), null);
    assert.equal(await load(() => new Response('{"games":[')), null);
    assert.equal(await load(() => new Response('{}')), null);
    assert.deepEqual(await load(() => new Response('{"games":[]}')), { games: [] });
  } finally {
    globalThis.fetch = real;
  }
  const seasons = Object.fromEntries(SEASONS.map((k) => [k, normalizeSeason({ games: k === 's4' ? [] : [{} as never] })])) as Parameters<typeof defaultSeason>[0];
  assert.equal(defaultSeason(seasons, []), 's3');
  assert.equal(defaultSeason(seasons, ['s4']), 's4');
});

test('Hall of Fame floor: 21 through Season 3, 31 in Season 4', () => {
  assert.equal(hofFloor(3), 21);
  assert.equal(hofFloor(4), 31);
});


test('Newsroom filter links pin the season even after the current season advances', () => {
  setCurrentSeason('s3');
  const link = newsHash('s3', 'award');
  assert.equal(link, '#s3-league-news/awards');
  setCurrentSeason('s4');
  assert.equal(parseRoute(link).season, 's3');
  const invalid = parseRoute('#s4-league-news/constructor');
  assert.equal(invalid.kind, 'view');
  if (invalid.kind === 'view') assert.equal(invalid.filter, 'all');
  setCurrentSeason('s3');
});
