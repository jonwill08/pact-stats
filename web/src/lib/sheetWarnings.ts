import type { Consts } from '../types.ts';
import { CHAMPION } from './awards.ts';
import { evaluateTeam } from './contractRules.ts';
import type { TradeTeam } from './trades.ts';
import rules from '../data/rules.json' with { type: 'json' };

type Honors = Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>;

/** Plain-language limit breaches on a posted sheet. Open rulings and missing details are left out. */
export function sheetWarnings(team: TradeTeam, consts: Honors): string[] {
  const titles: Record<string, number> = {};
  for (const champ of Object.values(CHAMPION)) if (champ) titles[champ] = (titles[champ] ?? 0) + 1;
  const result = evaluateTeam(team, {
    titles,
    award_names: [
      ...consts.AW.filter((a) => a.name !== 'Champions').flatMap((a) => a.players.map((p) => p[0])),
      ...[...consts.AW2O, ...consts.AW3O].filter((a) => !a.pending).flatMap((a) => a.w ?? []),
    ],
    box_players: [],
    aliases: {},
  });
  const text: Record<string, string> = {
    roster_over: `${result.roster} players, max ${rules.rosterMax}`,
    over_cap: `${result.used} tokens, cap ${result.cap}`,
    starter_limit: `${result.starters} guaranteed starters, max ${rules.starterMax}`,
    player_option_limit: `${result.playerOptions} player options, max ${rules.playerOptionMax}`,
    team_option_limit: `${result.teamOptions} team options, max ${rules.teamOptionMax}`,
    ntc_limit: `${result.ntcs} no-trade clauses, max ${rules.noTradeMax}`,
    reserve_limit: `${result.reserves} reserves, max ${rules.reserveMax}`,
  };
  return result.findings.flatMap((f) => {
    if (f.code === 'team_option_years') return [`${f.player}: team options need a 1-year deal`];
    return text[f.code] ? [text[f.code]] : [];
  });
}
