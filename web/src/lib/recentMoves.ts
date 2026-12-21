import type { Tx } from '../types.ts';

const STAMP = /^(\S+ \d+)\s*·\s*(\d+):(\d+)\s*(AM|PM)/i;

function stamp(tx: Tx) {
  const m = STAMP.exec(tx.d);
  if (!m) return null;
  return { day: m[1], minute: (Number(m[2]) % 12) * 60 + Number(m[3]) + (/pm/i.test(m[4]) ? 720 : 0) };
}

/**
 * The log, newest first. It is kept by day, but moves within a day are recorded team by team, so
 * order those by their posted time. Dates carry no year: only neighbours on the same day are
 * compared, and a move without a time stays where it was logged.
 */
export function recentMoves(log: readonly Tx[]): Tx[] {
  const rows = log.map((tx) => ({ tx, at: stamp(tx) }));
  for (let i = 0; i < rows.length; ) {
    let j = i + 1;
    while (rows[i].at && j < rows.length && rows[j].at?.day === rows[i].at!.day) j++;
    const day = rows.slice(i, j);
    if (day.length > 1) rows.splice(i, day.length, ...day.sort((a, b) => a.at!.minute - b.at!.minute));
    i = j;
  }
  return rows.map((r) => r.tx).reverse();
}
