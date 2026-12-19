import type { Game, SeasonData, SeasonKey, TaggedGame } from '../types.ts';
import { SEASON_NAME } from '../types.ts';
import { gameLines } from './analytics.ts';
import { regularSeasonGames } from './awardRaces.ts';
import { gameScore, shortTeam } from './format.ts';
import { buildPowerBoard, rankPrefix, type PowerBoard } from './powerRankings.ts';

/** Last-N vs prior-N. One logged game is never a trend. */
export const STOCK_WINDOW = 3;
export const STOCK_PRIOR = 3;
export const STOCK_MIN_GAMES = STOCK_WINDOW + STOCK_PRIOR;
export const PLAYER_GS_DELTA = 3.5;
export const TEAM_SCORE_DELTA = 0.22;
export const TEAM_RANK_SPOTS = 2;

export const STOCK_RULES =
  `Stock Up and Stock Down need ${STOCK_MIN_GAMES}+ logged regular-season games for a team or player. The last ${STOCK_WINDOW} games are compared with the ${STOCK_PRIOR} before that. A one-game spike is not a trend.`;

export type StockDirection = 'up' | 'down';

export interface StockEntry {
  kind: 'team' | 'player';
  name: string;
  team?: string;
  direction: StockDirection;
  sample: string;
  note: string;
  delta: number;
}

export interface StockBoard {
  season: SeasonKey;
  ready: boolean;
  reason: string;
  up: StockEntry[];
  down: StockEntry[];
  rules: string;
}

function playerGames(games: Game[], name: string) {
  const out: { gs: number; pts: number; reb: number; ast: number; team: string; w: boolean }[] = [];
  for (const g of games) {
    if (!g.full || g.sides.length < 2) continue;
    for (let i = 0; i < 2; i++) {
      const p = g.sides[i].players.find((x) => x.p === name);
      if (!p || p.note === 'Graded out') continue;
      out.push({
        gs: gameScore(p),
        pts: p.pts,
        reb: p.reb,
        ast: p.ast,
        team: g.sides[i].team,
        w: g.sides[i].pts > g.sides[1 - i].pts,
      });
    }
  }
  return out;
}

function playerMover(recent: ReturnType<typeof playerGames>, prior: ReturnType<typeof playerGames>) {
  const keys = [
    { id: 'gs' as const, label: 'Game Score' },
    { id: 'pts' as const, label: 'points' },
    { id: 'reb' as const, label: 'rebounds' },
    { id: 'ast' as const, label: 'assists' },
  ];
  return keys
    .map((k) => {
      const from = mean(prior.map((x) => x[k.id]));
      const to = mean(recent.map((x) => x[k.id]));
      return { ...k, from, to, delta: to - from };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
}

function teamMover(
  row: { rank: number; score: number; form: string; record: string; components: { net: number; margin: number } },
  prev: { rank: number; score: number; form: string; components: { net: number; margin: number } },
) {
  const bits = [
    { label: 'reconstructed rank', from: String(prev.rank), to: String(row.rank), abs: Math.abs(prev.rank - row.rank) },
    { label: 'ranking score', from: prev.score.toFixed(2), to: row.score.toFixed(2), abs: Math.abs(row.score - prev.score) },
    { label: 'net rating', from: prev.components.net.toFixed(1), to: row.components.net.toFixed(1), abs: Math.abs(row.components.net - prev.components.net) },
    { label: 'point differential', from: prev.components.margin.toFixed(1), to: row.components.margin.toFixed(1), abs: Math.abs(row.components.margin - prev.components.margin) },
  ];
  return bits.sort((a, b) => b.abs - a.abs)[0];
}

function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function playerNote(
  name: string,
  direction: StockDirection,
  moved: { id: 'gs' | 'pts' | 'reb' | 'ast'; label: string; from: number; to: number },
) {
  const from = moved.from.toFixed(1);
  const to = moved.to.toFixed(1);
  const span = `over the last ${STOCK_WINDOW} logged games vs the ${STOCK_PRIOR} before that`;
  if (moved.id === 'pts') {
    return direction === 'up'
      ? `${name} is scoring ${to} over the last ${STOCK_WINDOW} logged games after ${from} over the ${STOCK_PRIOR} before that.`
      : `${name}'s scoring dropped ${from} → ${to} ${span}.`;
  }
  if (moved.id === 'reb') {
    return `${name}'s rebounds ${direction === 'up' ? 'climbed' : 'fell'} ${from} → ${to} ${span}.`;
  }
  if (moved.id === 'ast') {
    return `${name}'s assists ${direction === 'up' ? 'climbed' : 'fell'} ${from} → ${to} ${span}.`;
  }
  return `${name}'s Game Score ${direction === 'up' ? 'jumped' : 'slid'} ${from} → ${to} ${span}.`;
}

export function buildStockBoard(season: SeasonKey, seasons: Record<SeasonKey, SeasonData>, board?: PowerBoard): StockBoard {
  const rules = STOCK_RULES;
  const reg = regularSeasonGames(seasons[season].games);
  const power = board ?? buildPowerBoard(season, seasons);
  if (reg.length < STOCK_MIN_GAMES) {
    return {
      season,
      ready: false,
      reason: `${SEASON_NAME[season]} has ${reg.length} logged regular-season game${reg.length === 1 ? '' : 's'}. ${STOCK_RULES}`,
      up: [],
      down: [],
      rules,
    };
  }

  const before = rankPrefix(seasons, season, reg.slice(0, -STOCK_WINDOW));
  const midBoard = rankPrefix(seasons, season, reg.slice(0, -1));
  const now = power.rows;
  const teamEntries: StockEntry[] = [];
  for (const row of now) {
    if (row.gp < STOCK_MIN_GAMES) continue;
    const prev = before.find((p) => p.team === row.team);
    if (!prev) continue;
    const rankDelta = (prev.rank ?? row.rank) - row.rank;
    const scoreDelta = row.score - prev.score;
    const trendRank = Math.abs(rankDelta) >= TEAM_RANK_SPOTS;
    const trendScore = Math.abs(scoreDelta) >= TEAM_SCORE_DELTA;
    if (!trendRank && !trendScore) continue;
    const mid = midBoard.find((p) => p.team === row.team);
    const oneGame = mid ? row.score - mid.score : scoreDelta;
    if (Math.abs(scoreDelta) > 1e-9 && Math.abs(oneGame) / Math.abs(scoreDelta) >= 0.9 && Math.abs(rankDelta) < TEAM_RANK_SPOTS) {
      continue;
    }
    const direction: StockDirection = rankDelta > 0 || (rankDelta === 0 && scoreDelta > 0) ? 'up' : 'down';
    if (direction === 'up' && scoreDelta < 0 && rankDelta <= 0) continue;
    if (direction === 'down' && scoreDelta > 0 && rankDelta >= 0) continue;
    const moved = teamMover(row, prev);
    const verb = direction === 'up' ? 'jumped' : 'slipped';
    teamEntries.push({
      kind: 'team',
      name: row.team,
      direction,
      sample: `${STOCK_WINDOW} games vs prior ${STOCK_PRIOR} · ${row.gp} GP`,
      note: `${shortTeam(row.team)} ${verb} because ${moved.label} moved ${moved.from} → ${moved.to} (${row.record}, last ${STOCK_WINDOW} ${row.form}).`,
      delta: scoreDelta,
    });
  }

  const tagged: TaggedGame[] = reg.map((g) => ({ ...g, season }));
  const lines = gameLines(tagged, false);
  const names = [...new Set(lines.map((l) => l.n))];
  const playerEntries: StockEntry[] = [];
  for (const name of names) {
    const log = playerGames(reg, name);
    if (log.length < STOCK_MIN_GAMES) continue;
    const recent = log.slice(-STOCK_WINDOW);
    const prior = log.slice(-STOCK_MIN_GAMES, -STOCK_WINDOW);
    const delta = mean(recent.map((x) => x.gs)) - mean(prior.map((x) => x.gs));
    if (Math.abs(delta) < PLAYER_GS_DELTA) continue;
    const direction: StockDirection = delta > 0 ? 'up' : 'down';
    const moved = playerMover(recent, prior);
    playerEntries.push({
      kind: 'player',
      name,
      team: recent[recent.length - 1]?.team,
      direction,
      sample: `${STOCK_WINDOW} games vs prior ${STOCK_PRIOR} · ${log.length} GP`,
      note: playerNote(name, direction, moved),
      delta,
    });
  }

  const pick = (dir: StockDirection) =>
    [...teamEntries, ...playerEntries]
      .filter((e) => e.direction === dir)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 6);

  return {
    season,
    ready: true,
    reason: STOCK_RULES,
    up: pick('up'),
    down: pick('down'),
    rules,
  };
}
