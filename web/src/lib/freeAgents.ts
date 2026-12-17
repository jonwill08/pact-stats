import type { Consts, SeasonKey, TaggedGame } from '../types.ts';
import { gameScore, shot } from './format.ts';

/** Totals for one player over a set of games. Graded-out games count as games with zeros, the same as the rest of the site. */
export interface FaLine {
  gp: number;
  w: number;
  pts: number; reb: number; ast: number; stl: number; blk: number; to: number;
  fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number;
  /** Sum of Game Score over the games. */
  gsSum: number;
}

export interface FaRow {
  name: string;
  gamertag: string | null;
  note: string;
  played: boolean;
  seasons: SeasonKey[];
  lastTeam: string;
  lastSeason: SeasonKey | null;
  career: FaLine;
  bySeason: Partial<Record<SeasonKey, FaLine>>;
  playoffs: FaLine;
}

const blank = (): FaLine => ({ gp: 0, w: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, gsSum: 0 });

/**
 * Builds each listed free agent's record from every logged game. Regular-season games go into career and
 * per-season lines; playoff games go into a separate line. Shots with unknown attempts stay out of the percentages.
 */
export function freeAgentRows(list: [string, string | null, string][], games: TaggedGame[], seasonOrder: SeasonKey[]): FaRow[] {
  const wanted = new Map<string, FaRow>();
  const rows = list.map(([name, gamertag, note]) => {
    const r: FaRow = { name, gamertag, note, played: false, seasons: [], lastTeam: '', lastSeason: null, career: blank(), bySeason: {}, playoffs: blank() };
    if (gamertag) wanted.set(gamertag, r);
    return r;
  });
  const sorted = games
    .filter((g) => g.sides.length === 2)
    .slice()
    .sort((a, b) => seasonOrder.indexOf(a.season) - seasonOrder.indexOf(b.season) || a.id - b.id);
  for (const g of sorted) {
    g.sides.forEach((side, i) => {
      const won = side.pts > g.sides[1 - i].pts;
      for (const p of side.players) {
        const r = wanted.get(p.p);
        if (!r) continue;
        const [fgm, fga] = shot(p.fg);
        const [tpm, tpa] = shot(p.tp);
        const [ftm, fta] = shot(p.ft);
        const add = (t: FaLine) => {
          t.gp += 1;
          t.w += won ? 1 : 0;
          t.pts += p.pts || 0; t.reb += p.reb || 0; t.ast += p.ast || 0; t.stl += p.stl || 0; t.blk += p.blk || 0; t.to += p.to || 0;
          if (fga !== null) { t.fgm += fgm; t.fga += fga; }
          if (tpa !== null) { t.tpm += tpm; t.tpa += tpa; }
          if (fta !== null) { t.ftm += ftm; t.fta += fta; }
          t.gsSum += gameScore(p);
        };
        r.played = true;
        if (g.playoff) {
          add(r.playoffs);
        } else {
          add(r.career);
          add((r.bySeason[g.season] ??= blank()));
        }
        if (!r.seasons.includes(g.season)) r.seasons.push(g.season);
        r.lastTeam = side.team;
        r.lastSeason = g.season;
      }
    });
  }
  return rows;
}

export interface FaAvg {
  gp: number; w: number;
  pts: number; reb: number; ast: number; stl: number; blk: number; to: number;
  fg: number | null; tp: number | null; ft: number | null; ts: number | null;
  gs: number;
  fgma: string; tpma: string;
}

/** Per-game averages and shooting for a line (null when he has no games in it). */
export function averages(t: FaLine | undefined): FaAvg | null {
  if (!t || !t.gp) return null;
  const g = t.gp;
  const pct = (m: number, a: number) => (a ? (100 * m) / a : null);
  return {
    gp: g, w: t.w,
    pts: t.pts / g, reb: t.reb / g, ast: t.ast / g, stl: t.stl / g, blk: t.blk / g, to: t.to / g,
    fg: pct(t.fgm, t.fga), tp: pct(t.tpm, t.tpa), ft: pct(t.ftm, t.fta),
    ts: t.fga + t.fta ? (100 * t.pts) / (2 * (t.fga + 0.44 * t.fta)) : null,
    gs: t.gsSum / g,
    fgma: `${t.fgm}/${t.fga}`, tpma: `${t.tpm}/${t.tpa}`,
  };
}

const SHORT: Record<string, string> = {
  MVP: 'MVP',
  'Finals MVP': 'Finals MVP',
  'Defensive Player of the Year': 'DPOY',
  'Newcomer of the Year': 'Newcomer',
  'Most Improved': 'MIP',
  'Captain/GM of the Year': 'Captain/GM',
  'All-Pact 1st Team': 'All-Pact 1st',
  'All-Pact 2nd Team': 'All-Pact 2nd',
  'All-Pact 1st Team Defense': 'All-Defense 1st',
  'All-Pact 2nd Team Defense': 'All-Defense 2nd',
};

/** Titles and individual awards for one gamertag, oldest first, e.g. { s: 'S1', t: 'Champion' }. */
export function hardware(consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O' | 'S1CHAMPS' | 'S2CHAMPS' | 'S3CHAMPS'>, tag: string | null) {
  const out: { s: string; t: string; title: boolean }[] = [];
  if (!tag) return out;
  const champs: [string, string[]][] = [['S1', consts.S1CHAMPS], ['S2', consts.S2CHAMPS], ['S3', consts.S3CHAMPS]];
  const awards: [string, { name: string; players: string[] }[]][] = [
    ['S1', consts.AW.filter((a) => !a.team).map((a) => ({ name: a.name, players: a.players.map((p) => p[0]) }))],
    ['S2', consts.AW2O.filter((a) => !a.pending).map((a) => ({ name: a.name, players: a.w || [] }))],
    ['S3', consts.AW3O.filter((a) => !a.pending).map((a) => ({ name: a.name, players: a.w || [] }))],
  ];
  for (let i = 0; i < champs.length; i++) {
    const [s, list] = champs[i];
    if (list.includes(tag)) out.push({ s, t: 'Champion', title: true });
    for (const a of awards[i][1]) if (a.players.includes(tag)) out.push({ s, t: SHORT[a.name] ?? a.name, title: false });
  }
  return out;
}
