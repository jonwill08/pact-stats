import { evaluateTeam, type Deal } from './contractRules.ts';
import type { Contract } from '../types.ts';
import type { LeagueSnapshot } from '../data/leagueSnapshot.ts';
import rules from '../data/rules.json' with { type: 'json' };

export type TradeTeam = { team: string; captain?: string; cap: number | null; used: number | null; contracts: Deal[]; revision?: number; captainId?: string | null };
export type Pick = { team: number; out: number[] };
export type Pair = [Pick, Pick];
export const emptyPair = (): Pair => [{team: 0, out: []}, {team: 1, out: []}];
const key = (s?: string | null) => s?.toLowerCase().replace(/[^a-z0-9]/g, '');

export function tradeBook(book: Contract[], captains: Record<string, string>): TradeTeam[] {
  return book.map(({team, cap, used, rows}) => ({
    team, cap, used, captain: captains[team],
    contracts: rows.filter(r => !/^(gone|cut|released|waived)$/i.test(r[0].trim())).map(r => ({
      display: r[0], gamertag: r[1], deal: r[2],
      years_left: /^\s*\d+\b/.test(r[3] ?? '') ? parseInt(r[3]!, 10) : null,
      sheet_status: r[4], note: r[5], no_trade: /\bntc\b|no[- ]trade/i.test(r[2]),
    })),
  }));
}


// Use the structured public snapshot, not the lossy display tuples.
// Revision is included in the link fingerprint; never replay a selection onto a changed live book.
export function liveTradeBook(snapshot: LeagueSnapshot): TradeTeam[] {
  return snapshot.teams.map(t => ({
    team:t.name, cap:t.cap, used:t.used, captain:t.captain_gamertag??undefined,
    captainId:t.captain_player_id, revision:snapshot.revision,
    contracts:snapshot.contracts.filter(c=>c.team_id===t.id).map(c=>({
      playerId:c.player_id, display:c.gamertag,
      gamertag:c.player_id.startsWith('u')||c.unresolved.includes('unverified_identity')?null:c.gamertag,
      years_left:c.years_left, status:c.status, bench_status:c.bench_status,
      roster_status:c.roster_status, availability:c.availability,
      option:c.option as Deal['option'], no_trade:c.no_trade,
      guaranteed_starter:c.guaranteed_starter, reserve:c.reserve,
      prior_option:c.unresolved.includes('pending_prior_option'),
      returning_expired:c.unresolved.includes('pending_resign'),
      unresolved:c.unresolved,
      deal:[c.status,c.option&&c.option+' option',c.no_trade&&'no-trade clause',c.guaranteed_starter&&'guaranteed starter'].filter(Boolean).join(' · '),
    })),
  }));
}

export function tradeSource(book: Contract[], captains: Record<string,string>, liveEnabled: boolean, snapshot?: LeagueSnapshot, stale=false) {
  if(!liveEnabled)return tradeBook(book,captains);
  if(!snapshot||stale)return null;
  // A missing captain mapping makes both eligibility and budget exclusion ambiguous.
  if(snapshot.teams.length<2||snapshot.teams.some(t=>!t.captain_player_id||!t.captain_gamertag))return null;
  return liveTradeBook(snapshot);
}

export function locked(team: TradeTeam, row: Deal) {
  if (!key(row.gamertag)) return 'Unverified';
  if ((row.playerId&&row.playerId===team.captainId)||key(row.gamertag) === key(team.captain)) return 'Captain';
  if (row.bench_status === 'commissioner_benched'||row.status==='benched') return 'Benched';
  if(row.status==='pending'||(row.roster_status&&row.roster_status!=='roster')||(row.availability&&row.availability!=='signed'))return 'Status needs review';
  if(row.no_trade===null||row.guaranteed_starter===null||row.reserve===null)return 'Unknown clause';
  if (row.years_left == null) return 'Unknown term';
  return '';
}

// Compact change detector for shared links. The same row numbers must refer to the same terms.
export function bookVersion(book: TradeTeam[]) {
  let value = 0;
  for (const ch of JSON.stringify([rules, book])) value = (Math.imul(value, 31) + ch.charCodeAt(0)) >>> 0;
  return value.toString(36);
}

export function tradeHash(book: TradeTeam[], pair: Pair) {
  return '#s4-league-trade/v1/' + bookVersion(book) + '/' +
    pair.map(p => [p.team, ...p.out].join('.')).join('/');
}

export function readTrade(raw: string, book: TradeTeam[]): Pair | null {
  if (book.length<2) return null;
  if (!raw.includes('/')) return emptyPair();
  const parts = raw.split('/');
  if (raw.length > 512 || parts.length !== 5 || parts[0] !== '#s4-league-trade' || parts[1] !== 'v1' || parts[2] !== bookVersion(book)) return null;
  const result: Pick[] = [];
  for (const part of parts.slice(3)) {
    if (!/^\d+(\.\d+)*$/.test(part)) return null;
    const [team, ...out] = part.split('.').map(Number);
    const side = book[team];
    if (!side || new Set(out).size !== out.length || out.some(i => !side.contracts[i] || locked(side, side.contracts[i]))) return null;
    result.push({ team, out });
  }
  return result[0].team === result[1].team ? null : [result[0], result[1]];
}

export function simulate(book: TradeTeam[], pair: Pair, context: Parameters<typeof evaluateTeam>[1]) {
  if (!readTrade(tradeHash(book, pair), book)) throw new Error('Invalid trade');
  return pair.map((pick, i) => {
    const team = book[pick.team];
    const other = pair[1 - i];
    const outgoing = pick.out.map(n => team.contracts[n]);
    const incoming = other.out.map(n => book[other.team].contracts[n]);
    const contracts = team.contracts.filter((_, n) => !pick.out.includes(n)).concat(incoming);
    const before = evaluateTeam(team, context);
    const after = evaluateTeam({ ...team, used: null, contracts }, context);
    return { team, before, after, outgoing, incoming };
  });
}
