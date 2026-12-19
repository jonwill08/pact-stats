import { SEASONS, seasonNum, setCurrentSeason, type Consts, type SeasonData, type SeasonKey } from '../types.ts';

async function getJSON<T>(file: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!res.ok) {
    throw new Error(`Could not load ${file} (${res.status}). Run the Python pipeline, then node extract.js.`);
  }
  return res.json() as Promise<T>;
}

/** A newer season's file may not be published yet. Treat that as an empty season instead of failing the whole site. */
async function getOptionalSeason(file: string): Promise<Partial<SeasonData>> {
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'data/' + file);
    if (!res.ok) return {};
    return (await res.json()) as Partial<SeasonData>;
  } catch {
    return {};
  }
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
  consts: Consts;
}

export async function loadLeague(): Promise<LeagueData> {
  const base: SeasonKey[] = ['s1', 's2', 's3'];
  const [loaded, raw] = await Promise.all([
    Promise.all(SEASONS.map((k) => (base.includes(k) ? getJSON<SeasonData>(k + '.json') : getOptionalSeason(k + '.json')))),
    getJSON<Record<string, unknown>>('consts.json'),
  ]);
  const seasons = Object.fromEntries(SEASONS.map((k, i) => [k, normalizeSeason(loaded[i])])) as Record<SeasonKey, SeasonData>;
  // Default view: the newest season with at least one game.
  const withGames = SEASONS.filter((k) => seasons[k].games.length > 0);
  setCurrentSeason(withGames.length ? withGames.reduce((a, b) => (seasonNum(b) > seasonNum(a) ? b : a)) : 's1');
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
  return { seasons, consts, frontOffice: raw.front_office as LeagueData['frontOffice'] };
}
