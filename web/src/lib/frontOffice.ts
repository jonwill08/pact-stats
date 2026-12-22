import type { Consts, Contract, PlayerAvg, SeasonData, SeasonKey, Tx } from '../types.ts';
import { SEASON_NAME, seasonNum, seasonsThroughKey } from '../types.ts';
import { CHAMPION } from './awards.ts';
import { computeElo } from './analytics.ts';
import { evaluateTeam, type Deal } from './contractRules.ts';
import { shortTeam } from './format.ts';
import { dedupeTx, seasonForTx } from './newsroom.ts';
import { tradeBook, type TradeTeam } from './trades.ts';
import rules from '../data/rules.json' with { type: 'json' };

export const GM_DISCLAIMER =
  'Pact Network GM Power Rankings are unofficial and season-specific. They are not standings, official awards, or Legacy scores. Team results are not treated as the captain’s alone.';

export const VALUE_MIN_GP = 4;
export const MIN_GAMES_PERFORMANCE = 3;
export const MIN_TEAMS_FOR_CATEGORY = 4;
export const MIN_CATEGORIES_FOR_RANK = 2;
export const MIN_QUALIFIED_DEALS = 2;

export const CURRENT_CATEGORIES = ['performance', 'efficiency', 'construction', 'transactions', 'flexibility'] as const;
export type CurrentCategory = (typeof CURRENT_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<CurrentCategory | 'historical', string> = {
  performance: 'Team performance',
  efficiency: 'Contract efficiency',
  construction: 'Roster construction',
  transactions: 'Transactions',
  flexibility: 'Financial flexibility',
  historical: 'Historical success',
};

export const METHODOLOGY = [
  'Verified posted captains are scored for one season at a time. Later seasons never enter an earlier board.',
  'Current-season management and historical reputation are separate. Historical success combines franchise history and the captain’s verified awards, using only completed seasons before the ranked season (titles, official Captain/GM awards, and playoff appearances). It is never mixed into the current-season rank.',
  `Team performance uses that season’s logged regular-season win percentage and Elo. A team needs ${MIN_GAMES_PERFORMANCE} regular-season games. If the selected season has no games, this category stays off that board.`,
  `Contract efficiency is Game Score per remaining guaranteed year on qualified deals. Qualified means a verified gamertag, posted integer years, not the captain, not a commissioner bench refund, not pending or unresolved, and at least ${VALUE_MIN_GP} regular-season games in the production window. Unknown players, bench refunds, and unresolved contracts are not graded. With no games this season, production is prior-season Game Score only.`,
  `Season 4 roster construction uses the written token rules: ${rules.rosterMin}–${rules.rosterMax} non-captain players, verified identities, known years, and confirmed clause-limit findings. Unknown clauses are not invented as counts.`,
  'Transactions and signing improvement use the posted log. Only dated moves assigned to Season 4 by the Newsroom classifier are considered. Earlier seasons lack a complete log. Trades are listed, not scored. The signing comparison uses prior-season production of unique confirmed arrivals versus departures, excluding extensions and players on both lists. This is a comparison of prior production, not a causal measure of improvement.',
  'Financial flexibility is remaining tokens divided by cap when every token-counting year is posted. Incomplete years leave remaining tokens unknown instead of treating them as zero.',
  `Each available current-season category is standardized against the other captains who have that category, then averaged with equal weight. A captain is ranked only with ${MIN_CATEGORIES_FOR_RANK} or more of those categories. A category is used league-wide only when at least ${MIN_TEAMS_FOR_CATEGORY} captains have it.`,
  'Letter grades are not invented. Missing categories show as not available, with the limitation named.',
].join(' ');

const IN_TYPES = new Set(['signed', 'un-retired', 'returned']);
const OUT_TYPES = new Set(['waived', 'released', 'cut', 'retired']);
const NOTEWORTHY = new Set(['signed', 're-signed', 'trade', 'waived', 'released', 'cut', 'extension', 'un-retired', 'ownership', 'option']);

export interface ContractValue {
  player: string;
  years: number;
  gp: number;
  gs: number;
  perYear: number;
  window: 'season' | 'prior';
}

export interface CategoryScore {
  id: CurrentCategory | 'historical';
  available: boolean;
  raw: number | null;
  z: number | null;
  label: string;
  detail: string;
}

export interface FrontOfficeCard {
  team: string;
  captain: string | null;
  rank: number | null;
  score: number | null;
  eligible: boolean;
  ineligibleReason: string | null;
  categories: CategoryScore[];
  historical: CategoryScore;
  historicalRank: number | null;
  remaining: number | null;
  cap: number;
  used: number | null;
  rosterSize: number;
  bestValue: ContractValue | null;
  lowestValue: ContractValue | null;
  qualifiedValues: ContractValue[];
  strengths: string[];
  concerns: string[];
  notableMoves: { date: string; type: string; who: string; note?: string }[];
  honors: string[];
  limitations: string[];
  record: string | null;
  games: number;
}

export interface FrontOfficeBoard {
  season: SeasonKey;
  cards: FrontOfficeCard[];
  ranked: FrontOfficeCard[];
  available: CurrentCategory[];
  gamesLogged: number;
  historical: boolean;
  rankedSeasonHasGames: boolean;
  methodology: string;
  disclaimer: string;
  limitations: string[];
}

function key(s?: string | null) {
  return (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function stdev(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
}

function zOf(xs: number[]): number[] {
  const s = stdev(xs);
  if (s < 1e-9) return xs.map(() => 0);
  const m = mean(xs);
  return xs.map((x) => (x - m) / s);
}

function bookForSeason(season: SeasonKey, consts: Consts): Contract[] {
  if (season === 's4') return consts.CONTRACTS4 ?? [];
  if (season === 's3') return consts.CONTRACTS3 ?? [];
  if (season === 's2') return consts.CONTRACTS ?? [];
  return [];
}

function captainsFor(season: SeasonKey, consts: Consts): Record<string, string> {
  if (season === 's1') return {}; // No season-specific verified captain map.
  if (season === 's3' || season === 's4') return { ...consts.CAPT3 };
  const reverse: Record<string, string> = {};
  for (const [tag, team] of Object.entries(consts.CAPTAINS || {})) {
    if (team) reverse[team] = tag;
  }
  return reverse;
}

function titlesForCap(season: SeasonKey): Record<string, number> {
  const titles: Record<string, number> = {};
  for (const k of seasonsThroughKey(season)) {
    if (seasonNum(k) >= seasonNum(season)) continue;
    const champ = CHAMPION[k];
    if (champ) titles[champ] = (titles[champ] || 0) + 1;
  }
  return titles;
}

function awardNamesThrough(season: SeasonKey, consts: Consts): string[] {
  const names: string[] = [];
  if (seasonNum(season) >= 1) {
    for (const a of consts.AW ?? []) for (const [p] of a.players ?? []) if (p) names.push(p);
  }
  if (seasonNum(season) >= 2) {
    for (const a of consts.AW2O ?? []) if (!a.pending) names.push(...(a.w || []));
  }
  if (seasonNum(season) >= 3) {
    for (const a of consts.AW3O ?? []) if (!a.pending) names.push(...(a.w || []));
  }
  return names;
}

function boxPlayersThrough(season: SeasonKey, seasons: Record<SeasonKey, SeasonData>): string[] {
  const names: string[] = [];
  for (const k of seasonsThroughKey(season)) {
    for (const p of seasons[k].players) names.push(p.player);
    for (const p of seasons[k].po_players) names.push(p.player);
  }
  return names;
}

function dealsOf(sheet: TradeTeam): Deal[] {
  return sheet.contracts.filter((d) => {
    const status = d.status;
    if (status && !['active', 'reserve', 'benched', 'pending'].includes(status)) return false;
    return true;
  });
}

function isTokenDeal(deal: Deal, captain: string | null) {
  if (deal.gamertag && captain && key(deal.gamertag) === key(captain)) return false;
  if (deal.bench_status === 'commissioner_benched' && rules.confirmedBenchRefund) return false;
  return true;
}

function productionWindow(season: SeasonKey, seasons: Record<SeasonKey, SeasonData>): { keys: SeasonKey[]; kind: 'season' | 'prior' } {
  const games = seasons[season].games.filter((g) => !g.playoff);
  if (games.length) return { keys: [season], kind: 'season' };
  return { keys: seasonsThroughKey(season).filter((k) => k !== season), kind: 'prior' };
}

function playerGs(seasons: Record<SeasonKey, SeasonData>, keys: SeasonKey[], name: string): { gs: number; gp: number } | null {
  let gp = 0;
  let weighted = 0;
  const want = key(name);
  for (const k of keys) {
    const line: PlayerAvg | undefined = seasons[k].players.find((p) => key(p.player) === want);
    if (!line || line.gs == null || !line.gp) continue;
    gp += line.gp;
    weighted += line.gs * line.gp;
  }
  if (gp < VALUE_MIN_GP) return null;
  return { gs: weighted / gp, gp };
}

function qualifyForValue(deal: Deal, captain: string | null, prod: { gs: number; gp: number } | null): ContractValue | null {
  if (!deal.gamertag) return null;
  if (captain && key(deal.gamertag) === key(captain)) return null;
  if (deal.bench_status === 'commissioner_benched') return null;
  if (deal.status === 'pending' || deal.status === 'benched' || /commissioner benched|benched for refusing/i.test(deal.deal ?? '')) return null;
  if (deal.years_left == null || !Number.isSafeInteger(deal.years_left) || deal.years_left < 1) return null;
  if (deal.unresolved?.length || deal.no_trade === null || deal.guaranteed_starter === null || deal.reserve === null) return null;
  if (deal.sheet_status && deal.sheet_status !== 'ok') return null;
  if (!prod) return null;
  return {
    player: deal.gamertag,
    years: deal.years_left,
    gp: prod.gp,
    gs: prod.gs,
    perYear: prod.gs / deal.years_left,
    window: 'prior',
  };
}

function gmAwards(consts: Consts, season: SeasonKey): { player: string; season: SeasonKey }[] {
  const out: { player: string; season: SeasonKey }[] = [];
  const take = (s: SeasonKey, name: string, players: string[]) => {
    if (/captain\/gm|coach \/ gm|coach\/gm/i.test(name)) {
      for (const p of players) if (p) out.push({ player: p, season: s });
    }
  };
  if (seasonNum(season) >= 1) {
    for (const a of consts.AW ?? []) take('s1', a.name, (a.players ?? []).map((p) => p[0]));
  }
  if (seasonNum(season) >= 2) {
    for (const a of consts.AW2O ?? []) if (!a.pending) take('s2', a.name, a.w || []);
  }
  if (seasonNum(season) >= 3) {
    for (const a of consts.AW3O ?? []) if (!a.pending) take('s3', a.name, a.w || []);
  }
  return out.filter((x) => seasonNum(x.season) < seasonNum(season));
}

function playoffTeams(seasons: Record<SeasonKey, SeasonData>, before: SeasonKey): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const k of seasonsThroughKey(before)) {
    if (seasonNum(k) >= seasonNum(before)) continue;
    const data = seasons[k];
    const teams = new Set<string>();
    if (CHAMPION[k]) teams.add(CHAMPION[k]!);
    for (const g of data.games) if (g.playoff) for (const s of g.sides) if (s.team) teams.add(s.team);
    for (const t of teams) counts[t] = (counts[t] || 0) + 1;
  }
  return counts;
}

function titlesBefore(season: SeasonKey): Record<string, number> {
  return titlesForCap(season);
}

function txForSeason(season: SeasonKey, tx: Tx[], seasons: Record<SeasonKey, SeasonData>): Tx[] | null {
  if (season !== 's4') return null;
  return dedupeTx(tx.filter(m => seasonForTx(m, seasons) === season));
}

function signingImprovement(
  team: string,
  moves: Tx[],
  seasons: Record<SeasonKey, SeasonData>,
  season: SeasonKey,
): { raw: number | null; detail: string; acquired: string[]; departed: string[] } {
  const prodKeys = seasonsThroughKey(season).filter(k => k !== season);
  let acquired: { name: string; gs: number }[] = [];
  let departed: { name: string; gs: number }[] = [];
  for (const m of moves) {
    if (m.team !== team) continue;
    const t = (m.type || '').toLowerCase();
    const who = (m.who || []).filter(Boolean);
    const bucket = IN_TYPES.has(t) ? acquired : OUT_TYPES.has(t) ? departed : null;
    if (!bucket) continue;
    for (const name of who) {
      const prod = playerGs(seasons, prodKeys, name);
      if (prod && !bucket.some(p => key(p.name) === key(name))) bucket.push({ name, gs: prod.gs });
    }
  }
  const overlap = new Set(acquired.filter(p => departed.some(q => key(p.name) === key(q.name))).map(p => key(p.name)));
  acquired = acquired.filter(p => !overlap.has(key(p.name)));
  departed = departed.filter(p => !overlap.has(key(p.name)));
  if (!acquired.length || !departed.length) {
    const why = !acquired.length && !departed.length
      ? 'No qualified confirmed signings or releases to compare.'
      : !acquired.length
        ? 'Confirmed inbound deals lack qualified production samples.'
        : 'Confirmed outbound deals lack qualified production samples.';
    return { raw: null, detail: why, acquired: acquired.map((x) => x.name), departed: departed.map((x) => x.name) };
  }
  const raw = mean(acquired.map((x) => x.gs)) - mean(departed.map((x) => x.gs));
  const detail = `Inbound Game Score ${mean(acquired.map((x) => x.gs)).toFixed(1)} vs outbound ${mean(departed.map((x) => x.gs)).toFixed(1)} (${acquired.length} in, ${departed.length} out; ${VALUE_MIN_GP}+ GP).`;
  return { raw, detail, acquired: acquired.map((x) => x.name), departed: departed.map((x) => x.name) };
}

export function playerContractValue(
  player: string,
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  consts: Consts,
): ContractValue | null {
  const board = buildFrontOffice(season, seasons, consts);
  for (const card of board.cards) {
    const hit = card.qualifiedValues.find((v) => key(v.player) === key(player));
    if (hit) return hit;
  }
  return null;
}

export function buildFrontOffice(
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  consts: Consts,
): FrontOfficeBoard {
  const data = seasons[season];
  const reg = (data.games || []).filter((g) => !g.playoff);
  const gamesLogged = reg.length;
  const captains = captainsFor(season, consts);
  const titles = titlesForCap(season);
  const book = tradeBook(bookForSeason(season, consts), captains);
  const teams = [...new Set([...book.map(t => t.team), ...Object.keys(captains), ...data.standings.map(t => t.team), ...reg.flatMap(g => g.sides.map(s => s.team))])].filter(Boolean);
  const window = productionWindow(season, seasons);
  const eloGames = seasonsThroughKey(season).flatMap((k) =>
    seasons[k].games.filter((g) => !g.playoff).map((g) => ({ ...g, season: k })),
  );
  const elo = gamesLogged ? computeElo(eloGames).R : {};
  const tx = txForSeason(season, consts.TX || [], seasons);
  const gm = gmAwards(consts, season);
  const playoffs = playoffTeams(seasons, season);
  const priorTitles = titlesBefore(season);
  const awardCtx = awardNamesThrough(season, consts);
  const boxCtx = boxPlayersThrough(season, seasons);
  const limitations = new Set<string>();
  if (!gamesLogged) limitations.add(`${SEASON_NAME[season]} has no logged games, so there is no team-performance ranking.`);
  if (season !== 's4') limitations.add('The posted transaction log is not a complete in-season history, so transaction grades are omitted.');
  if (window.kind === 'prior') limitations.add('Contract efficiency uses prior-season production only. It is not a current-season performance grade.');
  if (season !== 's4') limitations.add('Contemporaneous roster and clause limits are not fully verified for earlier seasons; construction and flexibility are not graded.');
  limitations.add('Historical transaction and contract sheets may be incomplete.');
  limitations.add('Captains are the posted map for this season. Mid-season ownership changes are listed when the log confirms them, not reconstructed.');

  type Scratch = {
    team: string;
    captain: string | null;
    sheet?: TradeTeam;
    eval?: ReturnType<typeof evaluateTeam>;
    values: ContractValue[];
    performance: number | null;
    efficiency: number | null;
    construction: number | null;
    transactions: number | null;
    flexibility: number | null;
    historical: number | null;
    record: string | null;
    games: number;
    txDetail: string;
    honors: string[];
    notable: FrontOfficeCard['notableMoves'];
    findings: string[];
  };

  const scratches: Scratch[] = teams.map((team) => {
    const captain = captains[team] || null;
    const sheet = book.find((t) => t.team === team);
    const evalResult = sheet
      ? evaluateTeam(
        { team, captain, cap: sheet.cap, used: sheet.used, contracts: dealsOf(sheet) },
        { titles, award_names: awardCtx, box_players: boxCtx, aliases: {} },
      )
      : undefined;
    const values: ContractValue[] = [];
    if (sheet && captain) {
      for (const deal of dealsOf(sheet)) {
        if (!isTokenDeal(deal, captain) && deal.gamertag && captain && key(deal.gamertag) === key(captain)) continue;
        const prod = deal.gamertag ? playerGs(seasons, window.keys, deal.gamertag) : null;
        const val = qualifyForValue(deal, captain, prod);
        if (val) {
          val.window = window.kind;
          values.push(val);
        }
      }
    }
    let w = 0;
    let l = 0;
    if (gamesLogged) {
      for (const g of reg) {
        const side = g.sides.find((s) => s.team === team);
        const opp = g.sides.find((s) => s.team !== team);
        if (!side || !opp) continue;
        if (side.pts > opp.pts) w++;
        else if (side.pts < opp.pts) l++;
      }
    }
    const gp = w + l;
    const winPct = gp ? w / gp : 0;
    const rating = elo[team];
    const performance = gp >= MIN_GAMES_PERFORMANCE && rating != null ? 0.6 * winPct + 0.4 * ((rating - 1500) / 400) : null;
    const efficiency = values.length >= MIN_QUALIFIED_DEALS ? mean(values.map((v) => v.perYear)) : null;
    let construction: number | null = null;
    const findings: string[] = [];
    if (evalResult) {
      const roster = evalResult.roster;
      const inRange = roster >= rules.rosterMin && roster <= rules.rosterMax ? 1 : roster === rules.rosterMin - 1 || roster === rules.rosterMax + 1 ? 0.5 : 0;
      const deals = sheet ? dealsOf(sheet).filter((d) => isTokenDeal(d, captain)) : [];
      const verified = deals.length ? deals.filter((d) => d.gamertag).length / deals.length : 0;
      const knownYears = deals.length ? deals.filter((d) => d.years_left != null).length / deals.length : 0;
      const violationCodes = new Set(evalResult.findings.map((f) => f.code).filter((c) =>
        ['roster_over', 'roster_under', 'over_cap', 'player_option_limit', 'reserve_limit', 'starter_limit', 'ntc_limit', 'resign_limit'].includes(c),
      ));
      construction = 10 * inRange + 5 * verified + 5 * knownYears - 3 * violationCodes.size;
      findings.push(...evalResult.findings.map((f) => f.code + (f.player ? ':' + f.player : '')));
    }
    const flexibility = season === 's4' && captain && evalResult && evalResult.remaining != null && evalResult.cap && !evalResult.findings.some(f => ['cap_mismatch','posted_used_mismatch','pending_roster_status'].includes(f.code)) ? evalResult.remaining / evalResult.cap : null;
    if (season !== 's4' || !captain || evalResult?.findings.some(f => ['pending_roster_status','unverified_identity','unknown_years','unknown_clauses','cap_mismatch','posted_used_mismatch'].includes(f.code))) construction = null;
    let transactions: number | null = null;
    let txDetail = season === 's4' ? 'Posted Season 4 log.' : 'Transaction history for this season is incomplete.';
    if (tx) {
      const sig = signingImprovement(team, tx, seasons, season);
      txDetail = sig.detail;
      transactions = sig.raw;
    }
    const titleCount = priorTitles[team] || 0;
    const gmCount = captain ? gm.filter((g) => key(g.player) === key(captain)).length : 0;
    const poCount = playoffs[team] || 0;
    const historical = seasonNum(season) > 1 ? 3 * titleCount + 2 * gmCount + poCount : null;
    const honors: string[] = [];
    if (titleCount) honors.push(`${titleCount} title${titleCount === 1 ? '' : 's'} before ${SEASON_NAME[season]}`);
    for (const g of gm) if (captain && key(g.player) === key(captain)) honors.push(`${SEASON_NAME[g.season]} Captain/GM of the Year`);
    if (poCount) honors.push(`${poCount} prior playoff appearance${poCount === 1 ? '' : 's'}`);
    const notable = (tx || []).filter((m) => m.team === team && NOTEWORTHY.has((m.type || '').toLowerCase())).slice(-8).reverse().map((m) => ({
      date: m.d, type: m.type, who: (m.who || []).join(', '), note: m.note,
    }));
    return {
      team, captain, sheet, eval: evalResult, values, performance, efficiency, construction, transactions, flexibility,
      historical, record: gp ? `${w}–${l}` : null, games: gp, txDetail, honors, notable, findings,
    };
  });

  const available: CurrentCategory[] = [];
  for (const id of CURRENT_CATEGORIES) {
    const n = scratches.filter((s) => s.captain && s[id] != null).length;
    if (n >= MIN_TEAMS_FOR_CATEGORY) available.push(id);
    else if (id === 'performance' && !gamesLogged) {
      /* already noted */
    } else if (n > 0 && n < MIN_TEAMS_FOR_CATEGORY) {
      limitations.add(`${CATEGORY_LABEL[id]} is listed on cards but not ranked: only ${n} captain${n === 1 ? ' has' : 's have'} enough confirmed data.`);
    }
  }

  const zMap: Record<CurrentCategory, Map<string, number>> = {
    performance: new Map(), efficiency: new Map(), construction: new Map(), transactions: new Map(), flexibility: new Map(),
  };
  for (const id of available) {
    const rows = scratches.filter((s) => s.captain && s[id] != null);
    const zs = zOf(rows.map((s) => s[id] as number));
    rows.forEach((s, i) => zMap[id].set(s.team, zs[i]));
  }
  const histRows = scratches.filter((s) => s.historical != null);
  const histZ = zOf(histRows.map((s) => s.historical as number));
  const histRankOrder = histRows
    .map((s, i) => ({ team: s.team, z: histZ[i], raw: s.historical as number }))
    .sort((a, b) => b.z - a.z || b.raw - a.raw || a.team.localeCompare(b.team));

  const cards: FrontOfficeCard[] = scratches.map((s) => {
    const cats: CategoryScore[] = CURRENT_CATEGORIES.map((id) => {
      const raw = s[id];
      const onBoard = available.includes(id);
      let detail = '';
      if (id === 'performance') {
        detail = raw == null
          ? (gamesLogged ? `Fewer than ${MIN_GAMES_PERFORMANCE} logged regular-season games.` : 'No games logged this season.')
          : `${s.record} in ${s.games} games · Elo ${s.games ? Math.round(elo[s.team] || 1500) : 'n/a'}. Not solely the captain.`;
      } else if (id === 'efficiency') {
        detail = raw == null
          ? `Fewer than ${MIN_QUALIFIED_DEALS} qualified contracts (verified tag, posted years, ${VALUE_MIN_GP}+ GP, no bench refund).`
          : `Mean Game Score per remaining year ${raw.toFixed(2)} on ${s.values.length} qualified deals (${window.kind === 'season' ? SEASON_NAME[season] : 'prior seasons'}).`;
      } else if (id === 'construction') {
        detail = raw == null
          ? 'Roster rules or contract terms are not sufficiently verified for a construction grade.'
          : `${s.eval?.roster ?? 0} listed non-captains (${rules.rosterMin}–${rules.rosterMax}).`;
      } else if (id === 'transactions') {
        detail = s.txDetail;
      } else if (id === 'flexibility') {
        detail = raw == null
          ? 'Remaining tokens are not sufficiently verified for a flexibility grade.'
          : `${s.eval?.remaining} of ${s.eval?.cap} tokens remaining.`;
      }
      return {
        id, available: onBoard && !!s.captain && raw != null, raw, z: onBoard && !!s.captain && raw != null ? (zMap[id].get(s.team) ?? null) : null,
        label: CATEGORY_LABEL[id], detail,
      };
    });
    const usedCats = cats.filter((c) => c.available && c.z != null);
    const eligible = !!s.captain && usedCats.length >= MIN_CATEGORIES_FOR_RANK;
    const score = eligible ? mean(usedCats.map((c) => c.z as number)) : null;
    const best = s.values.slice().sort((a, b) => b.perYear - a.perYear || b.gs - a.gs)[0] ?? null;
    const worst = s.values.slice().sort((a, b) => a.perYear - b.perYear || a.gs - b.gs)[0] ?? null;
    const strengths: string[] = [];
    const concerns: string[] = [];
    if (s.eval && season === 's4') {
      if (s.eval.roster >= rules.rosterMin && s.eval.roster <= rules.rosterMax) strengths.push(`Roster size ${s.eval.roster} is inside the ${rules.rosterMin}–${rules.rosterMax} window (captain excluded).`);
      if (s.flexibility != null && s.eval.remaining != null && s.eval.remaining > 0) strengths.push(`${s.eval.remaining} confirmed token${s.eval.remaining === 1 ? '' : 's'} remaining.`);
      if (s.eval.findings.some((f) => f.code === 'roster_over')) concerns.push('Posted non-captain count is over the maximum.');
      if (s.eval.findings.some((f) => f.code === 'roster_under')) concerns.push('Posted non-captain count is under the minimum.');
      if (s.eval.findings.some((f) => f.code === 'over_cap')) concerns.push('Confirmed years exceed the token cap.');
      const unknown = s.eval.findings.filter((f) => f.code === 'unverified_identity' || f.code === 'unknown_years' || f.code === 'unknown_clauses');
      if (unknown.length) concerns.push(`${unknown.length} posted deal${unknown.length === 1 ? '' : 's'} still ${unknown.length === 1 ? 'has' : 'have'} unknown identity, years, or clauses and ${unknown.length === 1 ? 'is' : 'are'} not treated as confirmed value.`);
    } else {
      concerns.push(season === 's4' ? 'No posted sheet for this season.' : 'Historical roster limits not graded.');
    }
    if (best) strengths.push(`Best qualified value: ${best.player} at ${best.perYear.toFixed(2)} Game Score per remaining year.`);
    if (!s.values.length) concerns.push('No qualified contracts to grade.');
    const cardLimits = [...limitations];
    if (!s.captain) cardLimits.push('Captain assignment is not verified for this season; no GM rank.');
    if (!eligible) cardLimits.push(`Unranked: needs ${MIN_CATEGORIES_FOR_RANK} current-season categories with confirmed data.`);
    const hist: CategoryScore = {
      id: 'historical',
      available: s.historical != null,
      raw: s.historical,
      z: histZ[histRows.findIndex((x) => x.team === s.team)] ?? null,
      label: CATEGORY_LABEL.historical,
      detail: s.honors.length ? s.honors.join(' · ') : `No confirmed titles, GM awards, or playoff appearances before ${SEASON_NAME[season]}.`,
    };
    return {
      team: s.team,
      captain: s.captain,
      rank: null,
      score,
      eligible,
      ineligibleReason: eligible ? null : `Needs ${MIN_CATEGORIES_FOR_RANK} confirmed current-season categories.`,
      categories: cats,
      historical: hist,
      historicalRank: null,
      remaining: s.flexibility == null ? null : s.eval?.remaining ?? null,
      cap: s.sheet?.cap ?? s.eval?.cap ?? (rules.baseCap + (titles[s.team] || 0) * rules.tokensPerTitle),
      used: s.flexibility == null ? null : s.eval?.used ?? null,
      rosterSize: s.eval?.roster ?? 0,
      bestValue: best,
      lowestValue: s.values.length > 1 ? worst : null,
      qualifiedValues: s.values.slice().sort((a, b) => b.perYear - a.perYear),
      strengths: strengths.length ? strengths : ['No confirmed construction strengths to list.'],
      concerns: concerns.length ? concerns : ['No confirmed construction concerns to list.'],
      notableMoves: s.notable,
      honors: s.honors,
      limitations: cardLimits,
      record: s.record,
      games: s.games,
    };
  });

  const ranked = cards.filter((c) => c.eligible && c.score != null).sort((a, b) =>
    (b.score as number) - (a.score as number)
    || (b.remaining ?? -99) - (a.remaining ?? -99)
    || (a.captain || a.team).localeCompare(b.captain || b.team),
  );
  ranked.forEach((c, i) => { c.rank = i > 0 && Math.abs((c.score ?? 0) - (ranked[i-1].score ?? 0)) < 1e-9 ? ranked[i-1].rank : i + 1; });
  histRankOrder.forEach((row, i) => {
    const card = cards.find((c) => c.team === row.team);
    if (card) card.historicalRank = i > 0 && row.raw === histRankOrder[i-1].raw ? cards.find(c => c.team === histRankOrder[i-1].team)?.historicalRank ?? i + 1 : i + 1;
  });

  const ordered = [
    ...ranked,
    ...cards.filter((c) => !ranked.includes(c)).sort((a, b) => a.team.localeCompare(b.team)),
  ];

  return {
    season,
    cards: ordered,
    ranked,
    available,
    gamesLogged,
    historical: seasonNum(season) < 4 || !gamesLogged,
    rankedSeasonHasGames: gamesLogged > 0,
    methodology: METHODOLOGY,
    disclaimer: GM_DISCLAIMER,
    limitations: [...limitations],
  };
}

export function cardForTeam(board: FrontOfficeBoard, team: string) {
  const want = key(team);
  return board.cards.find((c) => key(c.team) === want || key(shortTeam(c.team)) === want);
}


// No independent live ranking calculation: the current live revision must be
// supported by one shared computation before this deferred feature is enabled.
export interface FrontOfficeFeed {
  version: number;
  boards: Partial<Record<SeasonKey, FrontOfficeBoard>>;
}
export function publishedOffice(season: SeasonKey, feed?: FrontOfficeFeed, liveEnabled = false): FrontOfficeBoard {
  const reason = season === 's4' && liveEnabled
    ? 'Season 4 Front Office rankings are paused until both website and PactBot can grade the same live database revision.'
    : 'The verified Front Office board has not been published yet.';
  const board = !(season === 's4' && liveEnabled) && feed?.version === 1 ? feed.boards?.[season] : undefined;
  if (board?.season === season) return board;
  return { season, cards: [], ranked: [], available: [], gamesLogged: 0, historical: false,
    rankedSeasonHasGames: false, methodology: METHODOLOGY, disclaimer: GM_DISCLAIMER, limitations: [reason] };
}
