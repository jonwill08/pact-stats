import type { SeasonData, SeasonKey, TaggedGame } from '../types';
import { gameScore, shot } from './format';

export interface CareerRow {
  n: string;
  gp: number;
  w: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  gs: number;
  seasons: SeasonKey[];
  team: string;
}

export function career(games: TaggedGame[]): CareerRow[] {
  const m = new Map<string, CareerRow & { tc: Record<string, number>; seas: Set<SeasonKey> }>();
  for (const g of games) {
    g.sides.forEach((s, i) => {
      const o = g.sides[1 - i];
      if (!o) return;
      const won = s.pts > o.pts;
      for (const p of s.players) {
        let a = m.get(p.p);
        if (!a) {
          a = {
            n: p.p, gp: 0, w: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0,
            fgm: 0, fga: 0, tpm: 0, tpa: 0, gs: 0, seasons: [], team: '', tc: {}, seas: new Set(),
          };
          m.set(p.p, a);
        }
        a.gp++;
        a.w += won ? 1 : 0;
        a.pts += p.pts;
        a.reb += p.reb;
        a.ast += p.ast;
        a.stl += p.stl;
        a.blk += p.blk;
        a.to += p.to;
        const [fm, fa0] = shot(p.fg);
        const [tm, ta0] = shot(p.tp);
        a.fgm += fm;
        a.fga += fa0 || 0;
        a.tpm += tm;
        a.tpa += ta0 || 0;
        a.gs += gameScore(p);
        a.seas.add(g.season);
        const k = `${g.season}|${s.team}`;
        a.tc[k] = (a.tc[k] || 0) + 1;
      }
    });
  }
  return [...m.values()].map((a) => {
    const e = Object.entries(a.tc).sort((x, y) => y[0].slice(0, 2).localeCompare(x[0].slice(0, 2)) || y[1] - x[1]);
    return { ...a, team: e[0]?.[0].split('|')[1] || '', seasons: [...a.seas].sort() };
  });
}

export function tagGames(seasons: Record<SeasonKey, SeasonData>, keys: SeasonKey[]): TaggedGame[] {
  return keys.flatMap((k) => seasons[k].games.map((g) => ({ ...g, season: k })));
}
