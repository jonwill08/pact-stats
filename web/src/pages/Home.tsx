import { useMemo } from 'react';
import { SEASON_NAME } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { computeElo, gameLines, rateOf, seasonsThrough, type EloResult } from '../lib/analytics';
import { tagGames } from '../lib/career';
import { cx, fmt, shortTeam, signed } from '../lib/format';
import { gbOf, isLive, lastN, schedLen, sortedStandings, streakOf, teamResults, unplayedText } from '../lib/standings';
import { CHAMPION } from '../lib/awards';
import { hall } from '../lib/records';
import { Card, GameLink, PlayerLink, TeamLink } from '../components/ui';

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

export function Home() {
  const { seasons } = useLeague();
  const { season } = useRoute();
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
        <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none tracking-wide">{SEASON_NAME[season]}</h1>
        <p className="mt-2 text-sm text-muted">
          {games.length} games logged{live ? ' · regular season still going' : champ ? ` · champions: ${champ}` : ''}. Ratings, standings and the latest slate.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {pulse.hot && (
            <Card className="lift bg-head text-white">
              <div className="kicker">Hottest team</div>
              <div className="mt-1 font-display text-3xl font-extrabold uppercase leading-none">{shortTeam(pulse.hot.team)}</div>
              <div className="nums mt-2 text-sm text-white/70">+{Math.round(pulse.hot.d)} rating · {pulse.hot.rec}</div>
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
                      <span className="nums mr-2 text-xs font-medium text-muted">{i + 1}</span>
                      <TeamLink team={s.team} className="font-semibold" />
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
              <li key={t} className="grid grid-cols-[1.5rem_1fr_auto_auto] items-center gap-3 px-3 py-2.5">
                <span className="nums text-sm text-muted">{i + 1}</span>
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
