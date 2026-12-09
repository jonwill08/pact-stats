/**
 * Pairs who shared a side. Graded-out lines are skipped, the same way playoff
 * runs skip them. Combined Game Score uses full games only.
 *
 * The floor is 8 games together. Below that, a short unbeaten run (there are
 * 4–0 and 5–0 pairs) would outrank duos with a much longer sample. Eight still
 * leaves a board in every season.
 */
export const DUO_MIN_GAMES = 8;

export interface DuoPlayer {
  p: string;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fg: string;
  ft: string;
  note?: string;
}

export interface DuoGame {
  full: boolean;
  sides: { pts: number; players: DuoPlayer[] }[];
}

export interface DuoRow {
  a: string;
  b: string;
  gp: number;
  w: number;
  l: number;
  winPct: number;
  /** Average of the two Game Scores. Null when they have no full games together. */
  gs: number | null;
  /** Average team point margin while they shared the floor. */
  margin: number;
}

/** Same formula as format.gameScore / compute2._gs. */
export function duoGameScore(p: Pick<DuoPlayer, 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'fg' | 'ft'>): number {
  const [fm, fa0] = shot(p.fg);
  const [ftm, f0] = shot(p.ft);
  const fa = fa0 || 0;
  const fta = f0 === null ? ftm : f0;
  return p.pts + 0.4 * fm - 0.7 * fa - 0.4 * (fta - ftm) + 0.5 * p.reb + p.stl + 0.7 * p.ast + 0.7 * p.blk - p.to;
}

function shot(s: string | undefined): [number, number | null] {
  const [a, b] = String(s ?? '0/0').split('/');
  return [+a || 0, b === '?' || b === undefined ? null : +b];
}

/** Win percentage, then combined Game Score, then games played. */
export function compareDuos(a: DuoRow, b: DuoRow): number {
  return b.winPct - a.winPct || (b.gs ?? -Infinity) - (a.gs ?? -Infinity) || b.gp - a.gp || a.a.localeCompare(b.a) || a.b.localeCompare(b.b);
}

export function bestDuos(games: DuoGame[], floor = DUO_MIN_GAMES): DuoRow[] {
  type Acc = { gp: number; w: number; margin: number; gs: number; full: number };
  const map = new Map<string, Acc>();
  for (const g of games) {
    if (g.sides.length < 2) continue;
    g.sides.forEach((side, si) => {
      const opp = g.sides[1 - si];
      if (!opp) return;
      const played = side.players.filter((p) => p.note !== 'Graded out' && p.p);
      const by = new Map<string, DuoPlayer>();
      for (const p of played) if (!by.has(p.p)) by.set(p.p, p);
      const names = [...by.keys()].sort();
      const won = side.pts > opp.pts;
      const margin = side.pts - opp.pts;
      for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
          const key = `${names[i]}\0${names[j]}`;
          const acc = map.get(key) ?? { gp: 0, w: 0, margin: 0, gs: 0, full: 0 };
          acc.gp++;
          if (won) acc.w++;
          acc.margin += margin;
          if (g.full) {
            const pa = by.get(names[i]);
            const pb = by.get(names[j]);
            if (pa && pb) {
              acc.gs += duoGameScore(pa) + duoGameScore(pb);
              acc.full++;
            }
          }
          map.set(key, acc);
        }
      }
    });
  }
  const rows: DuoRow[] = [];
  for (const [key, acc] of map) {
    if (acc.gp < floor) continue;
    const [a, b] = key.split('\0');
    rows.push({
      a,
      b,
      gp: acc.gp,
      w: acc.w,
      l: acc.gp - acc.w,
      winPct: acc.w / acc.gp,
      gs: acc.full ? acc.gs / acc.full : null,
      margin: acc.margin / acc.gp,
    });
  }
  rows.sort(compareDuos);
  return rows;
}

export function topTeammates(rows: DuoRow[], name: string, n = 3): { teammate: string; row: DuoRow }[] {
  return rows
    .filter((r) => r.a === name || r.b === name)
    .slice(0, n)
    .map((row) => ({ teammate: row.a === name ? row.b : row.a, row }));
}
