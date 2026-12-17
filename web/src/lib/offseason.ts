/** Offseason projection, Season 3 -> Season 4.
 *
 *  The site reads the projection that offseason.py computes (web/public/data/offseason.json, staged at build
 *  time from league_moves.json). The functions below are a port of that script's rules, kept for the tests
 *  (offseason.test.ts checks the staged file against them). Keep the two in step.
 *
 *  Rules used (tpl.html "Contract rules"): the season that just ended comes off every contract; each team can
 *  in the offseason re-sign any number of expiring players and extend 1 other; reserves go to free agency when they end and can't be
 *  re-signed; 1 token = 1 year; option years cost nothing; captains don't count.
 */

export type ContractRow = [string, string | null, string, string | null, string, string];
export interface MovesTeam { team: string; used: number | null; cap: number | null; note?: string; rows: ContractRow[]; fix?: string }
export interface MovesTx { d: string; team: string; type: string; who: string[]; note?: string }
export interface Moves { CONTRACTS3: MovesTeam[]; CONTRACTS4?: MovesTeam[]; CAPT3: Record<string, string>; TX: MovesTx[] }

export interface OffPlayer {
  player: string;
  display: string;
  gamertag_known: boolean;
  deal: string;
  years_left: string | null;
}
export interface Expiring extends OffPlayer { team: string; reserve: boolean; option: 'player' | 'team' | null; can_resign: boolean; option_used: 'player' | 'team' | null; needs_confirmation: boolean }
export interface Carry extends OffPlayer { years_s4: number | null; note: string }
export interface OptionRow extends OffPlayer { option: 'player' | 'team'; holder: 'player' | 'team'; due_after_s3: boolean; years: number | null }
export interface OffTeam {
  team: string;
  captain: string | null;
  cap: number | null;
  s4_cap: number | null;
  roster_now: number;
  roster_now_with_captain: number;
  posted_used: number | null;
  expiring: Expiring[];
  options: OptionRow[];
  pending_terms: (OffPlayer & { why: string })[];
  carry: Carry[];
  departed: (OffPlayer & { how: string })[];
  reserve_count: number;
  flags: string[];
  projected_tokens: number;
  tokens_complete: boolean;
  unknown_carry: number;
  resign_slots: number | null;  // null = unlimited (offseason)
  offseason_resigns?: string[];
  extend_slots: number;
  resign_candidates: string[];
}
export interface FreeAgent {
  player: string;
  reason: string;
  last_team: string | null;
  status: 'projected' | 'available' | 'unclear';
  gamertag_known?: boolean;
  reserve?: boolean;
  option?: 'player' | 'team' | null;
  resign_eligible?: boolean;
  games?: number;
}
export interface Offseason {
  from_season: string;
  to_season: string;
  note: string;
  rolled_over?: boolean;
  teams: OffTeam[];
  expiring: { player: string; team: string; reserve: boolean; option: 'player' | 'team' | null }[];
  free_agents: FreeAgent[];
  free_agent_count: number;
}

const LEFT = ['Gone', 'Released', 'Cut'];
const RELEASE_TYPES = ['Released', 'Waived', 'Cut'];
const SAME: Record<string, string> = { leek2wavey: 'xieatbotsx', smooove: 'whysosmooove' };
const PROBABLE: Record<string, string> = { blazers: 'vNard0_', doublerr: 'Rayskii914' };

export function norm(name: unknown): string {
  const k = String(name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return SAME[k] ?? k;
}
export function yearsOf(term: string | null | undefined): number | null {
  const m = /^\s*(\d+)\s*yrs?\b/.exec(String(term ?? ''));
  return m ? Number(m[1]) : null;
}
export function optionOf(deal: string | null | undefined): ['player' | 'team' | null, 'used' | 'open' | null] {
  const d = String(deal ?? '').toLowerCase();
  const kind = d.includes('player option') ? 'player' : d.includes('team option') ? 'team' : null;
  if (!kind) return [null, null];
  return [kind, /exercised|opted in|picked up|declined/.test(d) ? 'used' : 'open'];
}
const isLeft = (r: ContractRow) => LEFT.some((x) => String(r[0]).startsWith(x));
const isExpired = (r: ContractRow) => String(r[2] ?? '').toLowerCase().includes('expired');
const label = (r: ContractRow) => r[1] || r[0];

const OFFSEASON_START: [number, number] = [12, 17]; // S3 Finals ended Dec 17, 2026.

function txMonthDay(d: string | undefined): [number, number] | null {
  const m = /^\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})/.exec(String(d ?? ''));
  if (!m) return null;
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const i = months.indexOf(m[1].toLowerCase());
  return i < 0 ? null : [i + 1, Number(m[2])];
}

/** Re-signs by this team dated Dec 17 or later (after the S3 Finals): offseason re-signs, unlimited. */
export function offseasonResigns(tx: MovesTx[], team: string): string[] {
  const out: string[] = [];
  for (const x of tx ?? []) {
    if (x.type !== 'Re-signed' || x.team !== team) continue;
    const md = txMonthDay(x.d);
    if (md && (md[0] > OFFSEASON_START[0] || (md[0] === OFFSEASON_START[0] && md[1] >= OFFSEASON_START[1]))) out.push(...(x.who ?? []));
  }
  return out;
}

export function project(moves: Moves, boxPlayers: [string, string][] = [], aliases: Record<string, string> = {}, s3Champions: string[] = []): Offseason {
  const contracts = moves.CONTRACTS3 ?? [];
  const captains = moves.CAPT3 ?? {};
  const tx = moves.TX ?? [];
  const alias: Record<string, string> = {};
  for (const [k, v] of Object.entries(aliases)) alias[norm(k)] = v;

  const onRoster = new Map<string, [string, string]>();
  const rowByName = new Map<string, [string, ContractRow][]>();
  for (const [team, cap] of Object.entries(captains)) if (cap && !onRoster.has(norm(cap))) onRoster.set(norm(cap), [cap, team]);
  for (const c of contracts) {
    for (const r of c.rows ?? []) {
      for (const key of new Set([norm(r[0]), norm(r[1])])) {
        if (!key) continue;
        if (!rowByName.has(key)) rowByName.set(key, []);
        rowByName.get(key)!.push([c.team, r]);
      }
      if (r[1] && !isLeft(r) && !isExpired(r)) onRoster.set(norm(r[1]), [r[1], c.team]);
    }
  }
  const teamBox = new Map<string, string[]>();
  for (const [p, t] of boxPlayers) {
    if (!teamBox.has(t)) teamBox.set(t, []);
    teamBox.get(t)!.push(p);
  }
  const resolve = (team: string, row: ContractRow): [string, boolean] => {
    if (row[1]) return [row[1], true];
    const cand = alias[norm(row[0])] ?? row[0];
    for (const p of teamBox.get(team) ?? []) if (norm(p) === norm(cand)) return [p, true];
    const pk = String(row[0] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (PROBABLE[pk]) return [PROBABLE[pk], true];
    return [row[0], false];
  };

  const teams: OffTeam[] = [];
  const expiringAll: Expiring[] = [];
  // Once the Season 4 rollover is written (CONTRACTS4), S4 years come from that book. Rows line up with CONTRACTS3 by position.
  const rolledBook = moves.CONTRACTS4 ?? null;
  const rolled = !!rolledBook && rolledBook.length === contracts.length;
  const c4ByTeam = new Map((rolledBook ?? []).map((c) => [c.team, c] as const));
  const probableNotes: [string, string, string][] = [];
  for (const c of contracts) {
    const team = c.team;
    const cap = captains[team] ?? null;
    const t: OffTeam = {
      team, captain: cap, cap: c.cap ?? null,
      s4_cap: s3Champions.includes(team) && (c.cap == null || c.cap < 13) ? 13 : (c.cap ?? null),
      roster_now: 0, roster_now_with_captain: 0,
      posted_used: c.used ?? null,
      expiring: [], options: [], pending_terms: [], carry: [], departed: [], reserve_count: 0, flags: [],
      projected_tokens: 0, tokens_complete: true, unknown_carry: 0, resign_slots: null, offseason_resigns: offseasonResigns(tx, team), extend_slots: 1, resign_candidates: [],
    };
    let knownCarry = 0;
    let unknownCarry = 0;
    const activeNow = (c.rows ?? []).filter((r) => !isLeft(r) && !isExpired(r));
    t.roster_now = activeNow.filter((r) => norm(r[1] || r[0]) !== norm(cap)).length;
    t.roster_now_with_captain = t.roster_now + (cap ? 1 : 0);
    if (t.roster_now > 8) t.flags.push(`${t.roster_now} players on the S3 sheet, not counting the captain; the maximum roster is 8, not counting the captain.`);
    const c4rows = c4ByTeam.get(team)?.rows ?? [];
    for (const [i, r] of (c.rows ?? []).entries()) {
      const [name, known] = resolve(team, r);
      const pk = String(r[0] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!r[1] && PROBABLE[pk]) probableNotes.push([team, r[0], PROBABLE[pk]]);
      const deal = r[2] || '';
      const term = r[3];
      const yrs = yearsOf(term);
      const r4 = rolled && i < c4rows.length ? c4rows[i] : null;
      const fresh = !!r4 && String(r4[5] ?? '').startsWith('Fresh for S4');
      const reserve = deal.toLowerCase().includes('reserve');
      const [kind, ostate] = optionOf(deal);
      const base: OffPlayer = { player: name, display: r[0], gamertag_known: known, deal, years_left: term };
      if (isLeft(r) || isExpired(r)) {
        t.departed.push({ ...base, how: r[2] });
        continue;
      }
      if (reserve) t.reserve_count += 1;
      if (kind && ostate === 'open') {
        t.options.push({ ...base, option: kind, holder: kind, due_after_s3: yrs === 1, years: yrs });
      }
      if (yrs === null) {
        t.pending_terms.push({ ...base, why: (r4 ? r4[5] : r[5]) || '' });
        unknownCarry += 1;
        t.carry.push({ ...base, years_s4: null, note: fresh ? 'fresh (playoff extension), length not posted' : 'terms not posted' });
        continue;
      }
      if (r4) {
        const y4 = yearsOf(r4[3]);
        const optYear = String(r4[2] ?? '').toLowerCase().includes('option year');
        if (optYear) {
          const e: Expiring = { ...base, team, reserve, option: kind, can_resign: !reserve, option_used: null, needs_confirmation: false };
          t.expiring.push(e);
          expiringAll.push(e);
          t.carry.push({ ...base, years_s4: 1, note: `${kind} option year now, if exercised (option year, 0 tokens)` });
          continue;
        }
        if (!y4) {
          const e: Expiring = { ...base, team, reserve, option: null, can_resign: !reserve, option_used: kind && ostate === 'used' ? kind : null, needs_confirmation: !!(kind && ostate === 'used') };
          t.expiring.push(e);
          expiringAll.push(e);
          continue;
        }
        knownCarry += y4;
        t.carry.push({ ...base, years_s4: y4, note: fresh ? 'fresh: playoff re-sign/extension, full length kept' : '' });
        continue;
      }
      if (yrs <= 1) {
        const opt = kind && ostate === 'open' && yrs === 1 ? kind : null;
        const e: Expiring = { ...base, team, reserve, option: opt, can_resign: !reserve, option_used: kind && ostate === 'used' ? kind : null, needs_confirmation: !!(kind && ostate === 'used') };
        t.expiring.push(e);
        expiringAll.push(e);
        if (opt) t.carry.push({ ...base, years_s4: 1, note: `${opt} option, if exercised (option year, 0 tokens)` });
        continue;
      }
      knownCarry += yrs - 1;
      t.carry.push({ ...base, years_s4: yrs - 1, note: '' });
    }
    if (cap) t.carry.unshift({ player: cap, display: cap, gamertag_known: true, deal: 'Captain', years_left: null, years_s4: null, note: 'captain, not counted in tokens' });
    t.projected_tokens = knownCarry;
    t.tokens_complete = unknownCarry === 0;
    t.unknown_carry = unknownCarry;
    t.resign_candidates = t.expiring.filter((e) => e.can_resign).map((e) => e.player);
    if (t.reserve_count > 2) t.flags.push(`${t.reserve_count} reserve contracts listed; the max is 2.`);
    const po = t.options.filter((o) => o.option === 'player').length;
    if (po > 2) t.flags.push(`${po} player options listed; the max is 2.`);
    const playersLeft = t.carry.filter((x) => x.deal !== 'Captain' && !/^(player|team) option/.test(x.note || '')).length;
    if (playersLeft < 4) t.flags.push(`${playersLeft} players under contract for S4 before the captain, re-signings and free agency; the minimum roster is 4.`);
    if (playersLeft > 8) t.flags.push(`${playersLeft} players under contract for S4 before the captain; the maximum roster is 8, not counting the captain.`);
    teams.push(t);
  }

  const fa: FreeAgent[] = [];
  const seen = new Set<string>();
  for (const e of expiringAll) {
    const why = e.reserve
      ? "reserve contract ends after S3 (reserves go to free agency and can't be re-signed)"
      : e.option
        ? `contract ends after S3 unless the ${e.option} option is exercised`
        : 'contract ends after S3';
    const k = norm(e.player);
    if (seen.has(k)) continue;
    seen.add(k);
    fa.push({ player: e.player, reason: why, last_team: e.team, status: 'projected', gamertag_known: e.gamertag_known, reserve: e.reserve, option: e.option, resign_eligible: e.can_resign });
  }

  const released: [string, string, string][] = [];
  for (const c of contracts) for (const r of c.rows ?? []) if (isLeft(r) && !String(r[0]).startsWith('Gone')) released.push([label(r), c.team, r[2]]);
  for (const x of tx) if (RELEASE_TYPES.includes(x.type)) for (const w of x.who ?? []) released.push([w, x.team, `${x.type.toLowerCase()} ${x.d ?? ''}`]);
  for (const [name, team, how] of released) {
    const keys = new Set([norm(name), norm(alias[norm(name)] ?? name)]);
    for (const k of [...keys]) for (const [, r] of rowByName.get(k) ?? []) if (r[1]) keys.add(norm(r[1]));
    if ([...keys].some((k) => onRoster.has(k))) continue;
    if ([...keys].some((k) => seen.has(k))) continue;
    let canon = alias[norm(name)] ?? name;
    for (const k of keys) for (const [, r] of rowByName.get(k) ?? []) if (r[1]) canon = r[1];
    for (const k of keys) seen.add(k);
    fa.push({ player: canon, reason: `released/cut: ${how}`, last_team: team, status: 'available' });
  }

  const prob = new Map(probableNotes.map(([team, disp, p]) => [norm(p), [team, disp]] as const));
  const byPlayer = new Map<string, Map<string, number>>();
  for (const [p, team] of boxPlayers) {
    if (!byPlayer.has(p)) byPlayer.set(p, new Map());
    const m = byPlayer.get(p)!;
    m.set(team, (m.get(team) ?? 0) + 1);
  }
  for (const [p, ts] of byPlayer) {
    const k = norm(p);
    if (onRoster.has(k) || seen.has(k)) continue;
    let last = '';
    let best = -1;
    let games = 0;
    for (const [team, n] of ts) {
      games += n;
      if (n > best) { best = n; last = team; }
    }
    seen.add(k);
    const pr = prob.get(k);
    if (pr) {
      fa.push({ player: p, reason: `played in S3; probably "${pr[1]}" on the ${pr[0]} sheet, which has no gamertag`, last_team: last, status: 'unclear', games });
      continue;
    }
    fa.push({ player: p, reason: 'played in S3 but on no contract sheet (admins have not said whether he is a free agent)', last_team: last, status: 'unclear', games });
  }

  return {
    from_season: '3',
    to_season: '4',
    rolled_over: rolled,
    note: (rolled
      ? 'The Season 4 rollover is applied in league_moves.json CONTRACTS4: one year off every contract, except playoff re-signs and extensions, which are fresh and keep their full length. CONTRACTS3 stays the Season 3 record. Players at 0 yrs are expiring. '
      : 'Projection only, computed from league_moves.json. The Season 3 contract book is not changed. ') + 'In the offseason a team can re-sign any number of its expiring (non-reserve) players and extend 1 other player, before free agency. '
      + 'The one re-sign limit applies only during the regular season and the playoffs.',
    teams,
    expiring: expiringAll.map((e) => ({ player: e.player, team: e.team, reserve: e.reserve, option: e.option })),
    free_agents: fa,
    free_agent_count: fa.length,
  };
}

export async function loadOffseason(): Promise<Offseason | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/offseason.json`);
    if (!res.ok) return null;
    return (await res.json()) as Offseason;
  } catch {
    return null;
  }
}

/** S3 champion: the team that won 2 games of the Final series (season_meta.json s3.series + games_s3.json). */
export function s3Champions(
  meta: { s3?: { series?: { round?: string; ids?: number[]; a?: string; b?: string }[] } },
  games: { id: number; sides: { team: string; pts: number }[] }[],
): string[] {
  const byId = new Map(games.map((g) => [g.id, g]));
  for (const x of meta.s3?.series ?? []) {
    if (String(x.round ?? '').toLowerCase().startsWith('final')) {
      const wins = new Map<string, number>([[x.a ?? '', 0], [x.b ?? '', 0]]);
      for (const i of x.ids ?? []) {
        const g = byId.get(i);
        if (!g) continue;
        const [a, b] = g.sides;
        const w = a.pts > b.pts ? a.team : b.team;
        if (wins.has(w)) wins.set(w, (wins.get(w) ?? 0) + 1);
      }
      return [...wins].filter(([, n]) => n >= 2).map(([t]) => t);
    }
  }
  return [];
}
