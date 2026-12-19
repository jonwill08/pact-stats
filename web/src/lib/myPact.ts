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
