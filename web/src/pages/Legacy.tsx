import { useMemo, useState, type ReactNode } from 'react';
import { SEASONS, seasonNum } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { cx } from '../lib/format';
import { viewHash } from '../lib/hash';
import { ERAS, hofFloor, nextHofFloor } from '../lib/eras';
import { MILESTONE_MARKS } from '../lib/milestones';
import { avgTeamGames, qualifyMin } from '../lib/standings';
import {
  LEGACY_WEIGHTS,
  eraRace,
  legacyFmt,
  scopeLegacy,
  scoreLegacy,
  type EraRace,
  type LegacyRow,
  type LegacySource,
} from '../lib/legacy';
import { Card, PageHead, PlayerLink, Seg } from '../components/ui';

type SortKey = 'rank' | 'total' | 'titles' | 'awards' | 'records' | 'milestones' | 'playoffs' | 'sustained';

const COLS: { k: SortKey; label: string }[] = [
  { k: 'total', label: 'Total' },
  { k: 'titles', label: 'Titles' },
  { k: 'awards', label: 'Awards' },
  { k: 'records', label: 'Records' },
  { k: 'milestones', label: 'Marks' },
  { k: 'playoffs', label: 'Runs' },
  { k: 'sustained', label: 'Season' },
];

const SOURCE: { id: LegacySource; label: string }[] = [
  { id: 'title', label: 'Titles' },
  { id: 'award', label: 'Awards' },
  { id: 'record', label: 'Records' },
  { id: 'milestone', label: 'Milestones' },
  { id: 'playoffs', label: 'Playoff runs' },
  { id: 'sustained', label: 'Season Game Score' },
];

export function useEraViews() {
  const { seasons, consts } = useLeague();
  return useMemo(() => {
    const games = SEASONS.flatMap((season) => seasons[season].games.map((g) => ({
      season,
      playoff: g.playoff,
      full: g.full,
      sides: g.sides,
    })));
    const qualify: Record<string, number> = {};
    for (const season of SEASONS) qualify[season] = qualifyMin(seasons[season]);
    const full = {
      champs: [
        { season: 's1', players: consts.S1CHAMPS },
        { season: 's2', players: consts.S2CHAMPS },
        { season: 's3', players: consts.S3CHAMPS },
      ],
      awards: [
        ...consts.AW.filter((a) => !a.team).map((a) => ({ season: 's1', name: a.name, players: a.players.map((p) => p[0]) })),
        ...consts.AW2O.filter((a) => !a.pending).map((a) => ({ season: 's2', name: a.name, players: a.w || [] })),
        ...consts.AW3O.filter((a) => !a.pending).map((a) => ({ season: 's3', name: a.name, players: a.w || [] })),
      ],
      games,
      runs: SEASONS.flatMap((season) => (seasons[season].playoff_runs || []).map((r) => ({ player: r.player, season, gs: r.gs }))),
      qualifyMin: qualify,
      marks: MILESTONE_MARKS,
      tabRecords: true,
      teamGames: Object.fromEntries(SEASONS.map((season) => [season, avgTeamGames(seasons[season])])),
    };
    // The floor follows how many seasons the league has started: a listed season with no games yet (an empty
    // Season 4) does not raise it. It goes up when that season's first game lands.
    const started = Math.max(SEASONS.length - 1, ...SEASONS.filter((k) => seasons[k].games.length > 0).map(seasonNum));
    const floor = hofFloor(started);
    return ERAS.map((era) => {
      const rows = scoreLegacy(scopeLegacy(full, era.seasons));
      return { era, rows, race: eraRace(rows, era, floor), floor, nextFloor: nextHofFloor(started) };
    });
  }, [seasons, consts]);
}

function gapText(chaser: EraRace['behind'][number], line: number) {
  if (Math.abs(chaser.gap) < 1e-6) {
    return `${chaser.player} (${chaser.rank}${ordSuffix(chaser.rank)}) is tied at ${legacyFmt(line)} and behind on the tiebreak`;
  }
  return `${chaser.player} (${chaser.rank}${ordSuffix(chaser.rank)}) is ${legacyFmt(chaser.gap)} back`;
}

function ordSuffix(n: number) {
  const mod = n % 100;
  if (mod >= 11 && mod <= 13) return 'th';
  return (['th', 'st', 'nd', 'rd'][n % 10] || 'th');
}

/** One chunk per run of equal weights, so a chunk like "#6–10 2" never splits across lines. */
function places(weights: readonly number[]) {
  const bits: string[] = [];
  let i = 0;
  while (i < weights.length) {
    let j = i;
    while (j + 1 < weights.length && weights[j + 1] === weights[i]) j++;
    const label = i === j ? `#${i + 1}` : `#${i + 1}–${j + 1}`;
    bits.push(`${label} ${legacyFmt(weights[i])}`);
    i = j + 1;
  }
  return (
    <>
      {bits.map((b, k) => (
        <span key={b}>
          <span className="whitespace-nowrap">{b}{k < bits.length - 1 ? ',' : ''}</span>
          {k < bits.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  );
}

export function Legacy() {
  const views = useEraViews();
  const openId = views.find((v) => !v.era.closed)?.era.id ?? views[views.length - 1]?.era.id ?? '';
  const [eraId, setEraId] = useState(openId);
  const view = views.find((v) => v.era.id === eraId) ?? views[0];
  const rows = view?.rows ?? [];
  const race = view?.race;
  const classNames = new Set(race?.names ?? []);
  const [key, setKey] = useState<SortKey>('rank');
  const [dir, setDir] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const sorted = useMemo(() => {
    const copy = rows.slice();
    copy.sort((a, b) => {
      const d = (a[key] - b[key]) * dir;
      if (d) return d;
      return a.rank - b.rank;
    });
    return copy;
  }, [rows, key, dir]);
  const shown = showAll ? sorted : sorted.slice(0, 15);

  function sortBy(k: SortKey) {
    if (key === k) setDir((d) => -d);
    else {
      setKey(k);
      setDir(k === 'rank' ? 1 : -1);
    }
  }

  return (
    <div className="min-w-0">
      <PageHead
        kicker="Records"
        title="Legacy score"
        sub={`${view ? view.era.name : 'This era'} counts only its own seasons. Titles, awards, records, milestones, playoff runs, and Game Score ranks all reset when the next era starts. Ties go to individual points (everything but titles), then regular-season Game Score. Graded-out lines are left out.`}
      >
        {views.length > 1 && (
          <Seg
            label="Era"
            value={view?.era.id ?? ''}
            onChange={(id) => { setEraId(id); setShowAll(false); }}
            options={views.map((v) => ({ id: v.era.id, label: v.era.name }))}
          />
        )}
      </PageHead>

      {views.filter((v) => v.era.closed && v.era.id !== view?.era.id).map((v) => (
        <p key={v.era.id} className="mb-3 text-sm text-muted">
          <span className="font-semibold text-gold">{v.race.label}.</span>{' '}
          {v.race.names.join(', ')}
          {v.race.computed ? ' Computed from the current numbers because the class was not frozen.' : ' Inducted.'}
        </p>
      ))}

      {race && (
        <>
          <h2 className="mb-2 font-display text-2xl font-bold uppercase leading-tight text-gold">{race.label}</h2>
          {race.status === 'live' && (
            <p className="mb-3 max-w-2xl text-sm text-muted">
              The floor is {legacyFmt(view?.floor ?? 0)}. Next season it is {legacyFmt(view?.nextFloor ?? 0)}.
              {race.line != null && ` The line to beat is ${legacyFmt(race.line)}.`}
              {race.line != null && race.behind.length > 0 && ` ${race.behind.map((c) => gapText(c, race.line as number)).join('. ')}.`}
            </p>
          )}
          {race.status === 'inducted' && (
            <p className="mb-3 max-w-2xl text-sm text-muted">
              {race.computed
                ? 'This class was computed because no frozen list is stored. A later box-score fix can still change it.'
                : 'Inducted. This class stays as it was written down.'}
            </p>
          )}
          <ol className="grid gap-2 sm:grid-cols-2">
            {race.names.map((name, i) => {
              const row = rows.find((r) => r.player === name);
              return (
                <li key={name} className="flex min-w-0 items-baseline justify-between gap-3 rounded-lg border border-gold bg-panel px-3 py-2">
                  <span className="min-w-0">
                    <span className="nums mr-2 font-display text-lg font-bold text-gold">{i + 1}</span>
                    <PlayerLink name={name} className="min-w-0" />
                  </span>
                  <span className="nums shrink-0 font-mono text-lg font-semibold">{row ? legacyFmt(row.total) : '–'}</span>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <h2 className="mb-2 mt-8 font-display text-2xl font-bold uppercase">Ranking</h2>
      <p className="mb-2 text-xs text-muted sm:hidden">Swipe the table. The player column stays put.</p>
      <div className="scroll-table rounded-lg border border-line bg-panel">
        <table>
          <thead>
            <tr>
              <th className={key === 'rank' ? 'on' : ''}>
                <button type="button" className="sort hit" onClick={() => sortBy('rank')}>Player{key === 'rank' ? (dir > 0 ? ' ↑' : ' ↓') : ''}</button>
              </th>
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
            {shown.map((r) => (
              <tr key={r.player} className={classNames.has(r.player) ? 'text-gold' : ''}>
                <td className={classNames.has(r.player) ? '!text-gold' : ''}>
                  <span className="nums mr-2 text-xs font-medium">{r.rank}</span>
                  <PlayerLink name={r.player} className={classNames.has(r.player) ? 'text-gold' : ''} />
                </td>
                {COLS.map((c) => (
                  <td key={c.k} className={cx(key === c.k && 'sorted', c.k === 'total' && 'font-semibold')}>{legacyFmt(r[c.k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > 15 && (
        <button type="button" className="hit mt-3 text-sm font-semibold text-accent" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show top 15' : `Show all ${sorted.length}`}
        </button>
      )}

      <h2 className="mb-2 mt-8 font-display text-2xl font-bold uppercase">How it scores</h2>
      <Card>
        <ul className="grid gap-2 text-sm">
          <Score label="Championship" value={String(LEGACY_WEIGHTS.title)} note="Each player on the Season 1, Season 2 or Season 3 championship roster." />
          <Score label="MVP" value={String(LEGACY_WEIGHTS.awards.mvp)} />
          <Score label="Finals MVP" value={String(LEGACY_WEIGHTS.awards.finalsMvp)} />
          <Score label="Defensive Player of the Year" value={String(LEGACY_WEIGHTS.awards.dpoy)} />
          <Score label="All-Pact 1st Team" value={String(LEGACY_WEIGHTS.awards.allPact1)} />
          <Score label="Newcomer of the Year" value={String(LEGACY_WEIGHTS.awards.newcomer)} />
          <Score label="Most Improved" value={String(LEGACY_WEIGHTS.awards.mip)} note="Co-winners each get the full amount." />
          <Score label="All-Pact 2nd Team" value={String(LEGACY_WEIGHTS.awards.allPact2)} />
          <Score label="All-Pact 1st Team Defense" value={String(LEGACY_WEIGHTS.awards.allDefense)} />
          <Score label="Coach / GM of the Year" value={String(LEGACY_WEIGHTS.awards.coachGm)} />
          <Score label="Captain / GM of the Year" value={String(LEGACY_WEIGHTS.awards.captainGm)} />
          <Score label="Single-game record" value={String(LEGACY_WEIGHTS.record.game)} note="Regular season points, field goals made, rebounds, assists, steals, blocks, or 3s made. Tied holders split it." />
          <Score label="Playoff single-game record" value={String(LEGACY_WEIGHTS.record.playoffGame)} note="The same stats in a playoff game. Tied holders split it." />
          <Score label="Single-season record" value={String(LEGACY_WEIGHTS.record.season)} note="Best regular-season total for points, rebounds, assists, steals, or blocks. Tied holders split it." />
          <Score label="Career record" value={String(LEGACY_WEIGHTS.record.career)} note="Most double-doubles, best true shooting, and best assist-to-turnover in this era, for the regular season and the playoffs, as on the Records tab. Bad marks and shot mix don't count." />
          {MILESTONE_MARKS.map((m) => (
            <Score
              key={m.stat}
              label={`${m.label[0].toUpperCase()}${m.label.slice(1)} milestones`}
              value={LEGACY_WEIGHTS.milestones[m.stat].join('/')}
              note={`${m.marks.join('/')} career, regular season. Each rung adds its own points.`}
            />
          ))}
          <Score label="Playoff runs" value={places(LEGACY_WEIGHTS.playoffRun)} note="Top 10 by average Game Score inside this era. Every run in that top 10 counts." />
          <Score label="Season Game Score" value={places(LEGACY_WEIGHTS.sustained)} note="Each season in this era, among qualified regular-season players." />
        </ul>
      </Card>
    </div>
  );
}

function Score({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <li className="flex min-w-0 flex-col gap-1 border-b border-line pb-2 last:border-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
      <span className="min-w-0">
        <span className="font-semibold">{label}</span>
        {note && <span className="mt-0.5 block text-xs text-muted">{note}</span>}
      </span>
      <span className="nums min-w-0 break-words font-mono text-sm sm:shrink-0">{value}</span>
    </li>
  );
}

export function LegacyCard({ name }: { name: string }) {
  const { season } = useRoute();
  const views = useEraViews();
  const focus = views.find((v) => !v.era.closed) ?? views[views.length - 1];
  const row = focus?.rows.find((r) => r.player === name);
  const onTrack = !!focus && !focus.era.closed && focus.race.names.includes(name);
  const badges = views.filter((v) => v.era.closed && v.race.names.includes(name));
  const line = focus?.race.line;
  return (
    <Card className={onTrack || badges.length ? 'border-gold' : ''}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="kicker">Legacy{focus ? ` · ${focus.era.name}` : ''}</div>
          {badges.map((v) => (
            <p key={v.era.id} className="mt-1 text-sm font-semibold text-gold">{v.era.name} Hall of Fame</p>
          ))}
          <h2 className="mt-1 font-display text-2xl font-extrabold uppercase leading-tight">
            {onTrack ? focus?.race.label : row ? `#${row.rank}` : 'Unranked'}
          </h2>
          {focus && !focus.era.closed && row && !onTrack && line != null && (
            <p className="mt-1 text-sm text-muted">
              {Math.abs(line - row.total) < 1e-6
                ? `Tied at ${legacyFmt(line)}, behind the line on the tiebreak.`
                : `${legacyFmt(line - row.total)} back of the line (${legacyFmt(line)}).`}
            </p>
          )}
        </div>
        <div className="text-right">
          <div className="nums font-display text-4xl font-extrabold leading-none text-accent">{row ? legacyFmt(row.total) : '0'}</div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{focus ? focus.era.name : 'Legacy'} score</div>
        </div>
      </div>
      {!row ? (
        <p className="mt-2 text-sm text-muted">No legacy points in {focus?.era.name ?? 'this era'} yet.</p>
      ) : (
        <Breakdown row={row} />
      )}
      <a href={viewHash(season, 'records-legacy')} className="mt-3 inline-block text-xs font-semibold uppercase tracking-wider text-accent">Full ranking</a>
    </Card>
  );
}

function Breakdown({ row }: { row: LegacyRow }) {
  return (
    <div className="mt-3">
      {SOURCE.map((source) => {
        const lines = row.lines.filter((l) => l.source === source.id);
        if (!lines.length) return null;
        const sub = lines.reduce((n, l) => n + l.points, 0);
        return (
          <section key={source.id} className="border-t border-line py-2">
            <div className="flex items-baseline justify-between gap-3 text-xs font-semibold uppercase tracking-wide text-muted">
              <span>{source.label}</span>
              <span className="nums font-mono">{legacyFmt(sub)}</span>
            </div>
            <ul className="mt-1">
              {lines.map((l) => (
                <li key={l.label} className="flex min-w-0 items-baseline justify-between gap-3 py-0.5 text-sm">
                  <span className="min-w-0 truncate">{l.label}</span>
                  <span className="nums shrink-0 font-mono">+{legacyFmt(l.points)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="mt-2 text-xs text-muted">
        Individual points {legacyFmt(row.individual)}
        {row.careerGs != null ? ` · career Game Score ${legacyFmt(row.careerGs)}` : ''}
      </p>
    </div>
  );
}
