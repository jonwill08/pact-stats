import type { Consts, Game, SeasonData, SeasonKey } from '../types.ts';
import { SEASONS, prevSeason, SEASON_NAME, seasonsThroughKey } from '../types.ts';
import { CHAMPION, awardRaceLists, snapshotSeason, type RaceList, type RaceListRow } from './awards.ts';
import { rankMove, type RankMove } from './rankMove.ts';
import { qualifyMin } from './standings.ts';
import { playerHonors, TROPHIES } from './trophies.ts';
import type { AwardTab } from './hash.ts';
import { awardPoints } from './legacy.ts';

export const RACE_DISCLAIMER =
  'Pact Network Award Races are unofficial projections from logged regular-season games. They never decide winners, trophies, contract eligibility, or Legacy scores. Official results are recorded separately.';

export type OfficialWinner = { name: string; winners: string[] };

export interface Eligibility {
  name: string;
  team: string;
  gp: number;
  needed: number;
  qualified: boolean;
  newcomer: boolean;
  mipPrior: boolean;
  note: string;
}

export interface LadderRow {
  name: string;
  team: string;
  gp: number;
  rank: number;
  previousRank: number | null;
  move: RankMove;
  score: number;
  value: string;
  supporting: string;
  history: Array<number | null>;
}

export interface EmergingRow {
  name: string;
  team: string;
  note: string;
}

export interface RaceAnalysis {
  authorId: string;
  author: string;
  column: string;
  desk: string;
  paragraphs: string[];
}

export interface RaceBoard {
  id: string;
  title: string;
  how: string;
  lowerBetter?: boolean;
  rows: LadderRow[];
  honorable: LadderRow[];
  emerging: EmergingRow[];
  field: LadderRow[];
  analysis: RaceAnalysis;
  officialWinners: string[];
}

export interface SeasonRaces {
  season: SeasonKey;
  started: boolean;
  gamesLogged: number;
  previousGamesLogged: number;
  qualifyMin: number;
  boards: RaceBoard[];
  eligibility: Eligibility[];
  disclaimer: string;
}

export interface PlayerRaceLine {
  id: string;
  title: string;
  rank: number | null;
  previousRank: number | null;
  move: RankMove | null;
  value: string | null;
  supporting: string | null;
  eligible: boolean;
  eligibilityNote: string;
  history: Array<number | null>;
  officialWinner: boolean;
}

/** Regular-season games in logged order (game id, then key). Not a calendar. */
export function regularSeasonGames(games: Game[]): Game[] {
  return games
    .filter((g) => !g.playoff)
    .slice()
    .sort((a, b) => a.id - b.id || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** Every logged regular-season game except the latest one. Empty when fewer than two games exist. */
export function gamesBeforeLast(games: Game[]): Game[] {
  const reg = regularSeasonGames(games);
  if (reg.length < 2) return [];
  return reg.slice(0, -1);
}

export function priorPlayersOf(seasons: Record<SeasonKey, SeasonData>, season: SeasonKey): Set<string> {
  const prev = prevSeason(season);
  if (!prev) return new Set();
  const names = new Set<string>();
  for (const k of seasonsThroughKey(prev)) {
    for (const g of seasons[k].games) {
      for (const s of g.sides) for (const p of s.players) names.add(p.p);
    }
  }
  return names;
}

export function officialAwardsOf(season: SeasonKey, consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>): OfficialWinner[] {
  if (season === 's1') {
    return consts.AW.filter((a) => !a.team && a.final !== false).map((a) => ({ name: a.name, winners: a.players.map((p) => p[0]) }));
  }
  const rows = season === 's2' ? consts.AW2O : season === 's3' ? consts.AW3O : [];
  return rows.filter((a) => !a.pending).map((a) => ({ name: a.name, winners: (a.w || []).map((n) => n.replace(/^~/, '')) }));
}

function emptySeason(games: Game[] = []): SeasonData {
  return snapshotSeason(games);
}

function priorSeasonData(seasons: Record<SeasonKey, SeasonData>, season: SeasonKey): SeasonData {
  const prev = prevSeason(season);
  if (!prev) return emptySeason();
  return seasons[prev].games.length ? snapshotSeason(regularSeasonGames(seasons[prev].games), seasons[prev].matchup_rules) : seasons[prev];
}

function eligibilityPool(current: SeasonData, prior: SeasonData, priorPlayers: Set<string>, needed: number, qp: number): Eligibility[] {
  return current.players
    .slice()
    .sort((a, b) => a.player.localeCompare(b.player))
    .map((p) => {
      const qualified = p.gp >= needed && p.gs != null;
      const newcomer = !priorPlayers.has(p.player);
      const prev = prior.players.find((x) => x.player === p.player);
      const mipPrior = !!(prev && prev.gp >= qp && prev.gs != null);
      let note: string;
      if (qualified) note = `Qualified with ${p.gp} games (${needed}+ needed).`;
      else if (p.gp < needed) {
        const left = needed - p.gp;
        note = `${left} more logged game${left === 1 ? '' : 's'} to qualify (${p.gp}/${needed}).`;
      } else note = 'Needs Game Score from complete box scores to qualify.';
      return { name: p.player, team: p.team, gp: p.gp, needed, qualified, newcomer, mipPrior, note };
    });
}

function listNames(list: RaceList): string[] {
  return list.rows.map((r) => r.name);
}

function rankInList(name: string, list: RaceList): number | null {
  const i = list.rows.findIndex((r) => r.name === name);
  if (i < 0) return null;
  return i + 1;
}

function toLadder(row: RaceListRow, list: RaceList, previous: RaceList | undefined, history: Array<number | null>): LadderRow {
  const rank = rankInList(row.name, list) as number;
  const previousRank = previous ? rankInList(row.name, previous) : null;
  return {
    name: row.name,
    team: row.team,
    gp: row.gp,
    rank,
    previousRank,
    move: rankMove(row.name, listNames(list), previous ? listNames(previous) : []),
    score: row.score,
    value: row.value,
    supporting: row.sub,
    history,
  };
}

function emergingFor(list: RaceList, pool: Eligibility[]): EmergingRow[] {
  const shown = new Set(list.rows.slice(list.offset, list.offset + list.published + 3).map((r) => r.name));
  const close = pool.filter((e) => {
    if (e.qualified || e.gp < 1 || shown.has(e.name)) return false;
    if (e.needed - e.gp > 2) return false;
    if (list.id === 'newcomer' && !e.newcomer) return false;
    if (list.id === 'mip' && !e.mipPrior) return false;
    return true;
  });
  return close.slice(0, 3).map((e) => ({ name: e.name, team: e.team, note: e.note }));
}

function analyze(list: RaceList, published: LadderRow[], emerging: EmergingRow[], gamesLogged: number, season: SeasonKey, official: string[]): RaceAnalysis {
  const paragraphs: string[] = [];
  const lead = published[0];
  if (!lead) {
    paragraphs.push(
      `After ${gamesLogged} logged regular-season game${gamesLogged === 1 ? '' : 's'} in ${SEASON_NAME[season]}, nobody has qualified for the unofficial ${list.title} ladder.`,
    );
  } else {
    paragraphs.push(
      `${lead.name} is the top listed player on the unofficial ${list.title} ladder at ${lead.value} after ${gamesLogged} logged regular-season games.`,
    );
    const climber = published
      .filter((r) => r.move.kind === 'up')
      .sort((a, b) => (b.move.kind === 'up' ? b.move.spots : 0) - (a.move.kind === 'up' ? a.move.spots : 0))[0];
    if (climber && climber.move.kind === 'up') {
      paragraphs.push(
        `${climber.name} moved up ${climber.move.spots} spot${climber.move.spots === 1 ? '' : 's'} on this ladder after the latest logged game.`,
      );
    } else if (lead.move.kind === 'same' && lead.previousRank != null) {
      paragraphs.push(`${lead.name} held this spot after the latest logged game.`);
    }
    if (emerging[0]) paragraphs.push(`${emerging[0].name} is still short of the qualifying line: ${emerging[0].note}`);
  }
  if (official.length) {
    paragraphs.push(
      `The official ${list.title} record is ${official.join(', ')}. That vote is separate from this Pact Network ladder.`,
    );
  }
  return {
    authorId: "calculated",
    author: "Calculated analysis",
    column: "From the box scores",
    desk: "Stats",
    paragraphs,
  };
}

function historiesFor(reg: Game[], prior: SeasonData, priorPlayers: Set<string>, qp: number, lists: RaceList[], rules?: Record<string, number>): Map<string, Map<string, Array<number | null>>> {
  const out = new Map<string, Map<string, Array<number | null>>>();
  for (const list of lists) out.set(list.id, new Map());
  if (reg.length === 0) return out;
  // One snapshot per logged game so charts follow results, not a calendar.
  for (let i = 0; i < reg.length; i++) {
    const snap = snapshotSeason(reg.slice(0, i + 1), rules);
    const qa = qualifyMin(snap);
    const now = awardRaceLists(snap, prior, priorPlayers, qa, qp);
    for (const list of lists) {
      const step = now.find((c) => c.id === list.id);
      const bucket = out.get(list.id)!;
      const names = new Set(list.rows.map((r) => r.name));
      for (const name of names) {
        const series = bucket.get(name) || [];
        series.push(step ? rankInList(name, step) : null);
        bucket.set(name, series);
      }
    }
  }
  return out;
}

function buildBoards(
  lists: RaceList[],
  previousLists: RaceList[],
  histories: Map<string, Map<string, Array<number | null>>>,
  pool: Eligibility[],
  gamesLogged: number,
  season: SeasonKey,
  official: OfficialWinner[],
): RaceBoard[] {
  return lists.map((list) => {
    const prev = previousLists.find((c) => c.id === list.id);
    const hist = histories.get(list.id) || new Map();
    const field = list.rows.map((row) => toLadder(row, list, prev, hist.get(row.name) || []));
    const start = list.offset;
    const end = list.offset + list.published;
    const rows = field.slice(start, end);
    const honorable = field.slice(end, end + 3);
    const emerging = emergingFor(list, pool);
    const officialWinners = official.find((a) => a.name === list.title)?.winners ?? [];
    return {
      id: list.id,
      title: list.title,
      how: list.how,
      lowerBetter: list.rows[0]?.lowerBetter,
      rows,
      honorable,
      emerging,
      field,
      analysis: analyze(list, rows, emerging, gamesLogged, season, officialWinners),
      officialWinners,
    };
  });
}

export function buildSeasonRaces(
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  official: OfficialWinner[] = [],
): SeasonRaces {
  const reg = regularSeasonGames(seasons[season].games);
  const disclaimer = RACE_DISCLAIMER;
  if (reg.length === 0) {
    return {
      season,
      started: false,
      gamesLogged: 0,
      previousGamesLogged: 0,
      qualifyMin: 1,
      boards: [],
      eligibility: [],
      disclaimer,
    };
  }
  const rules = seasons[season].matchup_rules;
  const current = snapshotSeason(reg, rules);
  const prior = priorSeasonData(seasons, season);
  const priorPlayers = priorPlayersOf(seasons, season);
  const qa = qualifyMin(current);
  const qp = prior.players.length ? qualifyMin(prior) : 1;
  const lists = awardRaceLists(current, prior, priorPlayers, qa, qp);
  const before = gamesBeforeLast(reg);
  const past = snapshotSeason(before, rules);
  const previousLists = before.length ? awardRaceLists(past, prior, priorPlayers, qualifyMin(past), qp) : [];
  const pool = eligibilityPool(current, prior, priorPlayers, qa, qp);
  const histories = historiesFor(reg, prior, priorPlayers, qp, lists, rules);
  return {
    season,
    started: true,
    gamesLogged: reg.length,
    previousGamesLogged: before.length,
    qualifyMin: qa,
    boards: buildBoards(lists, previousLists, histories, pool, reg.length, season, official),
    eligibility: pool,
    disclaimer,
  };
}

/** One hot night is not a race: nobody is called a frontrunner before this many games. */
export const FRONTRUNNER_MIN_GP = 3;

const HEADLINE_AWARDS = ['MVP', 'Defensive Player of the Year', 'Newcomer of the Year', 'Most Improved'];

/** Voted winners of the headline awards. Empty until the season's results are recorded. */
export function headlineWinners(official: OfficialWinner[]): OfficialWinner[] {
  return HEADLINE_AWARDS.flatMap((name) => official.filter((a) => a.name === name && a.winners.length));
}

export function raceFrontrunners(races: SeasonRaces): (LadderRow & { raceId: string; raceTitle: string })[] {
  const ids = ['mvp', 'dpoy', 'newcomer', 'mip'];
  const out: (LadderRow & { raceId: string; raceTitle: string })[] = [];
  for (const id of ids) {
    const board = races.boards.find((b) => b.id === id);
    if (board && board.rows[0]) out.push({ ...board.rows[0], raceId: id, raceTitle: board.title });
  }
  return out;
}

export function playerRaceLines(races: SeasonRaces, player: string): PlayerRaceLine[] {
  const elig = races.eligibility.find((e) => e.name === player);
  if (!races.started) {
    return [];
  }
  return races.boards.map((board) => {
    const candidates = board.id.startsWith('all-pact-') ? board.rows : board.field;
    const row = candidates.find((r) => r.name === player);
    const eligible =
      !!elig?.qualified &&
      (board.id !== 'newcomer' || !!elig?.newcomer) &&
      (board.id !== 'mip' || !!elig?.mipPrior) &&
      (board.id !== 'matchup' || !!row);
    let eligibilityNote = elig?.note ?? 'No logged regular-season line in this season.';
    if (board.id === 'newcomer' && elig && !elig.newcomer) eligibilityNote = 'Not a newcomer: this player already has logged Pact games.';
    if (board.id === 'mip' && elig && !elig.mipPrior) eligibilityNote = 'Most Improved needs a qualified Game Score from the previous season.';
    if (board.id === 'matchup' && elig?.qualified && !row) eligibilityNote = 'No qualifying matchup data.';
    return {
      id: board.id,
      title: board.title,
      rank: row?.rank ?? null,
      previousRank: row?.previousRank ?? null,
      move: row?.move ?? null,
      value: row?.value ?? null,
      supporting: row?.supporting ?? null,
      eligible,
      eligibilityNote,
      history: row?.history ?? [],
      officialWinner: board.officialWinners.includes(player),
    };
  });
}

export function defaultAwardTab(season: SeasonKey, data: SeasonData): AwardTab {
  return CHAMPION[season] || data.final || !data.games.some(g => !g.playoff) ? 'official' : 'races';
}

export function awardHonorLeaders(consts: Consts) {
  const names = new Set(SEASONS.flatMap(s => officialAwardsOf(s, consts).flatMap(a => a.winners)));
  return [...names].flatMap(player => {
    const honors = playerHonors(consts, player).filter(h => h.id !== 'champion');
    if (!honors.length) return [];
    const counts = new Map<string, number>();
    for (const h of honors) {
      const label = TROPHIES.find(t => t.id === h.id)?.short ?? h.name;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [{ player, total: honors.length, latestSeason: honors[0].season, breakdown: [...counts].map(([name, count]) => `${count}× ${name}`) }];
  }).sort((a,b) => b.total - a.total || a.player.localeCompare(b.player));
}

export { awardPoints };
