import { useMemo, useState } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { viewHash } from '../lib/hash';
import { tagGames } from '../lib/career';
import { computeElo, h2h, matchupMatrix, rateOf, seasonsThrough } from '../lib/analytics';
import { cx, shortTeam } from '../lib/format';
import { sortedStandings } from '../lib/standings';
import { CHAMPION } from '../lib/awards';
import { Card, Empty, GameLink, PageHead, PlayerLink, ShareButton, TeamLink, teamPillClass } from '../components/ui';
import { useThemeTeam } from '../data/TeamTheme';
import { CURRENT, SEASONS, prevSeason, type Game, type SeasonKey } from '../types';
import { GraphicDownload } from '../components/LeagueGraphic';
import { gameGraphic } from '../lib/graphics';

export function Games() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const userTeam = useThemeTeam();
  const data = seasons[season];
  const [team, setTeam] = useState('All');
  const teams = data.standings.map((s) => s.team);
  const list = data.games.filter((g) => !g.playoff && (team === 'All' || g.sides.some((s) => s.team === team))).slice().reverse();
  return (
    <div>
      <PageHead kicker="Games" title="Box scores" sub={`${list.length} regular-season game${list.length === 1 ? '' : 's'}${team === 'All' ? '' : ' involving ' + team}. Newest first.`} />
      <div className="mb-3 flex flex-wrap gap-2">
        {['All', ...teams].map((t) => (
          <button key={t} type="button" className={cx('hit rounded-full border px-3 py-1 text-xs font-semibold', teamPillClass(t, team === t, userTeam))} onClick={() => setTeam(t)}>
            {t === 'All' ? 'All' : shortTeam(t)}
          </button>
        ))}
      </div>
      <div className="grid gap-2">
        {list.map((g) => <GameRow key={g.key} g={g} />)}
        {!list.length && <Empty>No regular-season games{team === 'All' ? ' yet' : ' for that team'}.</Empty>}
      </div>
    </div>
  );
}

function GameRow({ g }: { g: Game }) {
  const [a, b] = g.sides;
  if (!a || !b) return null;
  const aw = a.pts > b.pts;
  return (
    <GameLink gameKey={g.key} className="block rounded-lg border border-line bg-panel px-3 py-3 hover:border-accent">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{g.label}{g.date ? ` · ${g.date}` : ''}</div>
      <div className="mt-1 grid grid-cols-[1fr_auto] items-baseline gap-x-4">
        <span className={cx('font-display text-xl font-bold uppercase', aw ? '' : 'text-muted')}>{shortTeam(a.team)}</span>
        <span className={cx('nums font-display text-2xl font-extrabold', aw ? '' : 'text-muted')}>{a.pts}</span>
        <span className={cx('font-display text-xl font-bold uppercase', !aw ? '' : 'text-muted')}>{shortTeam(b.team)}</span>
        <span className={cx('nums font-display text-2xl font-extrabold', !aw ? '' : 'text-muted')}>{b.pts}</span>
      </div>
      {g.recap && <p className="mt-2 text-sm text-muted">{g.recap}</p>}
    </GameLink>
  );
}

export function Playoffs() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const games = data.games;
  const byKey = Object.fromEntries(games.map((g) => [g.key, g]));
  const champ = CHAMPION[season];
  const prev = prevSeason(season);
  const prevChamp = prev ? CHAMPION[prev] : undefined;
  if (!data.series.length && !games.some((g) => g.playoff)) {
    return (
      <div>
        <PageHead kicker="Games" title="Playoffs" sub="Best of 3." />
        <Empty>
          The playoffs haven’t started.{season === CURRENT ? (prevChamp ? ' Defending champs: ' + prevChamp + '.' : '') : champ ? ` ${champ} won this season.` : ''}
        </Empty>
      </div>
    );
  }
  return (
    <div>
      <PageHead kicker="Games" title="Playoffs" sub={`Best of 3.${champ ? ` ${champ} won the title.` : ''}`}>
        <a className="hit text-sm font-semibold text-accent" href={viewHash(season, 'games-bracket')}>See the bracket →</a>
      </PageHead>
      <div className="grid gap-4">
        {data.series.map((s) => {
          const homeWon = s.wa > s.wb;
          const winner = homeWon ? s.a : s.b;
          const loser = homeWon ? s.b : s.a;
          const ww = homeWon ? s.wa : s.wb;
          const lw = homeWon ? s.wb : s.wa;
          return (
            <Card key={s.round + s.a}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{s.round}</div>
              <p className="mt-1 font-display text-2xl font-extrabold uppercase"><TeamLink team={winner} /> beat {shortTeam(loser)} <span className="nums">{ww}–{lw}</span></p>
              <div className="mt-3 grid gap-2">
                {s.keys.map((k) => byKey[k] && <GameRow key={k} g={byKey[k]} />)}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function Matchups() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const standings = sortedStandings(data, season);
  const loggedGames = useMemo(() => tagGames(seasons, season === 's1' ? ['s1'] : SEASONS), [seasons, season]);
  const elo = useMemo(() => computeElo(tagGames(seasons, seasonsThrough(season))), [seasons, season]);
  const teams = standings.map((s) => s.team).sort((a, b) => rateOf(elo, b) - rateOf(elo, a));
  const [a, setA] = useState(teams[0] || '');
  const [b, setB] = useState(teams[1] || teams[0] || '');
  const pa = a && teams.includes(a) ? a : teams[0];
  const pb = b && teams.includes(b) ? b : teams[1] || teams[0];
  const p = pa && pb ? 1 / (1 + 10 ** ((rateOf(elo, pb) - rateOf(elo, pa)) / 400)) : 0.5;
  const head = h2h(loggedGames, pa, pb);
  const { T, seen } = matchupMatrix(loggedGames);
  const order = [...new Set([...teams, ...seasons.s1.standings.map((s) => s.team)])].filter((t) => seen.has(t)).sort((x, y) => rateOf(elo, y) - rateOf(elo, x));

  return (
    <div>
      <PageHead kicker="Games" title="Matchups" sub={season === CURRENT ? 'Win chance is the two current Elo ratings and nothing else. The grid is every logged game, regular season and playoffs.' : 'Win chance uses the Elo at the end of this season. Later seasons are not in that number. The grid still counts every logged game between the teams.'} />
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <select className="hit rounded-md border border-line bg-elev px-2 py-1.5" aria-label="First team" value={pa} onChange={(e) => setA(e.target.value)}>
            {teams.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <span className="text-xs font-bold tracking-widest text-muted">VS</span>
          <select className="hit rounded-md border border-line bg-elev px-2 py-1.5" aria-label="Second team" value={pb} onChange={(e) => setB(e.target.value)}>
            {teams.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        {pa && pb && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <div className="nums font-display text-4xl font-extrabold text-accent">{Math.round(p * 100)}%</div>
                <div className="text-sm">{shortTeam(pa)} · {Math.round(rateOf(elo, pa))}</div>
              </div>
              <div className="text-right">
                <div className="nums font-display text-4xl font-extrabold">{Math.round((1 - p) * 100)}%</div>
                <div className="text-sm">{shortTeam(pb)} · {Math.round(rateOf(elo, pb))}</div>
              </div>
            </div>
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-line">
              <i className="bg-accent" style={{ width: `${p * 100}%` }} />
            </div>
            <p className="mt-3 text-sm text-muted">
              {pa === pb ? 'Pick two different teams.' : head.wa + head.wb ? `All-time: ${pa} ${head.wa}, ${pb} ${head.wb}.` : 'These two haven’t played each other yet.'}
            </p>
          </>
        )}
      </Card>
      <div className="scroll-table mt-4 rounded-lg border border-line bg-panel">
        <table>
          <thead>
            <tr>
              <th />
              {order.map((t) => <th key={t}>{shortTeam(t)}</th>)}
            </tr>
          </thead>
          <tbody>
            {order.map((r) => (
              <tr key={r}>
                <td><TeamLink team={r} /></td>
                {order.map((c) => {
                  if (r === c) return <td key={c} className="text-muted">·</td>;
                  const x = T[r]?.[c];
                  if (!x) return <td key={c}>–</td>;
                  const v = (x.w - x.l) / (x.w + x.l);
                  const s = Math.round(Math.abs(v) * 55);
                  return (
                    <td key={c} style={{ background: `color-mix(in oklab, var(${v >= 0 ? '--good' : '--bad'}) ${s}%, var(--panel))` }} title={`${r} vs ${c}: margin ${(x.m / (x.w + x.l)).toFixed(1)}`}>
                      {x.w}–{x.l}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function GamePage({ gameKey }: { gameKey: string }) {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const g = seasons[season].games.find((x) => x.key === gameKey);
  if (!g) return <Empty>No game {gameKey} in this season.</Empty>;
  const [a, b] = g.sides;
  return (
    <div>
      <a href={viewHash(season, 'games-scores')} className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-accent">Box scores</a>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="kicker">{g.playoff ? 'Playoffs' : 'Final'} · {g.label}{g.date ? ` · ${g.date}` : ''}</div>
        <div className="flex flex-wrap items-center gap-2">
          <GraphicDownload graphic={gameGraphic(season, g.key, `${g.label}: ${a?.team ?? ''} ${a?.pts ?? ''}–${b?.pts ?? ''} ${b?.team ?? ''}`.trim())} />
          {a && b && <ShareButton kind="game" season={season} id={g.key} />}
        </div>
      </div>
      <div className="mt-2 grid gap-4 sm:grid-cols-2">
        {g.sides.map((s) => {
          const win = s.pts > (s === a ? b?.pts ?? 0 : a?.pts ?? 0);
          return (
            <div key={s.team} className={cx('border-l-4 pl-3', win ? 'border-accent' : 'border-line')}>
              <div className="text-sm text-muted">{s.crew || s.name}</div>
              <div className="font-display text-3xl font-extrabold uppercase leading-none">{shortTeam(s.team)}</div>
              <div className="nums font-display text-5xl font-extrabold leading-none">{s.pts}</div>
            </div>
          );
        })}
      </div>
      {g.recap && <p className="mt-4 border-l-4 border-accent bg-panel px-4 py-3 text-sm leading-relaxed">{g.recap}</p>}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {g.sides.map((s) => <Box key={s.team} side={s} season={season} />)}
      </div>
    </div>
  );
}

function Box({ side, season }: { side: Game['sides'][number]; season: SeasonKey }) {
  const sum = side.players.reduce((a, p) => a + p.pts, 0);
  return (
    <div className="min-w-0">
      <h2 className="mb-2 font-display text-xl font-bold uppercase">{side.team}</h2>
      <div className="scroll-table box rounded-lg border border-line bg-panel">
        <table>
          <thead>
            <tr>
              {['Pos', 'Player', 'GRD', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO', 'FG', '3P', 'FT'].map((h) => <th key={h}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {side.players.map((p, i) => (
              <tr key={p.p + i} className={p.note === 'Graded out' ? 'text-muted' : ''}>
                <td className="!font-normal text-muted">{['PG', 'SG', 'SF', 'PF', 'C'][i] || ''}</td>
                <td>
                  <PlayerLink name={p.p} season={season} />
                  {p.note === 'Graded out' && <span className="ml-1 text-[10px] font-semibold uppercase tracking-wider text-bad">Out</span>}
                </td>
                <td>{p.g}</td>
                <td>{p.pts}</td><td>{p.reb}</td><td>{p.ast}</td><td>{p.stl}</td><td>{p.blk}</td><td>{p.to}</td>
                <td>{p.fg}</td><td>{p.tp}</td><td>{p.ft}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sum !== side.pts && <p className="mt-1 text-xs text-muted">Player points add up to {sum}. The team score stays {side.pts}, as logged.</p>}
    </div>
  );
}
