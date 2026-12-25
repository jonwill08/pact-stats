import { SEASONS, setCurrentSeason, type Consts, type SeasonData, type SeasonKey } from '../types.ts';

async function getJSON<T>(file: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!res.ok) {
    throw new Error(`Could not load ${file} (${res.status}). In development, run the Python pipeline, then node extract.js.`);
  }
  return res.json() as Promise<T>;
}

/** Null when the file can't be read. Every build publishes it, even before the season's first game, so that is never "no games yet". */
export async function fetchSeason(url: string): Promise<Partial<SeasonData> | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SeasonData> | null;
    return Array.isArray(data?.games) ? data : null;
  } catch {
    return null;
  }
}

/** The newest season with a game. A season that didn't load counts too, because it may have games. */
export function defaultSeason(seasons: Record<SeasonKey, SeasonData>, unavailable: SeasonKey[]): SeasonKey {
  return SEASONS.filter((k) => seasons[k].games.length > 0 || unavailable.includes(k)).at(-1) ?? 's1';
}

/** Fill in any missing lists so an empty or partial season never crashes a page. */
export function normalizeSeason(d: Partial<SeasonData> | null | undefined): SeasonData {
  const x = d && typeof d === 'object' ? d : {};
  return {
    ...x,
    players: arr(x.players),
    po_players: arr(x.po_players),
    by_pos: obj(x.by_pos),
    po_by_pos: obj(x.po_by_pos),
    games: arr(x.games),
    standings: arr(x.standings),
    series: arr(x.series),
    playoff_runs: arr(x.playoff_runs),
  } as SeasonData;
}

function obj<T extends object>(v: unknown): T {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : ({} as T);
}
function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

export interface LeagueData {
  live?: import('./leagueSnapshot').LeagueSnapshot;
  liveStale?: boolean;
  frontOffice?: import('../lib/frontOffice.ts').FrontOfficeFeed;
  seasons: Record<SeasonKey, SeasonData>;
  /** Seasons whose stats didn't load. Their lists are empty, which doesn't mean no games were played. */
  unavailable: SeasonKey[];
  consts: Consts;
}

export async function loadLeague(): Promise<LeagueData> {
  const base: SeasonKey[] = ['s1', 's2', 's3'];
  const [loaded, raw] = await Promise.all([
    Promise.all(SEASONS.map((k) => (base.includes(k) ? getJSON<SeasonData>(k + '.json') : fetchSeason(`${import.meta.env.BASE_URL}data/${k}.json`)))),
    getJSON<Record<string, unknown>>('consts.json'),
  ]);
  const seasons = Object.fromEntries(SEASONS.map((k, i) => [k, normalizeSeason(loaded[i])])) as Record<SeasonKey, SeasonData>;
  const unavailable = SEASONS.filter((_, i) => !loaded[i]);
  setCurrentSeason(defaultSeason(seasons, unavailable));
  const consts: Consts = {
    AW: arr(raw.AW),
    AW2O: arr(raw.AW2O),
    AW3O: arr(raw.AW3O),
    CAPT3: obj(raw.CAPT3),
    CAPTAINS: obj(raw.CAPTAINS),
    FORMER: obj(raw.FORMER),
    NICK: obj(raw.NICK),
    HIDDEN: obj(raw.HIDDEN),
    CONTRACTS: arr(raw.CONTRACTS),
    CONTRACTS3: arr(raw.CONTRACTS3),
    CONTRACTS4: arr(raw.CONTRACTS4),
    FREE_AGENTS: arr(raw.FREE_AGENTS),
    FREE_AGENTS_NOTE: typeof raw.FREE_AGENTS_NOTE === 'string' ? raw.FREE_AGENTS_NOTE : '',
    TX: arr(raw.TX),
    CRULES: arr(raw.CRULES),
    TAGS: obj(raw.TAGS),
    S1CHAMPS: arr(raw.S1CHAMPS),
    S2CHAMPS: arr(raw.S2CHAMPS),
    S3CHAMPS: arr(raw.S3CHAMPS),
    DRAFT: obj(raw.DRAFT),
    CAREER: obj(raw.CAREER),
  };
  return { seasons, unavailable, consts, frontOffice: raw.front_office as LeagueData['frontOffice'] };
}
