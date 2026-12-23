export type SeasonKey = 's1' | 's2' | 's3' | 's4';
/** Every season the site knows, oldest first. Add 's5' here (and the pipeline files) for Season 5. */
export const SEASONS: SeasonKey[] = ['s1', 's2', 's3', 's4'];
/**
 * The season shown by default (unprefixed hashes like #home). Starts at 's3' and is set once by
 * setCurrentSeason() in data/load.ts before the app renders: the newest season that has games.
 * So an empty Season 4 leaves Season 3 as the default, and the first Season 4 game switches it.
 */
export let CURRENT: SeasonKey = 's3';
export function setCurrentSeason(s: SeasonKey) {
  CURRENT = s;
}
/** 1 for 's1', 4 for 's4'. */
export function seasonNum(s: SeasonKey | string) {
  return Number(String(s).replace(/\D/g, '')) || 0;
}
/** Seasons from the first through s, oldest first. */
export function seasonsThroughKey(s: SeasonKey): SeasonKey[] {
  const i = SEASONS.indexOf(s);
  return i < 0 ? SEASONS.slice() : SEASONS.slice(0, i + 1);
}
/** The season before s, or null for the first season. */
export function prevSeason(s: SeasonKey): SeasonKey | null {
  const i = SEASONS.indexOf(s);
  return i > 0 ? SEASONS[i - 1] : null;
}
export const SEASON_NAME = Object.fromEntries(SEASONS.map((s) => [s, 'Season ' + seasonNum(s)])) as Record<SeasonKey, string>;

export interface BoxPlayer {
  p: string;
  g: string;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fg: string;
  tp: string;
  ft: string;
  note?: string;
}

export interface Side {
  team: string;
  name: string;
  crew?: string;
  pts: number;
  players: BoxPlayer[];
}

export interface Game {
  id: number;
  full: boolean;
  date?: string;
  playoff: boolean;
  label: string;
  key: string;
  recap?: string;
  sides: Side[];
}

export type TaggedGame = Game & { season: SeasonKey };

/** Matchup log row: [label, opponent team, player guarded, pts, fg, his usual, +/−, reported flag]. */
export type MLog = [string, string, string, number, string, number | null, number | null, number];

export interface PlayerAvg {
  player: string;
  team: string;
  teams: Record<string, number>;
  gp: number;
  w: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fg: number | null;
  tp: number | null;
  ft: number | null;
  fgma: string;
  tpma: string;
  ftma: string;
  opp: number;
  net: number;
  ofg: number | null;
  ofgma: string;
  grd: string;
  partial: boolean;
  gs: number | null;
  pie: number | null;
  piep: number | null;
  drtg: number | null;
  drp: number | null;
  mpm: number | null;
  mraw: number | null;
  mgsd: number | null;
  msum: number;
  mn: number;
  mlog: MLog[];
  dop?: number;
  dposs?: number;
  dx?: number;
  gsp: number | null;
  ts: number | null;
  tsp: number | null;
  lg?: { gs: number | null; ts: number | null };
  /** Optional. Added by nba_comps.py. Empty comps means fewer than the minimum games. */
  nba?: NbaComp | null;
}

export interface NbaLine {
  pts: number | null;
  reb: number | null;
  ast: number | null;
  fg: number | null;
  tp: number | null;
}

export interface NbaHit {
  name: string;
  season: string;
  team: string;
  pos?: string;
  score: number;
  why: string;
  stats: NbaLine;
}

export interface NbaComp {
  gp: number;
  min: number;
  you?: NbaLine;
  comps: NbaHit[];
}

export interface Standing {
  team: string;
  crew: string;
  sw: number;
  sl: number;
  w: number;
  l: number;
  pf: number;
  pa: number;
  gp: number;
}

export interface Series {
  round: string;
  keys: string[];
  a: string;
  b: string;
  wa: number;
  wb: number;
}

export interface SeasonData {
  players: PlayerAvg[];
  po_players: PlayerAvg[];
  by_pos: Record<string, PlayerAvg[]>;
  po_by_pos: Record<string, PlayerAvg[]>;
  games: Game[];
  standings: Standing[];
  series: Series[];
  /** Optional. One row per player who cleared the playoff-run floor. */
  playoff_runs?: PlayoffRun[];
  playoff_run_min?: number;
  /** Regular season is over (season_meta.json regular_season_final). */
  final?: boolean;
  /** The commissioner's playoff seeds, 1st first. When set, the final standings use this order. */
  seeds?: string[];
  /** Matchups that were never played: [team, team, games]. */
  unplayed?: [string, string, number][];
  playoff_note?: string;
  /** Player to the lineup slot he guards (0 = PG), from season_meta.json. Everyone else guards his own slot. */
  matchup_rules?: Record<string, number>;
}

export interface PlayoffRun {
  player: string;
  season: SeasonKey;
  team: string;
  gp: number;
  gs: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fg: number | null;
  tp: number | null;
  ft: number | null;
  fgma: string;
  tpma: string;
  ftma: string;
}

export interface AwardS1 {
  name: string;
  final?: boolean;
  team?: string;
  short?: string;
  players: [string, string][];
}

export interface AwardS2 {
  name: string;
  w: string[];
  note?: string;
  pending?: boolean;
}

export type ContractRow = [string, string | null, string, string | null, string, string];

export interface Contract {
  team: string;
  used: number | null;
  cap: number | null;
  note?: string;
  rows: ContractRow[];
  fix?: string;
}

export interface Tx {
  /** Newsroom-only metadata derived from the public move projection. */
  newsroom_id?: string;
  source_date?: string;
  source_display?: string;
  /** Canonical public league player ID, present only on live move projection. */
  player_id?: string | null;
  d: string;
  team: string;
  type: string;
  who: string[];
  note?: string;
  note2?: string;
}

export interface Consts {
  AW: AwardS1[];
  AW2O: AwardS2[];
  AW3O: AwardS2[];
  CAPT3: Record<string, string>;
  CAPTAINS: Record<string, string>;
  FORMER: Record<string, string>;
  NICK: Record<string, string>;
  HIDDEN: Record<string, string>;
  CONTRACTS: Contract[];
  CONTRACTS3: Contract[];
  /** Season 4 sheets as teams post them (league_moves.json). Teams that haven't posted are absent. */
  CONTRACTS4: Contract[];
  /** Current free agents, hand-kept in league_moves.json: [name as listed, gamertag or null, note]. */
  FREE_AGENTS: [string, string | null, string][];
  /** Where the free-agent list came from and when. */
  FREE_AGENTS_NOTE: string;
  TX: Tx[];
  CRULES: (string | number)[][];
  TAGS: Record<string, string>;
  S1CHAMPS: string[];
  S2CHAMPS: string[];
  S3CHAMPS: string[];
  DRAFT: Record<string, [number, string]>;
  CAREER: Record<string, [string, string, string][]>;
}

export const POS = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
