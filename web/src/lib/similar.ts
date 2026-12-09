import { POS, type PlayerAvg, type SeasonData, type SeasonKey } from '../types';
import { qualifyMin } from './standings';

const SIMW: Record<string, number> = {
  pts: 1, reb: 1, ast: 1, stl: 0.7, blk: 0.7, to: 0.5, fga: 1, tpr: 1, ftr: 0.4, fg: 0.6, tp: 0.4,
  posPG: 0.6, posSG: 0.6, posSF: 0.6, posPF: 0.6, posC: 0.6,
};
const SIMSIG = 0.9;
const KEYS = Object.keys(SIMW);
const LBL: Record<string, string> = {
  pts: 'scoring', reb: 'rebounding', ast: 'playmaking', stl: 'steals', blk: 'rim protection', to: 'ball security',
  fga: 'shot volume', tpr: 'three-point diet', ftr: 'getting to the line', fg: 'finishing', tp: 'three-point shooting',
};

export interface SimRow {
  n: string;
  s: SeasonKey;
  team: string;
  p: PlayerAvg;
  z: Record<string, number>;
  ps: number[];
}

function splitTot(s: string) {
  const [a, b] = String(s || '0/0').split('/');
  return [+a || 0, +b || 0];
}

export function simPool(seasons: Record<SeasonKey, SeasonData>): SimRow[] {
  const rows: SimRow[] = [];
  for (const sk of ['s1', 's2', 's3'] as SeasonKey[]) {
    const d = seasons[sk];
    const q = qualifyMin(d);
    const pos: Record<string, number[]> = {};
    POS.forEach((k, i) => {
      for (const p of d.by_pos?.[k] || []) {
        const arr = (pos[p.player] ||= [0, 0, 0, 0, 0]);
        arr[i] = p.gp;
      }
    });
    const R: { n: string; s: SeasonKey; team: string; p: PlayerAvg; v: Record<string, number>; ps: number[]; z: Record<string, number> }[] = [];
    for (const p of d.players) {
      if (p.gp < q) continue;
      const [fm, fa] = splitTot(p.fgma);
      const [tm, ta] = splitTot(p.tpma);
      const [, fta] = splitTot(p.ftma);
      const ps = pos[p.player] || [0, 0, 0, 0, 0];
      const tot = ps.reduce((a, b) => a + b, 0) || 1;
      const v: Record<string, number> = {
        pts: p.pts, reb: p.reb, ast: p.ast, stl: p.stl, blk: p.blk, to: p.to,
        fga: fa / p.gp, tpr: fa ? ta / fa : 0, ftr: fa ? fta / fa : 0, fg: fa ? fm / fa : 0, tp: ta ? tm / ta : 0,
      };
      POS.forEach((k, i) => {
        v['pos' + k] = ps[i] / tot;
      });
      R.push({ n: p.player, s: sk, team: p.team, p, v, ps, z: {} });
    }
    for (const k of KEYS) {
      const vals = R.map((r) => r.v[k]);
      const mean = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length || 1)) || 1;
      for (const r of R) r.z[k] = (r.v[k] - mean) / sd;
    }
    rows.push(...R);
  }
  return rows;
}

export interface SimHit {
  o: SimRow;
  pct: number;
  same: string;
  pos: string;
}

export function playsLike(pool: SimRow[], name: string, scope: SeasonKey): SimHit[] {
  const me = pool.find((r) => r.n === name && r.s === scope);
  if (!me) return [];
  const SW = Object.values(SIMW).reduce((a, b) => a + b, 0);
  const near = pool
    .filter((o) => o.n !== name)
    .map((o) => {
      const dist = Math.sqrt(KEYS.reduce((a, k) => a + SIMW[k] * (me.z[k] - o.z[k]) ** 2, 0) / SW);
      const diff = KEYS.filter((k) => !k.startsWith('pos'))
        .map((k) => [k, Math.abs(me.z[k] - o.z[k])] as const)
        .sort((a, b) => a[1] - b[1]);
      return {
        o,
        pct: Math.round(100 * Math.exp((-dist * dist) / (2 * SIMSIG * SIMSIG))),
        same: diff.slice(0, 2).map((x) => LBL[x[0]]).join(' and '),
        pos: POS[o.ps.indexOf(Math.max(...o.ps))] || '–',
      };
    })
    .sort((a, b) => b.pct - a.pct);
  const seen = new Set<string>();
  const out: SimHit[] = [];
  for (const hit of near) {
    if (seen.has(hit.o.n)) continue;
    seen.add(hit.o.n);
    out.push(hit);
    if (out.length === 5) break;
  }
  return out;
}

export function qualifiedIn(seasons: Record<SeasonKey, SeasonData>, name: string, scope: SeasonKey) {
  const d = seasons[scope];
  const p = d.players.find((x) => x.player === name);
  return { player: p, min: qualifyMin(d) };
}
