import type { Consts, SeasonData, SeasonKey } from '../types';

async function getJSON<T>(file: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!res.ok) {
    throw new Error(`Could not load ${file} (${res.status}). Run the Python pipeline, then node extract.js.`);
  }
  return res.json() as Promise<T>;
}

function obj<T extends object>(v: unknown): T {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : ({} as T);
}
function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

export interface LeagueData {
  seasons: Record<SeasonKey, SeasonData>;
  consts: Consts;
}

export async function loadLeague(): Promise<LeagueData> {
  const [s1, s2, s3, raw] = await Promise.all([
    getJSON<SeasonData>('s1.json'),
    getJSON<SeasonData>('s2.json'),
    getJSON<SeasonData>('s3.json'),
    getJSON<Record<string, unknown>>('consts.json'),
  ]);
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
    TX: arr(raw.TX),
    CRULES: arr(raw.CRULES),
    TAGS: obj(raw.TAGS),
    S1CHAMPS: arr(raw.S1CHAMPS),
    S2CHAMPS: arr(raw.S2CHAMPS),
    DRAFT: obj(raw.DRAFT),
    CAREER: obj(raw.CAREER),
  };
  return { seasons: { s1, s2, s3 }, consts };
}
