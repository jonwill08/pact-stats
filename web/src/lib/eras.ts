import type { SeasonKey } from '../types';

/**
 * Hand-edited. Not produced by the pipeline.
 * One object per era. Pact 1 stays open through Season 3 and any later seasons
 * until the league redrafts. See README, "Closing an era".
 */
export interface Era {
  id: string;
  name: string;
  /** Seasons that count for this era. Legacy starts over for a new era. */
  seasons: SeasonKey[];
  /** True after the league inducts the class. */
  closed: boolean;
  /**
   * Frozen gamertags, in Hall of Fame order, written when the era closes.
   * If `closed` is true and this is missing or empty, the site computes the
   * top 10 instead, and a later box-score fix can still change the class.
   */
  inducted?: string[];
}

export const ERAS: Era[] = [
  { id: 'pact1', name: 'Pact 1', seasons: ['s1', 's2', 's3', 's4'], closed: false },
];

/**
 * Score needed to be on track. `base` holds through the season before `climbAt`.
 * Each season from `climbAt` on adds `step`. This follows the league's season
 * count, so it keeps climbing in Pact 2 unless these numbers change.
 */
export const HOF_FLOOR = {
  base: 21,
  step: 10,
  climbAt: 's4' as SeasonKey,
};

function seasonNumber(key: string) {
  const n = Number(String(key).replace(/\D/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Floor after this many league seasons. Three seasons is still the base. */
export function hofFloor(seasonCount: number, schedule = HOF_FLOOR) {
  const start = seasonNumber(schedule.climbAt);
  if (seasonCount < start) return schedule.base;
  return schedule.base + (seasonCount - (start - 1)) * schedule.step;
}

export function nextHofFloor(seasonCount: number, schedule = HOF_FLOOR) {
  return hofFloor(seasonCount + 1, schedule);
}
