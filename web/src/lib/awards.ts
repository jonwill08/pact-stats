import type { PlayerAvg, SeasonData, SeasonKey } from '../types';
import { fmt, shortTeam } from './format';
import { winPct } from './analytics';

export const CHAMPION: Partial<Record<SeasonKey, string>> = {
  s1: 'Team Tone',
  s2: 'Team EJ',
};

export interface RaceRow {
  name: string;
  value: string;
  sub: string;
}
export interface RaceCard {
  title: string;
  how: string;
  rows: RaceRow[];
}

/** Season 3 award race from published per-game numbers. Stat projection, not the league vote. */
export function awardRace(current: SeasonData, prior: SeasonData, priorPlayers: Set<string>, qa: number, qp: number): RaceCard[] {
  const elig = current.players.filter((p) => p.gp >= qa && p.gs != null);
  const st = Object.fromEntries(current.standings.map((t) => [t.team, t]));
  const priorBy = Object.fromEntries(prior.players.map((p) => [p.player, p]));
  const rec = (t: string) => {
    const x = st[t];
    return x ? `${x.w}–${x.l}` : '';
  };
  const line = (p: PlayerAvg, value: string, sub: string): RaceRow => ({
    name: p.player,
    value,
    sub: `${shortTeam(p.team)} · ${sub}`,
  });
  const mvp = elig
    .map((p) => ({ p, v: (p.gs || 0) + 4 * (winPct(st[p.team]) - 0.5) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3);
  const dpoy = elig
    .map((p) => ({ p, v: p.stl + p.blk + 0.25 * p.reb }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3);
  const matchup = elig
    .filter((p) => p.mpm != null)
    .slice()
    .sort((a, b) => (a.mpm || 0) - (b.mpm || 0))
    .slice(0, 3);
  const rookies = elig.filter((p) => !priorPlayers.has(p.player)).sort((a, b) => (b.gs || 0) - (a.gs || 0)).slice(0, 3);
  const mip = elig
    .filter((p) => priorBy[p.player] && priorBy[p.player].gp >= qp && priorBy[p.player].gs != null)
    .map((p) => ({ p, v: (p.gs || 0) - (priorBy[p.player].gs || 0), prev: priorBy[p.player].gs || 0 }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3);
  const byGs = elig.slice().sort((a, b) => (b.gs || 0) - (a.gs || 0));
  const card = (title: string, how: string, rows: RaceRow[]): RaceCard => ({ title, how, rows });
  return [
    card(
      'MVP',
      'Game Score per game, plus a boost for team record.',
      mvp.map(({ p, v }) => line(p, fmt(v), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast · ${rec(p.team)}`)),
    ),
    card(
      'Defensive Player of the Year',
      'Steals and blocks per game, plus a little credit for rebounds.',
      dpoy.map(({ p, v }) => line(p, fmt(v), `${fmt(p.stl)} stl · ${fmt(p.blk)} blk · ${fmt(p.reb)} reb`)),
    ),
    card(
      'Matchup defense',
      'Points a player’s matchups score compared with their own usual. Lower is better.',
      matchup.map((p) => line(p, (p.mpm || 0) > 0 ? `+${fmt(p.mpm)}` : fmt(p.mpm), `${p.mn} games · DRtg+ ${p.drp ?? '–'}`)),
    ),
    card(
      'Newcomer of the Year',
      'Best Game Score per game among players new to the league.',
      rookies.map((p) => line(p, fmt(p.gs), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast`)),
    ),
    card(
      'Most Improved',
      `Biggest jump in Game Score from last season (qualified both years: ${qp}+ then, ${qa}+ now).`,
      mip.map(({ p, v, prev }) => line(p, `${v >= 0 ? '+' : ''}${fmt(v)}`, `${fmt(prev)} → ${fmt(p.gs)} Game Score`)),
    ),
    card(
      'All-Pact 1st Team',
      'Top 5 by Game Score per game.',
      byGs.slice(0, 5).map((p) => line(p, fmt(p.gs), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast`)),
    ),
    card(
      'All-Pact 2nd Team',
      'Next 5 by Game Score per game.',
      byGs.slice(5, 10).map((p) => line(p, fmt(p.gs), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast`)),
    ),
  ];
}
