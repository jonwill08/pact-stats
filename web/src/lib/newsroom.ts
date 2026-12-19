import { SEASONS, SEASON_NAME, seasonNum, seasonsThroughKey, type AwardS1, type AwardS2, type Consts, type Game, type SeasonData, type SeasonKey, type TaggedGame, type Tx } from '../types.ts';
import { gameScore, shortTeam } from './format.ts';

const CHAMPION: Partial<Record<SeasonKey, string>> = {
  s1: 'Team Tone',
  s2: 'Team EJ',
  s3: 'Team Algorithm',
};

function tagGames(seasons: Record<SeasonKey, SeasonData>, keys: SeasonKey[]): TaggedGame[] {
  return keys.flatMap((k) => seasons[k].games.map((g) => ({ ...g, season: k })));
}

export type StoryKind = 'move' | 'record' | 'performance' | 'result' | 'note';

export interface Story {
  id: string;
  kind: StoryKind;
  season: SeasonKey;
  dateLabel: string;
  sort: number;
  kicker: string;
  title: string;
  body: string;
  hrefKind?: 'game' | 'player' | 'team' | 'awards' | 'moves' | 'records';
  gameKey?: string;
  player?: string;
  team?: string;
}

export interface NewsroomFeed {
  season: SeasonKey;
  stories: Story[];
  earlier: Story[];
  gamesLogged: number;
  emptyGames: boolean;
}

const MOVE_TYPES = new Set(['signed', 're-signed', 'sign', 'resign', 're-sign', 'trade']);
const NOTE_TYPES = new Set(['waived', 'released', 'cut', 'retired', 'un-retired', 'returned', 'announced', 'ruling', 'ownership', 'extension', 'option', 'waive', 'release']);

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

export function txKind(type: string): StoryKind {
  const t = lower(type).replace(/_/g, '-');
  if (MOVE_TYPES.has(t) || t.includes('trade') || t.includes('sign')) return 'move';
  if (NOTE_TYPES.has(t)) return 'note';
  return 'note';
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

function dateValue(month: number, day: number) {
  const year = month <= 6 ? 2027 : 2026;
  return Date.UTC(year, month, day);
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
  if (tx.player_id) return 's4';
  if (mentionsSeason4(tx)) return 's4';
  const s2Start = firstGameDate(seasons.s2.games);
  const s2End = lastGameDate(seasons.s2.games);
  const s3Start = firstGameDate(seasons.s3.games);
  const s3End = lastGameDate(seasons.s3.games);
  const s4Start = firstGameDate(seasons.s4.games);
  if (/^(before|since)\b/i.test(tx.d.trim()) && (s3End || seasons.s3.final || seasons.s3.games.length)) return 's4';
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

function txSort(tx: Tx, index: number, season: SeasonKey) {
  const parsed = parseLooseDate(tx.d);
  const day = parsed ? dateValue(parsed.month, parsed.day) : dateValue(10, 1);
  return seasonNum(season) * 1e12 + day + index;
}

function gameSort(game: TaggedGame, index: number) {
  const parsed = game.date ? parseLooseDate(game.date) : null;
  const day = parsed ? dateValue(parsed.month, parsed.day) : dateValue(9, 1) + index;
  return seasonNum(game.season) * 1e12 + day + index;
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

function gameTitle(game: Game) {
  const [a, b] = game.sides;
  if (!a || !b) return game.label;
  const w = a.pts > b.pts ? a : b;
  const l = w === a ? b : a;
  return `${shortTeam(w.team)} ${w.pts}, ${shortTeam(l.team)} ${l.pts}`;
}

function awardsFor(season: SeasonKey, consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>): { name: string; winners: string[] }[] {
  if (season === 's1') return (consts.AW as AwardS1[]).map((a) => ({ name: a.name, winners: a.players.map((p) => p[0]) }));
  const rows = (season === 's2' ? consts.AW2O : season === 's3' ? consts.AW3O : []) as AwardS2[];
  return rows.filter((a) => !a.pending).map((a) => ({ name: a.name, winners: a.w || [] }));
}

function seasonStories(
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  tx: Tx[],
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>,
): Story[] {
  const data = seasons[season];
  const stories: Story[] = [];
  const seasonTx = tx.filter((row) => seasonForTx(row, seasons) === season);
  seasonTx.forEach((row, i) => {
    const kind = txKind(row.type);
    const who = row.who.join(', ');
    stories.push({
      id: `tx-${season}-${i}-${row.d}-${who}`,
      kind,
      season,
      dateLabel: row.d,
      sort: txSort(row, i, season),
      kicker: `${row.type} · ${row.team === 'League' ? 'League' : shortTeam(row.team)}`,
      title: kind === 'move' && lower(row.type).includes('trade') ? `${shortTeam(row.team)} trade: ${who}` : `${shortTeam(row.team)} ${row.type.toLowerCase()} ${who}`,
      body: row.note || row.note2 || `${row.type} recorded for ${row.team}.`,
      hrefKind: 'moves',
      team: row.team === 'League' ? undefined : row.team,
      player: row.who[0],
    });
  });

  const history = tagGames(seasons, seasonsThroughKey(season));
  const highs: Record<string, number> = {};
  let teamHigh = 0;
  history.forEach((game, gi) => {
    if (game.sides.length < 2) return;
    for (const side of game.sides) {
      if (side.pts > teamHigh && history.slice(0, gi).some((g) => g.sides.length >= 2)) {
        if (game.season === season) {
          stories.push({
            id: `record-team-${game.season}-${game.key}-${side.team}`,
            kind: 'record',
            season: game.season,
            dateLabel: game.date || game.label,
            sort: gameSort(game, gi) + 0.4,
            kicker: `Record · ${SEASON_NAME[game.season]}`,
            title: `${shortTeam(side.team)} set the team points record with ${side.pts}`,
            body: `${side.team} scored ${side.pts} against ${game.sides.find((s) => s.team !== side.team)?.team ?? 'the opponent'} in ${game.label}.`,
            hrefKind: 'game',
            gameKey: game.key,
            team: side.team,
          });
        }
      }
      teamHigh = Math.max(teamHigh, side.pts);
      const opp = game.sides.find((s) => s !== side);
      for (const p of side.players) {
        const stats = lineStats(p);
        for (const rec of RECORD_STATS) {
          const prev = highs[rec.key];
          const value = stats[rec.key];
          if (prev != null && value > prev && game.season === season) {
            stories.push({
              id: `record-${rec.key}-${game.season}-${game.key}-${p.p}`,
              kind: 'record',
              season: game.season,
              dateLabel: game.date || game.label,
              sort: gameSort(game, gi) + 0.5,
              kicker: `Record · ${SEASON_NAME[game.season]}`,
              title: `${p.p} set the ${rec.label} record with ${rec.key === 'gs' ? value.toFixed(1) : value}`,
              body: `${p.p} posted ${p.pts} pts, ${p.reb} reb, ${p.ast} ast vs ${shortTeam(opp?.team ?? '')} in ${game.label}${game.date ? ` (${game.date})` : ''}. Previous high: ${rec.key === 'gs' ? prev.toFixed(1) : prev}.`,
              hrefKind: 'game',
              gameKey: game.key,
              player: p.p,
              team: side.team,
            });
          }
          highs[rec.key] = Math.max(prev ?? 0, value);
        }
      }
    }
  });

  data.games.forEach((game, i) => {
    const tagged = { ...game, season };
    const [a, b] = game.sides;
    if (!a || !b) return;
    stories.push({
      id: `game-${season}-${game.key}`,
      kind: 'result',
      season,
      dateLabel: game.date || game.label,
      sort: gameSort(tagged, i),
      kicker: `${game.playoff ? 'Playoffs' : 'Final'} · ${SEASON_NAME[season]} · ${game.label}`,
      title: gameTitle(game),
      body: game.recap || `${shortTeam(a.team)} ${a.pts}, ${shortTeam(b.team)} ${b.pts} in ${game.label}.`,
      hrefKind: 'game',
      gameKey: game.key,
    });
    game.sides.forEach((side, si) => {
      const opp = game.sides[1 - si];
      for (const p of side.players) {
        const stats = lineStats(p);
        if (!isStandout(stats, p.pts, p.reb, p.ast, p.stl, p.blk)) continue;
        stories.push({
          id: `perf-${season}-${game.key}-${p.p}`,
          kind: 'performance',
          season,
          dateLabel: game.date || game.label,
          sort: gameSort(tagged, i) + 0.3,
          kicker: `Standout · ${SEASON_NAME[season]}`,
          title: `${p.p}: ${p.pts} pts, ${p.reb} reb, ${p.ast} ast`,
          body: `${p.p} (${shortTeam(side.team)}) vs ${shortTeam(opp.team)} · ${stats.gs.toFixed(1)} GmSc · ${p.fg} FG${game.recap ? `. ${game.recap}` : ''}`,
          hrefKind: 'player',
          gameKey: game.key,
          player: p.p,
          team: side.team,
        });
      }
    });
  });

  const champ = CHAMPION[season];
  if (champ && data.games.length) {
    const finals = [...data.games].reverse().find((g) => g.playoff && /\bfinals?\b/i.test(g.label));
    stories.push({
      id: `champ-${season}`,
      kind: 'result',
      season,
      dateLabel: finals?.date || SEASON_NAME[season],
      sort: seasonNum(season) * 1e12 + (lastGameDate(data.games) ?? dateValue(11, 1)) + 900,
      kicker: `${SEASON_NAME[season]} result`,
      title: `${shortTeam(champ)} won ${SEASON_NAME[season]}`,
      body: finals?.recap || `${champ} are the ${SEASON_NAME[season]} champions.`,
      hrefKind: finals ? 'game' : 'awards',
      gameKey: finals?.key,
      team: champ,
    });
  }

  const awards = awardsFor(season, consts);
  const featured = awards.filter((a) => /^(MVP|Finals MVP|Defensive Player of the Year|DPOY)$/i.test(a.name));
  featured.forEach((award, i) => {
    if (!award.winners.length) return;
    stories.push({
      id: `award-${season}-${award.name}`,
      kind: 'result',
      season,
      dateLabel: SEASON_NAME[season],
      sort: seasonNum(season) * 1e12 + (lastGameDate(data.games) ?? dateValue(11, 1)) + 800 - i,
      kicker: `${SEASON_NAME[season]} award`,
      title: `${award.winners.join(', ')} · ${award.name}`,
      body: `Official ${SEASON_NAME[season]} ${award.name}.`,
      hrefKind: 'awards',
      player: award.winners[0],
    });
  });

  return stories.sort((a, b) => b.sort - a.sort || a.title.localeCompare(b.title));
}

function earlierHighlights(
  season: SeasonKey,
  seasons: Record<SeasonKey, SeasonData>,
  tx: Tx[],
  consts: Pick<Consts, 'AW' | 'AW2O' | 'AW3O'>,
): Story[] {
  const prior = SEASONS.filter((k) => seasonNum(k) < seasonNum(season) && seasons[k].games.length);
  const out: Story[] = [];
  for (const k of prior.slice().reverse()) {
    const stories = seasonStories(k, seasons, tx, consts);
    const champ = stories.find((s) => s.id === `champ-${k}`);
    const records = stories.filter((s) => s.kind === 'record').slice(0, 2);
    const perfs = stories.filter((s) => s.kind === 'performance').slice(0, 2);
    if (champ) out.push(champ);
    out.push(...records, ...perfs);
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
    stories,
    earlier,
    gamesLogged: seasons[season].games.length,
    emptyGames,
  };
}

export function filterStories(stories: Story[], kind: StoryKind | 'all') {
  return kind === 'all' ? stories : stories.filter((s) => s.kind === kind);
}

export function storyMentionsUpcoming(story: Story) {
  return /\b(upcoming|this week|slate|scheduled|preview)\b/i.test(`${story.kicker} ${story.title} ${story.body}`);
}
