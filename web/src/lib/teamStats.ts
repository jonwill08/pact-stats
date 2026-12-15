import type { Game } from '../types.ts';

/** Season totals for one team, or for everyone who played against it. */
export interface TeamLine {
  pts: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number;
  reb: number; ast: number; stl: number; blk: number; to: number;
}

export interface TeamRow {
  team: string;
  gp: number;
  w: number;
  l: number;
  own: TeamLine;
  opp: TeamLine;
  /** Estimated possessions, both teams averaged: FGA + 0.44 × FTA + TO. */
  poss: number;
}

const blank = (): TeamLine => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0 });

function made(s: string | undefined): [number, number | null] {
  const [a, b] = String(s ?? '0/0').split('/');
  return [+a || 0, b === '?' || b === undefined ? null : +b || 0];
}

/** Box-score totals for one side. Points are the team's score, which includes players who were zeroed. */
function sideLine(side: Game['sides'][number]): TeamLine {
  const t = blank();
  t.pts = side.pts;
  for (const p of side.players) {
    const [fm, fa] = made(p.fg);
    const [tm, ta] = made(p.tp);
    const [ftm, fta] = made(p.ft);
    t.fgm += fm; t.fga += fa ?? fm;
    t.tpm += tm; t.tpa += ta ?? tm;
    t.ftm += ftm; t.fta += fta ?? ftm;
    t.reb += p.reb || 0; t.ast += p.ast || 0; t.stl += p.stl || 0; t.blk += p.blk || 0; t.to += p.to || 0;
  }
  return t;
}

function add(a: TeamLine, b: TeamLine) {
  for (const k of Object.keys(a) as (keyof TeamLine)[]) a[k] += b[k];
}

const possOf = (t: TeamLine) => t.fga + 0.44 * t.fta + t.to;

export function teamStats(games: Game[], playoff: boolean): TeamRow[] {
  const rows = new Map<string, TeamRow>();
  const row = (team: string) => {
    let r = rows.get(team);
    if (!r) rows.set(team, (r = { team, gp: 0, w: 0, l: 0, own: blank(), opp: blank(), poss: 0 }));
    return r;
  };
  for (const g of games) {
    if (g.playoff !== playoff || g.sides.length !== 2) continue;
    const lines = g.sides.map(sideLine);
    const poss = (possOf(lines[0]) + possOf(lines[1])) / 2;
    g.sides.forEach((side, i) => {
      const r = row(side.team);
      const mine = lines[i];
      const theirs = lines[1 - i];
      r.gp += 1;
      if (mine.pts > theirs.pts) r.w += 1;
      else if (mine.pts < theirs.pts) r.l += 1;
      add(r.own, mine);
      add(r.opp, theirs);
      r.poss += poss;
    });
  }
  return [...rows.values()];
}

/** Per-game and rate stats for a table row. `side` picks the team's own numbers or its opponents'. */
export function teamView(r: TeamRow, side: 'own' | 'opp') {
  const t = r[side];
  const g = r.gp || 1;
  const pct = (m: number, a: number) => (a ? (100 * m) / a : null);
  return {
    pts: t.pts / g,
    fg: pct(t.fgm, t.fga),
    tp: pct(t.tpm, t.tpa),
    ft: pct(t.ftm, t.fta),
    ts: t.fga + t.fta ? (100 * t.pts) / (2 * (t.fga + 0.44 * t.fta)) : null,
    reb: t.reb / g,
    ast: t.ast / g,
    stl: t.stl / g,
    blk: t.blk / g,
    to: t.to / g,
    fgma: `${t.fgm}/${t.fga}`,
    tpma: `${t.tpm}/${t.tpa}`,
    ftma: `${t.ftm}/${t.fta}`,
  };
}

export function ratings(r: TeamRow) {
  const p = r.poss || 1;
  const off = (100 * r.own.pts) / p;
  const def = (100 * r.opp.pts) / p;
  return { off, def, net: off - def, pace: r.poss / (r.gp || 1), margin: (r.own.pts - r.opp.pts) / (r.gp || 1) };
}
