import { useMemo, useState } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { cx, fmt, signed } from '../lib/format';
import { ratings, teamStats, teamView, type TeamRow } from '../lib/teamStats';
import { PageHead, Seg, TeamLink } from '../components/ui';

type Mode = 'own' | 'opp' | 'adv';
type Key = 'team' | 'gp' | 'wp' | 'pts' | 'fg' | 'tp' | 'ft' | 'ts' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'margin' | 'off' | 'def' | 'net' | 'pace';

const BOX: { k: Key; label: string }[] = [
  { k: 'pts', label: 'PTS' }, { k: 'fg', label: 'FG%' }, { k: 'tp', label: '3P%' }, { k: 'ft', label: 'FT%' }, { k: 'ts', label: 'TS%' },
  { k: 'reb', label: 'REB' }, { k: 'ast', label: 'AST' }, { k: 'stl', label: 'STL' }, { k: 'blk', label: 'BLK' }, { k: 'to', label: 'TO' },
];
const ADV: { k: Key; label: string }[] = [
  { k: 'margin', label: 'Margin' }, { k: 'off', label: 'Off Rtg' }, { k: 'def', label: 'Def Rtg' }, { k: 'net', label: 'Net Rtg' }, { k: 'pace', label: 'Pace' },
];

function value(r: TeamRow, k: Key, mode: Mode): number | string | null {
  if (k === 'team') return r.team;
  if (k === 'gp') return r.gp;
  if (k === 'wp') return r.gp ? r.w / r.gp : 0;
  if (mode === 'adv') {
    const x = ratings(r);
    return k === 'margin' ? x.margin : k === 'off' ? x.off : k === 'def' ? x.def : k === 'net' ? x.net : k === 'pace' ? x.pace : null;
  }
  const v = teamView(r, mode);
  return (v as Record<string, number | string | null>)[k] ?? null;
}

/** Which direction is "better" for a column, so the first click puts the best team on top. */
function lowerIsBetter(k: Key, mode: Mode) {
  if (k === 'team') return true;
  if (mode === 'adv') return k === 'def';
  if (mode === 'opp') return k !== 'to';
  return k === 'to';
}

export function TeamStats() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const [phase, setPhase] = useState<'reg' | 'po'>('reg');
  const [mode, setMode] = useState<Mode>('own');
  const [key, setKey] = useState<Key>('wp');
  const [dir, setDir] = useState(-1);

  const all = useMemo(() => teamStats(data.games, phase === 'po'), [data, phase]);
  const cols = mode === 'adv' ? ADV : BOX;
  const sortKey = cols.some((c) => c.k === key) || key === 'team' || key === 'gp' || key === 'wp' ? key : 'wp';

  const rows = all.slice().sort((a, b) => {
    const x = value(a, sortKey, mode);
    const y = value(b, sortKey, mode);
    const cmp = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : ((x as number) ?? -1) - ((y as number) ?? -1);
    return cmp * dir || ratings(b).margin - ratings(a).margin;
  });

  function sortBy(k: Key) {
    if (sortKey === k) setDir((d) => -d);
    else {
      setKey(k);
      setDir(lowerIsBetter(k, mode) ? 1 : -1);
    }
  }
  function switchMode(m: Mode) {
    setMode(m);
    if (!['team', 'gp', 'wp'].includes(key)) {
      setKey('wp');
      setDir(-1);
    }
  }

  const head = [{ k: 'team' as Key, label: 'Team' }, { k: 'gp' as Key, label: 'GP' }, { k: 'wp' as Key, label: 'W–L' }, ...cols];
  const ng = data.games.filter((g) => (phase === 'po' ? g.playoff : !g.playoff)).length;

  function cell(r: TeamRow, k: Key, i: number) {
    const cls = k === sortKey ? 'sorted' : '';
    if (k === 'team') {
      return (
        <td key={k} className={cls}>
          <span className="nums mr-2 inline-block w-5 text-xs font-medium text-muted">{i + 1}</span>
          <TeamLink team={r.team} className="font-semibold" />
        </td>
      );
    }
    if (k === 'gp') return <td key={k} className={cls}>{r.gp}</td>;
    if (k === 'wp') return <td key={k} className={cls}>{r.w}–{r.l}<span className="block text-[10px] font-normal text-muted">{r.gp ? (r.w / r.gp).toFixed(3).replace(/^0/, '') : '–'}</span></td>;
    if (mode === 'adv') {
      const v = value(r, k, mode) as number;
      if (k === 'margin' || k === 'net') return <td key={k} className={cx(cls, v > 0 ? 'text-good' : v < 0 ? 'text-bad' : '')}>{signed(v)}</td>;
      return <td key={k} className={cls}>{fmt(v)}</td>;
    }
    const v = teamView(r, mode);
    if (k === 'fg' || k === 'tp' || k === 'ft') {
      const made = k === 'fg' ? v.fgma : k === 'tp' ? v.tpma : v.ftma;
      return <td key={k} className={cls}>{fmt(v[k])}<span className="block text-[10px] font-normal text-muted">{made}</span></td>;
    }
    return <td key={k} className={cls}>{fmt(v[k as 'pts'] as number)}</td>;
  }

  return (
    <div>
      <PageHead
        kicker="Teams"
        title="Team stats"
        sub={`${phase === 'po' ? 'Playoffs' : 'Regular season'} · ${ng} games · ${mode === 'own' ? "each team's own numbers, per game" : mode === 'opp' ? 'what each team allowed its opponents, per game' : 'margin, ratings per 100 possessions, and pace'}.`}
      >
        <Seg label="Season phase" value={phase} onChange={(id) => setPhase(id as 'reg' | 'po')} options={[{ id: 'reg', label: 'Regular season' }, { id: 'po', label: 'Playoffs' }]} />
      </PageHead>

      <div className="mb-3">
        <Seg label="Stat view" value={mode} onChange={(id) => switchMode(id as Mode)} options={[{ id: 'own', label: 'Team' }, { id: 'opp', label: 'Opponents' }, { id: 'adv', label: 'Advanced' }]} />
      </div>
      <p className="mb-2 text-xs text-muted sm:hidden">Swipe the table. The team column stays put.</p>

      <div className="scroll-table rounded-lg border border-line bg-panel">
        <table>
          <thead>
            <tr>
              {head.map((c) => (
                <th key={c.k} className={sortKey === c.k ? 'on' : ''} aria-sort={sortKey === c.k ? (dir < 0 ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" className="sort hit" onClick={() => sortBy(c.k)}>{c.label}{sortKey === c.k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.team}>{head.map((c) => cell(r, c.k, i))}</tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={head.length} className="!text-left text-muted">No {phase === 'po' ? 'playoff' : 'regular-season'} games yet this season.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <details className="mt-4 text-sm leading-relaxed text-muted">
        <summary className="cursor-pointer font-semibold text-fg">How these numbers are built</summary>
        <div className="mt-2 grid max-w-3xl gap-2">
          <p><b className="text-fg">Points</b> are the final score, so they include points from a player who was zeroed for not finishing. Every other stat adds up the player lines, so a zeroed player’s rebounds, assists and shots aren’t in them.</p>
          <p><b className="text-fg">Opponents</b> shows what each team gave up: lower is better, except opponent turnovers.</p>
          <p><b className="text-fg">Possessions</b> are estimated as FGA + 0.44 × FTA + turnovers, averaged across both teams. Box scores don’t split offensive rebounds, so the estimate runs a little high, the same for everyone. <b className="text-fg">Off Rtg</b> and <b className="text-fg">Def Rtg</b> are points scored and allowed per 100 possessions; <b className="text-fg">Net Rtg</b> is the difference. <b className="text-fg">Pace</b> is possessions per game.</p>
          <p><b className="text-fg">TS%</b> is true shooting: points ÷ (2 × (FGA + 0.44 × FTA)). Click a column to sort; the first click puts the best team on top.</p>
        </div>
      </details>
    </div>
  );
}
