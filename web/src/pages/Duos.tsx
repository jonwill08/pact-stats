import { useMemo, useState } from 'react';
import { SEASONS, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { fmt, signed } from '../lib/format';
import { viewHash } from '../lib/hash';
import { DUO_MIN_GAMES, bestDuos, topTeammates, type DuoRow } from '../lib/duos';
import { Card, Empty, PageHead, PlayerLink, Seg } from '../components/ui';

type SortKey = 'gp' | 'winPct' | 'gs' | 'margin';

const COLS: { k: SortKey; label: string }[] = [
  { k: 'gp', label: 'GP' },
  { k: 'winPct', label: 'Win%' },
  { k: 'gs', label: 'GmSc' },
  { k: 'margin', label: 'Margin' },
];

function num(row: DuoRow, key: SortKey) {
  if (key === 'gs') return row.gs ?? -Infinity;
  return row[key];
}

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

export function Duos() {
  const { seasons } = useLeague();
  const [season, setSeason] = useState<'all' | SeasonKey>('all');
  const [key, setKey] = useState<SortKey>('winPct');
  const [dir, setDir] = useState(-1);
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => {
    const keys = season === 'all' ? SEASONS : [season];
    const games = keys.flatMap((k) => seasons[k].games);
    const ranked = bestDuos(games);
    return ranked.slice().sort((a, b) => (num(a, key) - num(b, key)) * dir || b.winPct - a.winPct || (b.gs ?? -Infinity) - (a.gs ?? -Infinity) || b.gp - a.gp);
  }, [seasons, season, key, dir]);

  const shown = showAll ? rows : rows.slice(0, 15);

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
        kicker="Players"
        title="Best duos"
        sub={`Teammates who shared a side. The floor is ${DUO_MIN_GAMES} games together. Ranked by win percentage, then combined Game Score. Graded-out lines are left out.`}
      >
        <Seg
          label="Season"
          value={season}
          onChange={(id) => { setSeason(id as 'all' | SeasonKey); setShowAll(false); }}
          options={[{ id: 'all', label: 'All-time' }, ...SEASONS.map((s) => ({ id: s, label: `S${s.slice(1)}` }))]}
        />
      </PageHead>
      <p className="mb-2 text-xs text-muted sm:hidden">Swipe the table. The duo column stays put.</p>
      {!shown.length ? (
        <Empty>No duos with {DUO_MIN_GAMES}+ games together{season === 'all' ? ' yet' : ' in this season'}.</Empty>
      ) : (
        <div className="scroll-table rounded-lg border border-line bg-panel">
          <table>
            <thead>
              <tr>
                <th>Duo</th>
                <th className={key === 'gp' ? 'on' : ''}>
                  <button type="button" className="sort hit" onClick={() => sortBy('gp')}>GP{key === 'gp' ? (dir < 0 ? ' ↓' : ' ↑') : ''}</button>
                </th>
                <th>W–L</th>
                {COLS.filter((c) => c.k !== 'gp').map((c) => (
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
                <tr key={r.a + r.b}>
                  <td>
                    <div className="flex items-start gap-2">
                      <span className="nums text-xs font-medium text-muted">{i + 1}</span>
                      <span className="grid">
                        <PlayerLink name={r.a} />
                        <PlayerLink name={r.b} />
                      </span>
                    </div>
                  </td>
                  <td className={key === 'gp' ? 'sorted' : ''}>{r.gp}</td>
                  <td>{r.w}–{r.l}</td>
                  <td className={key === 'winPct' ? 'sorted font-semibold' : 'font-semibold'}>{pct(r.winPct)}</td>
                  <td className={key === 'gs' ? 'sorted' : ''}>{r.gs == null ? '–' : fmt(r.gs)}</td>
                  <td className={key === 'margin' ? 'sorted' : ''}>{signed(r.margin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 15 && (
        <button type="button" className="hit mt-3 text-sm font-semibold text-accent" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show top 15' : `Show all ${rows.length} duos`}
        </button>
      )}
    </div>
  );
}

export function TeammateCard({ name }: { name: string }) {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const mates = useMemo(() => {
    const games = SEASONS.flatMap((k) => seasons[k].games);
    return topTeammates(bestDuos(games), name, 3);
  }, [seasons, name]);
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="kicker">Teammates</div>
          <h2 className="mt-1 font-display text-2xl font-extrabold uppercase leading-none">Best duos</h2>
        </div>
        <a href={viewHash(season, 'players-duos')} className="text-xs font-semibold uppercase tracking-wider text-accent">All duos</a>
      </div>
      {!mates.length ? (
        <p className="mt-2 text-sm text-muted">No teammate with {DUO_MIN_GAMES}+ games together yet.</p>
      ) : (
        <ol className="mt-3 grid gap-2">
          {mates.map(({ teammate, row }, i) => (
            <li key={teammate} className="flex min-w-0 items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0">
                <span className="nums mr-2 text-xs text-muted">{i + 1}</span>
                <PlayerLink name={teammate} className="min-w-0" />
                <span className="mt-0.5 block truncate text-xs text-muted">{row.w}–{row.l} · {row.gp} games · margin {signed(row.margin)}</span>
              </span>
              <span className="nums shrink-0 font-mono font-semibold">{pct(row.winPct)}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-2 text-xs text-muted">Win percentage together, {DUO_MIN_GAMES}+ games, all seasons. Combined Game Score breaks a tie.</p>
    </Card>
  );
}
