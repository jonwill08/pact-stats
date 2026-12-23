import type { SeasonKey } from '../types';
import type { BookRow } from '../lib/contractBook';
import { PlayerLink } from './ui';

/** The players on one team's contract sheet: name and clauses on the left, years on the right. */
export function ContractRows({ rows, season }: { rows: BookRow[]; season: SeasonKey }) {
  return (
    <ul className="grid gap-x-8 sm:grid-cols-2">
      {rows.map((r, i) => (
        <li key={r.name + i} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 text-sm">
          <span className="min-w-0 break-words">
            {r.tag ? <PlayerLink name={r.tag} season={season} /> : <strong>{r.name}</strong>}
            {r.terms && <span className="block text-xs text-muted">{r.terms}</span>}
            {r.confirm.length > 0 && <span className="block text-xs font-semibold text-accent">To confirm: {r.confirm.join(', ')}</span>}
            {r.note && <span className="block text-xs text-muted">{r.note}</span>}
          </span>
          <span className="nums shrink-0 font-semibold">{r.years}</span>
        </li>
      ))}
    </ul>
  );
}
