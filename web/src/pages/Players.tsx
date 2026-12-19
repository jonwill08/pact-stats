import { useMemo, useState } from 'react';
import { POS, type PlayerAvg } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { cx, fmt, gradeValue, per36, signed } from '../lib/format';
import { qualifyMin } from '../lib/standings';
import { PageHead, PlayerLink, Seg, TeamLink, teamPillClass } from '../components/ui';
import { useThemeTeam } from '../data/TeamTheme';

type Key = 'player' | 'team' | 'gp' | 'gs' | 'gsp' | 'pie' | 'piep' | 'tsp' | 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'fg' | 'tp' | 'ft' | 'mpm' | 'grd';

const COUNTING = new Set<Key>(['pts', 'reb', 'ast', 'stl', 'blk', 'to']);

function num(p: PlayerAvg, k: Key, scale: boolean) {
  if (k === 'grd') return gradeValue(p.grd);
  if (k === 'player' || k === 'team') return k === 'player' ? p.player : p.team;
  const v = p[k];
  if (v == null) return -1;
  return typeof v === 'number' && scale && COUNTING.has(k) ? per36(v, true) : v;
}

export function Players() {
  const { seasons, consts } = useLeague();
  const { season } = useRoute();
  const userTeam = useThemeTeam();
  const data = seasons[season];
  const [phase, setPhase] = useState<'reg' | 'po'>('reg');
  const [pos, setPos] = useState<string>('All');
  const [scale, setScale] = useState(false);
  const [team, setTeam] = useState('All');
  const qmAll = qualifyMin(data);
  const anyQ = data.players.some((p) => p.gp >= qmAll);
  const [qualified, setQualified] = useState(anyQ);
  const [key, setKey] = useState<Key>('pts');
  const [dir, setDir] = useState(-1);

  const hidden = consts.HIDDEN;
  const source = useMemo(() => {
    const hide = (p: PlayerAvg) => !hidden[p.player];
    if (pos === 'All') return (phase === 'po' ? data.po_players : data.players).filter(hide);
    const map = phase === 'po' ? data.po_by_pos : data.by_pos;
    return (map?.[pos] || []).filter(hide);
  }, [data, phase, pos, hidden]);

  const qm = pos === 'All' ? qmAll : Math.min(3, qmAll);
  const teams = ['All', ...data.standings.map((s) => s.team).filter((t) => source.some((p) => p.team === t))];
  const teamFilter = teams.includes(team) ? team : 'All';

  const rows = source
    .filter((p) => (teamFilter === 'All' || p.team === teamFilter) && (phase !== 'reg' || !qualified || p.gp >= qm))
    .slice()
    .sort((a, b) => {
      const x = num(a, key, scale);
      const y = num(b, key, scale);
      const cmp = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : (x as number) - (y as number);
      return cmp * dir || b.pts - a.pts;
    });

  function sortBy(k: Key) {
    if (key === k) setDir((d) => -d);
    else {
      setKey(k);
      setDir(k === 'player' || k === 'team' || k === 'mpm' ? 1 : -1);
    }
  }

  const cols: { k: Key; label: string }[] = [
    { k: 'player', label: 'Player' }, { k: 'team', label: 'Team' }, { k: 'gp', label: 'GP' },
    { k: 'gs', label: 'GmSc' }, { k: 'gsp', label: 'GmSc+' }, { k: 'pie', label: 'PIE' }, { k: 'piep', label: 'PIE+' },
    { k: 'tsp', label: 'TS+' }, { k: 'pts', label: 'PTS' }, { k: 'reb', label: 'REB' }, { k: 'ast', label: 'AST' },
    { k: 'stl', label: 'STL' }, { k: 'blk', label: 'BLK' }, { k: 'to', label: 'TO' },
    { k: 'fg', label: 'FG%' }, { k: 'tp', label: '3P%' }, { k: 'ft', label: 'FT%' },
    { k: 'mpm', label: 'Matchup +/−' }, { k: 'grd', label: 'GRD' },
  ];

  const ng = data.games.filter((g) => (phase === 'po' ? g.playoff : !g.playoff)).length;

  function cell(p: PlayerAvg, k: Key) {
    const on = k === key;
    const cls = on ? 'sorted' : '';
    if (k === 'player') {
      return (
        <td key={k} className={cls}>
          <PlayerLink name={p.player} />
          {p.partial && <span className="text-accent"> *</span>}
        </td>
      );
    }
    if (k === 'team') return <td key={k} className={cx('font-normal text-muted', cls)}><TeamLink team={p.team} /></td>;
    if (k === 'grd') return <td key={k} className={cls}><span className="rounded border border-line px-1.5 py-0.5 font-mono text-xs">{p.grd}</span></td>;
    if (k === 'gp') return <td key={k} className={cls}>{p.gp}</td>;
    const raw = p[k];
    if (typeof raw !== 'number') return <td key={k} className={cls}>–</td>;
    if (k === 'gs') return <td key={k} className={cls}>{fmt(raw)}</td>;
    if (k === 'pie') return <td key={k} className={cls}>{fmt(raw)}%</td>;
    if (k === 'mpm') return <td key={k} className={cx(cls, raw < 0 ? 'text-good' : raw > 0 ? 'text-bad' : '')}>{signed(raw)}</td>;
    if (k === 'gsp' || k === 'piep' || k === 'tsp') {
      return (
        <td key={k} className={cx(cls, raw > 100 ? 'text-good' : raw < 100 ? 'text-bad' : '')}>
          {raw}
          {k === 'tsp' && p.ts != null && <span className="block text-[10px] font-normal text-muted">{fmt(p.ts)}% TS</span>}
        </td>
      );
    }
    if (k === 'fg' || k === 'tp' || k === 'ft') {
      const made = k === 'fg' ? p.fgma : k === 'tp' ? p.tpma : p.ftma;
      return <td key={k} className={cls}>{fmt(raw)}<span className="block text-[10px] font-normal text-muted">{made}</span></td>;
    }
    const shown = COUNTING.has(k) ? per36(raw, scale) : raw;
    return <td key={k} className={cls}>{fmt(shown)}</td>;
  }

  return (
    <div>
      <PageHead
        kicker="Players"
        title="Averages"
        sub={`${phase === 'po' ? 'Playoffs' : 'Regular season'} · ${ng} games · ${phase === 'reg' && qualified ? `${qm}+ games${pos === 'All' ? '' : ' at ' + pos}` : 'everyone'}${pos === 'All' ? '' : ` · games at ${pos}`}${scale ? ' · per 36 minutes (×1.8)' : ' · per game'}. 100 is league average on the plus stats.`}
      >
        <Seg label="Season phase" value={phase} onChange={(id) => setPhase(id as 'reg' | 'po')} options={[{ id: 'reg', label: 'Regular season' }, { id: 'po', label: 'Playoffs' }]} />
      </PageHead>

      <div className="mb-3 flex flex-wrap gap-2">
        {teams.map((t) => (
          <button key={t} type="button" className={cx('hit rounded-full border px-3 py-1 text-xs font-semibold', teamPillClass(t, teamFilter === t, userTeam), teamFilter !== t && 'hover:text-fg')} onClick={() => setTeam(t)}>
            {t === 'All' ? 'All' : t.replace(/^Team /, '')}
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Seg label="Position" value={pos} onChange={setPos} options={[{ id: 'All', label: 'All' }, ...POS.map((p) => ({ id: p, label: p }))]} />
        <Seg label="Stat scale" value={scale ? '36' : 'g'} onChange={(id) => setScale(id === '36')} options={[{ id: 'g', label: 'Per game' }, { id: '36', label: 'Per 36' }]} />
        {phase === 'reg' && (
          <label className="ml-1 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={qualified} onChange={(e) => setQualified(e.target.checked)} className="accent-accent" />
            Qualified only ({qm}+)
          </label>
        )}
      </div>
      <p className="mb-2 text-xs text-muted sm:hidden">Swipe the table. The player column stays put.</p>

      <div className="scroll-table rounded-lg border border-line bg-panel">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.k} className={key === c.k ? 'on' : ''} aria-sort={key === c.k ? (dir < 0 ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" className="sort hit" onClick={() => sortBy(c.k)}>{c.label}{key === c.k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={p.player + p.team + pos}>
                {cols.map((c) => (c.k === 'player' ? (
                  <td key="player" className={key === 'player' ? 'sorted' : ''}>
                    <span className="nums mr-2 inline-block w-5 text-xs font-medium text-muted">{i + 1}</span>
                    <PlayerLink name={p.player} />
                    {p.partial && <span className="text-accent"> *</span>}
                  </td>
                ) : cell(p, c.k)))}
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={cols.length} className="!text-left text-muted">No players in this cut.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <details className="mt-4 text-sm leading-relaxed text-muted">
        <summary className="cursor-pointer font-semibold text-fg">How these numbers are built</summary>
        <div className="mt-2 grid max-w-3xl gap-2">
          <p><b className="text-fg">Game Score</b> = PTS + 0.4×FGM − 0.7×FGA − 0.4×missed FT + 0.5×REB + STL + 0.7×AST + 0.7×BLK − TO. Around 10 is a solid night.</p>
          <p><b className="text-fg">PIE</b> is a player’s share of the good things in a game. 10% is an even share of ten players. <b className="text-fg">PIE+</b>, <b className="text-fg">GmSc+</b> and <b className="text-fg">TS+</b> use 100 as league average. PIE+ is adjusted for the lineup slots he actually played.</p>
          <p><b className="text-fg">Matchup +/−</b> is how many points the player he guarded scored versus that man’s usual. Negative is better. It is shrunk toward zero on short samples. cutcarter’s matchup is the opposing point guard when the season says so.</p>
          <p>Per 36 multiplies counting stats by 1.8 because games are 20 minutes. Shooting percentages use season totals. A star means at least one partial box score. Qualified means at least half the average team schedule, rounded up ({qmAll} games this season).</p>
        </div>
      </details>
    </div>
  );
}
