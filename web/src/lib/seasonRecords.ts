import type { SeasonData, SeasonKey } from '../types.ts';
import { SEASONS } from '../types.ts';
import { gameScore, shot } from './format.ts';
import { qualifyMin } from './standings.ts';

/** A season average needs at least this many regular-season games, so a hot first week can't take a record. */
export const SEASON_AVG_FLOOR = 5;
/** Playoff averages use the same minimum as the Playoff runs page. */
export const PLAYOFF_AVG_MIN = 2;
/** Shooting records also need this many attempts per game. */
export const FG_ATTEMPTS = 5;
export const TP_ATTEMPTS = 2;

export type SeasonRecordMode = 'total' | 'avg';

export interface SeasonRecordRow {
  rank: number;
  player: string;
  season: SeasonKey;
  /** The team he played the most games for in this cut. */
  team: string;
  gp: number;
  value: number;
  /** Makes and attempts, on shooting records only. */
  shots?: string;
}

export interface SeasonRecordCard {
  id: string;
  title: string;
  digits: number;
  suffix: string;
  rows: SeasonRecordRow[];
}

interface Line {
  player: string;
  season: SeasonKey;
  team: string;
  gp: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tpm: number;
  tpa: number;
  fgm: number;
  fga: number;
  gs: number;
  dd: number;
}

/** Games a player needs in a season before his averages count. */
export function averageMin(d: SeasonData, playoff: boolean) {
  return playoff ? PLAYOFF_AVG_MIN : Math.max(SEASON_AVG_FLOOR, qualifyMin(d));
}

/** One line per player for one season. Graded-out games count as games played, as they do on the Stats page. */
function seasonLines(d: SeasonData, season: SeasonKey, playoff: boolean): Line[] {
  const lines = new Map<string, Line>();
  const teams = new Map<string, Map<string, number>>();
  for (const g of d.games) {
    if (g.playoff !== playoff || g.sides.length < 2) continue;
    for (const side of g.sides) {
      for (const p of side.players) {
        let a = lines.get(p.p);
        if (!a) {
          a = { player: p.p, season, team: '', gp: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tpm: 0, tpa: 0, fgm: 0, fga: 0, gs: 0, dd: 0 };
          lines.set(p.p, a);
          teams.set(p.p, new Map());
        }
        const [fgm, fga] = shot(p.fg);
        const [tpm, tpa] = shot(p.tp);
        a.gp += 1;
        a.pts += p.pts;
        a.reb += p.reb;
        a.ast += p.ast;
        a.stl += p.stl;
        a.blk += p.blk;
        a.fgm += fgm;
        a.fga += fga ?? fgm;
        a.tpm += tpm;
        a.tpa += tpa ?? tpm;
        a.gs += gameScore(p);
        if ([p.pts, p.reb, p.ast, p.stl, p.blk].filter((v) => v >= 10).length >= 2) a.dd += 1;
        const t = teams.get(p.p)!;
        t.set(side.team, (t.get(side.team) ?? 0) + 1);
      }
    }
  }
  for (const a of lines.values()) a.team = [...teams.get(a.player)!].sort((x, y) => y[1] - x[1])[0][0];
  return [...lines.values()];
}

/** The best `limit` seasons, best first. Ties share a rank, and everyone tied for the last spot is listed. */
function top(lines: Line[], value: (l: Line) => number, limit: number, shots?: (l: Line) => string): SeasonRecordRow[] {
  const all = lines
    .map((l) => ({ l, value: value(l) }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value || a.l.gp - b.l.gp || a.l.player.localeCompare(b.l.player));
  const rows: SeasonRecordRow[] = [];
  for (const [i, { l, value: v }] of all.entries()) {
    const rank = i && all[i - 1].value === v ? rows[i - 1].rank : i + 1;
    if (rank > limit) break;
    rows.push({ rank, player: l.player, season: l.season, team: l.team, gp: l.gp, value: v, ...(shots ? { shots: shots(l) } : {}) });
  }
  return rows;
}

/** Best single seasons in league history, one card per stat. */
export function seasonRecords(
  seasons: Record<SeasonKey, SeasonData>,
  { playoff, mode, limit = 5 }: { playoff: boolean; mode: SeasonRecordMode; limit?: number },
): SeasonRecordCard[] {
  const lines = SEASONS.flatMap((s) => {
    const min = mode === 'avg' ? averageMin(seasons[s], playoff) : 1;
    return seasonLines(seasons[s], s, playoff).filter((l) => l.gp >= min);
  });
  if (!lines.length) return [];

  const counting: [keyof Line & ('pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'tpm'), string][] = [
    ['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks'], ['tpm', '3s made'],
  ];
  if (mode === 'total') {
    return [
      ...counting.map(([k, title]) => ({ id: k, title, digits: 0, suffix: '', rows: top(lines, (l) => l[k], limit) })),
      { id: 'fgm', title: 'Field goals made', digits: 0, suffix: '', rows: top(lines, (l) => l.fgm, limit) },
      { id: 'dd', title: 'Double-doubles', digits: 0, suffix: '', rows: top(lines, (l) => l.dd, limit) },
    ];
  }
  return [
    ...counting.map(([k, title]) => ({ id: k, title: `${title} per game`, digits: 1, suffix: '', rows: top(lines, (l) => l[k] / l.gp, limit) })),
    { id: 'gs', title: 'Game Score', digits: 1, suffix: '', rows: top(lines, (l) => l.gs / l.gp, limit) },
    {
      id: 'fg', title: 'Field goal %', digits: 1, suffix: '%',
      rows: top(lines.filter((l) => l.fga / l.gp >= FG_ATTEMPTS), (l) => (100 * l.fgm) / l.fga, limit, (l) => `${l.fgm}/${l.fga}`),
    },
    {
      id: 'tp', title: '3-point %', digits: 1, suffix: '%',
      rows: top(lines.filter((l) => l.tpa / l.gp >= TP_ATTEMPTS), (l) => (100 * l.tpm) / l.tpa, limit, (l) => `${l.tpm}/${l.tpa}`),
    },
  ];
}
