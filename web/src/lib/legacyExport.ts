/**
 * One place that turns the season data and constants into Legacy scores.
 * The Legacy page and the legacy.json export (scripts/export-legacy.mjs) both call
 * `eraViews`, so the site and PactBot read the same numbers.
 */
import { SEASONS, type Consts, type SeasonData, type SeasonKey } from '../types.ts';
import { ERAS, hofFloor, nextHofFloor, type Era } from './eras.ts';
import { MILESTONE_MARKS } from './milestones.ts';
import { avgTeamGames, qualifyMin } from './standings.ts';
import {
  HOF_SIZE,
  LEGACY_WEIGHTS,
  eraRace,
  scopeLegacy,
  scoreLegacy,
  type EraRace,
  type LegacyInput,
  type LegacyLine,
  type LegacyRow,
} from './legacy.ts';

export interface EraView {
  era: Era;
  rows: LegacyRow[];
  race: EraRace;
  floor: number;
  nextFloor: number;
}

/** Everything the scorer needs, from the loaded seasons and constants. */
export function legacyInput(seasons: Record<SeasonKey, SeasonData>, consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O' | 'S1CHAMPS' | 'S2CHAMPS'>): LegacyInput {
  const games = SEASONS.flatMap((season) => seasons[season].games.map((g) => ({
    season,
    playoff: g.playoff,
    full: g.full,
    sides: g.sides,
  })));
  const qualify: Record<string, number> = {};
  for (const season of SEASONS) qualify[season] = qualifyMin(seasons[season]);
  return {
    champs: [
      { season: 's1', players: consts.S1CHAMPS },
      { season: 's2', players: consts.S2CHAMPS },
    ],
    awards: [
      ...consts.AW.filter((a) => !a.team).map((a) => ({ season: 's1', name: a.name, players: a.players.map((p) => p[0]) })),
      ...consts.AW2O.filter((a) => !a.pending).map((a) => ({ season: 's2', name: a.name, players: a.w || [] })),
      ...consts.AW3O.filter((a) => !a.pending).map((a) => ({ season: 's3', name: a.name, players: a.w || [] })),
    ],
    games,
    runs: SEASONS.flatMap((season) => (seasons[season].playoff_runs || []).map((r) => ({ player: r.player, season, gs: r.gs }))),
    qualifyMin: qualify,
    marks: MILESTONE_MARKS,
    tabRecords: true,
    teamGames: Object.fromEntries(SEASONS.map((season) => [season, avgTeamGames(seasons[season])])),
  };
}

/** The Legacy page's data: one scored table and one race per era. */
export function eraViews(
  seasons: Record<SeasonKey, SeasonData>,
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O' | 'S1CHAMPS' | 'S2CHAMPS'>,
  eras: Era[] = ERAS,
): EraView[] {
  const full = legacyInput(seasons, consts);
  const floor = hofFloor(SEASONS.length);
  return eras.map((era) => {
    const rows = scoreLegacy(scopeLegacy(full, era.seasons));
    return { era, rows, race: eraRace(rows, era, floor), floor, nextFloor: nextHofFloor(SEASONS.length) };
  });
}

// ---------------------------------------------------------------- export

export interface ExportPlayer {
  rank: number;
  player: string;
  total: number;
  titles: number;
  awards: number;
  records: number;
  milestones: number;
  playoffs: number;
  sustained: number;
  /** Total minus championship points. First tiebreak. */
  individual: number;
  /** Regular-season average Game Score. Second tiebreak. Null when he has no full games. */
  careerGs: number | null;
  /** True when he is in the era's top 10 by score (the page's gold rows). */
  hof: boolean;
  lines: LegacyLine[];
}

export interface ExportChaser {
  player: string;
  rank: number;
  total: number;
  individual: number;
  careerGs: number | null;
  /** Next-out rows only: points behind the 10th-place score. Zero means tied on points. */
  gap?: number;
}

export interface ExportEra {
  id: string;
  name: string;
  seasons: string[];
  closed: boolean;
  /** Score needed to be on track right now. */
  floor: number;
  /** Floor after the next season starts. */
  nextFloor: number;
  race: {
    status: 'live' | 'inducted';
    label: string;
    /** Frozen class (closed era) or the current top 10 (open era). */
    computed: boolean;
    /** 10th-place score while open, or the floor if the class is short. Null once closed. */
    line: number | null;
    onTrack: ExportChaser[];
    nextOut: ExportChaser[];
  };
  players: ExportPlayer[];
}

export interface LegacyExport {
  version: 1;
  weights: typeof LEGACY_WEIGHTS;
  hofSize: number;
  /** How ties break, in order. */
  tiebreak: string[];
  /** Championship rosters, by season. */
  titles: { season: string; players: string[] }[];
  eras: ExportEra[];
}

const TIEBREAK = ['total', 'individual (total minus titles)', 'career Game Score'];

function chaser(row: LegacyRow, gap?: number): ExportChaser {
  const out: ExportChaser = { player: row.player, rank: row.rank, total: row.total, individual: row.individual, careerGs: row.careerGs };
  if (gap !== undefined) out.gap = gap;
  return out;
}

/**
 * The legacy.json document. Hidden players (consts.HIDDEN) are dropped from the tables and
 * both race lists. Ranks stay as the site shows them, so a hidden player leaves a gap.
 */
export function buildLegacyExport(
  seasons: Record<SeasonKey, SeasonData>,
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O' | 'S1CHAMPS' | 'S2CHAMPS' | 'HIDDEN'>,
  eras: Era[] = ERAS,
): LegacyExport {
  const hidden = consts.HIDDEN || {};
  const show = (name: string) => !hidden[name];
  const views = eraViews(seasons, consts, eras);
  return {
    version: 1,
    weights: LEGACY_WEIGHTS,
    hofSize: HOF_SIZE,
    tiebreak: TIEBREAK,
    titles: [
      { season: 's1', players: consts.S1CHAMPS.filter(show) },
      { season: 's2', players: consts.S2CHAMPS.filter(show) },
    ],
    eras: views.map(({ era, rows, race, floor, nextFloor }) => {
      const byName = new Map(rows.map((r) => [r.player, r]));
      // Open era: race.names is the live top 10. Closed with a stored class: the frozen names.
      const onTrack = race.names
        .filter(show)
        .map((name) => byName.get(name))
        .filter((r): r is LegacyRow => !!r)
        .map((r) => chaser(r));
      return {
        id: era.id,
        name: era.name,
        seasons: era.seasons,
        closed: era.closed,
        floor,
        nextFloor,
        race: {
          status: race.status,
          label: race.label,
          computed: race.computed,
          line: race.line,
          onTrack,
          nextOut: race.behind.filter((b) => show(b.player)).map((b) => chaser(byName.get(b.player) as LegacyRow, b.gap)),
        },
        players: rows.filter((r) => show(r.player)).map((r) => ({
          rank: r.rank,
          player: r.player,
          total: r.total,
          titles: r.titles,
          awards: r.awards,
          records: r.records,
          milestones: r.milestones,
          playoffs: r.playoffs,
          sustained: r.sustained,
          individual: r.individual,
          careerGs: r.careerGs,
          hof: r.hof,
          lines: r.lines,
        })),
      };
    }),
  };
}
