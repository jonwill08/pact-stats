import type { Game } from '../types.ts';

export const preferenceKey = 'pact.favorites.v1';
export function preferences(raw: string | null, players: string[], teams: string[]) {
  let data;
  try { data = JSON.parse(raw || '{}'); } catch { data = {}; }
  return {
    player: players.find(p => p === data?.player) ?? '',
    team: teams.find(t => t === data?.team) ?? '',
  };
}

export function recentGames(games: Game[], player: string, team: string) {
  return games.filter(g => g.sides.some(s => (team && s.team === team) ||
    (player && s.players.some(p => p.p === player)))).slice(-5).reverse();
}

import type { Consts, PlayerAvg, SeasonData, SeasonKey, Tx } from '../types.ts';
import { SEASONS } from '../types.ts';

// Resolve the signed player by canonical gamertag. Ambiguous active sheets
// are surfaced as a conflict, and a historical team never proves membership.
export function playerMembership(consts: Consts, player: string) {
  const deals = player ? consts.CONTRACTS4.flatMap(sheet => sheet.rows
    .filter(row => row[1] === player && !/^(gone|cut|released|waived)$/i.test(row[0].trim()))
    .map(row => ({sheet, row}))) : [];
  const captainTeams = player ? Object.entries(consts.CAPT3).filter(([,tag]) => tag === player).map(([team])=>team) : [];
  const teams = [...new Set([...deals.map(d=>d.sheet.team), ...captainTeams])];
  return {team: teams.length === 1 ? teams[0] : '', deal: deals.length === 1 && teams.length === 1 ? deals[0] : null,
    captain: teams.length === 1 && captainTeams.includes(teams[0]), conflict: teams.length > 1 || deals.length > 1,
    freeAgent: !!player && consts.FREE_AGENTS.some(row=>row[1] === player)};
}

export function latestStats(seasons: Record<SeasonKey, SeasonData>, selected: SeasonKey, player: string) {
  for (const season of SEASONS.slice(0, SEASONS.indexOf(selected)+1).reverse()) {
    const row = seasons[season].players.find(p=>p.player === player && p.gp > 0);
    if (row) return {season,row};
  }
  return null;
}

export function qualifiedRank(players: PlayerAvg[], player: string, metric: 'pts'|'reb'|'ast'|'gs', min: number) {
  const pool = players.filter(p=>p.gp >= min && p[metric] != null && Number.isFinite(p[metric]));
  const p = pool.find(p=>p.player === player);
  if (!p) return null;
  return 1 + pool.filter(other=>other[metric]! > p[metric]!).length;
}

export function performanceGames(data: SeasonData, player: string) {
  return data.games.filter(g=>g.full && g.sides.some(s=>s.players.some(p=>p.p===player && p.note!=='Graded out')))
    .sort((a,b)=>a.id-b.id).slice(-8).map(g=>{
      const side = g.sides.find(s=>s.players.some(p=>p.p===player && p.note!=='Graded out'))!;
      const line = side.players.find(p=>p.p===player && p.note!=='Graded out')!;
      return {g, side, line, opponent:g.sides.find(s=>s!==side)};
    });
}

// Snapshot moves identify players by a stable public player ID. Their display
// text may be a sentence, not a gamertag; never use substring matching for identity.
export function activityFor(moves:Tx[],player:string,team:string,liveId?:string){
  return moves.filter(tx=>(!!player&&(tx.player_id!==undefined?!!liveId&&tx.player_id===liveId:tx.who.includes(player)))||(!!team&&tx.team===team)).slice(-5).reverse();
}
