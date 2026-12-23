import type { LeagueSnapshot } from '../data/leagueSnapshot.ts';
import { resolvedTag } from '../data/liveSeason.ts';
import type { Contract } from '../types.ts';

export interface BookRow {
  name: string;
  /** Gamertag that has a player page. Null until the gamertag is verified. */
  tag: string | null;
  years: string;
  terms: string;
  /** What the commissioner still has to confirm, in plain words. */
  confirm: string[];
  note: string;
  /** On the books but not taking a roster spot. */
  benched: boolean;
}

export interface TeamBook {
  team: string;
  captain: string;
  rows: BookRow[];
  /** Players who were on the sheet and have since left. */
  gone: BookRow[];
  /** Players on the roster, captain included. */
  count: number;
  left: number | null;
  used: number | null;
  cap: number | null;
}

const LEFT = /^(gone|cut|released|waived)$/i;

const CONFIRM: Record<string, string> = {
  pending_resign: 're-signing',
  pending_prior_option: 'last season’s option',
  unverified_identity: 'gamertag',
  sheet_warning: 'contract terms',
  cap_mismatch: 'title bonus',
  posted_used_mismatch: 'token total',
};
const confirmText = (code: string) => CONFIRM[code] ?? code.replaceAll('_', ' ');
const yearsText = (n: number | null) => (n == null ? '?' : `${n} yr${n === 1 ? '' : 's'}`);

/** One team's roster and contracts. Live database terms win over the posted sheet when both exist. */
export function teamBook(sheet: Contract, captains: Record<string, string | undefined>, live?: LeagueSnapshot): TeamBook {
  const current = live?.teams.find((t) => t.name === sheet.team);
  const captain = live ? current?.captain_gamertag ?? '' : captains[sheet.team] ?? '';
  const isCaptain = (name: string | null) => !!captain && !!name && name.toLowerCase() === captain.toLowerCase();
  let rows: BookRow[];
  let gone: BookRow[] = [];
  if (live) {
    rows = live.contracts
      .filter((c) => c.team_id === current?.id && c.player_id !== current?.captain_player_id && !isCaptain(c.gamertag))
      .map((c) => {
        const tag = resolvedTag(c);
        const confirm = new Set(c.unresolved.map(confirmText));
        if (!tag) confirm.add('gamertag');
        if (c.status === 'pending') confirm.add('signing');
        if (c.years_left == null) confirm.add('years');
        if (c.no_trade == null || c.guaranteed_starter == null || c.reserve == null) confirm.add('clauses');
        const benched = c.bench_status === 'commissioner_benched';
        const terms = [
          (c.reserve || c.status === 'reserve') && 'Reserve',
          (benched || c.status === 'benched') && 'Benched',
          c.guaranteed_starter && 'Guaranteed starter',
          c.option === 'player' && 'Player option',
          c.option === 'team' && 'Team option',
          c.no_trade && 'No-trade',
        ].filter(Boolean).join(' · ');
        return { name: c.gamertag, tag, years: yearsText(c.years_left), terms, confirm: [...confirm], note: '', benched };
      });
  } else {
    const posted = sheet.rows.filter((r) => !isCaptain(r[1])).map((r) => ({
      left: LEFT.test((r[0] || '').trim()),
      row: {
        name: r[1] || r[0], tag: r[1], years: r[3] || '?', terms: (r[2] || '').split(' · ').filter((t) => t !== r[3] && t !== 'active').join(' · '), confirm: [] as string[],
        note: r[4] !== 'ok' && r[5] ? r[5] : '', benched: false,
      },
    }));
    rows = posted.filter((p) => !p.left).map((p) => p.row);
    gone = posted.filter((p) => p.left).map((p) => p.row);
  }
  return {
    team: sheet.team, captain, rows, gone,
    count: rows.filter((r) => !r.benched).length + (captain ? 1 : 0),
    left: sheet.cap != null && sheet.used != null ? sheet.cap - sheet.used : null,
    used: sheet.used, cap: sheet.cap,
  };
}
