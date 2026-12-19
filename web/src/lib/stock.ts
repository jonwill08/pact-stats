import type { Game, SeasonData, SeasonKey, TaggedGame } from '../types.ts';
import { SEASON_NAME } from '../types.ts';
import { gameLines } from './analytics.ts';
import { regularSeasonGames } from './awardRaces.ts';
import { gameScore, shortTeam } from './format.ts';
import { buildPowerBoard, type PowerBoard } from './powerRankings.ts';

/** Last-N vs prior-N. One logged game is never a trend. */
export const STOCK_WINDOW = 3;
export const STOCK_PRIOR = 3;
export const STOCK_MIN_GAMES = STOCK_WINDOW + STOCK_PRIOR;
export const PLAYER_GS_DELTA = 3.5;

export const STOCK_RULES =
  `Stock Up and Stock Down need ${STOCK_MIN_GAMES}+ logged regular-season games for a team or player. The last ${STOCK_WINDOW} games are compared with the ${STOCK_PRIOR} before that. At least two recent games must move in the same direction versus the prior average. Teams use margin (5+ point change); players use Game Score (3.5+).`;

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

function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function sustained(recent: number[], baseline: number, delta: number) {
  return recent.filter(v => (v - baseline) * delta > 0).length >= 2;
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

  const teamEntries: StockEntry[] = [];
  for (const row of power.rows) {
    const log = reg.flatMap(g => {
      const i = g.sides.findIndex(s => s.team === row.team);
      return i < 0 || g.sides.length !== 2 ? [] : [g.sides[i].pts - g.sides[1-i].pts];
    });
    if (log.length < STOCK_MIN_GAMES) continue;
    const recent = log.slice(-3);
    const prior = log.slice(-6, -3);
    const from = mean(prior), to = mean(recent), delta = to - from;
    if (Math.abs(delta) < 5 || !sustained(recent, from, delta)) continue;
    const direction = delta > 0 ? 'up' : 'down';
    teamEntries.push({
      kind: 'team', name: row.team, direction,
      sample: `3 games vs prior 3 · ${log.length} GP`,
      note: `${shortTeam(row.team)}'s point differential moved ${from.toFixed(1)} → ${to.toFixed(1)} per game over its last 3 games vs the 3 before that.`,
      delta,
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
    if (Math.abs(delta) < PLAYER_GS_DELTA || !sustained(recent.map(x => x.gs), mean(prior.map(x => x.gs)), delta)) continue;
    const direction: StockDirection = delta > 0 ? 'up' : 'down';
    const moved = { id: "gs" as const, label: "Game Score", from: mean(prior.map(x => x.gs)), to: mean(recent.map(x => x.gs)) };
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
    [teamEntries, playerEntries].flatMap(entries => entries.filter(e => e.direction === dir)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).slice(0, 3));

  return {
    season,
    ready: true,
    reason: STOCK_RULES,
    up: pick('up'),
    down: pick('down'),
    rules,
  };
}
