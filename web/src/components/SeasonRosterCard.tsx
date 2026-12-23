import { useLeague } from '../data/LeagueContext';
import { SEASONS, type Contract } from '../types';
import { teamBook } from '../lib/contractBook';
import rules from '../data/rules.json';
import { ContractRows } from './ContractRows';
import { Card, PlayerLink, TeamMark } from './ui';

/** A team's current roster and contracts, on the team page. */
export function SeasonRosterCard({ sheet }: { sheet: Contract }) {
  const { seasons, consts, live } = useLeague();
  const book = teamBook(sheet, consts.CAPT3, live);
  const max = rules.rosterMax + 1;
  const captainSeason = SEASONS.slice().reverse().find((k) => [...seasons[k].players, ...seasons[k].po_players].some((p) => p.player === book.captain));
  return (
    <Card>
      <div className="flex items-center gap-3">
        <TeamMark team={sheet.team} className="h-12 w-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-extrabold uppercase">Roster and contracts</h2>
          <p className="text-xs text-muted">{book.captain ? <><PlayerLink name={book.captain} season={captainSeason ?? 's4'} /> · Captain</> : 'Captain unverified'}</p>
        </div>
      </div>
      <div className="my-3 grid grid-cols-2 gap-2 rounded-lg bg-soft p-3 text-center">
        <div><p className="text-xs text-muted">Players, with captain</p><p className={'font-display text-2xl font-extrabold nums ' + (book.count > max ? 'text-bad' : '')}>{book.count} of {max}</p></div>
        <div><p className="text-xs text-muted">Tokens left</p><p className={'font-display text-2xl font-extrabold nums ' + (book.left != null && book.left < 0 ? 'text-bad' : 'text-accent')}>{book.left ?? '–'}</p></div>
      </div>
      <ContractRows rows={book.rows} season="s4" />
      <p className="mt-3 text-xs"><a className="font-semibold text-accent hover:underline" href="#s4-league-contracts">All teams →</a></p>
    </Card>
  );
}
