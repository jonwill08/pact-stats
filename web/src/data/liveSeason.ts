import type { LeagueSnapshot } from './leagueSnapshot.ts';
import type { Consts, Contract, Tx } from '../types.ts';
import { importedMove, kindLabel } from '../lib/liveMoves.ts';

export function resolvedTag(person: {player_id:string;gamertag:string;unresolved:readonly string[]}) {
  return person.player_id.startsWith('u')||person.unresolved.includes('unverified_identity')?null:person.gamertag;
}

/** Dates are authoritative where known; preserve deterministic numeric ID order for same days. */
export function orderedMoves(snapshot:LeagueSnapshot){
  return [...snapshot.transactions].sort((a,b)=>(a.date??'').localeCompare(b.date??'')||a.id.localeCompare(b.id,undefined,{numeric:true}));
}

export function seasonFields(snapshot: LeagueSnapshot): Pick<Consts, 'CONTRACTS4' | 'FREE_AGENTS' | 'FREE_AGENTS_NOTE' | 'TX'> {
  const teams = new Map(snapshot.teams.map(t => [t.id, t.name]));
  const book: Contract[] = snapshot.teams.map(t => ({
    team: t.name, cap: t.cap, used: t.used,
    note: t.captain_gamertag ? 'Captain · ' + t.captain_gamertag : undefined,
    rows: snapshot.contracts.filter(c => c.team_id === t.id).map(c => {
      const terms = [
        c.status, c.option && c.option + ' option', c.no_trade && 'no trade',
        c.guaranteed_starter && 'guaranteed starter',
        c.bench_status === 'commissioner_benched' && 'commissioner benched',
        (c.no_trade===null||c.guaranteed_starter===null||c.reserve===null) && 'clauses unconfirmed',
      ].filter(Boolean).join(' · ');
      return [c.gamertag, resolvedTag(c), terms, c.years_left?.toString() ?? null,
        c.unresolved.length||!resolvedTag(c)||c.status==='pending'||c.years_left===null ? 'Review' : '—', c.unresolved.join(', ').replaceAll('_', ' ')];
    }),
  }));
  const moves: Tx[] = orderedMoves(snapshot).map(m => {
    const team = teams.get(m.team_id ?? '') ?? 'League';
    const move = importedMove(m.display, team) ?? { type: kindLabel(m.kind), who: [m.display ?? 'Recorded move'] };
    return { d: m.display_date ?? m.date ?? 'Undated', team, ...move, note: m.note ?? undefined, player_id: m.player_id };
  });
  return {
    CONTRACTS4: book, TX: moves, FREE_AGENTS_NOTE: '',
    FREE_AGENTS: snapshot.free_agents.map(a => [a.gamertag, resolvedTag(a), a.unresolved.join(', ').replaceAll('_', ' ')]),
  };
}
