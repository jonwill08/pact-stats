/** The Game Center board: who is ready, who is booked, and what each pair still has to play. PactBot writes it. */
export type BoardReady = { team: string; until: number };
export type BoardMatch = { teams: [string, string]; games: number; gameIds: number[]; needsAdmin: boolean; updatedAt: number };
export type BoardPair = { teams: [string, string]; left: number; reserved: number };
export type Board = {
  serverTime: number; enabled: boolean; season: string; problem: string; deadline: string; boardUrl: string;
  ready: BoardReady[]; confirmed: BoardMatch[]; awaiting: BoardMatch[]; remaining: BoardPair[];
};
/** `at` is this device's clock when the board arrived, so a wrong clock can't keep an expired team on screen. */
export type BoardFeed = { board: Board | null; at: number; loading: boolean; failed: boolean };

const bad = () => new Error('Invalid Game Center board');
const obj = (v: unknown) => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad(); return v as Record<string, unknown>; };
const list = <T>(v: unknown, row: (x: Record<string, unknown>) => T) => { if (!Array.isArray(v)) throw bad(); return v.map((x) => row(obj(x))); };
const text = (v: unknown) => { if (typeof v !== 'string' || !v) throw bad(); return v; };
const count = (v: unknown) => { if (!Number.isInteger(v) || (v as number) < 0) throw bad(); return v as number; };
const time = (v: unknown) => { const t = Date.parse(text(v)); if (!Number.isFinite(t)) throw bad(); return t; };
const pair = (v: unknown): [string, string] => { if (!Array.isArray(v) || v.length !== 2) throw bad(); return [text(v[0]), text(v[1])]; };

const match = (x: Record<string, unknown>): BoardMatch => ({
  teams: pair(x.teams), games: count(x.games), needsAdmin: x.needs_admin === true, updatedAt: time(x.updated_at),
  gameIds: Array.isArray(x.game_ids) ? x.game_ids.map(count) : (() => { throw bad(); })(),
});

/** Throws on anything unexpected: a half-read board would show the wrong teams as ready. */
export function parseBoard(raw: unknown): Board {
  const r = obj(raw);
  if (r.schema_version !== 1 || typeof r.enabled !== 'boolean') throw bad();
  const base = { serverTime: time(r.server_time), enabled: r.enabled };
  if (!r.enabled) return { ...base, season: '', problem: '', deadline: '', boardUrl: '', ready: [], confirmed: [], awaiting: [], remaining: [] };
  const boardUrl = text(r.board_url);
  if (!boardUrl.startsWith('https://discord.com/channels/') || typeof r.problem !== 'string') throw bad();
  return {
    ...base, season: text(r.season), problem: r.problem, deadline: typeof r.deadline === 'string' ? r.deadline : '', boardUrl,
    ready: list(r.ready, (x) => ({ team: text(x.team), until: time(x.until) })),
    confirmed: list(r.confirmed, match),
    awaiting: list(r.awaiting, match),
    remaining: list(r.remaining, (x) => ({ teams: pair(x.teams), left: count(x.left), reserved: count(x.reserved) })),
  };
}

/** The feed after a refresh. `null` is a failed one: the last board stays, marked as old. */
export function boardAfter(last: BoardFeed, board: Board | null, now: number): BoardFeed {
  return board ? { board, at: now, loading: false, failed: false } : { ...last, loading: false, failed: true };
}

const mine = (team: string) => (x: { team?: string; teams?: string[] }) => (team && (x.team === team || x.teams?.includes(team)) ? 0 : 1);
const mineFirst = <T extends { team?: string; teams?: string[] }>(rows: T[], team: string) => rows.map((x, i) => [mine(team)(x), i, x] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);

/** The board as of `now` on this device: expired teams drop off even if nothing has refreshed, and `team` comes first. */
export function boardNow(feed: BoardFeed, now: number, team = '') {
  const b = feed.board;
  if (!b) return null;
  const server = b.serverTime + Math.max(0, now - feed.at);
  return {
    ...b,
    ready: mineFirst(b.ready.filter((r) => r.until > server), team).map((r) => ({ ...r, minutes: Math.ceil((r.until - server) / 60000) })),
    confirmed: mineFirst(b.confirmed, team),
    awaiting: mineFirst(b.awaiting, team),
    remaining: mineFirst(b.remaining, team),
  };
}

export const gamesWord = (n: number) => `${n} game${n === 1 ? '' : 's'}`;
export const resultsWord = (n: number) => `${n} result${n === 1 ? '' : 's'}`;

export function leftText(p: BoardPair) {
  const free = p.left - p.reserved;
  if (!p.reserved) return `${p.left} left`;
  return free ? `${p.left} left, ${p.reserved} booked` : `${p.left} left, booked`;
}

/** Why nobody can book right now. '' when they can. */
export function problemText(problem: string) {
  if (!problem) return '';
  if (problem === 'season_over') return 'The regular season is final. There are no more games to book.';
  if (problem === 'feed_unreadable' || problem === 'not_checked') return 'Approved games can’t be read right now, so booking is paused and the counts below may be behind.';
  return 'The season isn’t confirmed right now, so booking is paused until a league admin checks it.';
}
/** Counts can't be trusted when the season itself is in doubt. */
export const countsKnown = (problem: string) => !['season_mismatch', 'unknown_team'].includes(problem);
