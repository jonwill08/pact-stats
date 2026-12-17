import { useMemo, useState } from 'react';
import { CURRENT, SEASON_NAME, SEASONS, type PlayoffRun, type SeasonData, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { cx, fmt } from '../lib/format';
import { viewHash } from '../lib/hash';
import { Card, Empty, PageHead, PlayerLink, Seg, TeamLink } from '../components/ui';

type SortKey = 'gs' | 'gp' | 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'fg' | 'tp';

const COLS: { k: SortKey; label: string }[] = [
  { k: 'gs', label: 'GmSc' },
  { k: 'gp', label: 'GP' },
  { k: 'pts', label: 'PPG' },
  { k: 'reb', label: 'RPG' },
  { k: 'ast', label: 'APG' },
  { k: 'stl', label: 'SPG' },
  { k: 'blk', label: 'BPG' },
  { k: 'fg', label: 'FG%' },
  { k: 'tp', label: '3P%' },
];

export function allPlayoffRuns(seasons: Record<SeasonKey, SeasonData>) {
  return SEASONS.flatMap((k) => seasons[k].playoff_runs || []);
}

export function bestPlayoffRun(seasons: Record<SeasonKey, SeasonData>, name: string) {
  const runs = allPlayoffRuns(seasons).filter((r) => r.player === name);
  runs.sort((a, b) => b.gs - a.gs || b.pts - a.pts);
  return runs[0];
}

export function runFloor(seasons: Record<SeasonKey, SeasonData>) {
  return seasons.s1.playoff_run_min ?? seasons.s2.playoff_run_min ?? 2;
}

function num(r: PlayoffRun, k: SortKey) {
  const v = r[k];
  return v == null ? -1 : v;
}

export function PlayoffRuns() {
  const { seasons } = useLeague();
  const floor = runFloor(seasons);
  const [season, setSeason] = useState<'all' | SeasonKey>('all');
  const [key, setKey] = useState<SortKey>('gs');
  const [dir, setDir] = useState(-1);
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    const rows = season === 'all' ? allPlayoffRuns(seasons) : (seasons[season].playoff_runs || []);
    return rows.slice().sort((a, b) => (num(a, key) - num(b, key)) * dir || b.gs - a.gs || a.player.localeCompare(b.player));
  }, [seasons, season, key, dir]);

  const shown = showAll ? filtered : filtered.slice(0, 10);

  function sortBy(k: SortKey) {
    if (key === k) setDir((d) => -d);
    else {
      setKey(k);
      setDir(-1);
    }
  }

  return (
    <div className="min-w-0">
      <PageHead
        kicker="Records"
        title="Best playoff runs"
        sub={`One player, one postseason. Ranked by average Game Score. The floor is ${floor} playoff games. Graded-out games are left out.`}
      >
        <Seg
          label="Season"
          value={season}
          onChange={(id) => { setSeason(id as 'all' | SeasonKey); setShowAll(false); }}
          options={[{ id: 'all', label: 'All-time' }, ...SEASONS.map((s) => ({ id: s, label: `S${s.slice(1)}` }))]}
        />
      </PageHead>
      <p className="mb-2 text-xs text-muted sm:hidden">Swipe the table. The player column stays put.</p>
      {!shown.length ? (
        <Empty>No playoff runs with {floor}+ games{season === 'all' ? ' yet' : ' in this season'}.</Empty>
      ) : (
        <div className="scroll-table rounded-lg border border-line bg-panel">
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th>Season</th>
                <th>Team</th>
                {COLS.map((c) => (
                  <th key={c.k} className={key === c.k ? 'on' : ''}>
                    <button type="button" className="sort hit" onClick={() => sortBy(c.k)}>
                      {c.label}{key === c.k ? (dir < 0 ? ' ↓' : ' ↑') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.season + r.player}>
                  <td>
                    <span className="nums mr-2 text-xs font-medium text-muted">{i + 1}</span>
                    <PlayerLink name={r.player} season={r.season} />
                  </td>
                  <td className="font-normal">{SEASON_NAME[r.season].replace('Season ', 'S')}</td>
                  <td className="font-normal"><TeamLink team={r.team} season={r.season} /></td>
                  <td className={cx(key === 'gs' && 'sorted', 'font-semibold')}>{fmt(r.gs)}</td>
                  <td className={key === 'gp' ? 'sorted' : ''}>{r.gp}</td>
                  <td className={key === 'pts' ? 'sorted' : ''}>{fmt(r.pts)}</td>
                  <td className={key === 'reb' ? 'sorted' : ''}>{fmt(r.reb)}</td>
                  <td className={key === 'ast' ? 'sorted' : ''}>{fmt(r.ast)}</td>
                  <td className={key === 'stl' ? 'sorted' : ''}>{fmt(r.stl)}</td>
                  <td className={key === 'blk' ? 'sorted' : ''}>{fmt(r.blk)}</td>
                  <td className={key === 'fg' ? 'sorted' : ''}>{r.fg == null ? '–' : fmt(r.fg)}<span className="block text-[10px] font-normal text-muted">{r.fgma}</span></td>
                  <td className={key === 'tp' ? 'sorted' : ''}>{r.tp == null ? '–' : fmt(r.tp)}<span className="block text-[10px] font-normal text-muted">{r.tpma}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered.length > 10 && (
        <button type="button" className="hit mt-3 text-sm font-semibold text-accent" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show top 10' : `Show all ${filtered.length} runs`}
        </button>
      )}
    </div>
  );
}

export function BestRunCard({ name }: { name: string }) {
  const { seasons } = useLeague();
  const run = bestPlayoffRun(seasons, name);
  const floor = runFloor(seasons);
  if (!run) return null;
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="kicker">Best playoff run</div>
          <h2 className="mt-1 font-display text-2xl font-extrabold uppercase leading-none">{SEASON_NAME[run.season]}</h2>
          <p className="mt-1 text-sm text-muted">
            <TeamLink team={run.team} season={run.season} /> · {run.gp} games · floor is {floor}
          </p>
        </div>
        <div className="text-right">
          <div className="nums font-display text-4xl font-extrabold leading-none text-accent">{fmt(run.gs)}</div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Game Score</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
        <Stat label="PPG" value={fmt(run.pts)} />
        <Stat label="RPG" value={fmt(run.reb)} />
        <Stat label="APG" value={fmt(run.ast)} />
        <Stat label="FG%" value={run.fg == null ? '–' : `${fmt(run.fg)}`} />
        <Stat label="3P%" value={run.tp == null ? '–' : `${fmt(run.tp)}`} />
      </div>
      <a href={viewHash(CURRENT, 'records-runs')} className="mt-3 inline-block text-xs font-semibold uppercase tracking-wider text-accent">All playoff runs</a>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-bg px-2 py-1.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className="nums font-mono text-lg font-semibold">{value}</div>
    </div>
  );
}
