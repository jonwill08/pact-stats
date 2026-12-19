import type { LeagueSnapshot } from './leagueSnapshot.ts';
import type { Consts, Contract, Tx } from '../types.ts';

export function seasonFields(snapshot: LeagueSnapshot): Pick<Consts, 'CONTRACTS4' | 'FREE_AGENTS' | 'FREE_AGENTS_NOTE' | 'TX'> {
  const teams = new Map(snapshot.teams.map(t => [t.id, t.name]));
  const book: Contract[] = snapshot.teams.map(t => ({
    team: t.name, cap: t.cap, used: t.used,
    note: t.captain_gamertag ? 'Captain · ' + t.captain_gamertag : undefined,
    rows: snapshot.contracts.filter(c => c.team_id === t.id).map(c => {
      const terms = [
        c.status, c.option && c.option + ' option', c.no_trade && 'no trade',
        c.guaranteed_starter && 'guaranteed starter',
      ].filter(Boolean).join(' · ');
      return [c.gamertag, c.player_id.startsWith('u')?null:c.gamertag, terms, c.years_left?.toString() ?? null,
        c.unresolved.length ? 'Review' : '—', c.unresolved.join(', ').replaceAll('_', ' ')];
    }),
  }));
  const moves: Tx[] = snapshot.transactions.map(m => ({
    d: m.display_date ?? m.date ?? 'Undated', team: teams.get(m.team_id ?? '') ?? 'League',
    type: m.kind, who: [m.display ?? m.id], note: m.note ?? undefined,
  }));
  return {
    CONTRACTS4: book, TX: moves, FREE_AGENTS_NOTE: '',
    FREE_AGENTS: snapshot.free_agents.map(a => [a.gamertag, a.player_id.startsWith('u')?null:a.gamertag, a.unresolved.join(', ').replaceAll('_', ' ')]),
  };
}
