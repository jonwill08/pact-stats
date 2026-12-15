import type { Game, SeasonData, SeasonKey, Standing } from '../types.ts';
import { CURRENT } from '../types.ts';

export function regGames(d: SeasonData) {
  return d.games.filter((g) => !g.playoff).slice().sort((a, b) => a.id - b.id);
}

export function teamResults(d: SeasonData, team: string) {
  return regGames(d)
    .filter((g) => g.sides.some((s) => s.team === team))
    .map((g) => {
      const si = g.sides[0]?.team === team ? 0 : 1;
      const me = g.sides[si];
      const op = g.sides[1 - si];
      return { g, me, op, w: me.pts > op.pts };
    });
}

export function streakOf(results: { w: boolean }[]) {
  if (!results.length) return '–';
  const last = results[results.length - 1].w;
  let n = 0;
  for (let i = results.length - 1; i >= 0 && results[i].w === last; i--) n++;
  return (last ? 'W' : 'L') + n;
}

export function lastN(results: { w: boolean }[], n = 5) {
  const t = results.slice(-n);
  if (!t.length) return '–';
  const w = t.filter((x) => x.w).length;
  return `${w}–${t.length - w}`;
}

export function avgTeamGames(d: SeasonData) {
  const g = d.games.filter((x) => !x.playoff);
  const t = new Set<string>();
  g.forEach((x) => x.sides.forEach((sd) => t.add(sd.team)));
  return t.size ? (2 * g.length) / t.size : 0;
}

/** Half the average games played per team, rounded up. Award pool minimum. */
export function qualifyMin(d: SeasonData) {
  return Math.max(1, Math.ceil(avgTeamGames(d) / 2 - 1e-9));
}

export function qualifyAll(seasons: Record<SeasonKey, SeasonData>) {
  const sum = (['s1', 's2', 's3'] as SeasonKey[]).reduce((a, k) => a + avgTeamGames(seasons[k]), 0);
  return Math.max(1, Math.ceil(sum / 2 - 1e-9));
}

export function sortedStandings(d: SeasonData, season: SeasonKey) {
  const st = d.standings.slice();
  if (d.seeds?.length) {
    // Final standings follow the commissioner's seeding.
    const at = (t: string) => { const i = d.seeds!.indexOf(t); return i < 0 ? 99 : i; };
    return st.sort((a, b) => at(a.team) - at(b.team) || b.w - a.w || a.l - b.l);
  }
  if (season === CURRENT) {
    const pct = (s: Standing) => (s.gp ? s.w / s.gp : 0);
    st.sort((a, b) => pct(b) - pct(a) || b.w - a.w || b.pf - b.pa - (a.pf - a.pa));
  }
  return st;
}

export function gbOf(st: Standing[], s: Standing) {
  const t = st[0];
  if (!t) return '–';
  const v = (t.w - s.w + (s.l - t.l)) / 2;
  if (v <= 0) return '–';
  return v % 1 ? v.toFixed(1) : String(v);
}

export function schedLen(d: SeasonData) {
  return 2 * Math.max(0, d.standings.length - 1);
}

export function isLive(season: SeasonKey, d: SeasonData) {
  return season === CURRENT && !d.final && !d.games.some((g) => g.playoff);
}

/** How many games a pair never played (from season_meta.json), 0 if none. */
export function unplayedBetween(d: SeasonData, a: string, b: string) {
  const hit = (d.unplayed || []).find(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return hit ? hit[2] : 0;
}

/** "EJ–Tone, EJ–Tre and Tone–Tre (2 each)" style summary of unplayed games, or ''. */
export function unplayedText(d: SeasonData) {
  const u = d.unplayed || [];
  if (!u.length) return '';
  const short = (t: string) => t.replace(/^Team /, '');
  const pairs = u.map(([a, b]) => `${short(a)}–${short(b)}`);
  const list = pairs.length > 1 ? `${pairs.slice(0, -1).join(', ')} and ${pairs[pairs.length - 1]}` : pairs[0];
  const same = u.every((x) => x[2] === u[0][2]);
  return same ? `${list} (${u[0][2]} each)` : list;
}

export function findGame(games: Game[], key: string) {
  return games.find((g) => g.key === key);
}
