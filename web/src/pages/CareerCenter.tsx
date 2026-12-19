import { useMemo } from 'react';
import { SEASON_NAME, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { fmt, shortTeam, signed } from '../lib/format';
import { gameHash, playerHash, teamHash, trophyHash } from '../lib/hash';
import { perGame, playerCareer } from '../lib/career';
import { Card, Empty, TeamLink } from '../components/ui';

export function CareerCenter({ name, season }: { name: string; season: SeasonKey }) {
  const { seasons, consts } = useLeague();
  const card = useMemo(() => playerCareer(name, seasons, consts), [name, seasons, consts]);
  if (!card.teams.length) {
    return (
      <Card>
        <h2 className="font-display text-xl font-bold uppercase">Career</h2>
        <p className="mt-2 text-sm text-muted">No verified box scores yet. Career timeline, highs, and team history fill in from logged games.</p>
      </Card>
    );
  }
  const reg = perGame(card.split.regular);
  const po = perGame(card.split.playoffs);
  return (
    <div className="grid gap-4">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="kicker">Career Center</div>
            <h2 className="mt-1 font-display text-xl font-bold uppercase">Timeline</h2>
          </div>
          <a className="hit text-sm font-semibold text-accent" href={trophyHash(season, name)}>Trophy case →</a>
        </div>
        <ol className="mt-3 border-l border-line pl-4">
          {card.timeline.map((event, i) => (
            <li key={event.season + event.kind + event.title + i} className="relative mb-3 last:mb-0">
              <span className="absolute -left-[1.15rem] top-1.5 h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              <p className="text-sm font-semibold">{event.title}</p>
              <p className="text-xs text-muted">{event.detail}</p>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="mb-2 font-display text-xl font-bold uppercase">Verified team history</h2>
        <p className="mb-3 text-xs text-muted">Teams taken from complete box scores. Contract sheets and captain lists are not used here.</p>
        <ul className="grid gap-2">
          {card.teams.map((stint) => (
            <li key={stint.season + stint.team} className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-2 text-sm">
              <span>
                <TeamLink team={stint.team} season={stint.season} className="font-semibold" />
                <span className="text-muted"> · {SEASON_NAME[stint.season]}</span>
              </span>
              <span className="nums text-muted">{stint.gp} GP</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="mb-2 font-display text-xl font-bold uppercase">Season by season</h2>
        {card.progression.length ? (
          <div className="scroll-table">
            <table>
              <thead><tr><th>Season</th><th>Team</th><th>GP</th><th>PTS</th><th>REB</th><th>AST</th><th>GmSc</th><th>Δ</th></tr></thead>
              <tbody>
                {card.progression.map((row) => (
                  <tr key={row.season}>
                    <td><a className="font-semibold hover:text-accent" href={playerHash(row.season, name)}>{SEASON_NAME[row.season]}</a></td>
                    <td><a className="hover:text-accent" href={teamHash(row.season, row.team)}>{shortTeam(row.team)}</a></td>
                    <td>{row.gp}</td>
                    <td>{fmt(row.pts)}</td>
                    <td>{fmt(row.reb)}</td>
                    <td>{fmt(row.ast)}</td>
                    <td>{fmt(row.gs)}</td>
                    <td className={row.gsDelta == null ? 'text-muted' : row.gsDelta > 0 ? 'text-good' : row.gsDelta < 0 ? 'text-bad' : ''}>{row.gsDelta == null ? '–' : signed(row.gsDelta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>Regular-season progression starts after the first complete regular-season game.</Empty>}
        <p className="mt-2 text-xs text-muted">Complete regular-season box scores only. Playoff games are in the comparison below.</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-display text-xl font-bold uppercase">Career highs</h2>
          {card.highs.length ? (
            <ul className="grid gap-2">
              {card.highs.map((high) => (
                <li key={high.stat} className="flex items-baseline justify-between gap-3 border-t border-line pt-2 text-sm">
                  <span>
                    <span className="font-semibold">{high.label}</span>
                    <span className="mt-0.5 block text-xs text-muted">{high.playoff ? 'Playoffs' : 'Regular season'} · {SEASON_NAME[high.season]}</span>
                  </span>
                  <a className="nums font-semibold text-accent" href={gameHash(high.season, high.gameKey)}>{high.stat === 'gs' ? fmt(high.value) : high.value} →</a>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">Highs appear after a complete box score.</p>}
        </Card>
        <Card>
          <h2 className="mb-3 font-display text-xl font-bold uppercase">Standout games</h2>
          {card.standouts.length ? (
            <ul className="grid gap-2">
              {card.standouts.map((g) => (
                <li key={g.season + g.gameKey}>
                  <a className="hit flex items-baseline justify-between gap-3 border-t border-line pt-2 text-sm" href={gameHash(g.season, g.gameKey)}>
                    <span>
                      <span className="font-semibold">{g.win ? 'W' : 'L'} vs {shortTeam(g.opponent)}</span>
                      <span className="mt-0.5 block text-xs text-muted">{g.gameLabel}{g.playoff ? ' · playoffs' : ''} · {SEASON_NAME[g.season]}</span>
                    </span>
                    <span className="nums text-right text-xs text-muted">{g.pts}/{g.reb}/{g.ast}<span className="mt-0.5 block font-semibold text-fg">GmSc {fmt(g.gs)}</span></span>
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">Standout games use complete appearances only.</p>}
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 font-display text-xl font-bold uppercase">Regular season vs playoffs</h2>
        {reg || po ? (
          <div className="scroll-table">
            <table>
              <thead><tr><th>Split</th><th>GP</th><th>W–L</th><th>PTS</th><th>REB</th><th>AST</th><th>GmSc</th></tr></thead>
              <tbody>
                {([['Regular season', reg, card.split.regular], ['Playoffs', po, card.split.playoffs]] as const).map(([label, avg, raw]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    {avg && raw ? (
                      <>
                        <td>{avg.gp}</td>
                        <td>{raw.w}–{raw.gp - raw.w}</td>
                        <td>{fmt(avg.pts)}</td>
                        <td>{fmt(avg.reb)}</td>
                        <td>{fmt(avg.ast)}</td>
                        <td>{fmt(avg.gs)}</td>
                      </>
                    ) : <td colSpan={6} className="!text-left text-muted">No {label.toLowerCase()} games yet.</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No career split until the first logged game.</Empty>}
        <p className="mt-2 text-xs text-muted">Per-game averages from complete box scores. Graded-out lines count as recorded.</p>
      </Card>
    </div>
  );
}

