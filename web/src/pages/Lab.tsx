import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { SEASONS } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { tagGames } from '../lib/career';
import {
  PRESETS, STAT, defaultMinGames, gameLines, labPlayers, median, nice, percentile, statValue,
  type LabPlayer, type StatKey,
} from '../lib/analytics';
import { fmt, shortTeam } from '../lib/format';
import { Card, PageHead, PageTabs, PlayerLink, Seg, TeamMark } from '../components/ui';

function usePool() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const [all, setAll] = useState(false);
  const games = useMemo(() => tagGames(seasons, all ? SEASONS : [season]), [seasons, all, season]);
  const players = useMemo(() => labPlayers(gameLines(games, all)), [games, all]);
  const def = useMemo(() => defaultMinGames(players), [players]);
  const [min, setMin] = useState(def.value);
  useEffect(() => setMin(def.value), [def.value]);
  const pool = players.filter((p) => p.gp >= min);
  const teams = [...new Set(pool.map((p) => p.team))].sort();
  return { all, setAll, season, games, def, min, setMin, pool, teams, countGames: games.length };
}

type Lab = ReturnType<typeof usePool>;

function Filters({ lab, highlight, setHighlight }: { lab: Lab; highlight?: string; setHighlight?: (t: string) => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Seg label="Seasons" value={lab.all ? 'all' : 'season'} onChange={(id) => lab.setAll(id === 'all')} options={[{ id: 'season', label: 'This season' }, { id: 'all', label: 'All-time' }]} />
      <label className="flex items-center gap-2 text-sm text-muted">
        Minimum games
        <select className="hit rounded-md border border-line bg-panel px-2 py-1 text-fg" value={lab.min} onChange={(e) => lab.setMin(+e.target.value)} aria-label="Minimum games">
          {lab.def.opts.map((n) => <option key={n} value={n}>{n}+</option>)}
        </select>
      </label>
      {setHighlight && (
        <label className="flex items-center gap-2 text-sm text-muted">
          Highlight
          <select className="hit rounded-md border border-line bg-panel px-2 py-1 text-fg" value={highlight} onChange={(e) => setHighlight(e.target.value)} aria-label="Highlight a team">
            <option value="">None</option>
            {lab.teams.map((t) => <option key={t} value={t}>{shortTeam(t)}</option>)}
          </select>
        </label>
      )}
      <span className="text-xs text-muted">{lab.all ? 'All seasons' : 'This season'}, regular season and playoffs: {lab.countGames} games, {lab.pool.length} players with {lab.min}+.</span>
    </div>
  );
}

function PlayerMap({ lab }: { lab: Lab }) {
  const [preset, setPreset] = useState(0);
  const [hi, setHi] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(680);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 680));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pr = PRESETS[preset];
  const pts = lab.pool.filter((p) => statValue(p, pr.x) != null && statValue(p, pr.y) != null);
  const picked = pts.find((p) => p.n === sel) ?? null;
  const W = Math.max(320, Math.round(width));
  const H = W < 560 ? 340 : 440;
  const M = { l: 46, r: 16, t: 28, b: 42 };
  const inv = STAT[pr.y].low;
  const pad = (a: number[]) => {
    const lo = Math.min(...a);
    const hiN = Math.max(...a);
    const p = (hiN - lo || 1) * 0.08;
    return [lo - p, hiN + p] as const;
  };
  const nx = pts.length >= 2 ? nice(...pad(pts.map((p) => statValue(p, pr.x) as number)), W < 560 ? 4 : 6) : null;
  const ny = pts.length >= 2 ? nice(...pad(pts.map((p) => statValue(p, pr.y) as number)), 5) : null;
  const X = (v: number) => (nx ? M.l + (W - M.l - M.r) * ((v - nx.lo) / (nx.hi - nx.lo || 1)) : 0);
  const Y = (v: number) => {
    if (!ny) return 0;
    const f = (v - ny.lo) / (ny.hi - ny.lo || 1);
    return M.t + (H - M.t - M.b) * (inv ? f : 1 - f);
  };

  const dots = nx && ny ? pts.map((p) => ({ p, x: X(statValue(p, pr.x) as number), y: Y(statValue(p, pr.y) as number) })) : [];
  const mx = nx ? median(pts.map((p) => statValue(p, pr.x) as number)) : 0;
  const my = ny ? median(pts.map((p) => statValue(p, pr.y) as number)) : 0;

  function nearest(e: MouseEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const k = W / r.width;
    const px = (e.clientX - r.left) * k;
    const py = (e.clientY - r.top) * k;
    let best: LabPlayer | null = null;
    let bd = 1e9;
    for (const d of dots) {
      const q = (d.x - px) ** 2 + (d.y - py) ** 2;
      if (q < bd) {
        bd = q;
        best = d.p;
      }
    }
    return bd <= 1600 ? best : null;
  }

  return (
    <div>
      <Filters lab={lab} highlight={hi} setHighlight={setHi} />
      <div className="mb-3 flex flex-wrap gap-2">
        {PRESETS.map((p, i) => (
          <button key={p.name} type="button" className={`hit rounded-full border px-3 py-1 text-xs font-semibold ${i === preset ? 'border-accent bg-accent text-ink' : 'border-line text-muted'}`} aria-pressed={i === preset} onClick={() => setPreset(i)}>
            {p.name}
          </button>
        ))}
      </div>
      <Card>
        <div ref={ref}>
          {dots.length < 2 || !nx || !ny ? (
            <p className="text-sm text-muted">Not enough players with this many games. Lower the minimum or switch to all-time.</p>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${STAT[pr.x].name} against ${STAT[pr.y].name}`} onClick={(e) => setSel(nearest(e)?.n ?? null)}>
              {nx.t.map((v) => (
                <g key={`x${v}`}>
                  <line x1={X(v)} x2={X(v)} y1={M.t} y2={H - M.b} stroke="var(--line)" />
                  <text x={X(v)} y={H - M.b + 16} textAnchor="middle" fill="var(--muted)" fontSize="11">{v}</text>
                </g>
              ))}
              {ny.t.map((v) => (
                <g key={`y${v}`}>
                  <line x1={M.l} x2={W - M.r} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
                  <text x={M.l - 8} y={Y(v) + 4} textAnchor="end" fill="var(--muted)" fontSize="11">{v}</text>
                </g>
              ))}
              <line x1={X(mx)} x2={X(mx)} y1={M.t} y2={H - M.b} stroke="var(--fg)" strokeOpacity="0.35" strokeDasharray="4 3" />
              <line x1={M.l} x2={W - M.r} y1={Y(my)} y2={Y(my)} stroke="var(--fg)" strokeOpacity="0.35" strokeDasharray="4 3" />
              <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" fill="var(--muted)" fontSize="11">{STAT[pr.x].name}</text>
              <text x={8} y={16} fill="var(--muted)" fontSize="11">{STAT[pr.y].short}{inv ? ' · fewer is better ↑' : ''}</text>
              {pr.q.map((label, i) => {
                const x = i % 2 === 0 ? M.l + 8 : W - M.r - 8;
                const y = i < 2 ? M.t + 16 : H - M.b - 8;
                return <text key={label} x={x} y={y} textAnchor={i % 2 ? 'end' : 'start'} fill="var(--muted)" fontSize="11">{label}</text>;
              })}
              {dots.map((d) => {
                const on = d.p.n === sel;
                const hot = hi && d.p.team === hi;
                return (
                  <circle key={d.p.n} cx={d.x} cy={d.y} r={on ? 7 : 5} fill={hot || on ? 'var(--accent)' : 'var(--muted)'} opacity={!hi || hot ? 1 : 0.35}>
                    <title>{d.p.n}</title>
                  </circle>
                );
              })}
              {dots.filter((d) => d.p.n === sel).map((d) => (
                <text key="lb" x={d.x + 8} y={d.y - 8} fill="var(--fg)" fontSize="12" fontWeight="600">{d.p.n}</text>
              ))}
            </svg>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="text-muted">
            Pin
            <select className="hit ml-2 rounded-md border border-line bg-elev px-2 py-1 text-fg" value={sel ?? ''} onChange={(e) => setSel(e.target.value || null)} aria-label="Pin a player">
              <option value="">Select</option>
              {pts.slice().sort((a, b) => a.n.localeCompare(b.n)).map((p) => <option key={p.n} value={p.n}>{p.n}</option>)}
            </select>
          </label>
          {picked ? (
            <span>
              <PlayerLink name={picked.n} />
              <span className="nums text-muted"> · {shortTeam(picked.team)} · {picked.gp} games · {fmt(picked.pts)} PPG · {fmt(picked.ts)} TS% · {fmt(picked.usg)}% usage · {fmt(picked.gs)} GmSc</span>
            </span>
          ) : (
            <span className="text-muted">Tap a dot to pin a player here.</span>
          )}
        </div>
        <p className="mt-3 text-sm text-muted">{pr.note}</p>
      </Card>
    </div>
  );
}

function Ladder({ lab }: { lab: Lab }) {
  const top = lab.pool.slice().sort((a, b) => b.gs - a.gs).slice(0, 12);
  const all = top.flatMap((p) => p.games.map((g) => g.gs));
  const nz = all.length ? nice(Math.min(0, ...all), Math.max(...all), 5) : null;
  const f = (v: number) => (nz ? (100 * (v - nz.lo)) / (nz.hi - nz.lo || 1) : 0);
  return (
    <div>
      <Filters lab={lab} />
      <Card>
        {!top.length || !nz ? <p className="text-sm text-muted">No players with this many games yet.</p> : (
          <ol className="space-y-3">
            {top.map((p, i) => (
              <li key={p.n} className="grid grid-cols-[1.25rem_minmax(0,9rem)_1fr_auto] items-center gap-2 text-sm">
                <span className="nums text-muted">{i + 1}</span>
                <span className="min-w-0">
                  <PlayerLink name={p.n} className="block truncate" />
                  <span className="text-[11px] text-muted">{shortTeam(p.team)} · {p.gp} gm</span>
                </span>
                <span className="relative h-6">
                  <i className="absolute top-1/2 h-px w-full -translate-y-1/2 bg-line" />
                  <i className="absolute top-0 h-full w-px bg-fg/40" style={{ left: `${f(0)}%` }} />
                  {p.games.map((g, gi) => (
                    <i key={g.gk + gi} title={`${g.gs.toFixed(1)} · ${g.won ? 'W' : 'L'} ${g.score} vs ${shortTeam(g.opp)} · ${g.label}`} className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/80" style={{ left: `${f(g.gs)}%` }} />
                  ))}
                  <i className="absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-fg" style={{ left: `${f(p.gs)}%` }} title={`Average ${p.gs.toFixed(1)}`} />
                </span>
                <span className="nums font-mono font-semibold">{p.gs.toFixed(1)}</span>
              </li>
            ))}
          </ol>
        )}
        {nz && (
          <div className="relative ml-[calc(1.25rem+9rem+0.5rem)] mr-10 mt-2 h-4 text-[10px] text-muted">
            {nz.t.map((v) => <span key={v} className="absolute -translate-x-1/2" style={{ left: `${f(v)}%` }}>{v}</span>)}
          </div>
        )}
        <p className="mt-4 text-xs text-muted">Dots are single games. The bar is the average. Top 12 by average Game Score in this view.</p>
      </Card>
    </div>
  );
}

const COMPARE: StatKey[] = ['gs', 'pie', 'pts', 'reb', 'ast', 'stl', 'blk', 'ts', 'p3', 'to', 'usg'];

type Picks = { a: string; b: string };

const TAB_NOTE: Record<string, string> = {
  'head-to-head': 'Bars show where each player ranks among the players in this view. Longer is better, except turnovers, where fewer fills the bar. Usage is a role, not a win.',
  map: 'Four ways to see how every player gets it done. Tap a dot to pin a player.',
  ladder: 'Every game each player has played, on one Game Score scale. A tight cluster is steady. A wide spread is boom or bust. About 10 is a solid night.',
};

export function Compare({ tab = 'head-to-head' }: { tab?: string }) {
  const lab = usePool();
  const [picks, setPicks] = useState<Picks>({ a: '', b: '' });
  return (
    <div>
      <PageHead kicker="Players" title="Compare" sub="Put two players side by side, or see where everyone stands. Numbers come from the box scores, not a separate rating." />
      <PageTabs view="players-compare" tab={tab} label="Compare players" />
      <p className="mb-3 text-sm text-muted">{TAB_NOTE[tab]}</p>
      {tab === 'map' ? <PlayerMap lab={lab} /> : tab === 'ladder' ? <Ladder lab={lab} /> : <HeadToHead lab={lab} picks={picks} setPicks={setPicks} />}
    </div>
  );
}

function HeadToHead({ lab, picks, setPicks }: { lab: Lab; picks: Picks; setPicks: (p: Picks) => void }) {
  const names = lab.pool.slice().sort((a, b) => b.gs - a.gs).map((p) => p.n);
  const alpha = names.slice().sort((a, b) => a.localeCompare(b));
  const { a, b } = picks;
  const pa = lab.pool.find((p) => p.n === (a || names[0]));
  const pb = lab.pool.find((p) => p.n === (b || names[1] || names[0]));
  let wa = 0;
  let wb = 0;
  return (
    <div>
      <Filters lab={lab} />
      {!pa || !pb ? <p className="text-sm text-muted">Not enough players with this many games yet.</p> : (
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <select className="hit rounded-md border border-line bg-elev px-2 py-1.5" aria-label="First player" value={pa.n} onChange={(e) => setPicks({ ...picks, a: e.target.value })}>
              {alpha.map((n) => <option key={n}>{n}</option>)}
            </select>
            <span className="text-xs font-bold tracking-widest text-muted">VS</span>
            <select className="hit rounded-md border border-line bg-elev px-2 py-1.5" aria-label="Second player" value={pb.n} onChange={(e) => setPicks({ ...picks, b: e.target.value })}>
              {alpha.map((n) => <option key={n}>{n}</option>)}
            </select>
          </div>
          <div className="mb-3 flex flex-wrap gap-4 text-sm">
            <span className="inline-flex items-center gap-2">{pa.team&&<TeamMark team={pa.team} className="h-9 w-9"/>}<i className="inline-block h-2 w-2 bg-accent" />{pa.n} ({shortTeam(pa.team)}, {pa.gp} gm)</span>
            <span className="inline-flex items-center gap-2">{pb.team&&<TeamMark team={pb.team} className="h-9 w-9"/>}<i className="inline-block h-2 w-2 bg-fg/70" />{pb.n} ({shortTeam(pb.team)}, {pb.gp} gm)</span>
          </div>
          <div className="space-y-2">
            {COMPARE.map((k) => {
              const st = STAT[k];
              const va = pa[k];
              const vb = pb[k];
              const qa = percentile(lab.pool, k, va);
              const qb = percentile(lab.pool, k, vb);
              const better = va == null || vb == null || va === vb ? 0 : (st.low ? va < vb : va > vb) ? 1 : 2;
              if (k !== 'usg') {
                if (better === 1) wa++;
                if (better === 2) wb++;
              }
              return (
                <div key={k} className="grid grid-cols-[3.2rem_1fr_4.5rem_1fr_3.2rem] items-center gap-2 text-xs">
                  <span className={`nums text-right font-mono ${better === 1 && k !== 'usg' ? 'font-bold text-accent' : ''}`}>{fmt(va, st.digits)}</span>
                  <span className="flex h-2 justify-end overflow-hidden rounded bg-bg"><i className="h-full bg-accent" style={{ width: `${Math.max(2, qa)}%` }} /></span>
                  <span className="text-center text-[10px] font-semibold uppercase tracking-wider text-muted">{st.short}</span>
                  <span className="h-2 overflow-hidden rounded bg-bg"><i className="block h-full bg-fg/70" style={{ width: `${Math.max(2, qb)}%` }} /></span>
                  <span className={`nums font-mono ${better === 2 && k !== 'usg' ? 'font-bold text-fg' : ''}`}>{fmt(vb, st.digits)}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-muted">
            {pa.n === pb.n
              ? 'Pick two different players.'
              : wa === wb
                ? `They split the categories ${wa}–${wb}.`
                : `${wa > wb ? pa.n : pb.n} leads ${Math.max(wa, wb)} of the ${wa + wb} categories with a winner.`}
          </p>
        </Card>
      )}
    </div>
  );
}
