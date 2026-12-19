import { useMyPactAuth } from '../data/MyPactAuth';
import { offseasonHome } from '../lib/homeSeason';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type ReactNode } from 'react';
import { CURRENT, SEASON_NAME, SEASONS, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { cx, shortTeam } from '../lib/format';
import { gameHash, parseRoute, playerHash, teamHash, trophyHash, viewHash } from '../lib/hash';
import { useRoute } from '../lib/useRoute';
import { Logo } from './ui';
import { buildBracket } from '../lib/bracket';
import { applyTheme, persistTheme, type ThemeName } from '../lib/theme';
import type { SeasonData } from '../types';

function NavIcon({ id, className }: { id: string; className?: string }) {
  const common = { className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (id === 'home') return <svg {...common}><path d="M4 11.5 12 4l8 7.5" /><path d="M7 10.5V20h10v-9.5" /></svg>;
  if (id === 'players') return <svg {...common}><circle cx="9" cy="8" r="2.4" /><circle cx="16" cy="9" r="2" /><path d="M4.5 18.5c.6-3 2.6-4.5 4.5-4.5s3.9 1.5 4.5 4.5" /><path d="M13.2 14.4c1.3-.6 2.8-.5 4 .4 1 .8 1.6 2 1.8 3.7" /></svg>;
  if (id === 'teams') return <svg {...common}><path d="M12 3.5 19 6.2v5.1c0 4.3-2.8 7.4-7 8.7-4.2-1.3-7-4.4-7-8.7V6.2L12 3.5Z" /></svg>;
  if (id === 'games') return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M12 4c2.4 2.2 3.6 4.8 3.6 8S14.4 17.8 12 20c-2.4-2.2-3.6-4.8-3.6-8S9.6 6.2 12 4Z" /><path d="M4.4 10.2h15.2M4.4 13.8h15.2" /></svg>;
  if (id === 'records') return <svg {...common}><path d="M8 20h8M12 16v4" /><path d="M7 4h10v4.2A5 5 0 0 1 12 13a5 5 0 0 1-5-4.8V4Z" /><path d="M7 6H4.8A2.8 2.8 0 0 0 7.6 9.6M17 6h2.2A2.8 2.8 0 0 1 16.4 9.6" /></svg>;
  return <svg {...common}><path d="M5 19V9.5L12 5l7 4.5V19" /><path d="M9 19v-6h6v6" /></svg>;
}

const NAV: { id: string; label: string; pages: { id: string; label: string }[] }[] = [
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

function goSeason(next: SeasonKey) {
  const r = parseRoute(location.hash);
  if (r.kind === 'player') location.hash = playerHash(next, r.name);
  else if (r.kind === 'trophies') location.hash = trophyHash(next, r.name);
  else if (r.kind === 'team') location.hash = teamHash(next, r.team);
  else if (r.kind === 'game') location.hash = viewHash(next, 'games-scores');
  else if (r.view === 'league-trade' && next !== 's4') location.hash = viewHash(next, next === 's1' ? 'league-rosters' : 'league-contracts');
  else if (r.view === 'home') location.hash = `#${next}-home`;
  else location.hash = viewHash(next, r.view || 'home');
}

/** Footer wording: a season with no games hasn't started, one whose Final is decided (or that a later season
 *  has overtaken) is final, otherwise the current season is in progress. */
function seasonStatus(season: SeasonKey, data: SeasonData) {
  if (!data.games.length) return ' hasn’t started.';
  if (buildBracket(data)?.champion) return ' is final.';
  if (season === CURRENT) return ' is in progress.';
  return ' is final.';
}

export function Layout({ children }: { children: ReactNode }) {
  const route = useRoute();
  const { seasons, consts } = useLeague();
  const account=useMyPactAuth();
  const bareHome = route.kind === 'view' && route.view === 'home' && offseasonHome(route.raw, seasons.s4.games.length);
  const season = bareHome ? 's4' : route.season;
  const data = seasons[season];
  const view = route.kind === 'view' ? route.view : (route.kind === 'player' || route.kind === 'trophies') ? 'players-stats' : route.kind === 'team' ? 'teams-stats' : 'games-scores';
  const tab = NAV.find((n) => n.pages.some((p) => p.id === view)) ?? NAV[0];
  const sub = tab.pages.filter(p => p.id !== 'league-trade' || season === 's4').filter((p) => season !== 's1' || (p.id !== 'league-contracts' && p.id !== 'league-moves' && p.id !== 'league-offseason'));
  const games = data.games.slice(-12).reverse();

  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<ThemeName>(() => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'));

  const hits = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return [];
    const players = new Map<string, { team: string; season: SeasonKey }>();
    for (const k of SEASONS.slice().reverse()) {
      for (const p of [...seasons[k].players, ...seasons[k].po_players]) {
        if (!consts.HIDDEN[p.player] && !players.has(p.player)) players.set(p.player, { team: p.team, season: k });
      }
    }
    const score = (text: string) => {
      const t = text.toLowerCase();
      if (t === query) return 0;
      if (t.startsWith(query)) return 1;
      if (t.includes(query)) return 2;
      return 9;
    };
    const ps = [...players.entries()]
      .map(([n, info]) => {
        const nick = consts.NICK[n] || '';
        return { kind: 'p' as const, label: n, sub: `${info.team} · ${SEASON_NAME[info.season]}`, hash: playerHash(info.season, n), s: Math.min(score(n), nick ? score(nick) + 1 : 9) };
      })
      .filter((x) => x.s < 9);
    const ts = data.standings
      .map((t) => ({ kind: 't' as const, label: t.team, sub: `Team · ${SEASON_NAME[season]}`, hash: teamHash(season, t.team), s: Math.min(score(shortTeam(t.team)), score(t.team)) }))
      .filter((x) => x.s < 9);
    return [...ts, ...ps].sort((a, b) => a.s - b.s || a.label.localeCompare(b.label)).slice(0, 8);
  }, [q, seasons, consts, data.standings, season]);

  useEffect(() => {
    setActive(0);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement?.tagName || ''))) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick);
    };
  }, []);

  function pick(i: number) {
    const h = hits[i];
    if (!h) return;
    location.hash = h.hash;
    setQ('');
    setOpen(false);
    input.current?.blur();
  }

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    persistTheme(next);
    setTheme(next);
  }

  function sectionHref(id: string) {
    const first = NAV.find((n) => n.id === id)?.pages.find((p) => season !== 's1' || (p.id !== 'league-contracts' && p.id !== 'league-moves' && p.id !== 'league-offseason'));
    return viewHash(season, first?.id ?? id);
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line bg-elev/95 backdrop-blur">
        <div className="mx-auto flex max-w-site flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
          <a href={viewHash(season, 'home')} className="hit flex items-center gap-3">
            <Logo className="h-14 w-[60px] shrink-0" />
            <div>
              <div className="font-display text-[1.75rem] font-extrabold uppercase italic leading-none tracking-wide">
                Pact Elite
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">NBA 2K27 crew league</div>
            </div>
          </a>
          <a href={viewHash(account.profile?.preferences.default_season || season, "my-pact")} aria-current={view === "my-pact" ? "page" : undefined} className={cx("hit ml-auto rounded-md border px-2 py-2 text-xs font-bold hover:underline", view === "my-pact" ? "border-gold bg-baby text-navy" : "border-line bg-soft text-accent")}>My Pact</a>
          <div className="ml-auto flex items-center gap-2">
            <div className="inline-flex rounded-md border border-line bg-soft p-0.5" role="group" aria-label="Season">
              {SEASONS.slice().reverse().map((s) => (
                <button key={s} type="button" className={cx('hit rounded px-2.5 py-1 text-sm font-semibold', s === season ? 'bg-navy text-white' : 'text-muted hover:text-fg')} aria-pressed={s === season} onClick={() => goSeason(s)}>
                  S{s.slice(1)}
                </button>
              ))}
            </div>
            <button type="button" className="hit rounded-md border border-line px-2.5 py-1 text-xs font-semibold text-muted hover:text-fg" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>
          <div ref={box} className="relative w-full min-w-0 sm:w-72" role="search">
            <input
              ref={input}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setOpen(true);
              }}
              onFocus={() => q.trim() && setOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  setActive((n) => Math.min(hits.length - 1, n + 1));
                  e.preventDefault();
                } else if (e.key === 'ArrowUp') {
                  setActive((n) => Math.max(0, n - 1));
                  e.preventDefault();
                } else if (e.key === 'Enter') {
                  pick(active);
                  e.preventDefault();
                } else if (e.key === 'Escape') {
                  setOpen(false);
                  input.current?.blur();
                }
              }}
              placeholder="Search players and teams"
              aria-label="Search players and teams"
              className="hit w-full min-w-0 rounded-md border border-line bg-elev px-3 py-2 text-sm outline-none placeholder:text-muted"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1 text-[10px] text-muted sm:inline">/</kbd>
            {open && q.trim() && (
              <ul className="absolute z-50 mt-1 max-h-80 w-full overflow-auto rounded-md border border-line bg-panel shadow-card" role="listbox">
                {hits.length ? (
                  hits.map((h, i) => (
                    <li key={h.hash + h.label}>
                      <button type="button" className={cx('hit flex w-full items-baseline gap-2 px-3 py-2 text-left text-sm', i === active && 'bg-soft')} onMouseDown={(e) => { e.preventDefault(); pick(i); }}>
                        <span className="kicker !text-[10px]">{h.kind === 't' ? 'Team' : 'Player'}</span>
                        <span className="font-semibold">{h.kind === 't' ? shortTeam(h.label) : h.label}</span>
                        <span className="ml-auto truncate text-xs text-muted">{h.sub}</span>
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="px-3 py-2 text-sm text-muted">No match</li>
                )}
              </ul>
            )}
          </div>
        </div>
        <nav className="hidden h-scroll md:block" aria-label="Sections">
          <div className="mx-auto flex max-w-site overflow-x-auto gap-1 px-3">
          {NAV.map((n) => {
            const on = view !== 'my-pact' && n.id === tab.id;
            return (
              <a key={n.id} href={sectionHref(n.id)} aria-current={on ? 'page' : undefined} className={cx('hit shrink-0 border-b-2 px-3 py-2 font-display text-base font-bold uppercase tracking-wide', on ? 'border-gold text-fg' : 'border-transparent text-muted hover:text-fg')}>
                {n.label}
              </a>
            );
          })}
          </div>
        </nav>
        {sub.length > 1 && (
          <nav className="h-scroll border-t border-line" aria-label="Pages">
            <div className="mx-auto flex max-w-site overflow-x-auto gap-1 px-3">
            {sub.map((p) => {
              const on = route.kind === 'view' && route.view === p.id;
              return (
                <a key={p.id} href={viewHash(season, p.id)} aria-current={on ? 'page' : undefined} className={cx('hit shrink-0 border-b-2 px-3 py-2 text-xs font-semibold uppercase tracking-wide', on ? 'border-gold text-fg' : 'border-transparent text-muted hover:text-fg')}>
                  {p.label}
                </a>
              );
            })}
            </div>
          </nav>
        )}
      </header>

      {games.length > 0 && !bareHome && (
        <div className="h-scroll border-b border-line bg-soft/80">
          <div className="mx-auto flex w-max gap-2 px-4 py-2" aria-label="Latest scores">
            {games.map((g) => {
              const [a, b] = g.sides;
              if (!a || !b) return null;
              const aw = a.pts > b.pts;
              return (
                <a key={g.key} href={gameHash(season, g.key)} className="hit shrink-0 rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{g.playoff ? 'Playoffs' : 'Final'} · {g.label.replace(/^Game /, 'G')}{g.date ? ` · ${g.date}` : ''}</div>
                  <div className={cx('nums flex justify-between gap-3 font-semibold', aw ? 'text-fg' : 'text-muted')}><span>{shortTeam(a.team)}</span><span>{a.pts}</span></div>
                  <div className={cx('nums flex justify-between gap-3', !aw ? 'font-semibold text-fg' : 'text-muted')}><span>{shortTeam(b.team)}</span><span>{b.pts}</span></div>
                </a>
              );
            })}
          </div>
        </div>
      )}

      <main className={cx('page pb-24 md:pb-6', bareHome ? '' : 'mx-auto max-w-site px-4 py-6')}>{children}</main>
      <footer className="mx-auto max-w-site px-4 pb-24 text-xs text-muted md:pb-10">
        Stats are computed from the league’s box scores. {SEASON_NAME[season]}
        {bareHome ? ' is in the offseason.' : seasonStatus(season, data)} PactBot reads <span className="font-mono">league.json</span> from this site.
      </footer>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-elev/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Mobile sections">
        <div className="grid grid-cols-6">
          {NAV.map((n) => {
            const on = view !== 'my-pact' && n.id === tab.id;
            return (
              <a
                key={n.id}
                href={sectionHref(n.id)}
                aria-current={on ? 'page' : undefined}
                className={cx('hit flex min-h-12 flex-col items-center justify-center px-0.5 py-1.5 text-center font-display text-[11px] font-bold uppercase leading-tight tracking-wide', on ? 'text-fg' : 'text-muted')}
              >
                <NavIcon id={n.id} className={cx('mb-0.5 h-5 w-5', on ? 'text-gold' : 'text-muted')} />
                {n.label}
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
