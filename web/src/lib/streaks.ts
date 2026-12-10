import { CURRENT, type BoxPlayer, type SeasonKey } from '../types.ts';
import { gameScore } from './format.ts';

/**
 * Streaks. Pure logic, no React. Games come in the order they were logged: array order inside a
 * season, seasons in order. Games with `full === false` are skipped. A player line with note
 * 'Graded out' is skipped for that player only (it neither extends nor breaks his streaks) and
 * never touches team win/loss streaks.
 *
 * Player streaks chain across seasons. Team streaks reset every season (teams are redrafted, so
 * "Team Mace" in S2 is a different roster than in S3). Ties break both win and loss streaks.
 */

export type StreakTypeId = 'pts15' | 'dd' | 'ast10' | 'reb10' | 'gs15' | 'low8' | 'win' | 'loss';
export type StreakKind = 'player' | 'team';

export interface StreakType {
  id: StreakTypeId;
  label: string;
  kind: StreakKind;
  /** 'cold' streaks are bad news (low scoring, losing). */
  tone: 'hot' | 'cold';
  /** Plain-English condition, for a Python port to mirror. */
  rule: string;
  /** Player types only. */
  test?: (p: BoxPlayer) => boolean;
  /** Team types only. */
  result?: 'W' | 'L';
}

const tens = (p: BoxPlayer) => [p.pts, p.reb, p.ast, p.stl, p.blk].filter((v) => v >= 10).length;

export const STREAK_TYPES: StreakType[] = [
  { id: 'pts15', label: '15+ points', kind: 'player', tone: 'hot', rule: 'pts >= 15', test: (p) => p.pts >= 15 },
  { id: 'dd', label: 'double-doubles', kind: 'player', tone: 'hot', rule: 'at least two of pts/reb/ast/stl/blk >= 10', test: (p) => tens(p) >= 2 },
  { id: 'ast10', label: '10+ assists', kind: 'player', tone: 'hot', rule: 'ast >= 10', test: (p) => p.ast >= 10 },
  { id: 'reb10', label: '10+ rebounds', kind: 'player', tone: 'hot', rule: 'reb >= 10', test: (p) => p.reb >= 10 },
  { id: 'gs15', label: 'Game Score 15+', kind: 'player', tone: 'hot', rule: 'format.gameScore >= 15', test: (p) => gameScore(p) >= 15 },
  { id: 'low8', label: 'under 8 points', kind: 'player', tone: 'cold', rule: 'pts < 8', test: (p) => p.pts < 8 },
  { id: 'win', label: 'wins in a row', kind: 'team', tone: 'hot', rule: 'team score > opponent score', result: 'W' },
  { id: 'loss', label: 'losses in a row', kind: 'team', tone: 'cold', rule: 'team score < opponent score', result: 'L' },
];

/**
 * Active display thresholds. Hot streaks show from 2 games: one good game is not a streak, and
 * 3+ would hide most of them in a league this size. Cold streaks and losing streaks show from 3,
 * because a bad night or a single loss happens to everybody.
 */
export const MIN_SHOW = 2;
export const MIN_SHOW_COLD = 3;

export function minShow(id: StreakTypeId) {
  return STREAK_TYPES.find((t) => t.id === id)?.tone === 'cold' ? MIN_SHOW_COLD : MIN_SHOW;
}

export interface StreakGame {
  key: string;
  label: string;
  full?: boolean;
  sides: { team: string; pts: number; players: BoxPlayer[] }[];
}

export interface StreakGroup {
  season: SeasonKey;
  games: StreakGame[];
}

export interface GameRef {
  season: SeasonKey;
  key: string;
  label: string;
}

export interface Streak {
  type: StreakTypeId;
  kind: StreakKind;
  who: string;
  startSeason: SeasonKey;
  endSeason: SeasonKey;
  length: number;
  active: boolean;
  start: GameRef;
  end: GameRef;
  /** The game that ended it. Null while active. */
  snappedIn: GameRef | null;
  /** Team streaks only: the opponent in the game that ended it. Null while active. */
  snappedBy: string | null;
  /** Position of the last counted game in the logged order. Used to sort ties by recency. */
  order: number;
}

export interface StreakOptions {
  scope?: 'season' | 'all';
  currentSeason?: SeasonKey;
}

interface Open {
  type: StreakType;
  who: string;
  length: number;
  start: GameRef;
  end: GameRef;
  order: number;
}

export function computeStreaks(groups: StreakGroup[], opts: StreakOptions = {}): Streak[] {
  const current = opts.currentSeason ?? CURRENT;
  const out: Streak[] = [];
  const playerTypes = STREAK_TYPES.filter((t) => t.kind === 'player');
  const teamTypes = STREAK_TYPES.filter((t) => t.kind === 'team');

  const finish = (o: Open, snappedIn: GameRef | null, snappedBy: string | null, lastSeason: SeasonKey) => {
    out.push({
      type: o.type.id, kind: o.type.kind, who: o.who,
      startSeason: o.start.season, endSeason: o.end.season,
      length: o.length, active: snappedIn === null && lastSeason === current && o.end.season === current,
      start: o.start, end: o.end, snappedIn, snappedBy, order: o.order,
    });
  };

  // Player state spans every group passed in. Value: open streak per type, plus last season seen.
  const players = new Map<string, { open: Map<StreakTypeId, Open>; last: SeasonKey }>();
  let order = 0;

  for (const group of groups) {
    // Team state resets with each group's season. Scope 'season' just means one group.
    const teams = new Map<string, { open: Map<StreakTypeId, Open>; last: SeasonKey }>();
    for (const g of group.games) {
      if (g.full === false) continue;
      order++;
      const ref: GameRef = { season: group.season, key: g.key, label: g.label };

      for (let si = 0; si < g.sides.length; si++) {
        const side = g.sides[si];
        const opp = g.sides[1 - si];

        if (opp) {
          const res: 'W' | 'L' | 'T' = side.pts > opp.pts ? 'W' : side.pts < opp.pts ? 'L' : 'T';
          const st = teams.get(side.team) ?? { open: new Map(), last: group.season };
          teams.set(side.team, st);
          st.last = group.season;
          for (const t of teamTypes) {
            const cur = st.open.get(t.id);
            if (res === t.result) {
              if (cur) { cur.length++; cur.end = ref; cur.order = order; }
              else st.open.set(t.id, { type: t, who: side.team, length: 1, start: ref, end: ref, order });
            } else if (cur) {
              finish(cur, ref, opp.team, group.season);
              st.open.delete(t.id);
            }
          }
        }

        for (const p of side.players) {
          if (p.note === 'Graded out') continue;
          const st = players.get(p.p) ?? { open: new Map(), last: group.season };
          players.set(p.p, st);
          st.last = group.season;
          for (const t of playerTypes) {
            const cur = st.open.get(t.id);
            if (t.test!(p)) {
              if (cur) { cur.length++; cur.end = ref; cur.order = order; }
              else st.open.set(t.id, { type: t, who: p.p, length: 1, start: ref, end: ref, order });
            } else if (cur) {
              finish(cur, ref, null, st.last);
              st.open.delete(t.id);
            }
          }
        }
      }
    }
    // Team streaks still open at the end of the season. Only the current season can be active.
    for (const st of teams.values()) for (const o of st.open.values()) finish(o, null, null, st.last);
  }
  for (const st of players.values()) for (const o of st.open.values()) finish(o, null, null, st.last);
  return out;
}

const byLength = (a: Streak, b: Streak) => b.length - a.length || b.order - a.order || a.who.localeCompare(b.who);

/** Open streaks long enough to show. `minLength` overrides the per-type thresholds. */
export function activeStreaks(all: Streak[], opts: { minLength?: number } = {}): Streak[] {
  return all
    .filter((s) => s.active && s.length >= (opts.minLength ?? minShow(s.type)))
    .sort(byLength);
}

/** Longest streaks per type, active ones included and flagged. Length desc, then most recent. */
export function recordStreaks(all: Streak[], perType = 5): Record<StreakTypeId, Streak[]> {
  const out = {} as Record<StreakTypeId, Streak[]>;
  for (const t of STREAK_TYPES) out[t.id] = all.filter((s) => s.type === t.id).sort(byLength).slice(0, perType);
  return out;
}
