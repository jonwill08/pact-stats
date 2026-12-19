import rules from '../data/rules.json' with { type: 'json' };

export interface Deal {
  playerId?: string;
  roster_status?: string | null;
  availability?: string | null;
  unresolved?: readonly string[];
  display?: string;
  gamertag?: string | null;
  years_left?: number | null;
  deal?: string;
  status?: string;
  bench_status?: string | null;
  option?: 'team' | 'player' | null;
  no_trade?: boolean | null;
  guaranteed_starter?: boolean | null;
  reserve?: boolean | null;
  sheet_status?: string;
  note?: string;
  immediate_signing?: boolean;
  confirmed_resign?: boolean;
  prior_option?: boolean;
  returning_expired?: boolean;
}

interface Sheet {
  team: string;
  captain?: string | null;
  cap?: number | null;
  used?: number | null;
  contracts: readonly Deal[];
}

interface Context {
  titles: Record<string, number>;
  // Include every completed season, including Season 1.
  award_names: readonly string[];
  box_players: readonly string[];
  aliases: Record<string, string>;
}

const key = (s?: string | null) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Pure advisory evaluation. No inferred years from option text or changes to sheet notes.
export function evaluateTeam(sheet: Sheet, context: Context) {
  const aliases = new Map(Object.entries(context.aliases).map(([a, tag]) => [key(a), tag]));
  const resolve = (s: string) => key(aliases.get(key(s)) || s);
  const awards = new Set(context.award_names.map(resolve));
  const played = new Set(context.box_players.map(resolve));
  const cap = rules.baseCap + (context.titles[sheet.team] ?? 0) * rules.tokensPerTitle;
  const findings: { code: string; player?: string }[] = [];
  function report(code: string, player?: string) {
    findings.push(player ? { code, player } : { code });
  }
  let used = 0, roster = 0, incomplete = false;
  let unknownStarters=false, unknownNTCs=false, unknownReserves=false;
  let playerOptions = 0, teamOptions = 0, starters = 0, ntcs = 0, reserves = 0, resigns = 0;
  if (sheet.cap != null && sheet.cap !== cap) report('cap_mismatch');

  for (const row of sheet.contracts) {
    if (row.status && !['active', 'reserve', 'benched', 'pending'].includes(row.status)) continue;
    const tag = row.gamertag || aliases.get(key(row.display));
    const name = tag || row.display;
    const note = row.note ?? '';
    const deal = (row.deal ?? '').toLowerCase();
    const years = row.years_left;
    const prior = row.prior_option || /exercised|opted in|picked up|option year/.test(deal) || /option year|team-option year/i.test(note);
    const kind = row.option ?? (deal.includes('player option') ? 'player' : deal.includes('team option') ? 'team' : null);
    const reserve = row.reserve ?? (row.status === 'reserve' || deal.includes('reserve'));
    if (!tag) report('unverified_identity', name);
    else if (!row.gamertag) report('alias_matched', name);
    if (note && ['warn', 'bad'].includes(row.sheet_status ?? '') || row.unresolved?.includes('sheet_warning')) report('sheet_warning', name);
    if (row.status==='pending'||(row.status==='benched'&&row.bench_status!=='commissioner_benched')||(row.roster_status&&row.roster_status!=='roster'&&! (row.bench_status==='commissioner_benched')))report('pending_roster_status',name);
    if(row.no_trade===null||row.guaranteed_starter===null||row.reserve===null)report('unknown_clauses',name);
    for(const flag of row.unresolved??[])if(!['sheet_warning','unverified_identity','pending_prior_option','pending_resign'].includes(flag))report(flag,name);
    if (prior) report('pending_prior_option', name);
    if (row.confirmed_resign) resigns++;
    else if (row.returning_expired || /deal ended|back on a|signed back|back from|returning|after his .* ended/i.test(note + ' ' + deal)) {
      report('pending_resign', name);
    }

    const captain = !!tag && !!sheet.captain && resolve(tag) === resolve(sheet.captain);
    const bench = row.bench_status === 'commissioner_benched';
    if (!captain && !bench) roster++;
    if (!captain && !(bench && rules.confirmedBenchRefund)) {
      if (years == null || !Number.isSafeInteger(years) || years < 0) {
        incomplete = true;
        report('unknown_years', name);
      } else used += years * rules.tokensPerGuaranteedYear;
    }
    if (kind === 'player' && !prior) {
      playerOptions++;
      if (tag && !awards.has(resolve(tag))) report('player_option_ineligible', name);
    }
    if (kind === 'team' && !prior) {
      teamOptions++;
      if (years != null && years !== rules.teamOptionYears) report('team_option_years', name);
    }
    if(row.reserve===null)unknownReserves=true;
    else if (reserve) reserves++;
    if(row.guaranteed_starter===null)unknownStarters=true;
    if(row.no_trade===null)unknownNTCs=true;
    if (row.guaranteed_starter!==null&&(row.guaranteed_starter ?? deal.includes('guaranteed starter'))) starters++;
    if (row.no_trade!==null&&(row.no_trade ?? /ntc|no[- ]trade/.test(deal))) ntcs++;
    const immediate = row.immediate_signing ?? /new to the league|no box scores/i.test(note);
    if (immediate && tag && !played.has(resolve(tag)) && !reserve) report('rookie_not_reserve', name);
  }

  if (used > cap) report('over_cap');
  if (!incomplete && sheet.used != null && used !== sheet.used) report('posted_used_mismatch');
  if (roster > rules.rosterMax) report('roster_over');
  if (roster < rules.rosterMin) report('roster_under');
  if (playerOptions > rules.playerOptionMax) report('player_option_limit');
  if (teamOptions > rules.teamOptionMax) report('team_option_limit');
  if (reserves > rules.reserveMax) report('reserve_limit');
  if (starters > rules.starterMax) report('starter_limit');
  if (ntcs > rules.noTradeMax) report('ntc_limit');
  if (resigns > rules.resignMax) report('resign_limit');
  return { version: rules.version, cap, roster, used: incomplete ? null : used,
    remaining: incomplete ? null : cap - used, playerOptions, teamOptions, starters:unknownStarters?null:starters, ntcs:unknownNTCs?null:ntcs, reserves:unknownReserves?null:reserves, resigns, findings };
}
