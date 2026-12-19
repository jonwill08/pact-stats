import type { BoxPlayer, Consts, SeasonData, SeasonKey, TaggedGame } from '../types.ts';
import { SEASON_NAME, SEASONS } from '../types.ts';
import { gameScore, shot } from './format.ts';
import { CHAMPION } from './awards.ts';

export interface CareerRow {
  n: string;
  gp: number;
  w: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  gs: number;
  seasons: SeasonKey[];
  team: string;
}

export interface CareerLine {
  gp: number;
  w: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  gs: number;
}

export interface TeamStint {
  season: SeasonKey;
  team: string;
  gp: number;
  verified: true;
}

export interface SeasonProgression {
  season: SeasonKey;
  team: string;
  gp: number;
  w: number;
  pts: number;
  reb: number;
  ast: number;
  gs: number;
  gsDelta: number | null;
}

export interface CareerHigh {
  stat: 'pts' | 'reb' | 'ast' | 'gs';
  label: string;
  value: number;
  season: SeasonKey;
  gameKey: string;
  gameLabel: string;
  playoff: boolean;
  team: string;
}

export interface StandoutGame {
  season: SeasonKey;
  gameKey: string;
  gameLabel: string;
  playoff: boolean;
  team: string;
  opponent: string;
  win: boolean;
  pts: number;
  reb: number;
  ast: number;
  gs: number;
}

export interface CareerSplit {
  regular: CareerLine | null;
  playoffs: CareerLine | null;
}

export interface TimelineEvent {
  season: SeasonKey | null;
  kind: 'season' | 'team' | 'mark';
  title: string;
  detail: string;
}

export interface PlayerCareer {
  name: string;
  timeline: TimelineEvent[];
  teams: TeamStint[];
  progression: SeasonProgression[];
  highs: CareerHigh[];
  standouts: StandoutGame[];
  split: CareerSplit;
}

const blank = (): CareerLine => ({ gp: 0, w: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, gs: 0 });

export function career(games: TaggedGame[]): CareerRow[] {
  const m = new Map<string, CareerRow & { tc: Record<string, number>; seas: Set<SeasonKey> }>();
  for (const g of games) {
    g.sides.forEach((s, i) => {
      const o = g.sides[1 - i];
      if (!o) return;
      const won = s.pts > o.pts;
      for (const p of s.players) {
        let a = m.get(p.p);
        if (!a) {
          a = {
            n: p.p, gp: 0, w: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0,
            fgm: 0, fga: 0, tpm: 0, tpa: 0, gs: 0, seasons: [], team: '', tc: {}, seas: new Set(),
          };
          m.set(p.p, a);
        }
        a.gp++;
        a.w += won ? 1 : 0;
        a.pts += p.pts;
        a.reb += p.reb;
        a.ast += p.ast;
        a.stl += p.stl;
        a.blk += p.blk;
        a.to += p.to;
        const [fm, fa0] = shot(p.fg);
        const [tm, ta0] = shot(p.tp);
        a.fgm += fm;
        a.fga += fa0 || 0;
        a.tpm += tm;
        a.tpa += ta0 || 0;
        a.gs += gameScore(p);
        a.seas.add(g.season);
        const k = `${g.season}|${s.team}`;
        a.tc[k] = (a.tc[k] || 0) + 1;
      }
    });
  }
  return [...m.values()].map((a) => {
    const e = Object.entries(a.tc).sort((x, y) => y[0].slice(0, 2).localeCompare(x[0].slice(0, 2)) || y[1] - x[1]);
    return { ...a, team: e[0]?.[0].split('|')[1] || '', seasons: [...a.seas].sort() };
  });
}

export function tagGames(seasons: Record<SeasonKey, SeasonData>, keys: SeasonKey[]): TaggedGame[] {
  return keys.flatMap((k) => seasons[k].games.map((g) => ({ ...g, season: k })));
}

function completeLine(p: BoxPlayer) {
  return p.note !== 'Graded out';
}

function addLine(t: CareerLine, p: BoxPlayer, won: boolean) {
  t.gp += 1;
  t.w += won ? 1 : 0;
  t.pts += p.pts || 0;
  t.reb += p.reb || 0;
  t.ast += p.ast || 0;
  t.stl += p.stl || 0;
  t.blk += p.blk || 0;
  t.to += p.to || 0;
  t.gs += gameScore(p);
}

export function perGame(line: CareerLine | null) {
  if (!line || !line.gp) return null;
  const g = line.gp;
  return {
    gp: g,
    w: line.w,
    pts: line.pts / g,
    reb: line.reb / g,
    ast: line.ast / g,
    stl: line.stl / g,
    blk: line.blk / g,
    to: line.to / g,
    gs: line.gs / g,
  };
}

function appearances(games: TaggedGame[], name: string) {
  const rows: {
    season: SeasonKey;
    game: TaggedGame;
    side: TaggedGame['sides'][number];
    opp: TaggedGame['sides'][number] | undefined;
    player: BoxPlayer;
    won: boolean;
    gs: number;
  }[] = [];
  const sorted = games
    .filter((g) => g.full && g.sides.length === 2)
    .slice()
    .sort((a, b) => SEASONS.indexOf(a.season) - SEASONS.indexOf(b.season) || a.id - b.id);
  for (const g of sorted) {
    g.sides.forEach((side, i) => {
      const player = side.players.find((p) => p.p === name);
      if (!player) return;
      const opp = g.sides[1 - i];
      rows.push({
        season: g.season,
        game: g,
        side,
        opp,
        player,
        won: !!opp && side.pts > opp.pts,
        gs: gameScore(player),
      });
    });
  }
  return rows;
}

export function teamHistory(games: TaggedGame[], name: string): TeamStint[] {
  const counts = new Map<string, TeamStint>();
  for (const row of appearances(games, name)) {
    const key = `${row.season}|${row.side.team}`;
    const stint = counts.get(key) ?? { season: row.season, team: row.side.team, gp: 0, verified: true as const };
    stint.gp += 1;
    counts.set(key, stint);
  }
  return [...counts.values()].sort(
    (a, b) => SEASONS.indexOf(a.season) - SEASONS.indexOf(b.season) || b.gp - a.gp || a.team.localeCompare(b.team),
  );
}

export function seasonProgression(games: TaggedGame[], name: string): SeasonProgression[] {
  const bySeason = new Map<SeasonKey, CareerLine & { teams: Record<string, number> }>();
  for (const row of appearances(games, name)) {
    if (row.game.playoff) continue;
    const line = bySeason.get(row.season) ?? { ...blank(), teams: {} };
    addLine(line, row.player, row.won);
    line.teams[row.side.team] = (line.teams[row.side.team] || 0) + 1;
    bySeason.set(row.season, line);
  }
  const rows: SeasonProgression[] = [];
  let prev: number | null = null;
  for (const season of SEASONS) {
    const line = bySeason.get(season);
    if (!line) continue;
    const gs = line.gs / line.gp;
    const team = Object.entries(line.teams).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    rows.push({
      season,
      team,
      gp: line.gp,
      w: line.w,
      pts: line.pts / line.gp,
      reb: line.reb / line.gp,
      ast: line.ast / line.gp,
      gs,
      gsDelta: prev == null ? null : gs - prev,
    });
    prev = gs;
  }
  return rows;
}

export function careerHighs(games: TaggedGame[], name: string): CareerHigh[] {
  const complete = appearances(games, name).filter((row) => completeLine(row.player));
  const pick = (stat: CareerHigh['stat'], label: string, value: (row: (typeof complete)[number]) => number): CareerHigh | null => {
    let best: (typeof complete)[number] | null = null;
    let high = -Infinity;
    for (const row of complete) {
      const v = value(row);
      if (v > high) {
        high = v;
        best = row;
      }
    }
    if (!best) return null;
    return {
      stat,
      label,
      value: high,
      season: best.season,
      gameKey: best.game.key,
      gameLabel: best.game.label,
      playoff: best.game.playoff,
      team: best.side.team,
    };
  };
  return [
    pick('pts', 'Points', (r) => r.player.pts),
    pick('reb', 'Rebounds', (r) => r.player.reb),
    pick('ast', 'Assists', (r) => r.player.ast),
    pick('gs', 'Game Score', (r) => r.gs),
  ].filter((row): row is CareerHigh => !!row);
}

export function standoutGames(games: TaggedGame[], name: string, limit = 5): StandoutGame[] {
  return appearances(games, name)
    .filter((row) => completeLine(row.player))
    .sort((a, b) => b.gs - a.gs || b.player.pts - a.player.pts)
    .slice(0, limit)
    .map((row) => ({
      season: row.season,
      gameKey: row.game.key,
      gameLabel: row.game.label,
      playoff: row.game.playoff,
      team: row.side.team,
      opponent: row.opp?.team || '',
      win: row.won,
      pts: row.player.pts,
      reb: row.player.reb,
      ast: row.player.ast,
      gs: row.gs,
    }));
}

export function careerSplit(games: TaggedGame[], name: string): CareerSplit {
  const regular = blank();
  const playoffs = blank();
  for (const row of appearances(games, name)) {
    addLine(row.game.playoff ? playoffs : regular, row.player, row.won);
  }
  return {
    regular: regular.gp ? regular : null,
    playoffs: playoffs.gp ? playoffs : null,
  };
}

export function careerTimeline(
  games: TaggedGame[],
  name: string,
  consts?: Pick<Consts, 'CAREER' | 'S1CHAMPS' | 'S2CHAMPS' | 'S3CHAMPS'>,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const stints = teamHistory(games, name);
  const bySeason = new Map<SeasonKey, TeamStint[]>();
  for (const stint of stints) {
    const list = bySeason.get(stint.season) ?? [];
    list.push(stint);
    bySeason.set(stint.season, list);
  }
  let lastTeam = '';
  for (const season of SEASONS) {
    const here = bySeason.get(season);
    if (!here?.length) continue;
    const primary = here[0];
    const teams = here.map((s) => s.team);
    if (primary.team !== lastTeam) {
      events.push({
        season,
        kind: 'team',
        title: lastTeam ? `Primary team: ${primary.team}` : `First season's primary team: ${primary.team}`,
        detail: `${SEASON_NAME[season]} · most logged appearances this season`,
      });
      lastTeam = primary.team;
    }
    events.push({
      season,
      kind: 'season',
      title: `${SEASON_NAME[season]} · ${teams.join(' / ')}`,
      detail: `${here.reduce((n, s) => n + s.gp, 0)} appearance${here.reduce((n, s) => n + s.gp, 0) === 1 ? '' : 's'}`,
    });
    const champ = CHAMPION[season];
    const champList = season === 's1' ? consts?.S1CHAMPS : season === 's2' ? consts?.S2CHAMPS : season === 's3' ? consts?.S3CHAMPS : undefined;
    if (champ && champList?.includes(name) && teams.includes(champ)) {
      events.push({
        season,
        kind: 'mark',
        title: `${SEASON_NAME[season]} champion`,
        detail: champ,
      });
    }
  }
  for (const [kind, title, date] of consts?.CAREER?.[name] || []) {
    const match = /\b(?:season\s+|s)([1-4])\b/i.exec(date);
    const season = match ? SEASONS.find((s) => s.slice(1) === match[1]) ?? null : null;
    events.push({
      season,
      kind: 'mark',
      title,
      detail: `${kind === 'u' ? 'Returned' : 'Career mark'} · ${date}`,
    });
  }
  const order = { team: 0, season: 1, mark: 2 };
  return events.sort((a, b) => (a.season ? SEASONS.indexOf(a.season) : SEASONS.length) - (b.season ? SEASONS.indexOf(b.season) : SEASONS.length) || order[a.kind] - order[b.kind]);
}

export function playerCareer(
  name: string,
  seasons: Record<SeasonKey, SeasonData>,
  consts?: Pick<Consts, 'CAREER' | 'S1CHAMPS' | 'S2CHAMPS' | 'S3CHAMPS'>,
): PlayerCareer {
  const games = tagGames(seasons, SEASONS);
  return {
    name,
    timeline: careerTimeline(games, name, consts),
    teams: teamHistory(games, name),
    progression: seasonProgression(games, name),
    highs: careerHighs(games, name),
    standouts: standoutGames(games, name),
    split: careerSplit(games, name),
  };
}

