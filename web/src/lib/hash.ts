import { CURRENT, SEASONS, type SeasonKey } from '../types.ts';
import { findTab } from './nav.ts';

function isSeasonKey(s: string): s is SeasonKey {
  return (SEASONS as string[]).includes(s);
}

export type NewsFilter = 'all' | 'transaction' | 'game' | 'record' | 'award' | 'editorial' | 'rankings' | 'analysis' | 'office';

export type AwardTab = 'races' | 'official' | 'all-time';

export function awardsHash(season: SeasonKey, tab?: AwardTab) {
  return `#${season}-league-awards${tab ? '/' + tab : ''}`;
}

export type Route =
  | { kind: 'view'; season: SeasonKey; view: string; raw: string; filter?: NewsFilter; awardTab?: AwardTab; tab?: string }
  | { kind: 'trophies'; season: SeasonKey; name: string; raw: string }
  | { kind: 'player'; season: SeasonKey; name: string; raw: string }
  | { kind: 'team'; season: SeasonKey; team: string; raw: string }
  | { kind: 'game'; season: SeasonKey; key: string; raw: string }
  | { kind: 'story'; season: SeasonKey; id: string; raw: string }
  | { kind: 'author'; season: SeasonKey; id: string; raw: string };

const NEWS_FILTER_TOKEN: Record<string, NewsFilter> = {
  all: 'all',
  transaction: 'transaction',
  transactions: 'transaction',
  moves: 'transaction',
  game: 'game',
  games: 'game',
  record: 'record',
  records: 'record',
  award: 'award',
  awards: 'award',
  editorial: 'editorial',
  column: 'editorial',
  columns: 'editorial',
  archive: 'editorial',
  archives: 'editorial',
  rankings: 'rankings',
  ranking: 'rankings',
  power: 'rankings',
  'power-rankings': 'rankings',
  powerrankings: 'rankings',
  analysis: 'analysis',
  stock: 'analysis',
  outlook: 'analysis',
  fraud: 'analysis',
  'fraud-watch': 'analysis',
  office: 'office',
  'front-office': 'office',
  frontoffice: 'office',
  gm: 'office',
  'gm-rankings': 'office',
  gmrankings: 'office',
};

export function parseNewsFilter(token: string | undefined): NewsFilter {
  if (!token) return 'all';
  const key = token.toLowerCase();
  return Object.hasOwn(NEWS_FILTER_TOKEN, key) ? NEWS_FILTER_TOKEN[key] : 'all';
}

export function newsFilterPath(filter: NewsFilter) {
  if (filter === 'all') return 'league-news';
  if (filter === 'transaction') return 'league-news/transactions';
  if (filter === 'game') return 'league-news/games';
  if (filter === 'record') return 'league-news/records';
  if (filter === 'award') return 'league-news/awards';
  if (filter === 'rankings') return 'league-news/rankings';
  if (filter === 'analysis') return 'league-news/analysis';
  if (filter === 'office') return 'league-news/front-office';
  return 'league-news/columns';
}

export function newsHash(season: SeasonKey, filter: NewsFilter = 'all') {
  return `#${season}-${newsFilterPath(filter)}`;
}

const ALIAS: Record<string, string> = {
  '': 'home',
  overview: 'home',
  analytics: 'players-map',
  stats: 'players-stats',
  players: 'players-stats',
  teams: 'teams-stats',
  playoffs: 'games-playoffs',
  games: 'games-scores',
  records: 'records-book',
  offseason: 'league-contracts',
  // Rosters is part of Contracts, and the Season 3 projection was removed once every team had a Season 4 sheet.
  'league-offseason': 'league-contracts',
  'league-rosters': 'league-contracts',
  media: 'league-awards',
  league: 'league-awards',
  'free-agents': 'league-free-agents',
  fa: 'league-free-agents',
  leaders: 'league-leaders',
  news: 'league-news',
  newsroom: 'league-news',
};

function decode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Player, team, game and trophy links without a season were all made while Season 3 was current, so they stay there. */
const BARE_LINK_SEASON: SeasonKey = 's3';

export function parseRoute(hash: string): Route {
  const raw = hash || '#home';
  let h = raw.replace(/^#/, '');
  const m = /^(s\d+)(?:-|$)/.exec(h);
  h = h.replace(/^s\d+-?/, '');
  const bareLink = !m && /^(?:p\/|t\/|trophy-case\/|game-(?!center$))/.test(h);
  // An unknown season (e.g. #s9-home) falls back to the current season.
  const season = (m && isSeasonKey(m[1]) ? m[1] : bareLink ? BARE_LINK_SEASON : CURRENT) as SeasonKey;
  if (h.startsWith('league-trade/')) return { kind: 'view', season, view: 'league-trade', raw };
  if (h.startsWith('trophy-case/')) return { kind: 'trophies', season, name: decode(h.slice('trophy-case/'.length)), raw };
  if (h.startsWith('story/')) return { kind: 'story', season, id: decode(h.slice('story/'.length)), raw };
  if (h.startsWith('author/')) return { kind: 'author', season, id: decode(h.slice('author/'.length)), raw };
  if (h.startsWith('p/')) return { kind: 'player', season, name: decode(h.slice(2)), raw };
  if (h.startsWith('t/')) return { kind: 'team', season, team: decode(h.slice(2)), raw };
  if (h === 'game-center' || h === 'games-center') return { kind: 'view', season: SEASONS[SEASONS.length - 1], view: 'games-center', raw };
  if (h.startsWith('game-')) return { kind: 'game', season, key: h.slice('game-'.length), raw };
  if (/^(network-races|races|award-races|award-race)$/.test(h)) return { kind: 'view', season, view: 'league-awards', awardTab: 'races', raw };
  const awards = /^league-awards(?:\/(races|official|all-time))?$/.exec(h);
  if (awards) return { kind: 'view', season, view: 'league-awards', awardTab: awards[1] as AwardTab | undefined, raw };
  const news = /^(?:league-news|news|newsroom)(?:\/([\w-]+))?$/.exec(h);
  if (news) return { kind: 'view', season, view: 'league-news', filter: parseNewsFilter(news[1]), raw };
  const view = ALIAS[h] ?? h;
  const tabbed = findTab(view);
  if (tabbed) return { kind: 'view', season, ...tabbed, raw };
  return { kind: 'view', season, view, raw };
}

/** Links name their season, so they open the same page after a new season starts. Only home and My Pact follow the current one. */
export function viewHash(season: SeasonKey, view: string) {
  return season === CURRENT && (view === 'home' || view === 'my-pact') ? `#${view}` : `#${season}-${view}`;
}

export function playerHash(season: SeasonKey, name: string) {
  return `#${season}-p/${encodeURIComponent(name)}`;
}

export function teamHash(season: SeasonKey, team: string) {
  return `#${season}-t/${encodeURIComponent(team)}`;
}

export function gameHash(season: SeasonKey, key: string) {
  return `#${season}-game-${key}`;
}

export function trophyHash(season: SeasonKey, name: string) {
  return viewHash(season, 'trophy-case/' + encodeURIComponent(name));
}

export function storyHash(season: SeasonKey, id: string) {
  const p = 'story/' + encodeURIComponent(id);
  return `#${season}-${p}`;
}

export function authorHash(season: SeasonKey, id: string) {
  const p = 'author/' + encodeURIComponent(id);
  return `#${season}-${p}`;
}
