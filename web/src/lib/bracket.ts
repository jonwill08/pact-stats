import type { Game, SeasonData, SeasonKey, Standing } from '../types.ts';
import { CURRENT } from '../types.ts';

export const SERIES_WINS = 2;

export interface BracketTeam {
  team: string;
  seed: number | null;
  wins: number;
}

export interface BracketGame {
  key: string;
  label: string;
  /** "G1", "G2"... from the game's own label, or its position in the series. */
  short: string;
  date?: string;
  /** Points scored by team a / team b. */
  aPts: number;
  bPts: number;
  winner: string | null;
}

export interface BracketSeries {
  round: string;
  a: BracketTeam;
  b: BracketTeam;
  games: BracketGame[];
  winner: string | null;
  status: 'final' | 'live';
  summary: string;
}

export interface BracketRound {
  name: string;
  series: BracketSeries[];
}

export interface Bracket {
  rounds: BracketRound[];
  byes: { team: string; seed: number | null }[];
  champion: string | null;
  projectedFrom?: never;
}

const short = (team: string) => team.replace(/^Team /, '');

/** "Team Tone 2–1" when decided, "Team Tone lead 1–0" / "Tied 1–1" / "Not started" otherwise. */
export function seriesSummary(s: { a: BracketTeam; b: BracketTeam; winner: string | null }): string {
  const hi = s.a.wins >= s.b.wins ? s.a : s.b;
  const lo = hi === s.a ? s.b : s.a;
  if (s.winner) return `${s.winner} ${hi.wins}–${lo.wins}`;
  if (hi.wins === 0 && lo.wins === 0) return 'Not started';
  if (hi.wins === lo.wins) return `Tied ${hi.wins}–${lo.wins}`;
  return `${hi.team} leads ${hi.wins}–${lo.wins}`;
}

function roundName(round: string) {
  const i = round.indexOf(' · ');
  return (i < 0 ? round : round.slice(0, i)).trim();
}

/** Seeds written in the round text: "#4 Cut vs #5 Tre". Unnamed ("#4 vs #5") entries are ignored. */
function textSeeds(round: string, teams: string[]) {
  const out = new Map<string, number>();
  const i = round.indexOf(' · ');
  if (i < 0) return out;
  for (const part of round.slice(i + 3).split(/\s+vs\.?\s+/i)) {
    const m = /^#(\d+)\s+(.+)$/.exec(part.trim());
    if (!m) continue;
    const name = m[2].trim().toLowerCase();
    const t = teams.find((x) => short(x).toLowerCase() === name);
    if (t && !out.has(t)) out.set(t, Number(m[1]));
  }
  return out;
}

function standingsOrder(st: Standing[], seeds?: string[]) {
  if (seeds?.length) {
    const at = (t: string) => { const i = seeds.indexOf(t); return i < 0 ? 99 : i; };
    return st.slice().sort((a, b) => at(a.team) - at(b.team));
  }
  return st.slice().sort((a, b) => b.w - a.w || a.l - b.l);
}


export function buildBracket(data: SeasonData): Bracket | null {
  const playoffGames = data.games.filter((g) => g.playoff);
  if (!playoffGames.length && !data.series.length) return null;

  const byKey = new Map<string, Game>(data.games.map((g) => [g.key, g]));
  const used = new Set<string>();

  const mk = (round: string, a: string, b: string, keys: string[]): BracketSeries => {
    const games: BracketGame[] = [];
    const gs = keys
      .map((k) => byKey.get(k))
      .filter((g): g is Game => !!g);
    // Keep the order season_meta.json lists them (G1, G2, G3). Ids can be out of order (S1 round 1).
    for (const [i, g] of gs.entries()) {
      const sa = g.sides.find((s) => s.team === a);
      const sb = g.sides.find((s) => s.team === b);
      if (!sa || !sb) continue;
      games.push({
        key: g.key,
        label: g.label,
        short: /\bG(\d+)$/.exec(g.label)?.[0] ?? `G${i + 1}`,
        date: g.date,
        aPts: sa.pts,
        bPts: sb.pts,
        winner: sa.pts > sb.pts ? a : sb.pts > sa.pts ? b : null,
      });
    }
    const wa = games.filter((g) => g.winner === a).length;
    const wb = games.filter((g) => g.winner === b).length;
    const winner = wa >= SERIES_WINS ? a : wb >= SERIES_WINS ? b : null;
    const s: BracketSeries = {
      round,
      a: { team: a, seed: null, wins: wa },
      b: { team: b, seed: null, wins: wb },
      games,
      winner,
      status: winner ? 'final' : 'live',
      summary: '',
    };
    s.summary = seriesSummary(s);
    return s;
  };

  // Group real series into rounds by first appearance.
  const roundOrder: string[] = [];
  const byRound = new Map<string, BracketSeries[]>();
  const add = (name: string, s: BracketSeries) => {
    if (!byRound.has(name)) {
      roundOrder.push(name);
      byRound.set(name, []);
    }
    byRound.get(name)!.push(s);
  };
  const textSrc: string[] = [];
  for (const s of data.series) {
    s.keys.forEach((k) => used.add(k));
    add(roundName(s.round), mk(roundName(s.round), s.a, s.b, s.keys));
    textSrc.push(s.round);
  }
  const realRounds = roundOrder.slice();

  // Playoff games that no series claims: group by unordered team pair.
  const orphans = new Map<string, { a: string; b: string; keys: string[] }>();
  for (const g of playoffGames) {
    if (used.has(g.key) || g.sides.length < 2) continue;
    const [x, y] = [g.sides[0].team, g.sides[1].team];
    const id = [x, y].sort().join('|');
    if (!orphans.has(id)) orphans.set(id, { a: x, b: y, keys: [] });
    orphans.get(id)!.keys.push(g.key);
  }
  for (const o of orphans.values()) add('Playoffs', mk('Playoffs', o.a, o.b, o.keys));

  // Seeds.
  const teams = [...new Set([...byRound.values()].flat().flatMap((s) => [s.a.team, s.b.team]))];
  const seeds = new Map<string, number>();
  for (const r of textSrc) for (const [t, n] of textSeeds(r, teams)) if (!seeds.has(t)) seeds.set(t, n);
  const taken = new Set(seeds.values());
  let next = 1;
  const order = standingsOrder(data.standings, data.seeds).map((s) => s.team);
  const ranked = [...order.filter((t) => teams.includes(t)), ...teams.filter((t) => !order.includes(t))];
  for (const t of ranked) {
    if (seeds.has(t)) continue;
    while (taken.has(next)) next++;
    seeds.set(t, next);
    taken.add(next);
  }
  for (const list of byRound.values())
    for (const s of list) {
      s.a.seed = seeds.get(s.a.team) ?? null;
      s.b.seed = seeds.get(s.b.team) ?? null;
    }

  // Order series within rounds so feeders sit next to what they feed.
  const rounds: BracketRound[] = roundOrder.map((name) => ({ name, series: byRound.get(name)! }));
  for (let i = rounds.length - 2; i >= 0; i--) {
    const nxt = rounds[i + 1].series;
    const idx = (s: BracketSeries) => {
      const find = (t: string) => nxt.findIndex((n) => n.a.team === t || n.b.team === t);
      if (s.winner) return find(s.winner);
      const c = [find(s.a.team), find(s.b.team)].filter((n) => n >= 0);
      return c.length ? Math.min(...c) : -1;
    };
    const keyed = rounds[i].series.map((s, n) => ({ s, n, k: idx(s) < 0 ? Infinity : idx(s) }));
    keyed.sort((x, y) => x.k - y.k || x.n - y.n);
    rounds[i].series = keyed.map((x) => x.s);
  }

  // Byes: in a later round but not in the first.
  const inFirst = new Set(rounds[0].series.flatMap((s) => [s.a.team, s.b.team]));
  const byes: Bracket['byes'] = [];
  for (const r of rounds.slice(1))
    for (const s of r.series)
      for (const t of [s.a, s.b]) if (!inFirst.has(t.team) && !byes.some((b) => b.team === t.team)) byes.push({ team: t.team, seed: t.seed });
  byes.sort((x, y) => (x.seed ?? 99) - (y.seed ?? 99));

  let champion: string | null = null;
  const lastName = realRounds[realRounds.length - 1];
  const last = rounds.find((r) => r.name === lastName);
  if (last && last.series.length === 1 && last.series[0].status === 'final') champion = last.series[0].winner;

  return { rounds, byes, champion };
}

export interface SeedRow {
  seed: number;
  team: string;
  w: number;
  l: number;
  gp: number;
  left: number;
}

/** Today's standings as a seeding list. `sorted` lets callers pass the site's own ordering. */
export function seedingNow(data: SeasonData, season: SeasonKey, sorted?: Standing[]): SeedRow[] {
  let st = sorted;
  if (!st && data.seeds?.length) st = standingsOrder(data.standings, data.seeds);
  if (!st) {
    st = data.standings.slice();
    if (season === CURRENT) {
      const pct = (s: Standing) => (s.gp ? s.w / s.gp : 0);
      st.sort((a, b) => pct(b) - pct(a) || b.w - a.w || b.pf - b.pa - (a.pf - a.pa));
    }
  }
  const len = 2 * Math.max(0, data.standings.length - 1);
  return st.map((s, i) => ({ seed: i + 1, team: s.team, w: s.w, l: s.l, gp: s.gp, left: data.final ? 0 : Math.max(0, len - s.gp) }));
}

