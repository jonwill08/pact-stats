import { useMemo, useState, type ReactNode } from 'react';
import { fmt } from '../lib/format';

export interface LogRow {
  id: string;
  win: boolean;
  label: string;
  values: Record<string, number>;
  detail: ReactNode;
}

export function GameLog({ title, rows, metrics }: { title: string; rows: LogRow[]; metrics: { id: string; label: string }[] }) {
  const [metric, setMetric] = useState(metrics[0]?.id ?? 'gs');
  const [sel, setSel] = useState(() => Math.max(0, rows.length - 1));
  const active = metrics.find((m) => m.id === metric) ?? metrics[0];
  const vals = useMemo(() => rows.map((r) => r.values[metric] ?? 0), [rows, metric]);
  if (rows.length < 2 || !active) return null;

  const n = vals.length;
  const avg = vals.reduce((a, b) => a + b, 0) / n;
  const mx = Math.max(...vals, 1);
  const mn = Math.min(0, ...vals);
  const step = [1, 2, 5, 10, 20, 50].find((s) => (mx - mn) / s <= 5) || 10;
  const top = Math.ceil(mx / step) * step;
  const bot = Math.floor(mn / step) * step;
  const W = 640;
  const H = 188;
  const pl = 36;
  const pr = 8;
  const pt = 14;
  const pb = 22;
  const pw = W - pl - pr;
  const ph = H - pt - pb;
  const Y = (y: number) => pt + ph * ((top - y) / (top - bot || 1));
  const cw = pw / n;
  const bw = Math.max(2, Math.min(16, cw - 2));
  const ticks: number[] = [];
  for (let t = bot; t <= top + 1e-9; t += step) ticks.push(t);
  const picked = Math.min(sel, n - 1);
  const lastK = Math.min(5, n);
  const last = vals.slice(-lastK).reduce((a, b) => a + b, 0) / lastK;
  const delta = last - avg;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase tracking-wide">{title}</h2>
        <div className="inline-flex rounded-md border border-line bg-elev p-0.5" role="group" aria-label="Chart stat">
          {metrics.map((m) => (
            <button key={m.id} type="button" className={`hit rounded px-2.5 py-1 text-xs font-semibold ${m.id === metric ? 'bg-accent text-ink' : 'text-muted'}`} aria-pressed={m.id === metric} onClick={() => setMetric(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${active.label} by game`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pl} x2={W - pr} y1={Y(t)} y2={Y(t)} stroke="var(--line)" strokeWidth="1" />
            <text x={pl - 6} y={Y(t) + 3} textAnchor="end" fill="var(--muted)" fontSize="10">
              {t}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const v = vals[i];
          const x = pl + cw * i + (cw - bw) / 2;
          const y0 = Y(0);
          const y1 = Y(v);
          const y = Math.min(y0, y1);
          const h = Math.max(1.5, Math.abs(y0 - y1));
          const on = i === picked;
          return (
            <g key={r.id}>
              <rect x={x} y={y} width={bw} height={h} rx="1.5" fill={r.win ? 'var(--accent)' : 'var(--muted)'} opacity={on ? 1 : 0.8} />
              <rect x={pl + cw * i} y={pt} width={cw} height={ph} fill="transparent" className="cursor-pointer" onClick={() => setSel(i)}>
                <title>{r.label}</title>
              </rect>
            </g>
          );
        })}
        <line x1={pl} x2={W - pr} y1={Y(avg)} y2={Y(avg)} stroke="var(--fg)" strokeOpacity="0.55" strokeDasharray="3 3" />
        <text x={pl + 4} y={Y(avg) - 4} fill="var(--fg)" fontSize="10">
          avg {avg.toFixed(1)}
        </text>
      </svg>
      <div className="mt-1 flex gap-3 text-[11px] text-muted">
        <span><i className="mr-1 inline-block h-2 w-2 bg-accent" />Win</span>
        <span><i className="mr-1 inline-block h-2 w-2 bg-muted" />Loss</span>
        <span><i className="mr-1 inline-block h-2 w-2 border border-dashed border-fg" />Average</span>
      </div>
      <div className="mt-3 text-sm leading-relaxed">{rows[picked]?.detail}</div>
      {n >= 6 && (
        <p className="mt-1 text-xs text-muted">
          Last {lastK}: <b className={delta > 0.05 ? 'text-good' : delta < -0.05 ? 'text-bad' : ''}>{last.toFixed(1)} {active.label}</b> vs {fmt(avg)} over the span ({delta >= 0 ? '+' : ''}{delta.toFixed(1)})
        </p>
      )}
    </div>
  );
}
