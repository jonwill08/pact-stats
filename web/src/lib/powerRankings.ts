import type { Game, SeasonData, SeasonKey, Standing } from '../types.ts';
import { SEASON_NAME, seasonsThroughKey } from '../types.ts';
import { computeElo, rateOf, type EloResult } from './analytics.ts';
import { shortTeam } from './format.ts';
import { rankMove, type RankMove } from './rankMove.ts';
import { regularSeasonGames } from './awardRaces.ts';
import { ratings, teamStats } from './teamStats.ts';

export const RANKING_DISCLAIMER =
  'Pact Network Power Rankings are unofficial and reconstructed after each logged regular-season game. They are not standings, awards, or Legacy scores.';

export const HISTORY_NOTE =
  'Rank history is reconstructed from logged games in order. It is not an archived snapshot saved at the time.';

export const WEIGHTS = {
  elo: 0.3,
  net: 0.16,
  margin: 0.12,
  sos: 0.12,
  form: 0.16,
  qualityWins: 0.1,
  badLosses: 0.08,
} as const;

export const FORM_WINDOW = 5;
export const FORM_MIN = 3;

export const METHODOLOGY = [
  'Every team in the season file is ranked after each logged regular-season game. There is no calendar and no upcoming slate: movement only happens when a box score is saved.',
  `The ranking score is a weighted mix of existing Elo power ratings (${WEIGHTS.elo}), offensive/defensive efficiency per 100 possessions (${WEIGHTS.net}), point differential (${WEIGHTS.margin}), opponent Elo (${WEIGHTS.sos}), recent form over the last ${FORM_WINDOW} logged games (${WEIGHTS.form}, needs ${FORM_MIN}+ games), quality wins against above-average Elo teams (${WEIGHTS.qualityWins}), and a penalty for losses to below-average Elo teams (${WEIGHTS.badLosses}).`,
  'Each piece is standardized against the other teams in that same game prefix, then added. Elo is the site Power ratings number: 1500 start, blowouts count extra, 75% of the gap from 1500 carries between seasons.',
  'This list is built to disagree with the win-loss table when a team beat tougher opponents, piled up margin, or ran hot or cold in its latest games. Tie-breakers are Elo, then differential, then team name.',
  HISTORY_NOTE,
].join(' ');

export type ComponentId = keyof typeof WEIGHTS;

export interface RankComponents {
  elo: number;
  net: number;
  margin: number;
  sos: number;
  form: number;
  qualityWins: number;
  badLosses: number;
}

export interface TeamRanking {
  team: string;
  rank: number;
  previousRank: number | null;
  move: RankMove;
  score: number;
  record: string;
  w: number;
  l: number;
  gp: number;
  form: string;
  rating: number;
  history: Array<number | null>;
  scoreHistory: number[];
  strength: { id: ComponentId; label: string; note: string };
  concern: { id: ComponentId; label: string; note: string };
  analysis: string;
  components: RankComponents;
  z: RankComponents;
}

export interface PowerBoard {
  season: SeasonKey;
  started: boolean;
  gamesLogged: number;
  previousGamesLogged: number;
  rows: TeamRanking[];
  source: 'reconstructed';
  historical: boolean;
  methodology: string;
  disclaimer: string;
  historyNote: string;
}

const COMPONENT_LABEL: Record<ComponentId, string> = {
  elo: 'Elo rating',
  net: 'Efficiency',
  margin: 'Point differential',
  sos: 'Opponent strength',
  form: 'Recent form',
  qualityWins: 'Quality wins',
  badLosses: 'Bad losses',
};

function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function stdev(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
}

function zOf(xs: number[]): number[] {
  const s = stdev(xs);
  if (s < 1e-9) return xs.map(() => 0);
  const m = mean(xs);
  return xs.map((x) => (x - m) / s);
}

function teamsOf(data: SeasonData, games: Game[]) {
  const fromStand = data.standings.map((s) => s.team);
  if (fromStand.length) return fromStand;
  const set = new Set<string>();
  for (const g of games) for (const s of g.sides) if (s.team) set.add(s.team);
  return [...set].sort();
}

function recordOf(standings: Standing[], team: string, games: Game[]) {
  const st = standings.find((s) => s.team === team);
  if (st) return { w: st.w, l: st.l, gp: st.gp };
  let w = 0;
  let l = 0;
  for (const g of games) {
    if (g.sides.length < 2) continue;
    const i = g.sides.findIndex((s) => s.team === team);
    if (i < 0) continue;
    if (g.sides[i].pts > g.sides[1 - i].pts) w++;
    else l++;
  }
  return { w, l, gp: w + l };
}

interface GameResult {
  opp: string;
  w: boolean;
  margin: number;
  oppElo: number;
}

function resultsFor(team: string, games: Game[], elo: EloResult): GameResult[] {
  const out: GameResult[] = [];
  for (const g of games) {
    if (g.sides.length < 2) continue;
    const i = g.sides.findIndex((s) => s.team === team);
    if (i < 0) continue;
    const me = g.sides[i];
    const op = g.sides[1 - i];
    out.push({
      opp: op.team,
      w: me.pts > op.pts,
      margin: me.pts - op.pts,
      oppElo: rateOf(elo, op.team),
    });
  }
  return out;
}

function formLine(results: GameResult[]) {
  const slice = results.slice(-FORM_WINDOW);
  if (!slice.length) return '–';
  const w = slice.filter((r) => r.w).length;
  return `${w}–${slice.length - w}`;
}

function formValue(results: GameResult[]): number | null {
  const slice = results.slice(-FORM_WINDOW);
  if (slice.length < FORM_MIN) return null;
  const w = slice.filter((r) => r.w).length;
  return (w / slice.length) * 10 + mean(slice.map((r) => r.margin)) / 4;
}

function scoreFromZ(z: RankComponents) {
  return (
    WEIGHTS.elo * z.elo +
    WEIGHTS.net * z.net +
    WEIGHTS.margin * z.margin +
    WEIGHTS.sos * z.sos +
    WEIGHTS.form * z.form +
    WEIGHTS.qualityWins * z.qualityWins -
    WEIGHTS.badLosses * z.badLosses
  );
}

function tagPrior(seasons: Record<SeasonKey, SeasonData>, keys: SeasonKey[]) {
  return keys.flatMap((k) => seasons[k].games.map((g) => ({ ...g, season: k })));
}

function eloForPrefix(seasons: Record<SeasonKey, SeasonData>, season: SeasonKey, prefix: Game[]): EloResult {
  const prior = seasonsThroughKey(season).slice(0, -1);
  const tagged = [...tagPrior(seasons, prior), ...prefix.map((g) => ({ ...g, season }))];
  return computeElo(tagged);
}

function snapshotStandings(games: Game[]): Standing[] {
  const m = new Map<string, Standing>();
  const row = (team: string) => {
    let s = m.get(team);
    if (!s) m.set(team, (s = { team, crew: '', sw: 0, sl: 0, w: 0, l: 0, pf: 0, pa: 0, gp: 0 }));
    return s;
  };
  for (const g of games) {
    if (g.sides.length < 2) continue;
    const [a, b] = g.sides;
    const A = row(a.team);
    const B = row(b.team);
    A.gp++; B.gp++;
    A.pf += a.pts; A.pa += b.pts;
    B.pf += b.pts; B.pa += a.pts;
    if (a.pts > b.pts) { A.w++; B.l++; } else { B.w++; A.l++; }
  }
  return [...m.values()];
}

interface RawRow {
  team: string;
  w: number;
  l: number;
  gp: number;
  record: string;
  form: string;
  rating: number;
  components: RankComponents;
  present: Record<ComponentId, boolean>;
  results: GameResult[];
}

function rawRows(teams: string[], games: Game[], elo: EloResult): RawRow[] {
  const standings = snapshotStandings(games);
  const stats = teamStats(games, false);
  const leagueElo = mean(teams.map((t) => rateOf(elo, t)));
  return teams.map((team) => {
    const rec = recordOf(standings, team, games);
    const results = resultsFor(team, games, elo);
    const row = stats.find((r) => r.team === team);
    const rates = row && row.gp ? ratings(row) : { net: 0, margin: 0, off: 0, def: 0, pace: 0 };
    const form = formValue(results);
    const qw = results.filter((r) => r.w && r.oppElo >= leagueElo).length;
    const bl = results.filter((r) => !r.w && r.oppElo < leagueElo).length;
    const sos = results.length ? mean(results.map((r) => r.oppElo)) : leagueElo;
    const components: RankComponents = {
      elo: rateOf(elo, team),
      net: rates.net,
      margin: rec.gp ? rates.margin : 0,
      sos,
      form: form ?? 0,
      qualityWins: rec.gp ? qw / rec.gp : 0,
      badLosses: rec.gp ? bl / rec.gp : 0,
    };
    return {
      team,
      w: rec.w,
      l: rec.l,
      gp: rec.gp,
      record: rec.gp ? `${rec.w}–${rec.l}` : '0–0',
      form: formLine(results),
      rating: rateOf(elo, team),
      components,
      present: {
        elo: true,
        net: rec.gp > 0,
        margin: rec.gp > 0,
        sos: rec.gp > 0,
        form: form != null,
        qualityWins: rec.gp > 0,
        badLosses: rec.gp > 0,
      },
      results,
    };
  });
}

function withZ(raw: RawRow[]): Array<RawRow & { z: RankComponents; score: number }> {
  const ids = Object.keys(WEIGHTS) as ComponentId[];
  const zCols: Record<ComponentId, number[]> = {
    elo: [], net: [], margin: [], sos: [], form: [], qualityWins: [], badLosses: [],
  };
  for (const id of ids) {
    const vals = raw.map((r) => (r.present[id] ? r.components[id] : null));
    const filled = vals.map((v) => (v == null ? mean(vals.filter((x): x is number => x != null)) : v));
    // Unplayed teams stay at 0 z for season-only pieces.
    const z = zOf(filled.map((v, i) => (raw[i].present[id] ? v : filled[i])));
    zCols[id] = raw.map((r, i) => (r.present[id] ? z[i] : 0));
  }
  return raw.map((r, i) => {
    const z: RankComponents = {
      elo: zCols.elo[i],
      net: zCols.net[i],
      margin: zCols.margin[i],
      sos: zCols.sos[i],
      form: zCols.form[i],
      qualityWins: zCols.qualityWins[i],
      badLosses: zCols.badLosses[i],
    };
    return { ...r, z, score: scoreFromZ(z) };
  });
}

function sortRanked(rows: Array<RawRow & { z: RankComponents; score: number }>) {
  return rows.slice().sort((a, b) =>
    b.score - a.score || b.rating - a.rating || b.components.margin - a.components.margin || a.team.localeCompare(b.team),
  );
}

function signedNet(n: number) {
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}`;
}

function lastForm(row: RawRow) {
  const slice = row.results.slice(-Math.min(FORM_WINDOW, row.results.length));
  return {
    games: slice.length,
    line: row.form,
    margin: slice.length ? mean(slice.map((r) => r.margin)) : 0,
  };
}

function sosVsLeague(sos: number, leagueSos: number) {
  const delta = Math.round(sos) - Math.round(leagueSos);
  if (delta > 0) return `${delta} points above`;
  if (delta < 0) return `${Math.abs(delta)} points below`;
  return 'even with';
}

function strengthLine(id: ComponentId, row: RawRow, ctx: { leagueSos: number; leagueElo: number }): string {
  const name = shortTeam(row.team);
  const qw = Math.round(row.components.qualityWins * row.gp);
  const bl = Math.round(row.components.badLosses * row.gp);
  const sos = Math.round(row.components.sos);
  const leagueSos = Math.round(ctx.leagueSos);
  const leagueElo = Math.round(ctx.leagueElo);
  const form = lastForm(row);
  if (id === 'form') {
    return `${name} is ${form.line} in its last ${form.games} logged games, ${signedNet(form.margin)} points per game in that stretch, which is why a ${row.record} club still has this ranking buying the recent boxes.`;
  }
  if (id === 'elo') {
    const vs = Math.round(row.rating) >= leagueElo ? 'at or above' : 'below';
    return `${name} sits at ${Math.round(row.rating)} Elo after ${row.gp} logged games, ${vs} the ${leagueElo} league mean, and that rating is the piece this board trusts most.`;
  }
  if (id === 'net') {
    return `${name} is ${signedNet(row.components.net)} points per 100 possessions at ${row.record}, an efficiency edge this ranking treats as real production rather than table position.`;
  }
  if (id === 'margin') {
    return `${name} is ${signedNet(row.components.margin)} points per game across ${row.gp} logged boxes, the scoreboard gap this mix is rewarding.`;
  }
  if (id === 'sos') {
    if (sos - leagueSos >= 20) {
      return `${name} faced a strong logged field at ${sos} mean opponent Elo, ${sosVsLeague(sos, leagueSos)} the ${leagueSos} league mean, which is one factor helping a ${row.record} mix.`;
    }
    if (sos > leagueSos) {
      return `${name} is ${row.record} against a ${sos} mean opponent Elo, ${sosVsLeague(sos, leagueSos)} the ${leagueSos} league mean, so this record has not been padded by a light field.`;
    }
    return `${name}'s logged opponents average ${sos} Elo, ${sosVsLeague(sos, leagueSos)} the ${leagueSos} league mean, and that slate is still the strongest relative number on a ${row.record} mix.`;
  }
  if (id === 'qualityWins') {
    if (qw <= 1) {
      return `${name} has ${qw} win${qw === 1 ? '' : 's'} against clubs above the ${leagueElo} league Elo in ${row.gp} games, so even the best relative piece of this mix is a thin quality-win rate.`;
    }
    return `${name} has ${qw} wins against clubs above the ${leagueElo} league Elo in ${row.gp} games, and those results are why this board has a ${row.record} club ranked here.`;
  }
  if (bl === 0) {
    return `${name} has no losses to below-average Elo clubs in ${row.gp} games, which is the cleanest piece of this mix.`;
  }
  return `${name} has ${bl} losses to below-average Elo clubs in ${row.gp} games; that number is still the least damaging piece of an otherwise thin mix.`;
}

function concernLine(id: ComponentId, row: RawRow, ctx: { leagueSos: number; leagueElo: number }): string {
  const name = shortTeam(row.team);
  const qw = Math.round(row.components.qualityWins * row.gp);
  const bl = Math.round(row.components.badLosses * row.gp);
  const sos = Math.round(row.components.sos);
  const leagueSos = Math.round(ctx.leagueSos);
  const leagueElo = Math.round(ctx.leagueElo);
  const form = lastForm(row);
  if (id === 'form') {
    const wins = Number(form.line.split('–')[0] || 0);
    const losses = Number(form.line.split('–')[1] || 0);
    const cold = wins < losses;
    return `${name} is ${form.line} in its last ${form.games} logged games, ${signedNet(form.margin)} points per game in that stretch, and that ${cold ? 'skid' : 'recent stretch'} is the hole this ranking is marking.`;
  }
  if (id === 'elo') {
    return `${name}'s Elo is ${Math.round(row.rating)} after ${row.gp} games, ${Math.round(row.rating) < leagueElo ? "below" : "at or above"} the ${leagueElo} league mean, but it is the weakest relative component of a ${row.record} club.`;
  }
  if (id === 'net') {
    return `${name} is ${signedNet(row.components.net)} points per 100 possessions at ${row.record}, and that efficiency is the leak this mix is punishing.`;
  }
  if (id === 'margin') {
    return `${name} is ${signedNet(row.components.margin)} points per game over ${row.gp} logged boxes, a scoreboard gap this ranking will not ignore.`;
  }
  if (id === 'sos') {
    if (row.components.sos >= ctx.leagueSos) {
      return `${name}'s opponents average ${sos} Elo, at or above the ${leagueSos} league mean, so schedule is the weakest relative piece without being a cupcake slate.`;
    }
    const pct = row.gp ? row.w / row.gp : 0;
    if (pct >= 0.75) {
      return `${name} is ${row.record} against a ${sos} mean opponent Elo, ${sosVsLeague(sos, leagueSos)} the ${leagueSos} league mean — this ranking has not been stress-tested by a typical field.`;
    }
    if (pct >= 0.5) {
      return `${name}'s ${row.record} came against ${sos} opponent Elo, ${sosVsLeague(sos, leagueSos)} the ${leagueSos} league mean, so the table looks healthier than the logged slate.`;
    }
    return `${name} is ${row.record} and still drew only ${sos} mean opponent Elo, ${sosVsLeague(sos, leagueSos)} the ${leagueSos} league mean, so the schedule is not covering this mix.`;
  }
  if (id === 'qualityWins') {
    return `${name} has only ${qw} win${qw === 1 ? '' : 's'} against clubs above the ${leagueElo} league Elo in ${row.gp} games, and this board still wants a better quality of win.`;
  }
  return `${name} has ${bl} losses to below-average Elo clubs in ${row.gp} games, and those are the losses this ranking taxes.`;
}

function signedScore(id: ComponentId, z: RankComponents) {
  return id === 'badLosses' ? -z[id] : z[id];
}

function pickStrength(z: RankComponents, present: RawRow['present']): ComponentId {
  const ids = (Object.keys(WEIGHTS) as ComponentId[]).filter(id => present[id]);
  return ids.reduce((best, id) => (signedScore(id, z) > signedScore(best, z) ? id : best));
}

function pickConcern(z: RankComponents, strengthId: ComponentId, present: RawRow['present']): ComponentId {
  const ids = (Object.keys(WEIGHTS) as ComponentId[]).filter((id) => id !== strengthId && present[id]);
  if (!ids.length) return strengthId;
  return ids.reduce((best, id) => (signedScore(id, z) < signedScore(best, z) ? id : best));
}

function analysisLine(rank: number, row: RawRow, season: SeasonKey): string {
  const name = shortTeam(row.team);
  const place = rank === 1 ? 'sits first' : rank === 2 ? 'is second' : rank === 3 ? 'is third' : `checks in at No. ${rank}`;
  const last = Math.min(FORM_WINDOW, row.results.length);
  const formBit = last >= FORM_MIN ? ` Recent form is ${row.form} over the last ${last} logged games.` : '';
  return `${name} ${place} on the reconstructed ${SEASON_NAME[season]} board at ${row.record}, with ${Math.round(row.rating)} Elo.${formBit}`;
}

export function rankPrefix(
  seasons: Record<SeasonKey, SeasonData>,
  season: SeasonKey,
  prefix: Game[],
): Array<RawRow & { z: RankComponents; score: number; rank: number }> {
  const data = seasons[season];
  const teams = teamsOf(data, prefix);
  const elo = eloForPrefix(seasons, season, prefix);
  const ranked = sortRanked(withZ(rawRows(teams, prefix, elo)));
  return ranked.map((r, i) => ({ ...r, rank: i + 1 }));
}

export function standingsOrder(games: Game[], teams: string[]): string[] {
  const st = snapshotStandings(games);
  const pct = (t: string) => {
    const s = st.find((x) => x.team === t);
    return s && s.gp ? s.w / s.gp : 0;
  };
  const wins = (t: string) => st.find((x) => x.team === t)?.w ?? 0;
  const diff = (t: string) => {
    const s = st.find((x) => x.team === t);
    return s ? s.pf - s.pa : 0;
  };
  return teams.slice().sort((a, b) => pct(b) - pct(a) || wins(b) - wins(a) || diff(b) - diff(a) || a.localeCompare(b));
}

export function buildPowerBoard(season: SeasonKey, seasons: Record<SeasonKey, SeasonData>): PowerBoard {
  const reg = regularSeasonGames(seasons[season].games);
  const historical = !!seasons[season].final || !!seasons[season].games.some((g) => g.playoff);
  if (!reg.length) {
    return {
      season,
      started: false,
      gamesLogged: 0,
      previousGamesLogged: 0,
      rows: [],
      source: 'reconstructed',
      historical,
      methodology: METHODOLOGY,
      disclaimer: RANKING_DISCLAIMER,
      historyNote: HISTORY_NOTE,
    };
  }
  const current = rankPrefix(seasons, season, reg);
  const prevGames = reg.length >= 2 ? reg.slice(0, -1) : [];
  const previous = prevGames.length ? rankPrefix(seasons, season, prevGames) : [];
  const prevNames = previous.map((r) => r.team);
  const nowNames = current.map((r) => r.team);

  const histories = new Map<string, Array<number | null>>();
  const scoreHist = new Map<string, number[]>();
  for (const t of nowNames) {
    histories.set(t, []);
    scoreHist.set(t, []);
  }
  // Reconstruct rank after every logged game, not on a weekly calendar.
  for (let i = 0; i < reg.length; i++) {
    const snap = rankPrefix(seasons, season, reg.slice(0, i + 1));
    for (const t of nowNames) {
      const hit = snap.find((r) => r.team === t);
      histories.get(t)!.push(hit ? hit.rank : null);
      if (hit) scoreHist.get(t)!.push(hit.score);
    }
  }

  const leagueSos = mean(current.filter((r) => r.gp).map((r) => r.components.sos));
  const leagueElo = mean(current.map((r) => r.rating));
  const mixCtx = { leagueSos, leagueElo };

  const rows: TeamRanking[] = current.map((r) => {
    const prev = previous.find((p) => p.team === r.team);
    const strengthId = pickStrength(r.z, r.present);
    const concernId = pickConcern(r.z, strengthId, r.present);
    return {
      team: r.team,
      rank: r.rank,
      previousRank: prev?.rank ?? null,
      move: rankMove(r.team, nowNames, prevNames),
      score: r.score,
      record: r.record,
      w: r.w,
      l: r.l,
      gp: r.gp,
      form: r.form,
      rating: r.rating,
      history: histories.get(r.team) || [],
      scoreHistory: scoreHist.get(r.team) || [],
      strength: { id: strengthId, label: COMPONENT_LABEL[strengthId], note: r.gp ? strengthLine(strengthId, r, mixCtx) : "Awaiting first logged game." },
      concern: { id: concernId, label: COMPONENT_LABEL[concernId], note: r.gp ? concernLine(concernId, r, mixCtx) : "Not enough season data to assess." },
      analysis: analysisLine(r.rank, r, season),
      components: r.components,
      z: r.z,
    };
  });

  return {
    season,
    started: true,
    gamesLogged: reg.length,
    previousGamesLogged: prevGames.length,
    rows,
    source: 'reconstructed',
    historical,
    methodology: METHODOLOGY,
    disclaimer: RANKING_DISCLAIMER,
    historyNote: HISTORY_NOTE,
  };
}

export function teamRankingLine(board: PowerBoard, team: string): TeamRanking | undefined {
  return board.rows.find((r) => r.team === team);
}
