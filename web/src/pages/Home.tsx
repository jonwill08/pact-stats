import { offseasonHome } from '../lib/homeSeason';
import { useMemo } from 'react';
import { CURRENT, SEASON_NAME, SEASONS, seasonNum, type Contract, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { computeElo, gameLines, rateOf, seasonsThrough, type EloResult } from '../lib/analytics';
import { tagGames } from '../lib/career';
import { cx, fmt, shortTeam, signed } from '../lib/format';
import { gbOf, isLive, lastN, schedLen, sortedStandings, streakOf, teamResults, unplayedText } from '../lib/standings';
import { CHAMPION } from '../lib/awards';
import { hall } from '../lib/records';
import { Card, GameLink, PlayerLink, TeamLink, TeamMark } from '../components/ui';
import { buildBracket } from '../lib/bracket';
import { gameHash, newsHash, viewHash } from '../lib/hash';
import { freeAgentRows } from '../lib/freeAgents';
import { buildNewsroom, mergeEditorial, newsroomMoves } from '../lib/newsroom';
import { editorialToStory } from '../lib/editorial';
import { usePublishedEditorial } from '../data/editorialFeed';
import { LeagueStories } from './Newsroom';
import { AwardRaceFrontrunners } from './AwardRaces';
import { PowerRankingsStrip } from './PowerRankings';

function Spark({ hist, lo, hi, maxLen }: { hist: number[]; lo: number; hi: number; maxLen: number }) {
  const W = 112;
  const H = 30;
  const x = (j: number) => 4 + ((W - 8) * j) / Math.max(1, maxLen - 1);
  const y = (v: number) => 3 + (H - 6) * (1 - (v - lo) / (hi - lo || 1));
  if (hist.length < 2) return <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-28" />;
  const pts = hist.map((v, j) => `${x(j).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-28" aria-hidden="true">
      <line x1="0" x2={W} y1={y(1500)} y2={y(1500)} stroke="var(--line)" />
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x(hist.length - 1)} cy={y(hist[hist.length - 1])} r="2.5" fill="var(--accent)" />
    </svg>
  );
}



function laterSeasonEmpty(seasons: Record<SeasonKey, { games: unknown[] }>) {
  return SEASONS.some((k) => seasonNum(k) > seasonNum(CURRENT) && seasons[k].games.length === 0);
}

function finalsMvp(season: SeasonKey, awards: { name: string; w?: string[]; pending?: boolean; players?: [string, string][] }[]) {
  if (season === 's1') {
    const row = awards.find((a) => a.name === 'Finals MVP');
    return row?.players?.[0]?.[0] ?? null;
  }
  const row = awards.find((a) => a.name === 'Finals MVP' && !a.pending);
  return row?.w?.[0] ?? null;
}

function tokenBook(season: SeasonKey, consts: { CONTRACTS: Contract[]; CONTRACTS3: Contract[]; CONTRACTS4: Contract[] }, offseason: boolean) {
  if (offseason && consts.CONTRACTS4.length) return { season: 's4' as SeasonKey, book: consts.CONTRACTS4, label: 'Season 4 sheets posted so far' };
  if (season === 's2') return { season, book: consts.CONTRACTS, label: 'Season 2 contracts' };
  if (season === 's3' || offseason) return { season: 's3' as SeasonKey, book: consts.CONTRACTS3, label: 'Season 3 contracts' };
  return { season, book: [] as Contract[], label: 'Contracts' };
}

function LeagueStoriesRail({ season }: { season: SeasonKey }) {
  const { seasons, consts, live } = useLeague();
  const editorial = usePublishedEditorial();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const stories = useMemo(
    () => mergeEditorial(buildNewsroom(season, seasons, newsroomMoves(consts.TX, live), consts), extra).stories.slice(0, 4),
    [season, seasons, consts, live, extra],
  );
  return <LeagueStories stories={stories} href={viewHash(season, 'league-news')} />;
}

function SeasonBoard({ season, showStories = true, showRaces = true }: { season: SeasonKey; showStories?: boolean; showRaces?: boolean }) {
  const { seasons } = useLeague();
  const data = seasons[season];
  const live = isLive(season, data);
  const seeded = !!(data.final && data.seeds?.length);
  const standings = sortedStandings(data, season);
  const leftN = schedLen(data);
  const games = data.games;
  const recent = games.slice(-4).reverse();
  const last = games[games.length - 1];
  const day = last ? (last.date ? games.filter((g) => g.date === last.date) : games.slice(-2)) : [];

  const elo: EloResult = useMemo(() => computeElo(tagGames(seasons, seasonsThrough(season))), [seasons, season]);

  const pulse = useMemo(() => {
    const active = standings.filter((t) => t.gp > 0 && elo.R[t.team] !== undefined);
    const hot = active
      .map((t) => ({ team: t.team, d: rateOf(elo, t.team) - (elo.start[t.team] ?? 1500), rec: `${t.w}–${t.l}` }))
      .sort((a, b) => b.d - a.d)[0];
    const lg = elo.log.filter((x) => x.season === season);
    const upset = lg.slice().sort((a, b) => a.pw - b.pw)[0];
    const favs = lg.filter((x) => x.pw >= 0.5).length;
    const lines = gameLines(games.map((g) => ({ ...g, season })), false);
    const best = lines.slice().sort((a, b) => b.gs - a.gs)[0];
    return { hot, upset: upset && upset.pw < 0.5 ? upset : null, noUpset: lg.length > 0 && !(upset && upset.pw < 0.5), favs, best };
  }, [standings, elo, season, games]);

  const performers = useMemo(() => {
    const tagged = day.map((g) => ({ ...g, season }));
    return hall(tagged, false).slice().reverse().slice(0, 5);
  }, [day, season]);

  const order = standings.map((s) => s.team).sort((a, b) => rateOf(elo, b) - rateOf(elo, a));
  const allHist = Object.values(elo.H).flat();
  const lo = Math.min(1500, ...allHist);
  const hi = Math.max(1500, ...allHist);
  const maxLen = Math.max(2, ...Object.values(elo.H).map((h) => h.length));
  const champ = CHAMPION[season];

  return (
    <div className="grid gap-8">
      <section>
        <div className="kicker">This week</div>
        <h2 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none tracking-wide">{SEASON_NAME[season]}</h2>
        <p className="mt-2 text-sm text-muted">
          {games.length} {games.length === 1 ? 'game' : 'games'} logged{live ? ' · regular season still going' : champ ? ` · champions: ${champ}` : ''}. Ratings, standings and the latest slate.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {pulse.hot && (
            <Card className="lift bg-head text-headfg">
              <div className="kicker">Hottest team</div>
              <div className="mt-1 font-display text-3xl font-extrabold uppercase leading-none">{shortTeam(pulse.hot.team)}</div>
              <div className="nums mt-2 text-sm text-headfg/70">+{Math.round(pulse.hot.d)} rating · {pulse.hot.rec}</div>
            </Card>
          )}
          {pulse.upset && (
            <Card className="lift">
              <div className="kicker">Biggest upset</div>
              <div className="mt-1 font-display text-2xl font-extrabold uppercase leading-none">{shortTeam(pulse.upset.w)}</div>
              <p className="mt-2 text-sm text-muted">
                Beat {shortTeam(pulse.upset.l)} {pulse.upset.score} in {pulse.upset.g.label} with a {Math.round(pulse.upset.pw * 100)}% chance going in.
              </p>
            </Card>
          )}
          {pulse.noUpset && (
            <Card className="lift">
              <div className="kicker">Upsets</div>
              <div className="mt-1 font-display text-2xl font-extrabold uppercase leading-none">None yet</div>
              <p className="mt-2 text-sm text-muted">The higher-rated team has won all {pulse.favs} games this season.</p>
            </Card>
          )}
          {pulse.best && (
            <Card className="lift">
              <div className="kicker">Game of the season</div>
              <div className="mt-1 font-display text-2xl font-extrabold uppercase leading-none">
                <PlayerLink name={pulse.best.n} />
              </div>
              <p className="nums mt-2 text-sm text-muted">
                {fmt(pulse.best.gs, 1)} GmSc · {pulse.best.pts} pts, {pulse.best.reb} reb, {pulse.best.ast} ast on {pulse.best.fg} vs {shortTeam(pulse.best.opp)} ({pulse.best.label}).
              </p>
            </Card>
          )}
        </div>
      </section>

      {showRaces && <AwardRaceFrontrunners season={season} />}
      <PowerRankingsStrip season={season} />

      {showStories && <LeagueStoriesRail season={season} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-xl font-bold uppercase tracking-wide">Latest results</h2>
          <ol className="mt-3 divide-y divide-line">
            {recent.map((g) => {
              const [a, b] = g.sides;
              if (!a || !b) return null;
              const w = a.pts > b.pts ? a : b;
              const l = w === a ? b : a;
              return (
                <li key={g.key} className="py-2.5">
                  <GameLink gameKey={g.key} className="block">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{g.label}{g.date ? ` · ${g.date}` : ''}{g.playoff ? ' · Playoffs' : ''}</div>
                    <div className="nums mt-0.5 flex items-baseline justify-between gap-3">
                      <span className="font-display text-xl font-bold uppercase">{shortTeam(w.team)} {w.pts}</span>
                      <span className="text-muted">{shortTeam(l.team)} {l.pts}</span>
                    </div>
                  </GameLink>
                  {g.recap && <p className="mt-1 text-xs leading-relaxed text-muted">{g.recap}</p>}
                </li>
              );
            })}
            {!recent.length && <li className="py-3 text-sm text-muted">No games yet this season.</li>}
          </ol>
        </Card>
        <Card>
          <h2 className="font-display text-xl font-bold uppercase tracking-wide">Instant Classics{last?.date ? ` · ${last.date}` : ''}</h2>
          <ol className="mt-3 space-y-2">
            {performers.map((x, i) => (
              <li key={x.key + x.player} className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-2 text-sm">
                <span className="nums text-muted">{i + 1}</span>
                <span>
                  <PlayerLink name={x.player} />
                  <span className="mt-0.5 block text-xs text-muted">{x.pts} pts · {x.reb} reb · {x.ast} ast · {x.fg} FG · {x.res} vs {shortTeam(x.opp)}</span>
                </span>
                <span className="nums font-mono font-semibold">{x.gs.toFixed(1)}</span>
              </li>
            ))}
            {!performers.length && <li className="text-sm text-muted">No games yet this season.</li>}
          </ol>
        </Card>
      </div>

      <section>
        <h2 className="font-display text-2xl font-bold uppercase tracking-wide">Standings</h2>
        <p className="mb-3 mt-1 text-sm text-muted">
          {live
            ? 'Sorted by win percentage. Every team plays every other team twice.'
            : data.final && data.seeds?.length
              ? `Final regular season, in the commissioner’s playoff seeding.${unplayedText(data) ? ` Never played: ${unplayedText(data)}.` : ''}`
              : !games.length
                ? 'No games yet this season.'
                : 'Final order, by wins.'}
          {champ ? ` ${champ} won the title.` : ''}
        </p>
        <div className="scroll-table rounded-lg border border-line bg-panel">
          <table>
            <thead>
              <tr>
                <th>Team</th>
                <th>W–L</th>
                {!seeded && <th>GB</th>}
                <th>Strk</th>
                <th>L5</th>
                <th>Diff</th>
                <th>PPG</th>
                <th>Opp</th>
                {live && <th>Left</th>}
              </tr>
            </thead>
            <tbody>
              {standings.map((s, i) => {
                const R = teamResults(data, s.team);
                const d = s.gp ? (s.pf - s.pa) / s.gp : 0;
                const sk = streakOf(R);
                return (
                  <tr key={s.team}>
                    <td>
                      <span className="inline-flex items-center gap-2">
                        <span className="nums text-xs font-medium text-muted">{i + 1}</span>
                        <TeamMark team={s.team} className="h-6 w-6" />
                        <TeamLink team={s.team} className="font-semibold" />
                      </span>
                      {s.team === champ && <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-gold">Champions</span>}
                      {s.crew && <span className="mt-0.5 block text-[11px] font-normal text-muted">{s.crew}</span>}
                    </td>
                    <td className="font-semibold">{s.gp ? `${s.w}–${s.l}` : '0–0'}</td>
                    {!seeded && <td>{i && s.gp ? gbOf(standings, s) : '–'}</td>}
                    <td className={sk.startsWith('W') ? 'text-good' : sk.startsWith('L') ? 'text-bad' : ''}>{s.gp ? sk : '–'}</td>
                    <td>{s.gp ? lastN(R) : '–'}</td>
                    <td className={d > 0.05 ? 'text-good' : d < -0.05 ? 'text-bad' : ''}>{s.gp ? signed(d) : '–'}</td>
                    <td>{s.gp ? fmt(s.pf / s.gp) : '–'}</td>
                    <td>{s.gp ? fmt(s.pa / s.gp) : '–'}</td>
                    {live && <td>{Math.max(0, leftN - s.gp)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="font-display text-2xl font-bold uppercase tracking-wide">Power ratings</h2>
        <p className="mb-3 mt-1 max-w-2xl text-sm text-muted">
          Elo. Everyone starts at 1500. Wins against strong teams earn more, and blowouts count extra. Between seasons, 75% of the gap from 1500 carries over. A finished season is the rating at the end of that season, with later games left out. The change is since that season started.
        </p>
        <ol className="divide-y divide-line rounded-lg border border-line bg-panel">
          {order.map((t, i) => {
            const st = standings.find((s) => s.team === t);
            const played = elo.R[t] !== undefined;
            const h = elo.H[t] || [];
            const d = played ? rateOf(elo, t) - (elo.start[t] ?? 1500) : 0;
            return (
              <li key={t} className="grid grid-cols-[1.5rem_auto_1fr_auto_auto] items-center gap-3 px-3 py-2.5">
                <span className="nums text-sm text-muted">{i + 1}</span>
                <TeamMark team={t} className="h-7 w-7" />
                <span>
                  <TeamLink team={t} className="font-semibold" />
                  <span className="block text-xs text-muted">{played && st ? `${st.w}–${st.l} this season` : 'No games yet'}</span>
                </span>
                <Spark hist={h} lo={lo} hi={hi} maxLen={maxLen} />
                <span className="text-right">
                  <span className="nums block font-mono text-lg font-semibold">{Math.round(rateOf(elo, t))}</span>
                  <span className={cx('nums text-[11px]', d > 0.5 ? 'text-good' : d < -0.5 ? 'text-bad' : 'text-muted')}>
                    {played ? (d > 0.5 ? `+${Math.round(d)}` : d < -0.5 ? `−${Math.round(Math.abs(d))}` : '0') : 'unrated'}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

export function Home() {
  const { seasons, consts, live } = useLeague();
  const route = useRoute();
  const season = route.season;
  const data = seasons[season];
  const bareHome = route.kind === 'view' && route.view === 'home' && offseasonHome(route.raw, seasons.s4.games.length);
  const champSeason = bareHome ? CURRENT : season;
  const champData = seasons[champSeason];
  const champ = buildBracket(champData)?.champion || CHAMPION[champSeason] || null;
  const offseason = bareHome && laterSeasonEmpty(seasons) && !!champ;
  const nextSeason = SEASONS.find((k) => seasonNum(k) > seasonNum(CURRENT));
  const awards = champSeason === 's1' ? consts.AW : champSeason === 's2' ? consts.AW2O : consts.AW3O;
  const mvp = finalsMvp(champSeason, awards as { name: string; w?: string[]; pending?: boolean; players?: [string, string][] }[]);
  const finalsGame = [...champData.games].reverse().find((g) => g.playoff && /\bfinals?\b/i.test(g.label));
  const faRows = useMemo(() => freeAgentRows(consts.FREE_AGENTS, tagGames(seasons, SEASONS), SEASONS), [consts.FREE_AGENTS, seasons]);
  const returning = faRows.filter((r) => r.played);
  const newcomers = faRows.filter((r) => !r.played);
  const featuredFa = [...returning, ...newcomers].slice(0, 4);
  const books = tokenBook(champSeason, consts, offseason);
  const editorial = usePublishedEditorial();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const stories = useMemo(
    () => mergeEditorial(buildNewsroom(nextSeason ?? CURRENT, seasons, newsroomMoves(consts.TX, live), consts), extra).stories.slice(0, 4),
    [nextSeason, seasons, consts, live, extra],
  );
  const moves = consts.TX.slice().reverse().slice(0, 5);
  const showFeature = !!(bareHome && champ);

  if (!showFeature) {
    return (
      <SeasonBoard season={season} />
    );
  }

  return (
    <div>
      <div className="border-b border-line bg-soft">
        <div className="mx-auto flex max-w-site flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-xs font-semibold uppercase tracking-wide">
          <span>{nextSeason ? SEASON_NAME[nextSeason] : SEASON_NAME[champSeason]}</span>
          <span className="text-muted">/</span>
          <span>{offseason ? 'Offseason' : data.final ? 'Season complete' : 'In season'}</span>
          {consts.FREE_AGENTS.length > 0 && (
            <>
              <span className="text-muted">/</span>
              <a href={viewHash(nextSeason ?? CURRENT, 'league-free-agents')} className="hit inline-flex items-center gap-1.5 text-fg">
                <span className="h-2 w-2 rounded-full bg-gold" aria-hidden="true" />
                Free agency open
              </a>
            </>
          )}
          <span className="ml-auto flex flex-wrap gap-3 normal-case tracking-normal">
            <a className="hit font-semibold text-accent" href={viewHash(nextSeason ?? CURRENT, 'league-free-agents')}>Free agents</a>
            <a className="hit font-semibold text-accent" href={viewHash(offseason ? 's4' : champSeason, 'league-contracts')}>Contracts</a>
            <a className="hit font-semibold text-accent" href={viewHash(nextSeason ?? CURRENT, 'league-news')}>Newsroom</a>
            <a className="hit font-semibold text-accent" href={newsHash(champSeason, 'rankings')}>Power Rankings</a>
            <a className="hit font-semibold text-accent" href={viewHash(champSeason, 'league-awards/races')}>Award Races</a>
            <a className="hit font-semibold text-accent" href={viewHash(nextSeason ?? CURRENT, 'league-moves')}>Transactions</a>
          </span>
        </div>
      </div>

      <section className="hero-arena">
        {champSeason === 's3' && shortTeam(champ!) === 'Algorithm' && (
          <img className="hero-photo" alt="" src="./images/algorithm-s3.webp" onError={(event) => { event.currentTarget.hidden = true; }} />
        )}
        <div className="hero-content relative mx-auto flex max-w-site items-center px-4">
          <div>
            <div className="inline-flex rounded-full bg-baby px-3 py-1 font-display text-sm font-bold uppercase tracking-wide text-navy">
              {SEASON_NAME[champSeason]} · Finals
            </div>
            <h1 className="mt-4 font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-wide sm:text-7xl">
              {shortTeam(champ!)}
              <span className="mt-1 block hero-gold">Takes the crown</span>
            </h1>
            {mvp && (
              <p className="mt-4 text-sm text-white/80 sm:text-base">
                Finals MVP · <PlayerLink name={mvp} season={champSeason} className="text-white hover:text-baby" />
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              {finalsGame && (
                <a href={gameHash(champSeason, finalsGame.key)} className="hit inline-flex items-center rounded-md bg-baby px-4 py-2 text-sm font-bold uppercase tracking-wide text-navy">
                  View Finals
                </a>
              )}
              <a href={viewHash(champSeason, 'league-awards')} className="hit inline-flex items-center rounded-md border border-white/30 px-4 py-2 text-sm font-bold uppercase tracking-wide text-white">
                Season awards
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-site gap-6 px-4 py-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-accent/40 bg-panel p-4 shadow-card">
            <div className="flex items-end justify-between gap-3">
              <h2 className="font-display text-3xl font-extrabold uppercase italic tracking-wide">Free agency</h2>
              <span className="nums font-display text-4xl font-extrabold leading-none text-gold">{faRows.length}</span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {faRows.length} available
              {returning.length || newcomers.length ? ` · ${returning.length} returning · ${newcomers.length} without matched games` : ''}
            </p>
            {consts.FREE_AGENTS_NOTE && <p className="mt-1 text-xs text-muted">Original snapshot: {consts.FREE_AGENTS_NOTE}</p>}
            <ul className="mt-3 divide-y divide-line">
              {featuredFa.map((r) => (
                <li key={r.name}>
                  <a href={viewHash(nextSeason ?? CURRENT, 'league-free-agents')} className="hit flex items-center gap-3 py-2.5">
                    {r.lastTeam ? <TeamMark team={r.lastTeam} className="h-8 w-8" /> : <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-soft font-display text-xs font-bold">FA</span>}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{r.gamertag || r.name}</span>
                      <span className="block truncate text-xs text-muted">{r.played ? `Last played for ${shortTeam(r.lastTeam)}` : 'No matched games'}</span>
                    </span>
                    <span className="ml-auto text-muted" aria-hidden="true">→</span>
                  </a>
                </li>
              ))}
            </ul>
            <a href={viewHash(nextSeason ?? CURRENT, 'league-free-agents')} className="hit mt-3 inline-flex text-sm font-semibold text-accent">Explore free agents →</a>
          </section>

          <section className="rounded-xl border border-line bg-soft p-4 shadow-card">
            <h2 className="font-display text-3xl font-extrabold uppercase italic tracking-wide">Front office</h2>
            <div className="mt-3 grid gap-2">
              <a href={viewHash(offseason ? 's4' : champSeason, 'league-contracts')} className="hit flex items-center justify-between rounded-lg border border-line bg-panel px-3 py-3">
                <span>
                  <span className="block font-display text-xl font-extrabold uppercase">Contract books</span>
                  <span className="text-xs text-muted">Posted token sheets and remaining budget</span>
                </span>
                <span aria-hidden="true">→</span>
              </a>
              <a href={viewHash(nextSeason ?? CURRENT, 'league-moves')} className="hit flex items-center justify-between rounded-lg border border-line bg-panel px-3 py-3">
                <span>
                  <span className="block font-display text-xl font-extrabold uppercase">Transactions</span>
                  <span className="text-xs text-muted">Latest league moves</span>
                </span>
                <span aria-hidden="true">→</span>
              </a>
              <a href="#s4-league-trade" className="hit flex items-center justify-between rounded-lg border border-line bg-panel px-3 py-3">
                <span><span className="block font-display text-xl font-extrabold uppercase">Trade Machine</span><span className="text-xs text-muted">Swap players and compare budgets</span></span>
                <span aria-hidden="true">→</span>
              </a>
              <a href={viewHash('s3', 'league-offseason')} className="hit flex items-center justify-between rounded-lg border border-line bg-panel px-3 py-3">
                <span>
                  <span className="block font-display text-xl font-extrabold uppercase">Offseason board</span>
                  <span className="text-xs text-muted">Expiring deals and projected tokens</span>
                </span>
                <span aria-hidden="true">→</span>
              </a>
            </div>

          </section>
        </div>

        {books.book.length > 0 && (
          <section>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Contract budget</h2>
                <p className="text-sm text-muted">{books.label}. Caps and remaining tokens are listed separately.</p>
              </div>
              <a href={viewHash(books.season, 'league-contracts')} className="hit text-sm font-semibold text-accent">Open contract books →</a>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {books.book.map((c) => {
                const used = typeof c.used === 'number' ? c.used : null;
                const cap = typeof c.cap === 'number' ? c.cap : null;
                const left = used != null && cap != null ? cap - used : null;
                const pct = used != null && cap ? Math.max(0, Math.min(100, (used / cap) * 100)) : 0;
                return (
                  <article key={c.team} className="rounded-xl border border-line bg-panel p-3 shadow-card">
                    <div className="flex items-center gap-2">
                      <TeamMark team={c.team} className="h-8 w-8" />
                      <h3 className="font-display text-lg font-extrabold uppercase">{shortTeam(c.team)}</h3>
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted">Cap</dt>
                        <dd className="nums font-display text-2xl font-extrabold text-gold">{cap ?? '–'}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted">Used</dt>
                        <dd className="nums font-display text-2xl font-extrabold">{used ?? '–'}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted">Left</dt>
                        <dd className="nums font-display text-2xl font-extrabold text-accent">{left ?? '–'}</dd>
                      </div>
                    </dl>
                    <div className="token-bar mt-3" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <AwardRaceFrontrunners season={champSeason} />
        <PowerRankingsStrip season={champSeason} />

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-line bg-panel p-4 shadow-card">
            <LeagueStories stories={stories} href={viewHash(nextSeason ?? CURRENT, 'league-news')} />
          </section>
          <section className="rounded-xl border border-line bg-panel p-4 shadow-card">
            <div className="flex items-end justify-between gap-2">
              <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Transactions</h2>
              <a href={viewHash(nextSeason ?? CURRENT, 'league-moves')} className="hit text-sm font-semibold text-accent">All moves →</a>
            </div>
            <ol className="mt-3 divide-y divide-line">
              {moves.map((t, i) => (
                <li key={t.d + t.team + i} className="py-2.5">
                  <div className="flex items-center gap-2">
                    {t.team === 'League' ? <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-navy font-display text-[10px] font-extrabold text-gold">LG</span> : <TeamMark team={t.team} className="h-7 w-7" />}
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t.type} · {t.d}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold">{t.who.join(', ')}</div>
                  {t.note && <p className="mt-0.5 text-xs leading-relaxed text-muted">{t.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <SeasonBoard season={champSeason} showStories={false} showRaces={false} />
      </div>
    </div>
  );
}
