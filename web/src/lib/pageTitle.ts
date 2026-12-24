import type { Route } from './hash.ts';
import type { SeasonData, SeasonKey } from '../types.ts';
import { SEASON_NAME } from '../types.ts';
import { shortTeam } from './format.ts';
import { JOURNALISTS } from './journalists.ts';
import { NAV } from './nav.ts';

export const SITE_NAME = 'Pact Elite Basketball';

/** Tab, history and bookmark title for a route. */
export function pageTitle(route: Route, seasons: Record<SeasonKey, SeasonData>): string {
  const name = label(route, seasons);
  return name ? `${name} · Pact Elite` : SITE_NAME;
}

function label(route: Route, seasons: Record<SeasonKey, SeasonData>): string {
  const season = SEASON_NAME[route.season];
  switch (route.kind) {
    case 'player':
      return `${route.name} · ${season}`;
    case 'trophies':
      return `${route.name} trophy case`;
    case 'team':
      return `${route.team} · ${season}`;
    case 'game': {
      const g = seasons[route.season].games.find((x) => x.key === route.key);
      const [a, b] = g?.sides ?? [];
      return g && a && b ? `${shortTeam(a.team)} ${a.pts}–${b.pts} ${shortTeam(b.team)} · ${g.label} · ${season}` : `Box score · ${season}`;
    }
    case 'story':
      return 'Newsroom story';
    case 'author':
      return JOURNALISTS.find((j) => j.id === route.id)?.name ?? 'Newsroom';
    default: {
      if (route.view === 'home') return '';
      if (route.view === 'my-pact') return 'My Pact';
      if (route.view === 'games-center') return 'Game Center';
      const page = NAV.flatMap((n) => n.pages).find((p) => p.id === route.view);
      if (!page) return '';
      const tab = page.tabs?.find((t, i) => (t.was || i > 0) && t.id === route.tab);
      if (tab) return `${tab.label} · ${season}`;
      return `${page.label === 'Stats' ? 'Player stats' : page.label} · ${season}`;
    }
  }
}
