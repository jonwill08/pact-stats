import { useMemo } from 'react';
import { CURRENT, SEASON_NAME, SEASONS, seasonNum, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { computeElo, gameLines, rateOf, seasonsThrough, type EloResult } from '../lib/analytics';
import { tagGames } from '../lib/career';
import { cx, fmt, shortTeam, signed } from '../lib/format';
import { gbOf, isLive, lastN, schedLen, sortedStandings, streakOf, teamResults, unplayedText } from '../lib/standings';
import { CHAMPION } from '../lib/awards';
import { offseasonHome } from '../lib/homeSeason';
import { Card, GameLink, PlayerLink, TeamLink, SectionHead, TeamMark } from '../components/ui';
import { buildBracket } from '../lib/bracket';
import { gameHash, viewHash } from '../lib/hash';
import { recentMoves } from '../lib/recentMoves';
import { sheetWarnings } from '../lib/sheetWarnings';
import { liveTradeBook, tradeBook } from '../lib/trades';
import { teamBook } from '../lib/contractBook';
import { buildNewsroom, mergeEditorial, newsroomMoves } from '../lib/newsroom';
import { editorialToStory } from '../lib/editorial';
import { usePublishedEditorial } from '../data/editorialFeed';
import { LeagueStories } from './Newsroom';
import { AwardRaceFrontrunners } from './AwardRaces';

function finalsMvp(season: SeasonKey, awards: { name: string; w?: string[]; pending?: boolean; players?: [string, string][] }[]) {
  if (season === 's1') {
    const row = awards.find((a) => a.name === 'Finals MVP');
    return row?.players?.[0]?.[0] ?? null;
  }
  const row = awards.find((a) => a.name === 'Finals MVP' && !a.pending);
  return row?.w?.[0] ?? null;
}

/** Signings are left out, because Latest moves and the Moves page already list them. */
function HomeStories({ season }: { season: SeasonKey }) {
  const { seasons, consts, live } = useLeague();
  const editorial = usePublishedEditorial();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const stories = useMemo(
    () => mergeEditorial(buildNewsroom(season, seasons, newsroomMoves(consts.TX, live), consts), extra).stories.filter((s) => s.category !== 'transaction' || s.kind === 'editorial').slice(0, 3),
    [season, seasons, consts, live, extra],
  );
  return <LeagueStories stories={stories} href={viewHash(season, 'league-news')} />;
}

function Standings({ season }: { season: SeasonKey }) {
  const { seasons } = useLeague();
  const data = seasons[season];
  const live = isLive(season, data);
  const seeded = !!(data.final && data.seeds?.length);
  const standings = sortedStandings(data, season);
  const leftN = schedLen(data);
  const champ = CHAMPION[season];
  const unplayed = seeded ? unplayedText(data) : '';
  // Phones get the four columns that fit. Wider screens get the rest.
  const wide = 'hidden sm:table-cell';
  return (
    <section>
      <SectionHead title="Standings" href={viewHash(season, 'teams-stats')} link="Team stats" />
      <p className="mb-3 mt-1 text-sm text-muted">
        {live ? 'By win percentage.' : seeded ? 'Regular season, in playoff seed order.' : 'Final order, by wins.'}
        {unplayed ? ` Never played: ${unplayed}.` : ''}
      </p>
      <div className="scroll-table rounded-lg border border-line bg-panel">
        <table>
          <thead>
            <tr>
              <th>Team</th>
              <th>W–L</th>
              {!seeded && <th className={wide}>GB</th>}
              <th>Strk</th>
              <th className={wide}>L5</th>
              <th>Diff</th>
              <th className={wide}>PPG</th>
              <th className={wide}>Opp</th>
              {live && <th className={wide}>Left</th>}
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
                    {s.team === champ && <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-gold">Champs</span>}
                  </td>
                  <td className="font-semibold">{s.gp ? `${s.w}–${s.l}` : '0–0'}</td>
                  {!seeded && <td className={wide}>{i && s.gp ? gbOf(standings, s) : '–'}</td>}
                  <td className={sk.startsWith('W') ? 'text-good' : sk.startsWith('L') ? 'text-bad' : ''}>{s.gp ? sk : '–'}</td>
                  <td className={wide}>{s.gp ? lastN(R) : '–'}</td>
                  <td className={d > 0.05 ? 'text-good' : d < -0.05 ? 'text-bad' : ''}>{s.gp ? signed(d) : '–'}</td>
                  <td className={wide}>{s.gp ? fmt(s.pf / s.gp) : '–'}</td>
                  <td className={wide}>{s.gp ? fmt(s.pa / s.gp) : '–'}</td>
                  {live && <td className={wide}>{Math.max(0, leftN - s.gp)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LatestResults({ season }: { season: SeasonKey }) {
  const { seasons } = useLeague();
  const recent = seasons[season].games.slice(-3).reverse();
  return (
    <Card>
      <SectionHead title="Latest results" href={viewHash(season, 'games-scores')} link="All games" />
      <ol className="mt-2 divide-y divide-line">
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
                {g.recap && <p className="mt-1 text-xs leading-relaxed text-muted">{g.recap}</p>}
              </GameLink>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/** Three lines that no other page shows: the hottest team, the biggest upset and the best single game. */
function Highlights({ season }: { season: SeasonKey }) {
  const { seasons } = useLeague();
  const data = seasons[season];
  const elo: EloResult = useMemo(() => computeElo(tagGames(seasons, seasonsThrough(season))), [seasons, season]);
  const rows = useMemo(() => {
    const hot = data.standings
      .filter((t) => t.gp > 0 && elo.R[t.team] !== undefined)
      .map((t) => ({ team: t.team, d: rateOf(elo, t.team) - (elo.start[t.team] ?? 1500), rec: `${t.w}–${t.l}` }))
      .sort((a, b) => b.d - a.d)[0];
    const upset = elo.log.filter((x) => x.season === season && x.pw < 0.5).sort((a, b) => a.pw - b.pw)[0];
    const best = gameLines(data.games.map((g) => ({ ...g, season })), false).sort((a, b) => b.gs - a.gs)[0];
    return { hot, upset, best };
  }, [data, elo, season]);
  const { hot, upset, best } = rows;
  return (
    <Card>
      <SectionHead title="Highlights" />
      <dl className="mt-2 divide-y divide-line">
        {hot && (
          <div className="py-2.5">
            <dt className="kicker">Hottest team</dt>
            <dd className="mt-0.5 text-sm"><TeamLink team={hot.team} season={season} className="font-semibold" /> · {hot.rec}, rating up {Math.round(hot.d)}</dd>
          </div>
        )}
        {upset && (
          <div className="py-2.5">
            <dt className="kicker">Biggest upset</dt>
            <dd className="mt-0.5 text-sm">
              <GameLink gameKey={upset.g.key} season={season} className="font-semibold">{shortTeam(upset.w)} over {shortTeam(upset.l)}, {upset.score}</GameLink> · {Math.round(upset.pw * 100)}% chance going in
            </dd>
          </div>
        )}
        {best && (
          <div className="py-2.5">
            <dt className="kicker">Best game</dt>
            <dd className="mt-0.5 text-sm"><PlayerLink name={best.n} season={season} /> · {best.pts} pts, {best.reb} reb, {best.ast} ast vs {shortTeam(best.opp)}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

/** Home for a season with games, or a past season picked in the header. */
function SeasonHome({ season }: { season: SeasonKey }) {
  const { seasons } = useLeague();
  const data = seasons[season];
  const n = data.games.length;
  const champ = CHAMPION[season];
  // A finished season's stories only repeat its results and awards, so they stay in the Newsroom.
  const live = isLive(season, data);
  return (
    <div className="grid gap-6">
      <header>
        <div className="kicker">{live ? 'In season' : 'Season recap'}</div>
        <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none tracking-wide">{SEASON_NAME[season]}</h1>
        <p className="mt-2 text-sm text-muted">{n} {n === 1 ? 'game' : 'games'} played{champ ? `. ${champ} won the title.` : '.'}</p>
      </header>
      {n > 0 && <Standings season={season} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {n > 0 && <LatestResults season={season} />}
        {live && <Card><HomeStories season={season} /></Card>}
        <AwardRaceFrontrunners season={season} />
        {n > 0 && <Highlights season={season} />}
      </div>
    </div>
  );
}

function TokensLeft({ season }: { season: SeasonKey }) {
  const { consts, live } = useLeague();
  const teams = useMemo(() => {
    const sheets = live ? liveTradeBook(live) : tradeBook(consts.CONTRACTS4, consts.CAPT3);
    const warnings = Object.fromEntries(sheets.map((t) => [t.team, sheetWarnings(t, consts)]));
    return consts.CONTRACTS4.map((sheet) => ({ ...teamBook(sheet, consts.CAPT3, live), warnings: warnings[sheet.team] ?? [] }));
  }, [consts, live]);
  if (!teams.length) return null;
  const href = viewHash(season, 'league-contracts');
  return (
    <Card className="bg-panel lg:col-span-2">
      <SectionHead title="Tokens left" href={href} link="Contracts" />
      <ul className="mt-2 grid grid-cols-2 gap-x-6 lg:grid-cols-4">
        {teams.map((t) => (
          <li key={t.team} className="border-t border-line">
            <a href={href} className="hit flex h-full items-center gap-2 py-2.5">
              <TeamMark team={t.team} className="h-8 w-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-lg font-bold uppercase leading-tight">{shortTeam(t.team)}</span>
                {t.warnings.map((w) => <span key={w} className="block text-[11px] font-semibold leading-tight text-bad">⚠ {w}</span>)}
              </span>
              <span className={cx('nums font-display text-2xl font-extrabold leading-none', t.left != null && t.left < 0 ? 'text-bad' : t.left === 0 ? 'text-muted' : 'text-accent')}>{t.left ?? '–'}</span>
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LatestMoves({ season }: { season: SeasonKey }) {
  const { consts } = useLeague();
  const moves = useMemo(() => recentMoves(consts.TX).slice(0, 3), [consts.TX]);
  const free = consts.FREE_AGENTS.length;
  return (
    <Card>
      <SectionHead title="Latest moves" href={viewHash(season, 'league-moves')} link="All moves" />
      <ol className="mt-2 divide-y divide-line">
        {moves.map((t, i) => (
          <li key={t.d + t.team + i} className="flex items-center gap-3 py-2.5">
            {t.team === 'League' ? <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-navy font-display text-[10px] font-extrabold text-gold">LG</span> : <TeamMark team={t.team} className="h-8 w-8" />}
            <span className="min-w-0">
              <span className="block break-words text-sm font-semibold">{t.who.join(', ')}</span>
              <span className="block text-xs text-muted">{t.type} · {shortTeam(t.team)} · {t.d}</span>
            </span>
          </li>
        ))}
      </ol>
      {free > 0 && (
        <a href={viewHash(season, 'league-moves/free-agents')} className="hit flex items-center justify-between border-t border-line pt-3 text-sm font-semibold text-accent">
          <span>{free} free {free === 1 ? 'agent' : 'agents'} available →</span>
        </a>
      )}
    </Card>
  );
}

/** Home between seasons: the champion, then what is happening now. Last season's numbers live on its own page. */
function OffseasonHome({ last, next, champ }: { last: SeasonKey; next: SeasonKey; champ: string }) {
  const { seasons, consts } = useLeague();
  const awards = last === 's1' ? consts.AW : last === 's2' ? consts.AW2O : consts.AW3O;
  const mvp = finalsMvp(last, awards as { name: string; w?: string[]; pending?: boolean; players?: [string, string][] }[]);
  const finalsGame = [...seasons[last].games].reverse().find((g) => g.playoff && /\bfinals?\b/i.test(g.label));
  return (
    <div>
      <section className="hero-arena">
        {last === 's3' && shortTeam(champ) === 'Algorithm' && (
          <img className="hero-photo" alt="" src="./images/algorithm-s3.webp" onError={(event) => { event.currentTarget.hidden = true; }} />
        )}
        <div className="hero-content relative mx-auto flex max-w-site items-center px-4">
          <div>
            <div className="inline-flex rounded-full bg-baby px-3 py-1 font-display text-sm font-bold uppercase tracking-wide text-navy">
              {SEASON_NAME[last]} champions
            </div>
            <h1 className="mt-4 font-display text-5xl font-extrabold uppercase italic leading-[0.9] tracking-wide sm:text-7xl">
              {shortTeam(champ)}
              <span className="mt-1 block hero-gold">Takes the crown</span>
            </h1>
            {mvp && (
              <p className="mt-4 text-sm text-white/80 sm:text-base">
                Finals MVP · <PlayerLink name={mvp} season={last} className="text-white hover:text-baby" />
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={`#${last}-home`} className="hit inline-flex items-center rounded-md bg-baby px-4 py-2 text-sm font-bold uppercase tracking-wide text-navy">
                {SEASON_NAME[last]} recap
              </a>
              {finalsGame && (
                <a href={gameHash(last, finalsGame.key)} className="hit inline-flex items-center rounded-md border border-white/30 px-4 py-2 text-sm font-bold uppercase tracking-wide text-white">
                  View Finals
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
      <div className="mx-auto grid max-w-site gap-4 px-4 py-6 lg:grid-cols-2">
        <Card><HomeStories season={next} /></Card>
        <LatestMoves season={next} />
        <TokensLeft season={next} />
      </div>
    </div>
  );
}

export function Home() {
  const { seasons } = useLeague();
  const route = useRoute();
  const between = route.kind === 'view' && route.view === 'home' && offseasonHome(route.raw, seasons.s4.games.length);
  const next = SEASONS.find((k) => seasonNum(k) > seasonNum(CURRENT) && !seasons[k].games.length);
  const champ = buildBracket(seasons[CURRENT])?.champion || CHAMPION[CURRENT];
  if (between && next && champ) return <OffseasonHome last={CURRENT} next={next} champ={champ} />;
  return <SeasonHome season={route.season} />;
}
