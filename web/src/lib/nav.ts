/** Every menu page. The header, mobile bar and browser tab titles all read this list. */
export const NAV: { id: string; label: string; pages: { id: string; label: string }[] }[] = [
  { id: 'home', label: 'Home', pages: [{ id: 'home', label: 'Home' }] },
  {
    id: 'players',
    label: 'Players',
    pages: [
      { id: 'players-stats', label: 'Stats' },
      { id: 'players-duos', label: 'Duos' },
      { id: 'players-map', label: 'Player map' },
      { id: 'players-ladder', label: 'Impact ladder' },
      { id: 'players-compare', label: 'Compare' },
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
      { id: 'records-book', label: 'Record book' },
      { id: 'records-milestones', label: 'Milestones' },
      { id: 'records-streaks', label: 'Streaks' },
      { id: 'records-legacy', label: 'Legacy' },
      { id: 'records-runs', label: 'Playoff runs' },
      { id: 'records-fame', label: 'Instant Classics' },
      { id: 'records-stinkers', label: 'Hall of Stinkers' },
      { id: 'records-ass', label: 'Generationally Ass' },
    ],
  },
  {
    id: 'league',
    label: 'League',
    pages: [
      { id: 'league-news', label: 'Newsroom' },
      { id: 'league-awards', label: 'Awards' },
      { id: 'league-leaders', label: 'Leaders' },
      { id: 'league-rosters', label: 'Rosters' },
      { id: 'league-contracts', label: 'Contracts' },
      { id: 'league-trade', label: 'Trade Machine' },
      { id: 'league-moves', label: 'Transactions' },
      { id: 'league-offseason', label: 'Offseason' },
      { id: 'league-free-agents', label: 'Free agents' },
    ],
  },
];
