import { useMemo, useState } from 'react';
import { SEASONS, SEASON_NAME } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { viewHash } from '../lib/hash';
import {
  CLOSE_FRACTION,
  careerMilestones,
  milestoneLadder,
  playerChases,
  type ClosingIn,
  type MilestoneCrossing,
} from '../lib/milestones';
import { Empty, GameLink, PageHead, PlayerLink, Seg } from '../components/ui';

function paceLabel(games: number) {
  const n = Math.round(games * 10) / 10;
  const text = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `${text} game${n === 1 ? '' : 's'}`;
}

function when(c: MilestoneCrossing) {
  const season = SEASON_NAME[c.season].replace('Season ', 'S');
  return c.date ? `${season} · ${c.date}` : `${season} · ${c.gameLabel}`;
}

export function Milestones() {
  const { seasons } = useLeague();
  const [regularOnly, setRegularOnly] = useState(false);
  const board = useMemo(() => {
    const groups = SEASONS.map((season) => ({ season, games: seasons[season].games }));
    return careerMilestones(groups, regularOnly);
  }, [seasons, regularOnly]);
  return (
    <div className="min-w-0">
      <PageHead
        kicker="Records"
        title="Career milestones"
        sub={`Career totals across every season. Closing in means within ${Math.round(CLOSE_FRACTION * 100)}% of the next mark, with games left at that player's career pace. Marks: ${milestoneLadder()}. Graded-out lines are left out.`}
      >
        <Seg
          label="Games"
          value={regularOnly ? 'reg' : 'all'}
          onChange={(id) => setRegularOnly(id === 'reg')}
          options={[{ id: 'all', label: 'All games' }, { id: 'reg', label: 'Regular season' }]}
        />
      </PageHead>

      <h2 className="mb-2 font-display text-2xl font-bold uppercase">Closing in</h2>
      {!board.closing.length ? (
        <Empty>Nobody is within {Math.round(CLOSE_FRACTION * 100)}% of a milestone in this cut.</Empty>
      ) : (
        <ol className="grid gap-2">
          {board.closing.map((c) => (
            <li key={c.player + c.stat}>
              <ClosingRow row={c} />
            </li>
          ))}
        </ol>
      )}

      <h2 className="mb-2 mt-8 font-display text-2xl font-bold uppercase">Milestone log</h2>
      <p className="mb-2 text-sm text-muted">Every mark already crossed, newest first.</p>
      {!board.log.length ? (
        <Empty>No milestones in this cut yet.</Empty>
      ) : (
        <LogList rows={board.log} />
      )}
    </div>
  );
}

function ClosingRow({ row }: { row: ClosingIn }) {
  const left = row.mark - row.total;
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 rounded-lg border border-line bg-panel px-3 py-2">
      <div className="min-w-0">
        <div className="flex min-w-0 items-baseline gap-2">
          <PlayerLink name={row.player} className="min-w-0 truncate" />
          <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-accent">{row.mark} {row.label}</span>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">{row.total} now · {left} away · about {paceLabel(row.games)} at this pace</p>
      </div>
      <div className="nums shrink-0 text-right font-mono text-sm font-semibold">{left}</div>
    </div>
  );
}

function LogList({ rows }: { rows: MilestoneCrossing[] }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? rows : rows.slice(0, 20);
  return (
    <div>
      <ol className="grid gap-2">
        {shown.map((c) => (
          <li key={`${c.order}-${c.player}-${c.stat}-${c.mark}`} className="flex min-w-0 items-baseline justify-between gap-3 rounded-lg border border-line bg-panel px-3 py-2">
            <div className="min-w-0">
              <div className="flex min-w-0 items-baseline gap-2">
                <PlayerLink name={c.player} season={c.season} className="min-w-0 truncate" />
                <span className="shrink-0 text-sm font-semibold">{c.mark} {c.label}</span>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted">
                {when(c)}
                {' · '}
                <GameLink gameKey={c.gameKey} season={c.season}>{c.gameLabel}</GameLink>
              </p>
            </div>
            <div className="nums shrink-0 font-mono text-sm text-muted">{c.total}</div>
          </li>
        ))}
      </ol>
      {rows.length > 20 && (
        <button type="button" className="hit mt-3 text-sm font-semibold text-accent" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show the latest 20' : `Show all ${rows.length} milestones`}
        </button>
      )}
    </div>
  );
}

export function PlayerMilestoneLine({ name }: { name: string }) {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const chases = useMemo(() => {
    const groups = SEASONS.map((s) => ({ season: s, games: seasons[s].games }));
    return playerChases(careerMilestones(groups, false), name);
  }, [seasons, name]);
  if (!chases.length) return null;
  return (
    <p className="mt-3 min-w-0 text-sm text-muted">
      <a href={viewHash(season, 'records-milestones')} className="font-semibold text-accent">Milestones</a>
      {chases.map((c) => (
        <span key={c.stat}>
          {' · '}
          <span className="text-fg">{c.mark - c.total} from {c.mark} {c.label}</span>
        </span>
      ))}
    </p>
  );
}
