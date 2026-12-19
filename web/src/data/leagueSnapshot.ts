// Public v1 projection only. Never combine independently fetched league tables.
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid S4 league snapshot');
}

function record(value: unknown) {
  check(value && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function text(value: unknown) {
  check(typeof value === 'string' && value.trim());
  return value;
}

function count(value: unknown) {
  check(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
  return value;
}

function flag(value: unknown) {
  if (value === null) return null;
  check(typeof value === 'boolean');
  return value;
}

function optional(value: unknown) {
  return value === null ? null : text(value);
}

function flags(value: unknown) {
  check(Array.isArray(value));
  return value.map(text);
}

function rows<T>(value: unknown, parse: (row: Record<string, unknown>) => T) {
  check(Array.isArray(value));
  return value.map((row) => parse(record(row)));
}

function person(row: Record<string, unknown>) {
  return {
    player_id: text(row.player_id), gamertag: text(row.gamertag),
    prior_team_id: optional(row.prior_team_id), unresolved: flags(row.unresolved),
  };
}

export function parseSnapshot(payload: unknown) {
  check(Array.isArray(payload) && payload.length === 1);
  const row = record(payload[0]);
  check(row.schema_version === 1 && row.season === 's4');
  const revision = count(row.revision);
  const updated_at = text(row.updated_at);
  check(/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(updated_at) && Number.isFinite(Date.parse(updated_at)));
  const teams = rows(row.teams, (t) => ({
    id: text(t.id), name: text(t.name), cap: t.cap === null ? null : count(t.cap), used: t.used === null ? null : count(t.used),
    captain_player_id: optional(t.captain_player_id), captain_gamertag: optional(t.captain_gamertag),
  }));
  const ids = new Set(teams.map(t => t.id));
  check(ids.size > 0 && ids.size === teams.length);
  const contracts = rows(row.contracts, c => {
    const status = text(c.status);
    const team_id = text(c.team_id);
    check(ids.has(team_id) && ['active', 'reserve', 'benched', 'pending'].includes(status));
    check(c.option === null || c.option === 'player' || c.option === 'team');
    check(c.availability === null || ['signed', 'retired', 'withheld', 'unknown'].includes(text(c.availability)));
    return {
      ...person(c), team_id, status, years_left: c.years_left === null ? null : count(c.years_left),
      option: optional(c.option), no_trade: flag(c.no_trade), reserve: flag(c.reserve),
      guaranteed_starter: flag(c.guaranteed_starter), roster_status: optional(c.roster_status),
      bench_status: optional(c.bench_status), availability: optional(c.availability),
    };
  });
  const free_agents = rows(row.free_agents, a => {
    check(a.availability === 'available');
    return person(a);
  });
  const players = [...contracts, ...free_agents].map(p => p.player_id);
  check(new Set(players).size === players.length);
  const transactions = rows(row.transactions, m => ({
    id: text(m.id), kind: text(m.kind), player_id: optional(m.player_id), team_id: optional(m.team_id),
    date: optional(m.date), display_date: optional(m.display_date), display: optional(m.display),
    note: optional(m.note), unresolved: flags(m.unresolved),
  }));
  check(new Set(transactions.map(m => m.id)).size === transactions.length);
  return { schema_version: 1, season: 's4', revision, updated_at, teams, contracts, free_agents, transactions } as const;
}

export type LeagueSnapshot = ReturnType<typeof parseSnapshot>;

export function snapshotReader(config: { enabled: boolean; origin: string; publishableKey: string }, request = fetch) {
  if (!config.enabled) return null;
  const url = new URL('/rest/v1/league_snapshots?season=eq.s4&select=*', config.origin);
  check(url.protocol === 'https:' && config.publishableKey.startsWith('sb_publishable_'));
  return async (signal: AbortSignal) => {
    const res = await request(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: { apikey: config.publishableKey },
    });
    if (!res.ok) throw new Error('League snapshot unavailable');
    return parseSnapshot(await res.json());
  };
}

export function snapshotStore(read: (signal: AbortSignal) => Promise<LeagueSnapshot>) {
  let current: LeagueSnapshot | null = null;
  let pending: AbortController | undefined;
  let stale = false;
  const state = () => ({ current, stale });
  function cancel() {
    pending?.abort();
    pending = undefined;
  }
  async function refresh() {
    cancel();
    const controller = new AbortController();
    pending = controller;
    try {
      const next = await read(controller.signal);
      if (controller.signal.aborted) return state();
      if (!current || next.revision > current.revision) current = next;
      stale = next.revision < current.revision;
    } catch {
      if (!controller.signal.aborted) stale = true;
    } finally {
      if (pending === controller) pending = undefined;
    }
    return state();
  }
  return { state, refresh, cancel };
}
