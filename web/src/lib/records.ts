import type { SeasonData, SeasonKey, TaggedGame } from '../types';
import { shot } from './format';
import { computeStreaks, recordStreaks, type Streak, type StreakGroup } from './streaks';
import { qualifyAll, qualifyMin } from './standings';

export interface RecBit {
  text: string;
  player?: string;
  gameKey?: string;
  season?: SeasonKey;
}
export interface RecRow {
  label: string;
  value?: string;
  bits: RecBit[];
}
export interface RecCard {
  title: string;
  note?: string;
  rows: RecRow[];
}

interface Line {
  p: string;
  g: string;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fg: string;
  tp: string;
  ft: string;
  note?: string;
  fm: number;
  fa: number;
  tm: number;
  ta: number;
  ftm: number;
  fta: number;
  team: string;
  opp: string;
  key: string;
  label: string;
  season: SeasonKey;
  won: boolean;
  score: string;
  gs: number;
}

function linesOf(games: TaggedGame[], all: boolean): Line[] {
  const out: Line[] = [];
  for (const g of games) {
    if (g.sides.length < 2) continue;
    const label = all ? `S${g.season.slice(1)} ${g.label}` : g.label;
    g.sides.forEach((s, si) => {
      const o = g.sides[1 - si];
      for (const p of s.players) {
        const [fm, fa0] = shot(p.fg);
        const [tm, ta0] = shot(p.tp);
        const [ftm, f0] = shot(p.ft);
        const fa = fa0 || 0;
        const ta = ta0 || 0;
        const fta = f0 === null ? ftm : f0;
        const gs = p.pts + 0.4 * fm - 0.7 * fa - 0.4 * (fta - ftm) + 0.5 * p.reb + p.stl + 0.7 * p.ast + 0.7 * p.blk - p.to;
        out.push({
          ...p, fm, fa, tm, ta, ftm, fta, team: s.team, opp: o.team, key: g.key, label, season: g.season,
          won: s.pts > o.pts, score: `${s.pts}–${o.pts}`, gs,
        });
      }
    });
  }
  return out;
}

function qualifiedNames(games: TaggedGame[], season: SeasonData | null, all: boolean, playoff: boolean, seasons: Record<SeasonKey, SeasonData>) {
  if (all) {
    const min = playoff ? 2 : qualifyAll(seasons);
    const gc: Record<string, number> = {};
    for (const g of games) for (const s of g.sides) for (const p of s.players) gc[p.p] = (gc[p.p] || 0) + 1;
    return new Set(Object.keys(gc).filter((n) => gc[n] >= min));
  }
  if (!season) return new Set<string>();
  if (playoff) return new Set(season.po_players.filter((p) => p.gp >= 2).map((p) => p.player));
  const q = qualifyMin(season);
  return new Set(season.players.filter((p) => p.gp >= q).map((p) => p.player));
}

export function recordBook(
  games: TaggedGame[],
  all: boolean,
  playoff: boolean,
  season: SeasonData | null,
  seasons: Record<SeasonKey, SeasonData>,
): RecCard[] {
  const R = linesOf(games, all);
  if (!R.length) return [];
  const Q = qualifiedNames(games, season, all, playoff, seasons);
  const minTxt = playoff ? '2+ playoff games' : `${all ? qualifyAll(seasons) : season ? qualifyMin(season) : 1}+ games`;
  const cards: RecCard[] = [];

  const highs: [keyof Line, string][] = [
    ['pts', 'Points'], ['fm', 'Field goals made'], ['reb', 'Rebounds'], ['ast', 'Assists'],
    ['stl', 'Steals'], ['blk', 'Blocks'], ['tm', '3s made'], ['to', 'Turnovers'],
  ];
  cards.push({
    title: 'Single-game highs',
    rows: highs.map(([k, label]) => {
      const m = Math.max(...R.map((x) => Number(x[k]) || 0));
      const xs = R.filter((x) => Number(x[k]) === m);
      return {
        label,
        value: String(m),
        bits: xs.map((x) => ({ player: x.p, text: `vs ${x.opp.replace(/^Team /, '')}`, gameKey: x.key, season: x.season })),
      };
    }),
  });

  const cnt = (x: Line) => [x.pts, x.reb, x.ast, x.stl, x.blk].filter((v) => v >= 10).length;
  const td = R.filter((x) => cnt(x) >= 3);
  const dd: Record<string, number> = {};
  for (const x of R) if (cnt(x) >= 2 && Q.has(x.p)) dd[x.p] = (dd[x.p] || 0) + 1;
  const ddTop = Object.entries(dd).sort((a, b) => b[1] - a[1]).slice(0, 3);
  cards.push({
    title: 'Triple-doubles',
    note: `${td.length} ${playoff ? 'in the playoffs' : 'in the regular season'}${all ? ', all seasons' : ''}.`,
    rows: [
      ...td.map((x) => ({
        label: 'Triple-double',
        bits: [{ player: x.p, text: `${x.pts} pts · ${x.reb} reb · ${x.ast} ast vs ${x.opp.replace(/^Team /, '')}`, gameKey: x.key, season: x.season }],
      })),
      ...(ddTop.length
        ? [{
            label: 'Most double-doubles',
            value: '',
            bits: ddTop.map(([n, c]) => ({ player: n, text: String(c) })),
          }]
        : []),
    ],
  });

  const A: Record<string, { pts: number; fa: number; fta: number; ast: number; to: number; ta: number }> = {};
  for (const x of R) {
    if (!Q.has(x.p)) continue;
    const a = (A[x.p] ||= { pts: 0, fa: 0, fta: 0, ast: 0, to: 0, ta: 0 });
    a.pts += x.pts;
    a.fa += x.fa;
    a.fta += x.fta;
    a.ast += x.ast;
    a.to += x.to;
    a.ta += x.ta;
  }
  const M = Object.entries(A).map(([n, a]) => ({
    n,
    ts: (100 * a.pts) / (2 * (a.fa + 0.44 * a.fta) || 1),
    ato: a.ast / Math.max(a.to, 1),
    astR: a.ast,
    toR: a.to,
    r3: a.fa ? (100 * a.ta) / a.fa : 0,
  }));
  const ext = (k: 'ts' | 'ato' | 'r3', fmt: (x: (typeof M)[0]) => string, hi: string, lo: string): RecRow[] => {
    if (!M.length) return [];
    const s = M.slice().sort((a, b) => b[k] - a[k]);
    const top = s[0];
    const bot = s[s.length - 1];
    return [
      { label: hi, value: fmt(top), bits: [{ player: top.n, text: '' }] },
      { label: lo, value: fmt(bot), bits: [{ player: bot.n, text: '' }] },
    ];
  };
  cards.push({
    title: 'Efficiency extremes',
    note: `Qualified players (${minTxt}). True shooting counts 3s and free throws.`,
    rows: [
      ...ext('ts', (x) => `${x.ts.toFixed(1)}%`, 'Best true shooting', 'Worst true shooting'),
      ...ext('ato', (x) => `${x.astR}:${x.toR}`, 'Best assist-to-turnover', 'Worst assist-to-turnover'),
      ...ext('r3', (x) => `${Math.round(x.r3)}%`, 'Most shots from three', 'Fewest shots from three'),
    ],
  });

  const margins = games
    .filter((g) => g.sides.length >= 2)
    .map((g) => {
      const [a, b] = g.sides;
      const w = a.pts > b.pts ? a : b;
      const l = w === a ? b : a;
      return { g, w, l, m: w.pts - l.pts };
    });
  const marginRows = (list: typeof margins) =>
    list.map((x) => ({
      label: `${x.w.team} ${x.w.pts}–${x.l.pts} ${x.l.team}`,
      value: `${x.m > 0 ? '+' : ''}${x.m}`,
      bits: [{ text: all ? `S${x.g.season.slice(1)} ${x.g.label}` : x.g.label, gameKey: x.g.key, season: x.g.season }],
    }));
  cards.push({ title: 'Closest games', rows: marginRows(margins.slice().sort((a, b) => a.m - b.m).slice(0, 5)) });
  cards.push({ title: 'Biggest blowouts', rows: marginRows(margins.slice().sort((a, b) => b.m - a.m).slice(0, 4)) });

  const teamLines: { team: string; opp: string; pts: number; ast: number; tm: number; reb: number; key: string; season: SeasonKey; label: string; score: string }[] = [];
  for (const g of games) {
    g.sides.forEach((sd, si) => {
      const o = g.sides[1 - si];
      if (!o) return;
      const t = { team: sd.team, opp: o.team, pts: sd.pts, ast: 0, tm: 0, reb: 0, key: g.key, season: g.season, label: all ? `S${g.season.slice(1)} ${g.label}` : g.label, score: `${sd.pts}–${o.pts}` };
      for (const p of sd.players) {
        t.ast += p.ast;
        t.reb += p.reb;
        t.tm += shot(p.tp)[0];
      }
      teamLines.push(t);
    });
  }
  const tTop = (k: 'pts' | 'ast' | 'tm' | 'reb', label: string, lo = false): RecRow | null => {
    if (!teamLines.length) return null;
    const m = lo ? Math.min(...teamLines.map((t) => t[k])) : Math.max(...teamLines.map((t) => t[k]));
    const xs = teamLines.filter((t) => t[k] === m);
    return {
      label,
      value: String(m),
      bits: xs.slice(0, 4).map((t) => ({ text: `${t.team} vs ${t.opp.replace(/^Team /, '')} (${t.score})`, gameKey: t.key, season: t.season })),
    };
  };
  cards.push({
    title: 'Team single-game records',
    rows: [tTop('pts', 'Most points'), tTop('pts', 'Fewest points', true), tTop('ast', 'Most assists'), tTop('tm', 'Most 3s made'), tTop('reb', 'Most rebounds')].filter((x): x is RecRow => !!x),
  });

  // One source of truth: lib/streaks. Team streaks reset each season, so "all" never chains a
  // team name across redrafts. Seasons are grouped from the games passed in (phase already applied).
  const groups: StreakGroup[] = [];
  for (const g of games) {
    let grp = groups.find((x) => x.season === g.season);
    if (!grp) groups.push((grp = { season: g.season, games: [] }));
    grp.games.push(g);
  }
  const teamRuns = computeStreaks(groups, { scope: all ? 'all' : 'season' }).filter((s) => s.kind === 'team');
  const best = (type: 'win' | 'loss') => recordStreaks(teamRuns, 1)[type][0];
  const streakRow = (label: string, s: Streak | undefined): RecRow =>
    s
      ? {
          label,
          value: String(s.length),
          bits: [{ text: `${s.who}${all ? ` · S${s.startSeason.slice(1)}` : ''}`, gameKey: s.end.key, season: s.end.season }],
        }
      : { label, bits: [{ text: 'None yet' }] };
  cards.push({
    title: 'Streaks',
    note: all ? 'Team streaks reset each season, since teams are redrafted.' : 'This season, in the order the games were logged.',
    rows: [streakRow('Longest winning streak', best('win')), streakRow('Longest losing streak', best('loss'))],
  });

  return cards;
}

export interface HallRow {
  player: string;
  grade: string;
  pts: number;
  reb: number;
  ast: number;
  to: number;
  fg: string;
  tp: string;
  gs: number;
  label: string;
  season: SeasonKey;
  key: string;
  team: string;
  opp: string;
  score: string;
  res: 'W' | 'L';
  note?: string;
}

export function hall(games: TaggedGame[], all: boolean): HallRow[] {
  const rows: HallRow[] = [];
  for (const g of games) {
    if (!g.full || g.sides.length < 2) continue;
    const label = all ? `S${g.season.slice(1)} ${g.label}` : g.label;
    g.sides.forEach((s, si) => {
      const o = g.sides[1 - si];
      for (const p of s.players) {
        const [fm, fa] = String(p.fg).split('/').map(Number);
        const ft = String(p.ft).split('/').map(Number);
        const tm = Number.isFinite(ft[0]) ? ft[0] : 0;
        const ta = Number.isFinite(ft[1]) ? ft[1] : tm;
        const fgm = Number.isFinite(fm) ? fm : 0;
        const fga = Number.isFinite(fa) ? fa : 0;
        const gs = p.pts + 0.4 * fgm - 0.7 * fga - 0.4 * (ta - tm) + 0.5 * p.reb + p.stl + 0.7 * p.ast + 0.7 * p.blk - p.to;
        rows.push({
          player: p.p, grade: p.g, pts: p.pts, reb: p.reb, ast: p.ast, to: p.to, fg: p.fg, tp: p.tp, gs,
          label, season: g.season, key: g.key, team: s.team, opp: o.team, score: `${s.pts}–${o.pts}`,
          res: s.pts > o.pts ? 'W' : 'L', note: p.note,
        });
      }
    });
  }
  return rows.sort((a, b) => a.gs - b.gs);
}
