import { useMemo } from 'react';
import type { SeasonData } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { SEASON_NAME, SEASONS } from '../types';
import { fmt, ord, shortTeam, shot, signed } from '../lib/format';
import { gameHash, viewHash, teamHash } from '../lib/hash';
import { gbOf, isLive, lastN, schedLen, sortedStandings, streakOf, teamResults, unplayedBetween } from '../lib/standings';
import { Card, Empty, GameLink, PageHead, PlayerLink, ShareButton, StatCell, TeamLink } from '../components/ui';
import { GameLog } from '../components/GameLog';
import { SeasonRosterCard } from '../components/SeasonRosterCard';
import { TeamPowerLine } from './PowerRankings';
import { TeamFrontOfficeLine } from './FrontOffice';

function teamTotals(d: SeasonData) {
  const T: Record<string, { g: number; pf: number; pa: number; fm: number; fa: number; tm: number; ta: number; ofm: number; ofa: number; reb: number; ast: number; stl: number; blk: number; to: number }> = {};
  for (const g of d.games) {
    if (g.playoff || !g.full || g.sides.length < 2) continue;
    g.sides.forEach((s, si) => {
      const o = g.sides[1 - si];
      const t = (T[s.team] ||= { g: 0, pf: 0, pa: 0, fm: 0, fa: 0, tm: 0, ta: 0, ofm: 0, ofa: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0 });
      t.g++;
      t.pf += s.pts;
      t.pa += o.pts;
      for (const p of s.players) {
        const f = shot(p.fg);
        const th = shot(p.tp);
        if (f[1] != null) { t.fm += f[0]; t.fa += f[1]; }
        if (th[1] != null) { t.tm += th[0]; t.ta += th[1]; }
        t.reb += p.reb; t.ast += p.ast; t.stl += p.stl; t.blk += p.blk; t.to += p.to;
      }
      for (const p of o.players) {
        const f = shot(p.fg);
        if (f[1] != null) { t.ofm += f[0]; t.ofa += f[1]; }
      }
    });
  }
  return T;
}

const METRICS: [string, (t: ReturnType<typeof teamTotals>[string]) => number, number][] = [
  ['PPG', (t) => t.pf / t.g, 1],
  ['Opp PPG', (t) => t.pa / t.g, -1],
  ['FG%', (t) => (t.fa ? (100 * t.fm) / t.fa : 0), 1],
  ['Opp FG%', (t) => (t.ofa ? (100 * t.ofm) / t.ofa : 0), -1],
  ['3P%', (t) => (t.ta ? (100 * t.tm) / t.ta : 0), 1],
  ['REB', (t) => t.reb / t.g, 1],
  ['AST', (t) => t.ast / t.g, 1],
  ['STL', (t) => t.stl / t.g, 1],
  ['BLK', (t) => t.blk / t.g, 1],
  ['TO', (t) => t.to / t.g, -1],
];

export function TeamPage({ team }: { team: string }) {
  const { seasons, consts } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const st = sortedStandings(data, season);
  const s = st.find((x) => x.team === team);
  const totals = useMemo(() => teamTotals(data), [data]);
  const R = teamResults(data, team);
  const roster = useMemo(() => {
    const cnt: Record<string, number> = {};
    for (const x of R) {
      if (x.me.team !== team) continue;
      for (const p of x.me.players) if (p.note !== 'Graded out') cnt[p.p] = (cnt[p.p] || 0) + 1;
    }
    return Object.keys(cnt)
      .map((n) => ({ n, c: cnt[n], r: data.players.find((p) => p.player === n) }))
      .filter((x) => x.r)
      .sort((a, b) => (b.r!.gs || 0) - (a.r!.gs || 0));
  }, [R, data.players, team]);
  const lineups = useMemo(() => {
    const U: Record<string, { ps: string[]; g: number; w: number; m: number }> = {};
    for (const x of R) {
      if (!x.g.full || x.me.players.length !== 5) continue;
      const k = x.me.players.map((p) => p.p).join('|');
      const u = (U[k] ||= { ps: x.me.players.map((p) => p.p), g: 0, w: 0, m: 0 });
      u.g++;
      if (x.w) u.w++;
      u.m += x.me.pts - x.op.pts;
    }
    return Object.values(U).filter((u) => u.g >= 2).sort((a, b) => b.g - a.g || b.m / b.g - a.m / a.g).slice(0, 5);
  }, [R]);
  const sheet=season==='s4'?consts.CONTRACTS4.find(t=>t.team===team):undefined;
  if(sheet&&!s?.gp){
    const past=SEASONS.slice().reverse().filter(k=>k!=='s4'&&seasons[k].standings.some(t=>t.team===team&&t.gp>0));
    return <div className="grid gap-4">
      <PageHead kicker="Season 4" title={team} sub="No regular-season games recorded yet. Current roster and contract details are available."/>
      <SeasonRosterCard sheet={sheet} linkTeam={false}/>
      <TeamPowerLine team={team} season={season} />
      <TeamFrontOfficeLine team={team} season={season} />
      {past.length>0&&<Card><h2 className="font-display text-xl font-bold uppercase">Previous seasons</h2><div className="mt-3 flex flex-wrap gap-2">{past.map(k=><a key={k} className="hit rounded-lg border border-line px-3 py-2 text-sm font-semibold text-accent" href={teamHash(k,team)}>{SEASON_NAME[k]} team stats →</a>)}</div></Card>}
    </div>;
  }
  if (!s) return <Empty>No {team} in {SEASON_NAME[season]}.</Empty>;
  const live = isLive(season, data);
  const rank = st.indexOf(s) + 1;
  const diff = s.gp ? (s.pf - s.pa) / s.gp : 0;
  const sk = streakOf(R);
  const capt = season === 's3' ? consts.CAPT3[team] : '';
  const me = totals[team];
  const teams = Object.keys(totals).filter((k) => totals[k].g);
  const opps = st.filter((o) => o.team !== team).map((o) => {
    const vs = R.filter((x) => x.op.team === o.team);
    const w = vs.filter((x) => x.w).length;
    return { o, w, l: vs.length - w, left: Math.max(0, 2 - vs.length) };
  });
  const leftG = opps.reduce((a, x) => a + x.left, 0);

  const logRows = R.map((x) => ({
    id: x.g.key,
    win: x.w,
    label: x.g.label,
    values: { mg: x.me.pts - x.op.pts, pf: x.me.pts, pa: x.op.pts },
    detail: (
      <span>
        <b>{x.w ? 'W' : 'L'} {x.me.pts}–{x.op.pts}</b> vs {shortTeam(x.op.team)} · <GameLink gameKey={x.g.key}>{x.g.label}</GameLink>
        {x.g.recap && <span className="mt-1 block text-muted">{x.g.recap}</span>}
      </span>
    ),
  }));

  return (
    <div className="grid gap-4">
      <div>
        <a href={viewHash(season, 'home')} className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-accent">Standings</a>
        <PageHead kicker={s.crew || SEASON_NAME[season]} title={team} sub={[capt ? `Captain ${capt}` : '', SEASON_NAME[season]].filter(Boolean).join(' · ')}>
          <ShareButton kind="team" season={season} id={team} />
        </PageHead>
      </div>
      <TeamPowerLine team={team} season={season} />
      <TeamFrontOfficeLine team={team} season={season} />
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="nums font-display text-6xl font-extrabold leading-none">{s.w}–{s.l}</div>
            <div className="mt-1 text-sm text-muted">
              {data.final && data.seeds?.includes(team)
                ? `${data.seeds.indexOf(team) + 1} seed · final regular season`
                : `${ord(rank)} of ${st.length}${rank > 1 ? ` · ${gbOf(st, s)} GB` : ' · first place'}`}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCell label="Streak" value={sk} tone={sk.startsWith('W') ? 'good' : sk.startsWith('L') ? 'bad' : undefined} />
            <StatCell label="Last 5" value={lastN(R)} />
            <StatCell label="Diff" value={signed(diff)} tone={diff > 0.05 ? 'good' : diff < -0.05 ? 'bad' : undefined} />
            {live && <StatCell label="Left" value={String(Math.max(0, schedLen(data) - s.gp))} sub={`of ${schedLen(data)}`} />}
          </div>
        </div>
      </Card>

      {logRows.length >= 2 && (
        <Card>
          <GameLog title="Game by game" rows={logRows} metrics={[{ id: 'mg', label: 'Margin' }, { id: 'pf', label: 'PTS' }, { id: 'pa', label: 'OPP' }]} />
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-display text-xl font-bold uppercase">Season series</h2>
        {live && leftG > 0 && <p className="mb-2 text-sm text-muted">{leftG} game{leftG === 1 ? '' : 's'} left. Every opponent is played twice.</p>}
        <div className="scroll-table">
          <table>
            <thead><tr><th>Opponent</th><th>Their record</th><th>Series</th>{live && <th>Left</th>}</tr></thead>
            <tbody>
              {opps.map((x) => (
                <tr key={x.o.team}>
                  <td><TeamLink team={x.o.team} /></td>
                  <td>{x.o.w}–{x.o.l}</td>
                  <td className={x.w > x.l ? 'text-good' : x.l > x.w ? 'text-bad' : ''}>
                    {x.w + x.l === 0 && unplayedBetween(data, team, x.o.team) ? <span className="text-muted">Not played</span> : `${x.w}–${x.l}`}
                  </td>
                  {live && <td>{x.left || '–'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {me && (
        <Card>
          <h2 className="mb-2 font-display text-xl font-bold uppercase">Team stats</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {METRICS.map(([label, f, dir]) => {
              const v = f(me);
              const place = 1 + teams.filter((k) => dir * f(totals[k]) > dir * v + 1e-9).length;
              return <StatCell key={label} label={label} value={fmt(v)} sub={placeLabelSafe(place)} tone={place <= 2 ? 'good' : place >= teams.length - 1 ? 'bad' : undefined} />;
            })}
          </div>
        </Card>
      )}

      {sheet&&<SeasonRosterCard sheet={sheet} linkTeam={false}/>}
      {roster.length > 0 && (
        <Card>
          <h2 className="mb-2 font-display text-xl font-bold uppercase">Players who appeared</h2>
          <div className="scroll-table">
            <table>
              <thead><tr><th>Player</th><th>GP</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>GmSc</th></tr></thead>
              <tbody>
                {roster.map((x) => (
                  <tr key={x.n}>
                    <td><PlayerLink name={x.n} /></td>
                    <td>{x.c}</td>
                    <td>{fmt(x.r!.pts)}</td>
                    <td>{fmt(x.r!.reb)}</td>
                    <td>{fmt(x.r!.ast)}</td>
                    <td>{fmt(x.r!.stl)}</td>
                    <td>{fmt(x.r!.blk)}</td>
                    <td className="font-semibold">{fmt(x.r!.gs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">GP is games for {shortTeam(team)}. Averages cover the player’s whole season.</p>
        </Card>
      )}

      {lineups.length > 0 && (
        <Card>
          <h2 className="mb-2 font-display text-xl font-bold uppercase">Lineups</h2>
          <p className="mb-2 text-xs text-muted">Played together for 2+ games. Order is PG, SG, SF, PF, C.</p>
          <ul className="space-y-2">
            {lineups.map((u) => {
              const m = u.m / u.g;
              return (
                <li key={u.ps.join()} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-bg px-3 py-2">
                  <span className="flex flex-wrap gap-3 text-sm">
                    {u.ps.map((n, i) => (
                      <span key={n}><span className="block text-[10px] uppercase tracking-wider text-muted">{['PG', 'SG', 'SF', 'PF', 'C'][i]}</span>{n}</span>
                    ))}
                  </span>
                  <span className="nums text-right"><b>{u.w}–{u.g - u.w}</b><span className={m > 0 ? ' ml-2 text-good' : ' ml-2 text-bad'}>{signed(m)}</span></span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-display text-xl font-bold uppercase">Results</h2>
        <ul className="divide-y divide-line">
          {R.slice().reverse().map((x) => (
            <li key={x.g.key} className="flex gap-3 py-2 text-sm">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded text-xs font-bold ${x.w ? 'bg-accent text-ink' : 'bg-bg text-muted'}`}>{x.w ? 'W' : 'L'}</span>
              <span>
                <span className="nums font-semibold">{x.me.pts}–{x.op.pts}</span> vs <TeamLink team={x.op.team} /> · <a className="hover:text-accent" href={gameHash(season, x.g.key)}>{x.g.label}</a>
                {x.g.date ? ` · ${x.g.date}` : ''}
                {x.g.recap && <span className="mt-0.5 block text-xs text-muted">{x.g.recap}</span>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function placeLabelSafe(place: number) {
  return place === 1 ? <b className="text-accent">1st</b> : `${ord(place)}`;
}
