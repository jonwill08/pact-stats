import type { Game, PlayerAvg, SeasonKey } from '../types.ts';

export interface Archetype {
  name: string;
  why: string;
}

export interface ScoutNote {
  label: string;
  detail: string;
}

export interface Rival {
  player: string;
  games: number;
  wins: number;
  losses: number;
  pts: number;
}

const STATS: { key: keyof PlayerAvg; label: string; higher: boolean }[] = [
  { key: 'pts', label: 'scoring', higher: true },
  { key: 'reb', label: 'rebounding', higher: true },
  { key: 'ast', label: 'playmaking', higher: true },
  { key: 'stl', label: 'steals', higher: true },
  { key: 'blk', label: 'rim protection', higher: true },
  { key: 'to', label: 'turnovers', higher: false },
  { key: 'fg', label: 'field-goal shooting', higher: true },
  { key: 'tp', label: 'three-point shooting', higher: true },
];

function num(player: PlayerAvg, key: keyof PlayerAvg) {
  const value = player[key];
  return typeof value === 'number' ? value : null;
}

function place(pool: PlayerAvg[], player: PlayerAvg, key: keyof PlayerAvg, higher: boolean) {
  const mine = num(player, key);
  if (mine == null) return null;
  const values = pool.map((row) => num(row, key)).filter((value): value is number => value != null);
  if (!values.length) return null;
  const better = values.filter((value) => (higher ? value > mine : value < mine)).length;
  return { place: better + 1, of: values.length, pct: better / values.length };
}

export function archetype(player: PlayerAvg, pool: PlayerAvg[]): Archetype | null {
  if (!pool.some((row) => row.player === player.player)) return null;
  const rank = (key: keyof PlayerAvg, higher = true) => place(pool, player, key, higher)?.pct ?? 1;
  const scoring = rank('pts');
  const boards = rank('reb');
  const passing = rank('ast');
  const steals = rank('stl');
  const blocks = rank('blk');
  const threes = rank('tp');
  const defense = Math.min(steals, blocks);
  if (scoring <= 0.25 && defense <= 0.35) return { name: 'Two-way scorer', why: 'Scores near the top of the league and also ranks high in steals or blocks.' };
  if (passing <= 0.2 && scoring > 0.35) return { name: 'Floor general', why: 'Creates more than he scores, relative to the rest of the league.' };
  if (boards <= 0.2 && blocks <= 0.35) return { name: 'Paint anchor', why: 'Wins the glass and protects the rim.' };
  if (boards <= 0.2) return { name: 'Glass cleaner', why: 'Rebounding is the clearest part of the line.' };
  if (threes <= 0.2 && scoring <= 0.4) return { name: 'Spacer', why: 'Three-point shooting carries the scoring.' };
  if (scoring <= 0.2) return { name: 'Primary scorer', why: 'Scoring is the top of the line.' };
  if (steals <= 0.2) return { name: 'Disruptor', why: 'Steals stand out more than the rest of the line.' };
  if (blocks <= 0.2) return { name: 'Rim protector', why: 'Blocks stand out more than the rest of the line.' };
  return { name: 'Two-way role', why: 'No single stat separates him from the qualified field.' };
}

export function scoutReport(player: PlayerAvg, pool: PlayerAvg[]): ScoutNote[] {
  const notes: ScoutNote[] = [];
  const ranked = STATS.map((stat) => {
    const spot = place(pool, player, stat.key, stat.higher);
    return spot ? { ...stat, ...spot, value: num(player, stat.key)! } : null;
  }).filter((row): row is NonNullable<typeof row> => !!row);
  const strengths = ranked.filter((row) => row.place <= Math.max(3, Math.ceil(row.of * 0.25))).sort((a, b) => a.place - b.place).slice(0, 3);
  const holes = ranked.filter((row) => row.place > row.of * 0.7).sort((a, b) => b.place - a.place).slice(0, 2);
  for (const row of strengths) notes.push({ label: `Strength · ${row.label}`, detail: `${row.value.toFixed(1)} · ${row.place} of ${row.of}` });
  for (const row of holes) notes.push({ label: `Watch · ${row.label}`, detail: `${row.value.toFixed(1)} · ${row.place} of ${row.of}` });
  if (player.mpm != null) {
    notes.push({
      label: player.mpm < 0 ? 'Matchup' : 'Matchup leak',
      detail: player.mpm < 0 ? `Holds his matchup ${Math.abs(player.mpm).toFixed(1)} points under that player's usual.` : `His matchup scores ${player.mpm.toFixed(1)} over that player's usual.`,
    });
  }
  return notes;
}

export function rivalries(games: { season: SeasonKey; game: Game }[], name: string, limit = 5): Rival[] {
  const rows = new Map<string, Rival & { ptsTotal: number }>();
  for (const { game } of games) {
    if (!game.full || game.sides.length !== 2) continue;
    const side = game.sides.findIndex((entry) => entry.players.some((player) => player.p === name));
    if (side < 0) continue;
    const mine = game.sides[side];
    const other = game.sides[1 - side];
    if (!mine.players.some((player) => player.p === name) || !other) continue;
    const won = mine.pts > other.pts;
    for (const opponent of other.players) {
      if (!opponent.p || opponent.p === name) continue;
      const row = rows.get(opponent.p) || { player: opponent.p, games: 0, wins: 0, losses: 0, pts: 0, ptsTotal: 0 };
      row.games += 1;
      row.wins += won ? 1 : 0;
      row.losses += won ? 0 : 1;
      row.ptsTotal += opponent.pts;
      row.pts = row.ptsTotal / row.games;
      rows.set(opponent.p, row);
    }
  }
  return [...rows.values()]
    .filter((row) => row.games >= 2)
    .sort((a, b) => b.games - a.games || b.wins - a.wins || a.player.localeCompare(b.player))
    .slice(0, limit)
    .map(({ ptsTotal: _pts, ...row }) => row);
}
