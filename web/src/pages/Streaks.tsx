import { useMemo, useState } from 'react';
import { CURRENT, SEASONS, SEASON_NAME, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { viewHash } from '../lib/hash';
import { cx } from '../lib/format';
import {
  MIN_SHOW,
  MIN_SHOW_COLD,
  STREAK_TYPES,
  activeStreaks,
  computeStreaks,
  recordStreaks,
  type GameRef,
  type Streak,
  type StreakType,
} from '../lib/streaks';
import { Card, Empty, GameLink, PageHead, PlayerLink, Seg, TeamLink } from '../components/ui';

function useAllStreaks(scope: 'season' | 'all', season: SeasonKey) {
  const { seasons } = useLeague();
  return useMemo(() => {
    const keys = scope === 'all' ? SEASONS : [season];
    const groups = keys.map((s) => ({ season: s, games: seasons[s].games }));
    return computeStreaks(groups, { scope, currentSeason: CURRENT });
  }, [seasons, scope, season]);
}

const short = (s: SeasonKey) => `S${s.slice(1)}`;
const gameText = (g: GameRef, withSeason: boolean) => (withSeason ? `${short(g.season)} ${g.label}` : g.label);

function Who({ s }: { s: Streak }) {
  const cls = 'min-w-0 truncate';
  return s.kind === 'team'
    ? <TeamLink team={s.who} season={s.endSeason} className={cx(cls, 'font-semibold')} />
    : <PlayerLink name={s.who} season={s.endSeason} className={cls} />;
}

function Count({ n, type }: { n: number; type: StreakType }) {
  return <span className={cx('nums shrink-0 font-display text-2xl font-bold leading-none', type.tone === 'cold' ? 'text-bad' : 'text-accent')}>{n}</span>;
}

function ActiveCard({ type, rows, withSeason }: { type: StreakType; rows: Streak[]; withSeason: boolean }) {
  return (
    <Card className={cx('min-w-0 border-l-4', type.tone === 'cold' ? 'border-l-bad' : 'border-l-accent')}>
      <h3 className="font-display text-lg font-bold uppercase">{type.label}</h3>
      {!rows.length ? (
        <p className="mt-2 text-sm text-muted">None active.</p>
      ) : (
        <ol className="mt-2 space-y-2">
          {rows.map((s) => (
            <li key={s.who} className="flex min-w-0 items-center justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
              <div className="min-w-0">
                <Who s={s} />
                <p className="truncate text-xs text-muted">
                  since <GameLink gameKey={s.start.key} season={s.start.season}>{gameText(s.start, withSeason)}</GameLink>
                </p>
              </div>
              <Count n={s.length} type={type} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function LongestCard({ type, rows, withSeason }: { type: StreakType; rows: Streak[]; withSeason: boolean }) {
  return (
    <Card className={cx('min-w-0 border-l-4', type.tone === 'cold' ? 'border-l-bad' : 'border-l-accent')}>
      <h3 className="font-display text-lg font-bold uppercase">{type.label}</h3>
      {!rows.length ? (
        <p className="mt-2 text-sm text-muted">None yet.</p>
      ) : (
        <ol className="mt-2 space-y-2">
          {rows.map((s) => (
            <li key={`${s.who}-${s.start.season}-${s.start.key}`} className="flex min-w-0 items-center justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
              <div className="min-w-0">
                <div className="flex min-w-0 items-baseline gap-2">
                  <Who s={s} />
                  {s.active && <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-accent">Active</span>}
                </div>
                <p className="truncate text-xs text-muted">
                  <GameLink gameKey={s.start.key} season={s.start.season}>{gameText(s.start, withSeason)}</GameLink>
                  {s.length > 1 && (
                    <>
                      {' – '}
                      <GameLink gameKey={s.end.key} season={s.end.season}>{gameText(s.end, withSeason)}</GameLink>
                    </>
                  )}
                </p>
              </div>
              <Count n={s.length} type={type} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function Streaks() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const [all, setAll] = useState(false);
  const scope = all ? 'all' : 'season';
  const streaks = useAllStreaks(scope, season);
  const showActive = all || season === CURRENT;
  const active = useMemo(() => activeStreaks(streaks), [streaks]);
  const longest = useMemo(() => recordStreaks(streaks, 5), [streaks]);
  return (
    <div className="min-w-0">
      <PageHead
        kicker="Records"
        title="Streaks"
        sub="Player streaks carry across seasons. Team streaks reset every season, because teams are redrafted. Graded-out games are skipped, so they neither extend nor break a streak. Playoff games count."
      >
        <Seg
          label="Range"
          value={scope}
          onChange={(id) => setAll(id === 'all')}
          options={[{ id: 'season', label: 'This season' }, { id: 'all', label: 'All seasons' }]}
        />
      </PageHead>

      {showActive ? (
        <>
          <h2 className="mb-1 font-display text-2xl font-bold uppercase">Active streaks</h2>
          <p className="mb-3 text-sm text-muted">
            Still going. Hot streaks show from {MIN_SHOW} games, cold ones from {MIN_SHOW_COLD}.
            {!all && ' Everything restarts at the top of the season.'}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {STREAK_TYPES.map((t) => (
              <ActiveCard key={t.id} type={t} rows={active.filter((s) => s.type === t.id).slice(0, 5)} withSeason={all} />
            ))}
          </div>
        </>
      ) : (
        <p className="mb-4 text-sm text-muted">{seasons[season].games.length ? SEASON_NAME[season] + ' is over, so nothing is active. These are its longest streaks.' : 'No games yet in ' + SEASON_NAME[season] + '.'}</p>
      )}

      <h2 className={cx('mb-1 font-display text-2xl font-bold uppercase', showActive && 'mt-8')}>Longest streaks</h2>
      <p className="mb-3 text-sm text-muted">{all ? 'Top 5 per type, all seasons.' : `Top 5 per type, ${SEASON_NAME[season]}.`}</p>
      {!streaks.length ? (
        <Empty>No games yet.</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {STREAK_TYPES.map((t) => (
            <LongestCard key={t.id} type={t} rows={longest[t.id]} withSeason={all} />
          ))}
        </div>
      )}
    </div>
  );
}

export function PlayerStreakLine({ name }: { name: string }) {
  const { season } = useRoute();
  const all = useAllStreaks('all', season);
  const mine = useMemo(() => activeStreaks(all).filter((s) => s.kind === 'player' && s.who === name), [all, name]);
  if (!mine.length) return null;
  return (
    <p className="mt-3 min-w-0 text-sm text-muted">
      <a href={viewHash(season, 'records-streaks')} className="font-semibold text-accent">Active streaks</a>
      {mine.map((s) => (
        <span key={s.type}>
          {' · '}
          <span className={s.type === 'low8' ? 'text-bad' : 'text-fg'}>{s.length} games {STREAK_TYPES.find((t) => t.id === s.type)!.label}</span>
        </span>
      ))}
    </p>
  );
}
