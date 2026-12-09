/** How a name's place on one award list changed. Indexes are 0-based list order. */
export type RankMove =
  | { kind: 'up'; spots: number }
  | { kind: 'down'; spots: number }
  | { kind: 'same' }
  | { kind: 'new' };

export function rankMove(name: string, current: string[], previous: string[]): RankMove {
  const now = current.indexOf(name);
  const then = previous.indexOf(name);
  if (then < 0) return { kind: 'new' };
  const delta = then - now;
  if (delta > 0) return { kind: 'up', spots: delta };
  if (delta < 0) return { kind: 'down', spots: -delta };
  return { kind: 'same' };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Dec 8" in the Season 3 slate. Jan–Jul are the next year when the slate also has a fall date. */
export function parseSlateDate(label: string, dates: string[]): Date | null {
  const m = /^([A-Za-z]+)\s+(\d{1,2})$/.exec(label.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
  if (month < 0) return null;
  const hasFall = dates.some((d) => {
    const mm = /^([A-Za-z]+)/.exec(d.trim());
    if (!mm) return false;
    const mo = MONTHS.indexOf(mm[1].slice(0, 3).toLowerCase());
    return mo >= 8;
  });
  const year = hasFall && month <= 6 ? 2027 : 2026;
  return new Date(year, month, Number(m[2]));
}

export function latestSlateDate(dates: string[]): Date | null {
  let best: Date | null = null;
  for (const label of dates) {
    const d = parseSlateDate(label, dates);
    if (!d) continue;
    if (!best || d.getTime() > best.getTime()) best = d;
  }
  return best;
}

/** Midnight on the day `days` before `latest`. Games on that morning are not included. */
export function daysEarlier(latest: Date, days: number): Date {
  return new Date(latest.getFullYear(), latest.getMonth(), latest.getDate() - days);
}
