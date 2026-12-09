import type { BoxPlayer, SeasonKey, Standing, TaggedGame } from '../types';
import { shot } from './format';

export interface GLine {
  gk: string;
  n: string;
  team: string;
  opp: string;
  won: boolean;
  score: string;
  label: string;
  season: TaggedGame['season'];
  key: string;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fm: number;
  fa: number;
  tm: number;
  ta: number;
  ftm: number;
  fta: number;
  oppPts: number;
  poss: number;
  tposs: number;
  fg: string;
  gs: number;
  pie: number;
  ev: number;
}

function possOf(p: BoxPlayer) {
  const fa = shot(p.fg)[1] || 0;
  const [ftm, fta] = shot(p.ft);
  return fa + 0.44 * (fta === null ? ftm : fta) + p.to;
}

/** One row per player-game, regular season and playoffs, full box scores only. */
export function gameLines(games: TaggedGame[], all: boolean): GLine[] {
  const out: GLine[] = [];
  for (const g of games) {
    if (g.full === false || g.sides.length < 2) continue;
    const label = all ? `S${g.season.slice(1)} ${g.label}` : g.label;
    g.sides.forEach((s, si) => {
      const o = g.sides[1 - si];
      const tposs = s.players.reduce((a, p) => a + possOf(p), 0);
      s.players.forEach((p, r) => {
        const q = o.players[r] || { pts: 0 };
        const [fm, fa0] = shot(p.fg);
        const [tm, ta0] = shot(p.tp);
        const [ftm, f0] = shot(p.ft);
        const fa = fa0 || 0;
        const ta = ta0 || 0;
        const fta = f0 === null ? ftm : f0;
        const ev = p.pts + fm + ftm - fa - fta + 0.75 * p.reb + p.ast + p.stl + 0.5 * p.blk - p.to;
        const gs = p.pts + 0.4 * fm - 0.7 * fa - 0.4 * (fta - ftm) + 0.5 * p.reb + p.stl + 0.7 * p.ast + 0.7 * p.blk - p.to;
        out.push({
          gk: `${g.season}:${g.key}`,
          ev,
          n: p.p,
          team: s.team,
          opp: o.team,
          won: s.pts > o.pts,
          score: `${s.pts}–${o.pts}`,
          label,
          season: g.season,
          key: g.key,
          pts: p.pts,
          reb: p.reb,
          ast: p.ast,
          stl: p.stl,
          blk: p.blk,
          to: p.to,
          fm,
          fa,
          tm,
          ta,
          ftm,
          fta,
          oppPts: q.pts,
          poss: possOf(p),
          tposs,
          fg: p.fg,
          gs,
          pie: 0,
        });
      });
    });
  }
  const tot: Record<string, number> = {};
  for (const x of out) tot[x.gk] = (tot[x.gk] || 0) + x.ev;
  for (const x of out) x.pie = (100 * x.ev) / (tot[x.gk] || 1);
  return out;
}

export interface LabPlayer {
  n: string;
  team: string;
  gp: number;
  games: GLine[];
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  opp: number;
  gs: number;
  pie: number;
  ts: number | null;
  usg: number | null;
  r3: number | null;
  p3: number | null;
}

export function labPlayers(lines: GLine[]): LabPlayer[] {
  const m = new Map<string, { n: string; gp: number; games: GLine[]; team: string; S: Record<string, number> }>();
  for (const x of lines) {
    let a = m.get(x.n);
    if (!a) {
      a = { n: x.n, gp: 0, games: [], team: x.team, S: {} };
      m.set(x.n, a);
    }
    a.gp++;
    a.games.push(x);
    a.team = x.team;
    for (const k of ['pts', 'reb', 'ast', 'stl', 'blk', 'to', 'fm', 'fa', 'tm', 'ta', 'ftm', 'fta', 'oppPts', 'poss', 'tposs', 'gs', 'pie'] as const) {
      const key = k === 'oppPts' ? 'oppPts' : k;
      a.S[key] = (a.S[key] || 0) + x[k];
    }
  }
  return [...m.values()].map((a) => {
    const S = a.S;
    const g = a.gp;
    const d = S.fa + 0.44 * S.fta;
    return {
      n: a.n,
      team: a.team,
      gp: g,
      games: a.games,
      pts: S.pts / g,
      reb: S.reb / g,
      ast: S.ast / g,
      stl: S.stl / g,
      blk: S.blk / g,
      to: S.to / g,
      opp: S.oppPts / g,
      gs: S.gs / g,
      pie: S.pie / g,
      ts: d > 0 ? (100 * S.pts) / (2 * d) : null,
      usg: S.tposs ? (100 * S.poss) / S.tposs : null,
      r3: S.fa ? (100 * S.ta) / S.fa : null,
      p3: S.ta ? (100 * S.tm) / S.ta : null,
    };
  });
}

export type StatKey = 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'ts' | 'usg' | 'gs' | 'pie' | 'r3' | 'p3';

export const STAT: Record<StatKey, { name: string; short: string; digits: number; low: boolean }> = {
  pts: { name: 'Points per game', short: 'PPG', digits: 1, low: false },
  reb: { name: 'Rebounds per game', short: 'RPG', digits: 1, low: false },
  ast: { name: 'Assists per game', short: 'APG', digits: 1, low: false },
  stl: { name: 'Steals per game', short: 'SPG', digits: 1, low: false },
  blk: { name: 'Blocks per game', short: 'BPG', digits: 1, low: false },
  to: { name: 'Turnovers per game', short: 'TO', digits: 1, low: true },
  ts: { name: 'True shooting %', short: 'TS%', digits: 1, low: false },
  usg: { name: 'Usage %', short: 'USG%', digits: 1, low: false },
  gs: { name: 'Game Score', short: 'GmSc', digits: 1, low: false },
  pie: { name: 'PIE (share of the game)', short: 'PIE', digits: 1, low: false },
  r3: { name: 'Share of shots from three, %', short: '3PA%', digits: 0, low: false },
  p3: { name: 'Three-point %', short: '3P%', digits: 1, low: false },
};

export const PRESETS: { name: string; x: StatKey; y: StatKey; q: [string, string, string, string]; note: string }[] = [
  {
    name: 'Load vs efficiency',
    x: 'usg',
    y: 'ts',
    q: ['Efficient role players', 'Carries and converts', 'Quiet nights', 'High volume, low return'],
    note: 'Usage is the share of a team’s possessions a player finishes with a shot, free throws or a turnover. With five players on the floor all game, 20% is an even split. True shooting counts threes and free throws.',
  },
  {
    name: 'Defense',
    x: 'stl',
    y: 'blk',
    q: ['Rim protectors', 'Does both', 'Quiet on defense', 'Ball hawks'],
    note: 'Steals and blocks are the only defensive plays a box score records. Players switch too often for points allowed to be pinned on one defender, so that isn’t shown.',
  },
  {
    name: 'Playmaking',
    x: 'ast',
    y: 'to',
    q: ['Safe hands', 'Creates without waste', 'Not a creator', 'High-wire act'],
    note: 'Fewer turnovers is better, so the scale runs upward as they shrink.',
  },
  {
    name: 'Shot diet',
    x: 'r3',
    y: 'p3',
    q: ['Should shoot more threes', 'Snipers', 'Lives inside the arc', 'Should shoot fewer threes'],
    note: 'Left to right is how much of a player’s shot selection is threes. Bottom to top is how often they go in.',
  },
];

export function statValue(p: LabPlayer, k: StatKey) {
  return p[k];
}

/** Percentile bar length. For “fewer is better” stats, a lower number fills more of the bar. */
export function percentile(pool: LabPlayer[], k: StatKey, v: number | null) {
  const vals = pool.map((p) => p[k]).filter((x): x is number => x != null);
  if (v == null || !vals.length) return 0;
  const low = STAT[k].low;
  const below = vals.filter((x) => (low ? x > v : x < v)).length;
  const eq = vals.filter((x) => x === v).length;
  return (100 * (below + eq / 2)) / vals.length;
}

export interface EloGame {
  g: TaggedGame;
  w: string;
  l: string;
  score: string;
  pw: number;
  season: TaggedGame['season'];
}

export interface EloResult {
  R: Record<string, number>;
  H: Record<string, number[]>;
  log: EloGame[];
  start: Record<string, number>;
}

/** Seasons included in an Elo run. A past season stops at its last game; the current season stays live. Carry-over between the seasons in this list is unchanged. */
export function seasonsThrough(season: SeasonKey): SeasonKey[] {
  if (season === 's1') return ['s1'];
  if (season === 's2') return ['s1', 's2'];
  return ['s1', 's2', 's3'];
}

/** Elo. Everyone starts at 1500. Season-to-season, ratings carry 75% of the distance from 1500. */
export function computeElo(games: TaggedGame[]): EloResult {
  const R: Record<string, number> = {};
  const H: Record<string, number[]> = {};
  const log: EloGame[] = [];
  let cur: string | null = null;
  let start: Record<string, number> = {};
  for (const g of games) {
    if (g.season !== cur) {
      if (cur) {
        for (const t of Object.keys(R)) {
          R[t] = 1500 + (R[t] - 1500) * 0.75;
          H[t].push(R[t]);
        }
      }
      cur = g.season;
      start = { ...R };
    }
    const [a, b] = g.sides;
    if (!a || !b) continue;
    for (const s of [a, b]) {
      if (R[s.team] === undefined) {
        R[s.team] = 1500;
        H[s.team] = [1500];
      }
    }
    const ra = R[a.team];
    const rb = R[b.team];
    const ea = 1 / (1 + 10 ** ((rb - ra) / 400));
    const aw = a.pts > b.pts;
    const m = Math.abs(a.pts - b.pts);
    const k = 28 * Math.min(1.75, 1 + m / 40);
    const d = k * ((aw ? 1 : 0) - ea);
    R[a.team] = ra + d;
    R[b.team] = rb - d;
    H[a.team].push(R[a.team]);
    H[b.team].push(R[b.team]);
    const w = aw ? a : b;
    const l = aw ? b : a;
    log.push({ g, w: w.team, l: l.team, score: `${w.pts}–${l.pts}`, pw: aw ? ea : 1 - ea, season: g.season });
  }
  return { R, H, log, start };
}

export function rateOf(E: EloResult, team: string) {
  return E.R[team] === undefined ? 1500 : E.R[team];
}

export function h2h(games: TaggedGame[], a: string, b: string) {
  let wa = 0;
  let wb = 0;
  for (const g of games) {
    const ts = g.sides.map((s) => s.team);
    if (ts.includes(a) && ts.includes(b) && a !== b) {
      const w = g.sides[0].pts > g.sides[1].pts ? g.sides[0].team : g.sides[1].team;
      if (w === a) wa++;
      else wb++;
    }
  }
  return { wa, wb };
}

export interface MatrixCell {
  w: number;
  l: number;
  m: number;
}

export function matchupMatrix(games: TaggedGame[]) {
  const T: Record<string, Record<string, MatrixCell>> = {};
  const seen = new Set<string>();
  for (const g of games) {
    const [a, b] = g.sides;
    if (!a || !b) continue;
    for (const [s, o] of [
      [a, b],
      [b, a],
    ] as const) {
      seen.add(s.team);
      const row = (T[s.team] ||= {});
      const c = (row[o.team] ||= { w: 0, l: 0, m: 0 });
      if (s.pts > o.pts) c.w++;
      else c.l++;
      c.m += s.pts - o.pts;
    }
  }
  return { T, seen };
}

export function defaultMinGames(players: LabPlayer[]) {
  const mx = Math.max(0, ...players.map((p) => p.gp));
  const def = mx >= 8 ? 5 : Math.max(1, Math.ceil(mx / 2));
  const opts = [1, 2, 3, 5, 8, 12].filter((v) => v <= Math.max(1, mx));
  const value = opts.filter((v) => v <= def).pop() || 1;
  return { opts: opts.length ? opts : [1], value };
}

export function nice(min: number, max: number, n: number) {
  const span = max - min || 1;
  const s0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(s0));
  const f = s0 / mag;
  const step = (f >= 5 ? 10 : f >= 2 ? 5 : f >= 1 ? 2 : 1) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const t: number[] = [];
  for (let v = lo; v <= hi + step / 1e6; v += step) t.push(+v.toFixed(6));
  return { lo, hi, t };
}

export function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  const n = s.length;
  if (!n) return 0;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

export function recordOf(st: Standing | undefined) {
  return st ? `${st.w}–${st.l}` : '';
}

export function winPct(st: Standing | undefined) {
  return st && st.gp ? st.w / st.gp : 0.5;
}
