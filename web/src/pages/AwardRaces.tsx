import { useMemo, useState } from 'react';
import { SEASON_NAME, type SeasonKey } from '../types';
import { CHAMPION } from '../lib/awards';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { awardsHash, newsHash } from '../lib/hash';
import {
  buildSeasonRaces,
  FRONTRUNNER_MIN_GP,
  headlineWinners,
  officialAwardsOf,
  playerRaceLines,
  raceFrontrunners,
  RACE_DISCLAIMER,
  type LadderRow,
  type RaceBoard,
  type SeasonRaces,
} from '../lib/awardRaces';
import type { RankMove } from '../lib/rankMove';
import { Card, Empty, PageHead, PlayerLink, TeamMark } from '../components/ui';
import { cx, fmt } from '../lib/format';
import { GraphicDownload } from '../components/LeagueGraphic';
import { mediaGraphic } from '../lib/graphics';

export function MoveMark({ move }: { move: RankMove }) {
  if (move.kind === 'new') {
    return <span className="shrink-0 rounded bg-accent px-1.5 py-px text-[10px] font-bold tracking-wider text-ink">NEW</span>;
  }
  if (move.kind === 'up') {
    return <span className="nums shrink-0 font-semibold text-good" aria-label={`Up ${move.spots}`}>▲{move.spots}</span>;
  }
  if (move.kind === 'down') {
    return <span className="nums shrink-0 font-semibold text-bad" aria-label={`Down ${move.spots}`}>▼{move.spots}</span>;
  }
  return <span className="shrink-0 text-muted" aria-label="No change">–</span>;
}

export function RankSpark({ history, invert = true }: { history: Array<number | null>; invert?: boolean }) {
  const vals = history.filter((n): n is number => n != null);
  if (vals.length < 2) return <span className="text-[10px] text-muted">Not enough logged games for a chart</span>;
  const W = 88;
  const H = 28;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const x = (j: number) => 2 + ((W - 4) * j) / Math.max(1, history.length - 1);
  const y = (v: number) => {
    const t = (v - lo) / (hi - lo || 1);
    return invert ? 2 + (H - 4) * t : 2 + (H - 4) * (1 - t);
  };
  const pts = history
    .map((v, j) => (v == null ? null : `${x(j).toFixed(1)},${y(v).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-7 w-[5.5rem]" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function useSeasonRaces(season: SeasonKey): SeasonRaces {
  const { seasons, consts } = useLeague();
  return useMemo(
    () => buildSeasonRaces(season, seasons, officialAwardsOf(season, consts)),
    [season, seasons, consts],
  );
}

function LadderList({ rows, empty, season }: { rows: LadderRow[]; empty: string; season: SeasonKey }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ol className="space-y-2">
      {rows.map((r) => (
        <li key={r.name + r.rank} className="flex min-w-0 items-center justify-between gap-2 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <span className="nums w-5 shrink-0 text-xs text-muted">{r.rank}</span>{r.team&&<TeamMark team={r.team} className="h-7 w-7"/>}
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-1.5">
                <PlayerLink name={r.name} season={season} className="min-w-0 truncate" />
                <MoveMark move={r.move} />
              </span>
              <span className="block truncate text-xs text-muted">{r.supporting}</span>
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end">
            <span className="nums font-mono font-semibold">{r.value}</span>
            {r.previousRank != null && <span className="text-[10px] text-muted">was #{r.previousRank}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function BoardCard({ board, season }: { board: RaceBoard; season: SeasonKey }) {
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 font-display text-lg font-bold uppercase">{board.title}</h2>
        <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">Unofficial</span>
      </div>
      <p className="mt-1 text-xs text-muted">{board.how}</p>
      {board.rows[0] && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-md bg-soft px-3 py-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Current</div>
            <span className="flex items-center gap-2">{board.rows[0].team&&<TeamMark team={board.rows[0].team} className="h-9 w-9"/>}<PlayerLink name={board.rows[0].name} season={season} /></span>
          </div>
          <RankSpark history={board.rows[0].history} />
        </div>
      )}
      <div className="mt-3">
        <LadderList season={season} rows={board.rows} empty="Nobody qualifies yet." />
      </div>
      {board.honorable.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-muted">Honorable mentions</h3>
          <div className="mt-2">
            <LadderList season={season} rows={board.honorable} empty="" />
          </div>
        </div>
      )}
      {board.emerging.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-muted">Emerging</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {board.emerging.map((e) => (
              <li key={e.name}>
                <span className="flex items-center gap-2">{e.team&&<TeamMark team={e.team} className="h-6 w-6"/>}<PlayerLink name={e.name} season={season} /></span>
                <span className="block text-xs text-muted">{e.note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-semibold">{board.analysis.author}</span>
          <span className="text-xs text-muted">{board.analysis.column} · automatic, not an editorial</span>
        </div>
        {board.analysis.paragraphs.map((p) => (
          <p key={p} className="mt-2 text-sm leading-relaxed text-muted">{p}</p>
        ))}
      </div>
      {board.officialWinners.length > 0 && (
        <p className="mt-3 text-xs text-muted">
          Official {board.title}: {board.officialWinners.join(', ')}. Recorded on{' '}
          <a className="text-accent" href={awardsHash(season, 'official')}>League → Awards</a>.
        </p>
      )}
    </Card>
  );
}

export function AwardRaceFrontrunners({ season, compact = false }: { season: SeasonKey; compact?: boolean }) {
  const { seasons, consts } = useLeague();
  const races = useSeasonRaces(season);
  const href = awardsHash(season, 'races');
  const winners = headlineWinners(officialAwardsOf(season, consts));
  if (winners.length) {
    const teamOf = (name: string) => seasons[season].players.find((p) => p.player === name)?.team;
    return (
      <section className={compact ? '' : 'rounded-lg border border-line bg-panel p-4 shadow-card'}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="kicker">Official results</div>
            <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">{SEASON_NAME[season]} award winners</h2>
          </div>
          <a href={awardsHash(season, 'official')} className="hit text-sm font-semibold text-accent">All awards →</a>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {winners.map((award) => (
            <li key={award.name} className="rounded-md border border-line bg-soft px-3 py-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-gold">{award.name}</div>
              {award.winners.map((name) => {
                const team = teamOf(name);
                return <span key={name} className="mt-1 flex items-center gap-2">{team && <TeamMark team={team} className="h-8 w-8" />}<PlayerLink name={name} season={season} /></span>;
              })}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  if (!races.started) {
    return (
      <Card>
        <div className="kicker">Pact Network</div>
        <h2 className="mt-1 font-display text-2xl font-extrabold uppercase italic">Award Races</h2>
        <p className="mt-2 text-sm text-muted">{SEASON_NAME[season]} races have not started. No regular-season games are logged.</p>
        <a href={href} className="hit mt-3 inline-flex text-sm font-semibold text-accent">Open Award Races →</a>
      </Card>
    );
  }
  const leads = raceFrontrunners(races).filter((row) => row.gp >= FRONTRUNNER_MIN_GP);
  return (
    <section className={compact ? '' : 'rounded-lg border border-line bg-panel p-4 shadow-card'}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="kicker">Pact Network</div>
          <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Award race frontrunners</h2>
          <p className="mt-1 text-xs text-muted">{SEASON_NAME[season]} · {CHAMPION[season] ? "Historical projection" : "Unofficial"} · {races.gamesLogged} logged regular-season games.</p>
        </div>
        <a href={href} className="hit text-sm font-semibold text-accent">Full ladders →</a>
      </div>
      {!leads.length && <p className="mt-3 text-sm text-muted">Frontrunners appear once someone leading a race has played {FRONTRUNNER_MIN_GP} games.</p>}
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {leads.map((row) => (
          <li key={row.name + row.raceId} className="rounded-md border border-line bg-soft px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-muted">
              <span>{row.raceTitle}</span>
              <MoveMark move={row.move} />
            </div>
            <span className="mt-1 flex items-center gap-2">{row.team&&<TeamMark team={row.team} className="h-8 w-8"/>}<PlayerLink name={row.name} season={season} /></span>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="nums text-xs text-muted">{row.value}</span>
              <RankSpark history={row.history} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PlayerAwardRaces({ name, season }: { name: string; season: SeasonKey }) {
  const races = useSeasonRaces(season);
  const href = awardsHash(season, 'races');
  if (!races.started) {
    return (
      <Card>
        <h2 className="font-display text-xl font-bold uppercase">Award race movement</h2>
        <p className="mt-2 text-sm text-muted">{SEASON_NAME[season]} races have not started. No regular-season games are logged.</p>
        <a href={href} className="hit mt-3 inline-flex text-sm font-semibold text-accent">Award Races →</a>
      </Card>
    );
  }
  const lines = playerRaceLines(races, name).filter((l) => l.rank != null || l.officialWinner || l.eligible || l.history.some((h) => h != null));
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase">Award race movement</h2>
        <a href={href} className="hit text-xs font-semibold text-accent">Award Center →</a>
      </div>
      <p className="mt-1 text-xs text-muted">Unofficial projections beside official career hardware on this page. {RACE_DISCLAIMER}</p>
      {lines.length ? (
        <ul className="mt-3 divide-y divide-line">
          {lines.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{l.title}</span>
                  {l.move && <MoveMark move={l.move} />}
                  {l.officialWinner && <span className="rounded border border-gold px-1.5 py-px text-[10px] font-bold uppercase text-gold">Official</span>}
                </div>
                <p className="text-xs text-muted">{l.eligible ? (l.rank ? `#${l.rank} · ${l.value}` : 'Qualified, outside this projection') : l.eligibilityNote}</p>
              </div>
              <RankSpark history={l.history} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">No award-race line for this player in {SEASON_NAME[season]} yet.</p>
      )}
    </Card>
  );
}

export function MyPactAwardRaces({ player, season }: { player: string; season: SeasonKey }) {
  const races = useSeasonRaces(season);
  const href = awardsHash(season, 'races');
  if (!races.started) {
    return (
      <section className="min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5">
        <h2 className="font-display text-2xl font-extrabold uppercase italic">Award races</h2>
        <p className="mt-2 text-sm text-muted">{SEASON_NAME[season]} races have not started. No regular-season games are logged.</p>
        <a href={href} className="hit mt-3 inline-flex text-sm font-bold text-accent">Open Award Races →</a>
      </section>
    );
  }
  const lines = playerRaceLines(races, player);
  const headline = lines.find((l) => l.id === 'mvp') || lines[0];
  const elig = races.eligibility.find((e) => e.name === player);
  const progress = elig ? Math.max(0, Math.min(1, elig.gp / elig.needed)) : 0;
  return (
    <section className="min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase italic">Award races</h2>
          <p className="mt-1 text-xs text-muted">Your unofficial rank and projection eligibility. {RACE_DISCLAIMER}</p>
        </div>
        <a href={href} className="hit text-sm font-bold text-accent">Ladders →</a>
      </div>
      {headline && (
        <div className="rounded-lg bg-soft p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted">{headline.title}</div>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
            <p className="font-display text-3xl font-extrabold nums">{headline.rank ? '#' + headline.rank : '–'}</p>
            {headline.move && <MoveMark move={headline.move} />}
          </div>
          <p className="mt-1 text-sm text-muted">{headline.eligible ? headline.value : headline.eligibilityNote}</p>
        </div>
      )}
      {elig && (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs font-semibold">
            <span>Projection qualifying games</span>
            <span className="nums">{elig.gp}/{elig.needed}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label="Award race qualifying progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-baby" style={{ width: `${fmt(progress * 100, 0)}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">{elig.note}</p>
        </div>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
        {lines.slice(0, 6).map((l) => (
          <li key={l.id} className="rounded-md border border-line px-2 py-1.5">
            <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-muted">
              <span className="truncate">{l.title}</span>
              {l.move && <MoveMark move={l.move} />}
            </div>
            <div className="nums font-semibold">{l.rank ? '#' + l.rank : '–'}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AwardRaces() {
  const { season } = useRoute();
  const races = useSeasonRaces(season);
  const [focus, setFocus] = useState<string>('mvp');
  const board = races.boards.find((b) => b.id === focus) || races.boards[0];

  if (!races.started) {
    return (
      <div>
        <PageHead
          kicker="Awards Center"
          title={SEASON_NAME[season] + " races"}
          sub={`${SEASON_NAME[season]} races have not started. Pact games are logged when two teams play; there is no schedule. ${RACE_DISCLAIMER}`}
        />
        <Empty>
          No {SEASON_NAME[season]} regular-season games are logged, so this ladder has no rankings or movement.
          {season !== 's3' && (
            <span> Historical ladders live on <a className="text-accent" href={awardsHash('s3', 'races')}>Season 3 Award Races</a>.</span>
          )}
          {' '}Official awards stay on <a className="text-accent" href={awardsHash(season, 'official')}>League → Awards</a>.
        </Empty>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <PageHead
        kicker="Awards Center"
        title={SEASON_NAME[season] + " races"}
        sub={`Latest and previous game rankings from ${races.gamesLogged} logged regular-season games (${races.previousGamesLogged} in the previous snapshot). Projection cutoff: ${races.qualifyMin}+ games (not the official ballot minimum). Movement is reconstructed after each logged game, not archived weekly. ${RACE_DISCLAIMER}`}
      >
        <a href={newsHash(season, 'award')} className="hit rounded-md border border-line bg-soft px-3 py-1.5 text-sm font-semibold text-accent">Newsroom coverage →</a>
        {(focus === 'mvp' || focus === 'dpoy') && <GraphicDownload graphic={mediaGraphic(focus, season, races.gamesLogged)} />}
      </PageHead>

      {races.boards[0] && (
        <div className="mb-4 overflow-x-auto">
          <div className="inline-flex min-w-full gap-1 rounded-md border border-line bg-elev p-0.5" role="tablist" aria-label="Award race">
            {races.boards.map((b) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={board?.id === b.id}
                className={cx('hit shrink-0 rounded px-3 py-1.5 text-xs font-semibold uppercase tracking-wide sm:text-sm', board?.id === b.id ? 'bg-accent text-ink' : 'text-muted hover:text-fg')}
                onClick={() => setFocus(b.id)}
              >
                {b.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {board && <BoardCard board={board} season={season} />}
    </div>
  );
}
