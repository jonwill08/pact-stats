import type { SeasonKey } from '../types';

/** Counting stats that get career milestone marks. Graded-out lines are skipped. */
export type MilestoneStat = 'pts' | 'reb' | 'ast' | 'stl' | 'blk';

export interface MilestoneMark {
  stat: MilestoneStat;
  label: string;
  /** Round numbers that match this league's career totals. */
  marks: number[];
}

/**
 * Chosen from the real career distribution (regular season and playoffs, graded-out lines out).
 * Points top out at 706, so 750 and 1000 are the live chase. Rebounds top out at 323, so 500
 * is the next rung after 250. Assists top out at 235, so the ladder stops at 250. Steals already
 * have a 100 club. Blocks top out at 76, so 75 is the top rung instead of 100.
 */
export const MILESTONE_MARKS: MilestoneMark[] = [
  { stat: 'pts', label: 'points', marks: [250, 500, 750, 1000] },
  { stat: 'reb', label: 'rebounds', marks: [100, 250, 500] },
  { stat: 'ast', label: 'assists', marks: [100, 200, 250] },
  { stat: 'stl', label: 'steals', marks: [25, 50, 100] },
  { stat: 'blk', label: 'blocks', marks: [25, 50, 75] },
];

/** Still this fraction (or less) of the next mark away. */
export const CLOSE_FRACTION = 0.1;

const SEASON_ORDER: Record<SeasonKey, number> = { s1: 0, s2: 1, s3: 2 };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export interface MilestoneGame {
  key: string;
  label: string;
  date?: string;
  playoff: boolean;
  sides: { players: { p: string; pts: number; reb: number; ast: number; stl: number; blk: number; note?: string }[] }[];
}

export interface MilestoneCrossing {
  player: string;
  stat: MilestoneStat;
  label: string;
  mark: number;
  total: number;
  season: SeasonKey;
  gameKey: string;
  gameLabel: string;
  date: string | null;
  /** Lower numbers happened earlier. */
  order: number;
}

export interface ClosingIn {
  player: string;
  stat: MilestoneStat;
  label: string;
  mark: number;
  total: number;
  gp: number;
  /** Share of the mark still left. Smaller is closer. */
  gap: number;
  /** Games left at the career per-game pace. */
  games: number;
}

export interface MilestoneBoard {
  closing: ClosingIn[];
  /** Every player's next mark, closest first. Not limited to the 10% window. */
  next: ClosingIn[];
  log: MilestoneCrossing[];
}

interface Tagged extends MilestoneGame {
  season: SeasonKey;
  index: number;
}

function monthDay(date: string | undefined): number | null {
  if (!date) return null;
  const m = /^([A-Za-z]+)\s+(\d{1,2})$/.exec(date.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
  if (month < 0) return null;
  return month * 32 + Number(m[2]);
}

/** Season order, then date, then the order the games were logged. */
export function orderedGames(groups: { season: SeasonKey; games: MilestoneGame[] }[], regularOnly: boolean): Tagged[] {
  const rows: Tagged[] = [];
  for (const group of groups) {
    group.games.forEach((g, index) => {
      if (regularOnly && g.playoff) return;
      rows.push({ ...g, season: group.season, index });
    });
  }
  rows.sort((a, b) => {
    const season = SEASON_ORDER[a.season] - SEASON_ORDER[b.season];
    if (season) return season;
    const da = monthDay(a.date);
    const db = monthDay(b.date);
    if (da != null && db != null && da !== db) return da - db;
    if (da != null && db == null) return 1;
    if (da == null && db != null) return -1;
    return a.index - b.index;
  });
  return rows;
}

/** Games still needed at this pace. Null when the player has not scored the stat at all. */
export function gamesAtPace(total: number, gp: number, mark: number): number | null {
  if (gp <= 0 || total <= 0 || mark <= total) return total > 0 && mark <= total ? 0 : null;
  return ((mark - total) / total) * gp;
}

export function careerMilestones(
  groups: { season: SeasonKey; games: MilestoneGame[] }[],
  regularOnly = false,
  marks: MilestoneMark[] = MILESTONE_MARKS,
  close = CLOSE_FRACTION,
): MilestoneBoard {
  const games = orderedGames(groups, regularOnly);
  const totals = new Map<string, Record<MilestoneStat, number>>();
  const gp = new Map<string, number>();
  const log: MilestoneCrossing[] = [];
  let order = 0;
  for (const g of games) {
    for (const side of g.sides) {
      for (const p of side.players) {
        if (p.note === 'Graded out') continue;
        const row = totals.get(p.p) ?? { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0 };
        const prev = { ...row };
        row.pts += p.pts;
        row.reb += p.reb;
        row.ast += p.ast;
        row.stl += p.stl;
        row.blk += p.blk;
        totals.set(p.p, row);
        gp.set(p.p, (gp.get(p.p) ?? 0) + 1);
        for (const spec of marks) {
          for (const mark of spec.marks) {
            if (prev[spec.stat] < mark && row[spec.stat] >= mark) {
              log.push({
                player: p.p,
                stat: spec.stat,
                label: spec.label,
                mark,
                total: row[spec.stat],
                season: g.season,
                gameKey: g.key,
                gameLabel: g.label,
                date: g.date ?? null,
                order: order++,
              });
            }
          }
        }
      }
    }
  }
  const next: ClosingIn[] = [];
  for (const [player, row] of totals) {
    const played = gp.get(player) ?? 0;
    for (const spec of marks) {
      const total = row[spec.stat];
      const mark = spec.marks.find((m) => m > total);
      if (mark == null) continue;
      const gap = (mark - total) / mark;
      const gamesLeft = gamesAtPace(total, played, mark);
      if (gamesLeft == null) continue;
      next.push({ player, stat: spec.stat, label: spec.label, mark, total, gp: played, gap, games: gamesLeft });
    }
  }
  next.sort((a, b) => a.gap - b.gap || a.games - b.games || a.player.localeCompare(b.player) || a.stat.localeCompare(b.stat));
  const closing = next.filter((c) => c.gap <= close);
  log.sort((a, b) => b.order - a.order);
  return { closing, next, log };
}

/** The nearest chases for one player, used on the player page. */
export function playerChases(board: MilestoneBoard, name: string, limit = 2): ClosingIn[] {
  return board.next.filter((c) => c.player === name).slice(0, limit);
}

export function milestoneLadder(): string {
  return MILESTONE_MARKS.map((m) => `${m.label} ${m.marks.join('/')}`).join(', ');
}
