import type { SeasonData, SeasonKey } from '../types.ts';
import { SEASON_NAME } from '../types.ts';
import { computeElo, rateOf } from './analytics.ts';
import { SERIES_WINS } from './bracket.ts';
import { seasonsThroughKey } from '../types.ts';
import { regularSeasonGames } from './awardRaces.ts';
import { CHAMPION } from './awards.ts';

export const OUTLOOK_SIMS = 20000;
export const OUTLOOK_DISCLAIMER =
  'Championship outlook is a reconstructed Elo simulation of the posted playoff bracket. It is not a schedule, a seed, or an official probability.';

/** 1 vs 8, 4 vs 5, 2 vs 7, 3 vs 6 — the real eight-team Pact bracket. */
const ROUND1: Array<[number, number]> = [
  [0, 7],
  [3, 4],
  [1, 6],
  [2, 5],
];

export interface ChampRow {
  team: string;
  seed: number;
  pct: number;
  seriesWins?: number;
}

export interface OutlookBoard {
  season: SeasonKey;
  available: boolean;
  reason: string;
  reconstructed: boolean;
  sims: number;
  need: number;
  rows: ChampRow[];
  actualChampion: string | null;
  disclaimer: string;
}

function hashSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function winProb(ra: number, rb: number) {
  return 1 / (1 + 10 ** ((rb - ra) / 400));
}

function simSeries(
  ra: number,
  rb: number,
  need: number,
  alreadyA: number,
  alreadyB: number,
  rng: () => number,
) {
  let wa = alreadyA;
  let wb = alreadyB;
  while (wa < need && wb < need) {
    if (rng() < winProb(ra, rb)) wa++;
    else wb++;
  }
  return wa > wb;
}

/** Integer tenths of a percent that always add to 1000 (100.0%). */
export function shareTenths(weights: number[]): number[] {
  const n = weights.length;
  if (!n) return [];
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return weights.map(() => 0);
  const exact = weights.map((w) => (w / total) * 1000);
  const tenths = exact.map((x) => Math.floor(x));
  let leftover = 1000 - tenths.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, frac: x - tenths[i] }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  let k = 0;
  while (leftover > 0 && n) {
    tenths[order[k % n].i] += 1;
    leftover -= 1;
    k += 1;
  }
  k = n - 1;
  while (leftover < 0 && n) {
    const i = order[((k % n) + n) % n].i;
    if (tenths[i] > 0) {
      tenths[i] -= 1;
      leftover += 1;
    }
    k -= 1;
  }
  return tenths;
}

/** One-decimal percents whose displayed values sum to 100.0. */
export function sharePercents(weights: number[]): number[] {
  return shareTenths(weights).map((t) => t / 10);
}

export function displayedShareSum(pcts: number[]): number {
  return pcts.reduce((a, p) => a + Number(p.toFixed(1)), 0);
}

function seriesWins(data: SeasonData, a: string, b: string): { a: number; b: number } | null {
  const row = data.series.find((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a));
  if (row) {
    if (row.a === a) return { a: row.wa, b: row.wb };
    return { a: row.wb, b: row.wa };
  }
  let wa = 0;
  let wb = 0;
  let n = 0;
  for (const g of data.games) {
    if (!g.playoff || g.sides.length < 2) continue;
    const teams = g.sides.map((s) => s.team);
    if (!teams.includes(a) || !teams.includes(b)) continue;
    n++;
    const sa = g.sides.find((s) => s.team === a)!;
    const sb = g.sides.find((s) => s.team === b)!;
    if (sa.pts > sb.pts) wa++;
    else wb++;
  }
  return n ? { a: wa, b: wb } : null;
}

export function outlookGate(season: SeasonKey, data: SeasonData): { ok: boolean; reason: string } {
  const reg = regularSeasonGames(data.games);
  const seeds = data.seeds || [];
  if (reg.length === 0) {
    return { ok: false, reason: `${SEASON_NAME[season]} does not have enough logged games for a championship outlook.` };
  }
  if (seeds.length !== 8 || new Set(seeds).size !== 8) {
    return {
      ok: false,
      reason: `${SEASON_NAME[season]} has no posted eight-team playoff seeding. Pact Network will not invent a bracket or a schedule.`,
    };
  }
  if (seeds.some(team => reg.filter(g => g.sides.some(side => side.team === team)).length < 5)) {
    return { ok: false, reason: 'Outlook requires at least five logged regular-season games for every seeded team.' };
  }
  if (!data.final && !data.games.some((g) => g.playoff)) {
    return {
      ok: false,
      reason: `${SEASON_NAME[season]} regular season is not marked final, so remaining games would have to be invented. Outlook waits.`,
    };
  }
  if (season === 's4' && !data.series.length) return { ok: false, reason: 'Season 4 playoff bracket has not been recorded. Outlook waits.' };
  const initial = data.series.filter(s => /^round 1\b/i.test(s.round));
  if (season === 's4' && (initial.length !== 4 || ROUND1.some(([a,b]) => !initial.some(s => [s.a,s.b].includes(seeds[a]) && [s.a,s.b].includes(seeds[b]))))) return { ok: false, reason: 'Outlook requires a confirmed eight-team bracket with the supported seed pairings.' };
  return { ok: true, reason: '' };
}

export function buildOutlook(season: SeasonKey, seasons: Record<SeasonKey, SeasonData>): OutlookBoard {
  const data = seasons[season];
  const gate = outlookGate(season, data);
  const final = data.series.find(s => /^final\b/i.test(s.round) && (s.wa >= SERIES_WINS || s.wb >= SERIES_WINS));
  const actualChampion = CHAMPION[season] || (final ? (final.wa >= SERIES_WINS ? final.a : final.b) : null);
  if (!gate.ok) {
    return {
      season,
      available: false,
      reason: gate.reason,
      reconstructed: true,
      sims: 0,
      need: SERIES_WINS,
      rows: [],
      actualChampion,
      disclaimer: OUTLOOK_DISCLAIMER,
    };
  }
  const seeds = data.seeds as string[];
  const reg = regularSeasonGames(data.games);
  const prior = seasonsThroughKey(season).slice(0, -1);
  const elo = computeElo([
    ...prior.flatMap((k) => seasons[k].games.map((g) => ({ ...g, season: k }))),
    ...reg.map((g) => ({ ...g, season })),
  ]);
  const rates = seeds.map((t) => rateOf(elo, t));
  const decided = !!actualChampion || data.series.some((s) => /\bfinal\b/i.test(s.round) && (s.wa >= SERIES_WINS || s.wb >= SERIES_WINS));
  const live = data.games.some((g) => g.playoff) && !decided;
  const counts = seeds.map(() => 0);
  const key = `${season}|${reg.length}|${seeds.join(',')}|${live ? 'live' : 'pre'}`;
  const rng = mulberry32(hashSeed(key));

  const play = (ia: number, ib: number, useLive: boolean) => {
    const already = useLive ? seriesWins(data, seeds[ia], seeds[ib]) : null;
    const aa = already && already.a >= SERIES_WINS ? SERIES_WINS : already?.a ?? 0;
    const bb = already && already.b >= SERIES_WINS ? SERIES_WINS : already?.b ?? 0;
    if (aa >= SERIES_WINS) return ia;
    if (bb >= SERIES_WINS) return ib;
    return simSeries(rates[ia], rates[ib], SERIES_WINS, aa, bb, rng) ? ia : ib;
  };

  for (let n = 0; n < OUTLOOK_SIMS; n++) {
    const r1 = ROUND1.map(([a, b]) => play(a, b, live));
    const s1 = play(r1[0], r1[1], live);
    const s2 = play(r1[2], r1[3], live);
    const champ = play(s1, s2, live);
    counts[champ]++;
  }

  const pcts = sharePercents(counts);
  const rows: ChampRow[] = seeds.map((team, i) => ({
    team,
    seed: i + 1,
    pct: pcts[i],
  })).sort((a, b) => b.pct - a.pct || a.seed - b.seed);

  return {
    season,
    available: true,
    reason: live
      ? `${SEASON_NAME[season]} outlook starts from logged playoff series scores and regular-season Elo. Remaining games in a series are simulated, not scheduled.`
      : `${SEASON_NAME[season]} outlook is reconstructed from regular-season Elo and the posted seeds, as if the playoffs had not been played yet. It is not an archived snapshot.`,
    reconstructed: true,
    sims: OUTLOOK_SIMS,
    need: SERIES_WINS,
    rows,
    actualChampion,
    disclaimer: OUTLOOK_DISCLAIMER,
  };
}

