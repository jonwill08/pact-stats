import { SEASONS, SEASON_NAME, seasonNum, seasonsThroughKey, type AwardS1, type AwardS2, type Consts, type Game, type SeasonData, type SeasonKey, type TaggedGame, type Tx } from '../types.ts';
import { gameScore, shortTeam } from './format.ts';
import type { LeagueSnapshot } from '../data/leagueSnapshot.ts';

const CHAMPION: Partial<Record<SeasonKey, string>> = {
  s1: 'Team Tone',
  s2: 'Team EJ',
  s3: 'Team Algorithm',
};

function tagGames(seasons: Record<SeasonKey, SeasonData>, keys: SeasonKey[]): TaggedGame[] {
  return keys.flatMap((k) => seasons[k].games.map((g) => ({ ...g, season: k })));
}

export type StoryCategory = 'transaction' | 'game' | 'record' | 'award';
export type SeasonPhase = 'offseason' | 'regular' | 'playoffs';
export type StoryFilter = 'all' | StoryCategory | 'editorial';
export type StoryKind = 'wire' | 'editorial';
export type ParagraphKind = 'fact' | 'opinion';

export interface StoryParagraph {
  kind: ParagraphKind;
  text: string;
}

export interface Story {
  id: string;
  headline: string;
  summary: string;
  body: string;
  category: StoryCategory;
  season: SeasonKey;
  /** Source date label when a specific day or timestamp is known. Never invented. */
  publishedAt?: string;
  relatedPlayers: string[];
  relatedTeams: string[];
  relatedGames: string[];
  supporting: Record<string, string | number | boolean | null>;
  artwork?: string;
  author?: string;
  kind?: StoryKind;
  authorId?: string;
  authorDesk?: string;
  authorColumn?: string;
  authorBio?: string;
  authorAvatar?: string;
  paragraphs?: StoryParagraph[];
  sourceEventIds?: string[];
  leagueRevision?: number | null;
  sampleSize?: string;
  /** Milliseconds for sort only. Absent when the source date is missing or is a range/bound. */
  sortTime?: number;
}

export interface NewsroomFeed {
  season: SeasonKey;
  phase: SeasonPhase;
  stories: Story[];
  earlier: Story[];
  gamesLogged: number;
  emptyGames: boolean;
}

export interface NewsroomLayout {
  top: Story | null;
  breaking: Story[];
  around: Story[];
  latest: Story[];
}

const YEAR_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const RECORD_STATS: { key: 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'tpm' | 'gs'; label: string }[] = [
  { key: 'pts', label: 'points' },
  { key: 'reb', label: 'rebounds' },
  { key: 'ast', label: 'assists' },
  { key: 'stl', label: 'steals' },
  { key: 'blk', label: 'blocks' },
  { key: 'tpm', label: 'threes' },
  { key: 'gs', label: 'Game Score' },
];

function lower(s: string) {
  return s.trim().toLowerCase();
}

function slug(s: string) {
  return lower(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

export function displayPlayerName(raw: string) {
  return raw
    .replace(/\s*\((?:PG|SG|SF|PF|C)(?:\/(?:PG|SG|SF|PF|C))*\)\s*$/i, '')
    .replace(/\s+(?:PG|SG|SF|PF|C)(?:\/(?:PG|SG|SF|PF|C))+\s*$/i, '')
    .trim() || raw.trim();
}

export function resolvePlayerName(raw: string, known: Iterable<string>) {
  const name = displayPlayerName(raw);
  const index = new Map<string, string>();
  for (const k of known) index.set(lower(k), k);
  return index.get(lower(name)) ?? index.get(lower(raw.trim())) ?? name;
}

function knownPlayers(seasons: Record<SeasonKey, SeasonData>, extra: string[] = []) {
  const names = new Set<string>(extra);
  for (const k of SEASONS) {
    for (const p of seasons[k].players) names.add(p.player);
    for (const p of seasons[k].po_players) names.add(p.player);
    for (const g of seasons[k].games) {
      for (const side of g.sides) for (const pl of side.players) names.add(pl.p);
    }
  }
  return names;
}

function listNames(names: string[]) {
  const clean = names.map(displayPlayerName);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')}, and ${clean[clean.length - 1]}`;
}

function yearWord(n: number) {
  return YEAR_WORDS[n] ?? String(n);
}

export function dealFromNote(note: string | undefined) {
  if (!note || /\d+\s*[-–]\s*\d+\s*(?:yrs?|years?)/i.test(note)) return null;
  const range = /(\d+)\s*[-–]\s*year/i.exec(note);
  const compact = /(\d+)\s*-?\s*year/i.exec(note);
  const words = /(\d+)\s*(?:yrs?|years?)/i.exec(note);
  const n = Number((range ?? compact ?? words)?.[1]);
  if (!Number.isFinite(n) || n < 1) return null;
  const option = /player option/i.test(note) ? 'player option' : /team option/i.test(note) ? 'team option' : null;
  return { years: n, option, phrase: n === 1 ? 'a one-year deal' : `a ${yearWord(n)}-year deal` };
}

function monthIndex(name: string) {
  return ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(name.slice(0, 3).toLowerCase());
}

/** Pull a month/day out of free-text transaction dates such as "Dec 17 · 1:58 PM" or "Since Dec 10". */
export function parseLooseDate(label: string): { month: number; day: number } | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(label.trim());
  if (iso) return { month: Number(iso[2]) - 1, day: Number(iso[3]) };
  const range = /([A-Za-z]+)\s+(\d{1,2})\s*[–-]\s*(\d{1,2})/.exec(label);
  if (range) {
    const month = monthIndex(range[1]);
    if (month >= 0) return { month, day: Number(range[3]) };
  }
  const m = /([A-Za-z]+)\s+(\d{1,2})/.exec(label);
  if (!m) return null;
  const month = monthIndex(m[1]);
  if (month < 0) return null;
  return { month, day: Number(m[2]) };
}

function isExactDateLabel(label: string) {
  const t = label.trim();
  if (!t) return false;
  if (/^(before|since)\b/i.test(t)) return false;
  if (/[–-]/.test(t) && /[A-Za-z]+\s+\d{1,2}\s*[–-]\s*\d{1,2}/.test(t)) return false;
  if (/\b(late|early|mid)\b/i.test(t) && !/\d{1,2}:\d{2}/.test(t)) return parseLooseDate(t) != null;
  return parseLooseDate(t) != null;
}

function parseClock(label: string): { h: number; m: number } | null {
  const t = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(label);
  if (!t) return null;
  let h = Number(t[1]);
  const m = Number(t[2]);
  const ap = t[3].toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return { h, m };
}

function dateValue(month: number, day: number, hours = 0, minutes = 0) {
  const year = month <= 6 ? 2027 : 2026;
  return Date.UTC(year, month, day, hours, minutes);
}

/** Sort key from a recorded label. Ranges, bounds, and empty labels return undefined. */
export function eventSortTime(label: string | undefined, sourceDate?: string): number | undefined {
  if (!label || !isExactDateLabel(label)) return undefined;
  const parsed = parseLooseDate(label);
  if (!parsed) return undefined;
  const clock = parseClock(label);
  const explicitYear = /^(\d{4})-\d{2}-\d{2}/.exec(label.trim()) ?? /^(\d{4})-\d{2}-\d{2}/.exec(sourceDate ?? '');
  if (/^\d{4}-\d{2}-\d{2}T/.test(label)) {
    const instant = Date.parse(label);
    return Number.isFinite(instant) ? instant : undefined;
  }
  return explicitYear ? Date.UTC(Number(explicitYear[1]), parsed.month, parsed.day, clock?.h ?? 0, clock?.m ?? 0)
    : dateValue(parsed.month, parsed.day, clock?.h ?? 0, clock?.m ?? 0);
}

function firstGameDate(games: Game[]) {
  for (const g of games) {
    const parsed = g.date ? parseLooseDate(g.date) : null;
    if (parsed) return dateValue(parsed.month, parsed.day);
  }
  return null;
}

function lastGameDate(games: Game[]) {
  for (let i = games.length - 1; i >= 0; i--) {
    const parsed = games[i].date ? parseLooseDate(games[i].date as string) : null;
    if (parsed) return dateValue(parsed.month, parsed.day);
  }
  return null;
}

function mentionsSeason4(tx: Tx) {
  return /season 4|pre-season 4/i.test(`${tx.d} ${tx.note ?? ''} ${tx.note2 ?? ''}`);
}

/** Assign a public transaction to a season from its date and the logged game windows. */
export function seasonForTx(tx: Tx, seasons: Record<SeasonKey, SeasonData>): SeasonKey {
  // player_id identifies a player, not the season. Imported rows include S2 and S3.
  if (tx.newsroom_id) return 's4';
  if (mentionsSeason4(tx)) return 's4';
  const s2Start = firstGameDate(seasons.s2.games);
  const s2End = lastGameDate(seasons.s2.games);
  const s3Start = firstGameDate(seasons.s3.games);
  const s3End = lastGameDate(seasons.s3.games);
  const s4Start = firstGameDate(seasons.s4.games);
  const parsed = parseLooseDate(tx.d);
  if (!parsed) {
    if (/before dec 14|since dec 10|dec 10/i.test(tx.d) && (s3End || seasons.s3.games.length)) return seasons.s4.games.length || s3End ? 's4' : 's3';
    return seasons.s2.games.length ? 's2' : 's1';
  }
  const t = dateValue(parsed.month, parsed.day);
  if (s4Start && t >= s4Start) return 's4';
  if (s3End && t > s3End) return 's4';
  if (!s3End && seasons.s3.final && s3Start && t > s3Start) return 's4';
  if (s2End && t > s2End) return 's3';
  if (s3Start && t >= s3Start) return 's3';
  if (s2Start && t >= s2Start) return 's2';
  return seasons.s2.games.length || seasons.s1.games.length ? 's2' : 's1';
}

/**
 * The v1 public snapshot includes imported historical rows and newly approved moves.
 * Imported display text is a full "Team Type Player(s)" label, not a gamertag.
 * Newly approved rows already carry a human-readable description from PactBot.
 */
export function newsroomMoves(fallback: Tx[], live?: LeagueSnapshot): Tx[] {
  if (!live) return fallback;
  const teams = new Map(live.teams.map(t => [t.id, t.name]));
  const players = new Map([
    ...live.contracts.filter(p => !p.player_id.startsWith('u') && !p.unresolved.includes('unverified_identity')),
    ...live.free_agents.filter(p => !p.player_id.startsWith('u') && !p.unresolved.includes('unverified_identity')),
  ].map(p => [p.player_id, p.gamertag]));
  for (const t of live.teams) {
    if (t.captain_player_id && t.captain_gamertag) players.set(t.captain_player_id, t.captain_gamertag);
  }
  const importedVerb = /^(Re-signed|Un-retired|Signed|Waived|Released|Trade|Cut|Retired|Returned|Ownership|Ruling|Option|Extension|Announced)(?: |$)/;
  return live.transactions.map(m => {
    const team = teams.get(m.team_id ?? '') ?? 'League';
    const display = (m.display ?? '').trim();
    const tail = display.startsWith(team + ' ') ? display.slice(team.length + 1) : '';
    const imported = importedVerb.exec(tail);
    const date = m.display_date ?? m.date ?? 'Undated';
    if (imported) return {
      d: date, team, type: imported[1], who: tail.slice(imported[0].length).split(',').map(n => n.trim()).filter(Boolean),
      note: m.note ?? undefined, player_id: m.player_id, source_date: m.date ?? undefined,
    };
    const player = m.player_id && m.kind !== 'trade' ? players.get(m.player_id) : undefined;
    return {
      d: date, team, type: m.kind, who: player ? [player] : [],
      note: m.note ?? undefined, player_id: m.player_id, source_date: m.date ?? undefined,
      source_display: display || undefined, newsroom_id: m.id,
    };
  });
}

function madeThrees(tp: string) {
  const n = Number(String(tp).split('/')[0]);
  return Number.isFinite(n) ? n : 0;
}

function lineStats(p: { pts: number; reb: number; ast: number; stl: number; blk: number; to: number; fg: string; ft: string; tp: string }) {
  return {
    pts: p.pts,
    reb: p.reb,
    ast: p.ast,
    stl: p.stl,
    blk: p.blk,
    tpm: madeThrees(p.tp),
    gs: gameScore(p),
  };
}

function isStandout(stats: ReturnType<typeof lineStats>, pts: number, reb: number, ast: number, stl: number, blk: number) {
  const cats = [pts, reb, ast, stl, blk].filter((v) => v >= 10).length;
  return stats.gs >= 20 || pts >= 25 || cats >= 3;
}

function gameScoreline(game: Game) {
  const [a, b] = game.sides;
  if (!a || !b) return game.label;
  if (a.pts === b.pts) return `${shortTeam(a.team)} and ${shortTeam(b.team)} finished ${a.pts}–${b.pts}`;
  const w = a.pts > b.pts ? a : b;
  const l = w === a ? b : a;
  return `${shortTeam(w.team)} ${w.pts}, ${shortTeam(l.team)} ${l.pts}`;
}

function gameHeadline(game: Game) {
  const [a, b] = game.sides;
  if (!a || !b) return game.label;
  if (a.pts === b.pts) return `${shortTeam(a.team)} and ${shortTeam(b.team)} finished ${a.pts}–${b.pts}`;
  const w = a.pts > b.pts ? a : b;
  const l = w === a ? b : a;
  const result = `${shortTeam(w.team)} beat ${shortTeam(l.team)}, ${w.pts}–${l.pts}`;
  return game.playoff ? `${result} in ${game.label}.` : `${result}.`;
}

function awardsFor(season: SeasonKey, consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>): { name: string; winners: string[] }[] {
  if (season === 's1') return (consts.AW as AwardS1[]).map((a) => ({ name: a.name, winners: a.players.map((p) => p[0]) }));
  const rows = (season === 's2' ? consts.AW2O : season === 's3' ? consts.AW3O : []) as AwardS2[];
  return rows.filter((a) => !a.pending).map((a) => ({ name: a.name, winners: a.w || [] }));
}

export function seasonPhase(data: SeasonData): SeasonPhase {
  if (!data.games.length) return 'offseason';
  if (data.games.some((g) => g.playoff)) return 'playoffs';
  return 'regular';
}

function relatedTeams(team: string | undefined) {
  if (!team || team === 'League') return [];
  return [team];
}

export function txDedupeKey(tx: Tx) {
  const who = tx.who.map((w) => lower(displayPlayerName(w))).sort().join(',');
  // A player can be moved more than once on one day. Only collapse identical recorded labels.
  return tx.newsroom_id ? 'move|' + tx.newsroom_id : [lower(tx.team), lower(tx.type), who, lower(tx.d)].join('|');
}

export function dedupeTx(rows: Tx[]): Tx[] {
  const best = new Map<string, Tx>();
  for (const row of rows) {
    const key = txDedupeKey(row);
    const prev = best.get(key);
    if (!prev) {
      best.set(key, row);
      continue;
    }
    const prevLen = `${prev.note ?? ''}${prev.note2 ?? ''}`.length;
    const nextLen = `${row.note ?? ''}${row.note2 ?? ''}`.length;
    if (nextLen > prevLen) best.set(key, row);
  }
  return [...best.values()];
}

function txTeams(tx: Tx) {
  const teams = relatedTeams(tx.team);
  if (!lower(tx.type).includes('trade')) return teams;
  for (const match of (tx.note ?? '').matchAll(/\bTeam (Ahmad|Algorithm|Cut|EJ|Mace|Tone|Tre|Vee)\b/gi)) {
    const name = 'Team ' + (match[1].toUpperCase() === 'EJ' ? 'EJ' : match[1][0].toUpperCase() + match[1].slice(1).toLowerCase());
    if (!teams.some(t => lower(t) === lower(name))) teams.push(name);
  }
  return teams;
}

function tradeHeadline(tx: Tx) {
  const note = tx.note ?? '';
  const send = /sends?\s+(.+?)\s+to\s+(Team\s+\w+)\s+for\s+(.+?)(?:\.|$)/i.exec(note);
  if (send) {
    return `${shortTeam(tx.team)} sends ${displayPlayerName(send[1])} to ${shortTeam(send[2])} for ${displayPlayerName(send[3].replace(/\s*\([^)]*\)/g, '').trim())}.`;
  }
  const swap = /swap of .+?:\s*(.+?)\s+goes to\s+(Team\s+\w+),\s*(.+?)\s+to\s+(Team\s+\w+)/i.exec(note);
  if (swap) {
    return `${shortTeam(tx.team)} trades ${displayPlayerName(swap[1])} to ${shortTeam(swap[2])} for ${displayPlayerName(swap[3])}.`;
  }
  const who = listNames(tx.who);
  return `${shortTeam(tx.team)} completes a trade${who ? ' involving ' + who : ''}.`;
}

export function txHeadline(tx: Tx) {
  if (tx.source_display) return /[.!?]$/.test(tx.source_display) ? tx.source_display : tx.source_display + '.';
  const type = lower(tx.type).replace(/_/g, '-');
  const who = listNames(tx.who);
  const team = shortTeam(tx.team);
  const deal = dealFromNote(tx.note);
  const onDeal = deal ? ` on ${deal.phrase}` : '';
  if (type.includes('trade')) return tradeHeadline(tx);
  if (type === 'signed' || type === 'sign') {
    if (tx.who.length > 1) return `${team} signs ${who}.`;
    return `${team} lands ${who || 'a free agent'}${onDeal}.`;
  }
  if (type === 're-signed' || type === 'resign' || type === 're-sign') {
    return `${team} re-signs ${who}${onDeal}.`;
  }
  if (type === 'extension') return `${team} extends ${who}${onDeal}.`;
  if (type === 'waived' || type === 'waive') return `${team} waives ${who}.`;
  if (type === 'released' || type === 'release') return `${team} releases ${who}.`;
  if (type === 'cut') return `${team} cuts ${who}.`;
  if (type === 'retired') return `${who} retires.`;
  if (type === 'un-retired' || type === 'unretired') return `${who} un-retires.`;
  if (type === 'returned') return `${who} returns to ${team}.`;
  if (type === 'ownership') return `${team} changes hands.`;
  if (type === 'ruling') return `League ruling on ${who}.`;
  if (type === 'option') {
    if (/declines/i.test(tx.note ?? '')) return `${team} declines the team option on ${who}.`;
    if (/exercises|opts into/i.test(tx.note ?? '')) return `${who} stays on ${team} via option.`;
    return `${team} option involving ${who}.`;
  }
  if (type === 'announced') return `${team} announces ${who}.`;
  if (who) return `${team}: ${tx.type.toLowerCase()} — ${who}.`;
  return `${team}: ${tx.type.toLowerCase()}.`;
}

/** Drop Discord posting tails when the deal itself is already in the note. Never add facts. */
export function cleanPublicNote(note: string) {
  return note
    .replace(/\s*Shown (?:on|in) [^.]*\./gi, '')
    .replace(/\s*Date not given\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extraBody(summary: string, body: string) {
  const s = summary.trim();
  const b = body.trim();
  if (!b || b === s) return '';
  if (s && b.startsWith(s)) return b.slice(s.length).replace(/^[\s.]+/, '').trim();
  return b;
}

function txCopy(tx: Tx, headline: string) {
  const cleaned = cleanPublicNote([tx.note, tx.note2].map((p) => (p ?? '').trim()).filter(Boolean).join(' '));
  const summary = cleaned || headline;
  return { summary, body: extraBody(summary, cleaned) };
}

function storyId(parts: string[]) {
  return parts.map(slug).filter(Boolean).join('-');
}

function stableSuffix(key: string) {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

function uniqueId(used: Set<string>, base: string) {
  let id = base || 'story';
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

export function sortStories(stories: Story[]) {
  return stories.slice().sort((a, b) => {
    const at = a.sortTime;
    const bt = b.sortTime;
    if (at != null && bt != null && at !== bt) return bt - at;
    if (at != null && bt == null) return -1;
    if (at == null && bt != null) return 1;
    return a.id.localeCompare(b.id) || a.headline.localeCompare(b.headline);
  });
}

function txStory(tx: Tx, season: SeasonKey, known: Set<string>, used: Set<string>): Story {
  const players = tx.who.map((w) => resolvePlayerName(w, known));
  const publishedAt = isExactDateLabel(tx.d) ? tx.d : undefined;
  const headline = txHeadline(tx);
  const copy = txCopy(tx, headline);
  return {
    id: uniqueId(used, tx.newsroom_id ? storyId(['tx', season, tx.newsroom_id]) : storyId(['tx', season, tx.team, tx.type, stableSuffix(txDedupeKey(tx))])),
    headline,
    summary: copy.summary,
    body: copy.body,
    category: 'transaction',
    season,
    publishedAt,
    relatedPlayers: players,
    relatedTeams: txTeams(tx),
    relatedGames: [],
    supporting: {
      type: tx.type,
      team: tx.team,
      date: tx.d,
      players: players.join(', '),
    },
    sortTime: eventSortTime(tx.d, tx.source_date),
  };
}

function standoutLine(game: Game) {
  const lines: string[] = [];
  game.sides.forEach((side, si) => {
    const opp = game.sides[1 - si];
    for (const p of side.players) {
      const stats = lineStats(p);
      if (!isStandout(stats, p.pts, p.reb, p.ast, p.stl, p.blk)) continue;
      lines.push(`${p.p} had ${p.pts} points, ${p.reb} rebounds, and ${p.ast} assists (${stats.gs.toFixed(1)} Game Score) for ${shortTeam(side.team)} against ${shortTeam(opp?.team ?? 'the opponent')}.`);
    }
  });
  return lines;
}

function seasonStories(
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  tx: Tx[],
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>,
): Story[] {
  const data = seasons[season];
  const stories: Story[] = [];
  const used = new Set<string>();
  const known = knownPlayers(seasons, tx.flatMap((row) => row.who));
  const seasonTx = dedupeTx(tx.filter((row) => seasonForTx(row, seasons) === season));
  for (const row of seasonTx) stories.push(txStory(row, season, known, used));

  const history = tagGames(seasons, seasonsThroughKey(season));
  const highs: Record<string, number> = {};
  const teamHighs: Record<string, number> = {};
  history.forEach((game, gi) => {
    if (game.sides.length < 2) return;
    const phase = game.playoff ? 'playoff' : 'regular-season';
    const teamHigh = teamHighs[phase] ?? 0;
    const gameTeamHigh = Math.max(...game.sides.map(s => s.pts));
    const gameStats = game.sides.flatMap(side => side.players.map(lineStats));
    const maxima = Object.fromEntries(RECORD_STATS.map(rec => [rec.key, Math.max(...gameStats.map(stats => stats[rec.key]))]));
    for (const side of game.sides) {
      if (side.pts === gameTeamHigh && side.pts > teamHigh && history.slice(0, gi).some((g) => g.sides.length >= 2 && g.playoff === game.playoff)) {
        if (game.season === season) {
          const opp = game.sides.find((s) => s.team !== side.team);
          stories.push({
            id: uniqueId(used, storyId(['record-team', game.season, game.key, side.team])),
            headline: `${shortTeam(side.team)} set the all-time ${phase} team scoring record with ${side.pts} points.`,
            summary: `${side.team} scored ${side.pts} against ${opp?.team ?? 'the opponent'} in ${game.label}.`,
            body: extraBody(
              `${side.team} scored ${side.pts} against ${opp?.team ?? 'the opponent'} in ${game.label}.`,
              `${side.team} scored ${side.pts} against ${opp?.team ?? 'the opponent'} in ${game.label}${game.date ? ` (${game.date})` : ''}.`,
            ),
            category: 'record',
            season: game.season,
            publishedAt: game.date && isExactDateLabel(game.date) ? game.date : undefined,
            relatedPlayers: [],
            relatedTeams: relatedTeams(side.team),
            relatedGames: [game.key],
            supporting: { points: side.pts, previous: teamHigh, game: game.label },
            sortTime: eventSortTime(game.date),
          });
        }
      }
      const opp = game.sides.find((s) => s !== side);
      for (const p of side.players) {
        const stats = lineStats(p);
        for (const rec of RECORD_STATS) {
          const recordKey = phase + ':' + rec.key;
          const prev = highs[recordKey];
          const value = stats[rec.key];
          if (prev != null && value === maxima[rec.key] && value > prev && game.season === season) {
            const shown = rec.key === 'gs' ? value.toFixed(1) : String(value);
            const prevShown = rec.key === 'gs' ? prev.toFixed(1) : String(prev);
            stories.push({
              id: uniqueId(used, storyId(['record', rec.key, game.season, game.key, p.p])),
              headline: `${p.p} set the all-time ${phase} ${rec.label} record with ${shown}.`,
              summary: `${p.p} posted ${p.pts} points, ${p.reb} rebounds, and ${p.ast} assists against ${shortTeam(opp?.team ?? '')} in ${game.label}. Previous high: ${prevShown}.`,
              body: extraBody(
              `${p.p} posted ${p.pts} points, ${p.reb} rebounds, and ${p.ast} assists against ${shortTeam(opp?.team ?? '')} in ${game.label}. Previous high: ${prevShown}.`,
              `${p.p} posted ${p.pts} points, ${p.reb} rebounds, and ${p.ast} assists against ${shortTeam(opp?.team ?? '')} in ${game.label}${game.date ? ` (${game.date})` : ''}. Previous high: ${prevShown}.`,
            ),
              category: 'record',
              season: game.season,
              publishedAt: game.date && isExactDateLabel(game.date) ? game.date : undefined,
              relatedPlayers: [resolvePlayerName(p.p, known)],
              relatedTeams: relatedTeams(side.team),
              relatedGames: [game.key],
              supporting: { stat: rec.key, value, previous: prev, game: game.label },
              sortTime: eventSortTime(game.date),
            });
          }
        }
      }
    }
    teamHighs[phase] = Math.max(teamHigh, gameTeamHigh);
    if (gameStats.length) for (const rec of RECORD_STATS) {
      const key = phase + ':' + rec.key;
      highs[key] = Math.max(highs[key] ?? -Infinity, maxima[rec.key]);
    }
  });

  data.games.forEach((game) => {
    const [a, b] = game.sides;
    if (!a || !b) return;
    const notes = standoutLine(game);
    const recap = game.recap?.trim() ?? '';
    const summary = recap || `${gameScoreline(game)} in ${game.label}.`;
    const body = extraBody(summary, [recap, ...notes].filter(Boolean).join(' '));
    stories.push({
      id: uniqueId(used, storyId(['game', season, game.key])),
      headline: gameHeadline(game),
      summary,
      body,
      category: 'game',
      season,
      publishedAt: game.date && isExactDateLabel(game.date) ? game.date : undefined,
      relatedPlayers: notes.length ? game.sides.flatMap((s) => s.players.filter((p) => isStandout(lineStats(p), p.pts, p.reb, p.ast, p.stl, p.blk)).map((p) => resolvePlayerName(p.p, known))) : [],
      relatedTeams: [a.team, b.team],
      relatedGames: [game.key],
      supporting: { label: game.label, playoff: game.playoff },
      sortTime: eventSortTime(game.date),
    });
  });

  const champ = CHAMPION[season];
  if (champ && data.games.length) {
    const finals = [...data.games].reverse().find((g) => g.playoff && /\bfinals?\b/i.test(g.label));
    stories.push({
      id: uniqueId(used, storyId(['champ', season])),
      headline: `${shortTeam(champ)} won ${SEASON_NAME[season]}.`,
      summary: finals?.recap || `${champ} are the ${SEASON_NAME[season]} champions.`,
      body: '',
      category: 'award',
      season,
      publishedAt: finals?.date && isExactDateLabel(finals.date) ? finals.date : undefined,
      relatedPlayers: [],
      relatedTeams: relatedTeams(champ),
      relatedGames: finals?.key ? [finals.key] : [],
      supporting: { champion: champ },
      artwork: season === 's3' && champ === 'Team Algorithm' ? './images/algorithm-s3.webp' : undefined,
      sortTime: eventSortTime(finals?.date),
    });
  }

  const awards = awardsFor(season, consts);
  const featured = awards.filter((a) => /^(MVP|Finals MVP|Defensive Player of the Year|DPOY)$/i.test(a.name));
  for (const award of featured) {
    if (!award.winners.length) continue;
    stories.push({
      id: uniqueId(used, storyId(['award', season, award.name])),
      headline: `${listNames(award.winners)} named ${SEASON_NAME[season]} ${award.name}.`,
      summary: `Official ${SEASON_NAME[season]} ${award.name}.`,
      body: extraBody(`Official ${SEASON_NAME[season]} ${award.name}.`, `Official ${SEASON_NAME[season]} ${award.name}: ${listNames(award.winners)}.`),
      category: 'award',
      season,
      relatedPlayers: award.winners.map((w) => resolvePlayerName(w, known)),
      relatedTeams: [],
      relatedGames: [],
      supporting: { award: award.name },
    });
  }

  return sortStories(stories);
}

function earlierHighlights(
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  tx: Tx[],
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>,
): Story[] {
  const prior = SEASONS.filter((k) => seasonNum(k) < seasonNum(season) && seasons[k].games.length);
  const out: Story[] = [];
  const seen = new Set<string>();
  for (const k of prior.slice().reverse()) {
    const stories = seasonStories(k, seasons, tx, consts);
    const champ = stories.find((s) => s.id.startsWith(`champ-${k}`));
    const records = stories.filter((s) => s.category === 'record').slice(0, 2);
    const games = stories.filter((s) => s.category === 'game').slice(0, 2);
    for (const story of [champ, ...records, ...games]) {
      if (!story || seen.has(story.id)) continue;
      seen.add(story.id);
      out.push(story);
    }
  }
  return out;
}

export function buildNewsroom(
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  tx: Tx[],
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>,
): NewsroomFeed {
  const stories = seasonStories(season, seasons, tx, consts);
  const emptyGames = seasons[season].games.length === 0;
  const earlier = emptyGames ? earlierHighlights(season, seasons, tx, consts) : [];
  return {
    season,
    phase: seasonPhase(seasons[season]),
    stories,
    earlier,
    gamesLogged: seasons[season].games.length,
    emptyGames,
  };
}

export function filterStories(stories: Story[], kind: StoryFilter) {
  if (kind === 'all') return stories;
  if (kind === 'editorial') return stories.filter((s) => s.kind === 'editorial');
  return stories.filter((s) => s.category === kind);
}

export function findStory(feed: NewsroomFeed, id: string): Story | undefined {
  return feed.stories.find((s) => s.id === id) ?? feed.earlier.find((s) => s.id === id);
}

export function lookupStory(
  id: string,
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  tx: Tx[],
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>,
  extra: Story[] = [],
): Story | undefined {
  const editorialHit = extra.find((s) => s.id === id);
  if (editorialHit) return editorialHit;
  const here = findStory(mergeEditorial(buildNewsroom(season, seasons, tx, consts), extra), id);
  if (here) return here;
  for (const k of SEASONS) {
    if (k === season) continue;
    const hit = findStory(mergeEditorial(buildNewsroom(k, seasons, tx, consts), extra), id);
    if (hit) return hit;
  }
  return undefined;
}

export function layoutNewsroom(stories: Story[], phase: SeasonPhase): NewsroomLayout {
  const dated = stories.filter((s) => s.sortTime != null);
  const pickTop = (): Story | null => {
    if (!stories.length) return null;
    if (phase === 'offseason') {
      return dated.find((s) => s.kind === 'editorial') ?? dated.find((s) => s.category === 'transaction') ?? stories.find((s) => s.kind === 'editorial') ?? stories[0];
    }
    if (phase === 'playoffs') {
      const finals = stories.find((s) => s.category === 'game' && s.supporting.playoff && /\bfinals?\b/i.test(String(s.supporting.label ?? '')));
      const champ = stories.find((s) => s.supporting.champion);
      return champ ?? finals ?? dated.find((s) => s.category === 'game' && s.supporting.playoff) ?? dated.find((s) => s.category === 'game') ?? stories.find((s) => s.category === 'award') ?? stories[0];
    }
    return dated.find((s) => s.category === 'game') ?? dated[0] ?? stories[0];
  };
  const top = pickTop();
  const rest = stories.filter((s) => s.id !== top?.id);
  const breaking = rest.filter((s) => s.sortTime != null).slice(0, 4);
  const used = new Set(breaking.map((s) => s.id));
  const around: Story[] = [];
  for (const story of rest) {
    if (used.has(story.id)) continue;
    const team = story.relatedTeams[0];
    if (team && around.some((s) => s.relatedTeams[0] === team)) continue;
    around.push(story);
    used.add(story.id);
    if (around.length >= 6) break;
  }
  const latest = rest.filter((s) => !used.has(s.id));
  return { top, breaking, around, latest };
}

export function storyMentionsUpcoming(story: Story) {
  return /\b(upcoming|this week|slate|scheduled|preview)\b/i.test(`${story.headline} ${story.summary} ${story.body}`);
}

export function relatedStories(story: Story, pool: Story[], limit = 4) {
  const players = new Set(story.relatedPlayers.map((n) => n.trim().toLowerCase()));
  const teams = new Set(story.relatedTeams.map((n) => n.trim().toLowerCase()));
  return pool
    .filter((other) => other.id !== story.id)
    .map((other) => {
      const pc = other.relatedPlayers.filter((n) => players.has(n.trim().toLowerCase())).length;
      const tc = other.relatedTeams.filter((n) => teams.has(n.trim().toLowerCase())).length;
      return { other, score: pc * 2 + tc };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || (b.other.sortTime ?? 0) - (a.other.sortTime ?? 0))
    .slice(0, limit)
    .map((row) => row.other);
}

export function mergeEditorial(feed: NewsroomFeed, editorial: Story[]): NewsroomFeed {
  const used = new Set(feed.stories.map((s) => s.id));
  const extra = editorial.filter((s) => s.season === feed.season && !used.has(s.id));
  const stories = sortStories([...extra, ...feed.stories]);
  return { ...feed, stories };
}

export function phaseCopy(phase: SeasonPhase, season: SeasonKey, emptyGames: boolean) {
  if (phase === 'offseason' || emptyGames) {
    return {
      kicker: `${SEASON_NAME[season]} offseason`,
      sub: `Recorded transactions while ${SEASON_NAME[season]} has no logged games. Recaps and records appear after a game is saved.`,
      breaking: 'Breaking news',
      around: 'Around the league',
    };
  }
  if (phase === 'playoffs') {
    return {
      kicker: `${SEASON_NAME[season]} playoffs`,
      sub: 'Logged playoff games, records, awards, and transactions from the season file.',
      breaking: 'Breaking news',
      around: 'Around the league',
    };
  }
  return {
    kicker: `${SEASON_NAME[season]}`,
    sub: 'Logged games, records, awards, and transactions. A story appears only after the game or move is saved.',
    breaking: 'Breaking news',
    around: 'Around the league',
  };
}
