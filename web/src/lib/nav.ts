import { SEASONS, type SeasonKey } from '../types.ts';

/** A tab inside a menu page. `was` is the page id it had when it was its own menu page, so shared links keep working. */
export type PageTab = { id: string; label: string; was?: string };
export type NavPage = { id: string; label: string; tabs?: PageTab[] };

/** Every menu page. The header, mobile bar, tabbed pages and browser tab titles all read this list. */
export const NAV: { id: string; label: string; pages: NavPage[] }[] = [
  { id: 'home', label: 'Home', pages: [{ id: 'home', label: 'Home' }] },
  {
    id: 'players',
    label: 'Players',
    pages: [
      { id: 'players-stats', label: 'Stats' },
      { id: 'players-duos', label: 'Duos' },
      {
        id: 'players-compare',
        label: 'Compare',
        tabs: [
          { id: 'head-to-head', label: 'Head to head' },
          { id: 'map', label: 'Player map', was: 'players-map' },
          { id: 'ladder', label: 'Impact ladder', was: 'players-ladder' },
        ],
      },
    ],
  },
  {
    id: 'teams',
    label: 'Teams',
    pages: [{ id: 'teams-stats', label: 'Team stats' }],
  },
  {
    id: 'games',
    label: 'Games',
    pages: [
      { id: 'games-center', label: 'Game Center' },
      { id: 'games-scores', label: 'Box scores' },
      { id: 'games-playoffs', label: 'Playoffs' },
      { id: 'games-bracket', label: 'Bracket' },
      { id: 'games-matchups', label: 'Matchups' },
    ],
  },
  {
    id: 'records',
    label: 'Records',
    pages: [
      {
        id: 'records-book',
        label: 'Record book',
        tabs: [
          { id: 'single-game', label: 'Single game' },
          { id: 'single-season', label: 'Single season' },
          { id: 'career', label: 'Career', was: 'league-leaders' },
        ],
      },
      { id: 'records-milestones', label: 'Milestones' },
      { id: 'records-streaks', label: 'Streaks' },
      { id: 'records-legacy', label: 'Legacy' },
      { id: 'records-runs', label: 'Playoff runs' },
      {
        id: 'records-games',
        label: 'Best & worst games',
        tabs: [
          { id: 'classics', label: 'Instant Classics', was: 'records-fame' },
          { id: 'stinkers', label: 'Hall of Stinkers', was: 'records-stinkers' },
          { id: 'ass', label: 'Generationally Ass', was: 'records-ass' },
        ],
      },
    ],
  },
  {
    id: 'league',
    label: 'League',
    pages: [
      { id: 'league-news', label: 'Newsroom' },
      {
        id: 'league-contracts',
        label: 'Contracts',
        tabs: [
          { id: 'teams', label: 'Teams' },
          { id: 'rules', label: 'Rules' },
        ],
      },
      {
        id: 'league-moves',
        label: 'Moves',
        tabs: [
          { id: 'transactions', label: 'Transactions' },
          { id: 'free-agents', label: 'Free agents', was: 'league-free-agents' },
        ],
      },
      { id: 'league-trade', label: 'Trades' },
      { id: 'league-awards', label: 'Awards' },
    ],
  },
];

/** Set in web/.env.production. Undefined in tests, which pass it themselves. */
export const GAME_CENTER_ON = import.meta.env?.VITE_PACT_GAME_CENTER === '1';

/** Pages that don't exist in a season: the move log starts after Season 1, and trades need live Season 4 terms.
 *  Game Center only ever shows the newest season, which can be open for booking before it has a game. */
export function hiddenPage(id: string, season: SeasonKey, gameCenter = GAME_CENTER_ON) {
  if (id === 'games-center') return !gameCenter || season !== SEASONS[SEASONS.length - 1];
  return (id === 'league-moves' && season === 's1') || (id === 'league-trade' && season !== 's4');
}

const PAGES = NAV.flatMap((n) => n.pages);

export function pageTabs(view: string): PageTab[] {
  return PAGES.find((p) => p.id === view)?.tabs ?? [];
}

/** Resolves `page`, `page/tab` and retired page ids. Null when the path isn't a tabbed page. */
export function findTab(path: string): { view: string; tab: string } | null {
  for (const { id, tabs } of PAGES) {
    if (!tabs) continue;
    const old = tabs.find((t) => t.was === path);
    if (old) return { view: id, tab: old.id };
    if (path === id || path.startsWith(id + '/')) {
      const tab = tabs.find((t) => t.id === path.slice(id.length + 1)) ?? tabs[0];
      return { view: id, tab: tab.id };
    }
  }
  return null;
}
