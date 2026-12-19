import type { BoxPlayer, Game, PlayerAvg, SeasonData, SeasonKey } from '../types.ts';
import { fmt, gameScore, shortTeam } from './format.ts';
import { winPct } from './analytics.ts';
import { daysEarlier, latestSlateDate, parseSlateDate, rankMove, type RankMove } from './rankMove.ts';

export { rankMove, type RankMove };

export const CHAMPION: Partial<Record<SeasonKey, string>> = {
  s1: 'Team Tone',
  s2: 'Team EJ',
  s3: 'Team Algorithm',
};

export interface RaceRow {
  name: string;
  value: string;
  sub: string;
  move?: RankMove;
}
export interface RaceCard {
  title: string;
  how: string;
  rows: RaceRow[];
}

export interface RaceListRow extends RaceRow {
  team: string;
  gp: number;
  score: number;
  lowerBetter?: boolean;
}

export interface RaceList {
  id: string;
  title: string;
  how: string;
  /** 0-based start into `rows` for the published window (All-Pact 2nd Team starts at 5). */
  offset: number;
  published: number;
  rows: RaceListRow[];
}

/** Full qualified lists. Stat projection, not the league vote. */
export function awardRaceLists(current: SeasonData, prior: SeasonData, priorPlayers: Set<string>, qa: number, qp: number): RaceList[] {
  const elig = current.players.filter((p) => p.gp >= qa && p.gs != null);
  const st = Object.fromEntries(current.standings.map((t) => [t.team, t]));
  const priorBy = Object.fromEntries(prior.players.map((p) => [p.player, p]));
  const rec = (t: string) => {
    const x = st[t];
    return x ? `${x.w}–${x.l}` : '';
  };
  const line = (p: PlayerAvg, score: number, value: string, sub: string, lowerBetter?: boolean): RaceListRow => ({
    name: p.player,
    team: p.team,
    gp: p.gp,
    score,
    value,
    sub: `${shortTeam(p.team)} · ${sub}`,
    lowerBetter,
  });
  const mvp = elig
    .map((p) => ({ p, v: (p.gs || 0) + 4 * (winPct(st[p.team]) - 0.5) }))
    .sort((a, b) => b.v - a.v);
  const dpoy = elig
    .map((p) => ({ p, v: p.stl + p.blk + 0.25 * p.reb }))
    .sort((a, b) => b.v - a.v);
  const matchup = elig
    .filter((p) => p.mpm != null)
    .slice()
    .sort((a, b) => (a.mpm || 0) - (b.mpm || 0));
  const rookies = elig.filter((p) => !priorPlayers.has(p.player)).sort((a, b) => (b.gs || 0) - (a.gs || 0));
  const mip = elig
    .filter((p) => priorBy[p.player] && priorBy[p.player].gp >= qp && priorBy[p.player].gs != null)
    .map((p) => ({ p, v: (p.gs || 0) - (priorBy[p.player].gs || 0), prev: priorBy[p.player].gs || 0 }))
    .sort((a, b) => b.v - a.v);
  const byGs = elig.slice().sort((a, b) => (b.gs || 0) - (a.gs || 0));
  const card = (id: string, title: string, how: string, rows: RaceListRow[], offset = 0, published = 5): RaceList => ({
    id, title, how, rows, offset, published,
  });
  return [
    card(
      'mvp',
      'MVP',
      'Game Score per game, plus a boost for team record.',
      mvp.map(({ p, v }) => line(p, v, fmt(v), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast · ${rec(p.team)}`)),
    ),
    card(
      'dpoy',
      'Defensive Player of the Year',
      'Steals and blocks per game, plus a little credit for rebounds.',
      dpoy.map(({ p, v }) => line(p, v, fmt(v), `${fmt(p.stl)} stl · ${fmt(p.blk)} blk · ${fmt(p.reb)} reb`)),
    ),
    card(
      'matchup',
      'Matchup defense',
      'Points a player’s matchups score compared with their own usual. Lower is better.',
      matchup.map((p) => line(p, p.mpm || 0, (p.mpm || 0) > 0 ? `+${fmt(p.mpm)}` : fmt(p.mpm), `${p.mn} games · DRtg+ ${p.drp ?? '–'}`, true)),
    ),
    card(
      'newcomer',
      'Newcomer of the Year',
      'Best Game Score per game among players new to the league.',
      rookies.map((p) => line(p, p.gs || 0, fmt(p.gs), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast`)),
    ),
    card(
      'mip',
      'Most Improved',
      `Biggest jump in Game Score from last season (qualified both years: ${qp}+ then, ${qa}+ now).`,
      mip.map(({ p, v, prev }) => line(p, v, `${v >= 0 ? '+' : ''}${fmt(v)}`, `${fmt(prev)} → ${fmt(p.gs)} Game Score`)),
    ),
    card(
      'all-pact-1',
      'All-Pact 1st Team',
      'Top 5 by Game Score per game.',
      byGs.map((p) => line(p, p.gs || 0, fmt(p.gs), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast`)),
      0,
      5,
    ),
    card(
      'all-pact-2',
      'All-Pact 2nd Team',
      'Next 5 by Game Score per game.',
      byGs.map((p) => line(p, p.gs || 0, fmt(p.gs), `${fmt(p.pts)} pts · ${fmt(p.reb)} reb · ${fmt(p.ast)} ast`)),
      5,
      5,
    ),
  ];
}

/** Compact projection cards. Same formula as awardRaceLists, trimmed for the old Awards layout. */
export function awardRace(current: SeasonData, prior: SeasonData, priorPlayers: Set<string>, qa: number, qp: number): RaceCard[] {
  return awardRaceLists(current, prior, priorPlayers, qa, qp).map((c) => ({
    title: c.title,
    how: c.how,
    rows: c.rows.slice(c.offset, c.offset + (c.title.startsWith('All-Pact') ? 5 : 3)),
  }));
}

const MSHRINK = 3;
/** Matches season_meta.json s3: cutcarter guards the opposing point guard. */
const MATCHUP_RULES: Record<string, number> = { cutcarter: 0 };

function assignSlots(players: BoxPlayer[]) {
  const a = players.map((_, i) => i);
  players.forEach((p, k) => {
    const t = MATCHUP_RULES[p.p];
    if (t != null && t !== k && t < a.length) {
      const j = a.indexOf(t);
      const tmp = a[j];
      a[j] = a[k];
      a[k] = tmp;
    }
  });
  return a;
}

/** Player and team numbers from a slice of regular-season games, rounded like compute2. */
export function snapshotSeason(games: Game[]): SeasonData {
  const stand: Record<string, { w: number; l: number; gp: number; pf: number; pa: number }> = {};
  const log: Record<string, { id: number; pts: number }[]> = {};
  for (const g of games) {
    if (g.playoff || g.sides.length < 2) continue;
    for (const s of g.sides) {
      for (const p of s.players) {
        if (p.note === 'Graded out') continue;
        (log[p.p] ||= []).push({ id: g.id, pts: p.pts });
      }
    }
  }
  type Acc = {
    gp: number; gsn: number; gs: number; pts: number; reb: number; ast: number;
    stl: number; blk: number; teams: Record<string, number>; msum: number; mn: number;
  };
  const P: Record<string, Acc> = {};
  for (const g of games) {
    if (g.playoff || g.sides.length < 2) continue;
    const [a, b] = g.sides;
    for (const [s, o] of [[a, b], [b, a]] as const) {
      const t = (stand[s.team] ||= { w: 0, l: 0, gp: 0, pf: 0, pa: 0 });
      t.gp++;
      t.pf += s.pts;
      t.pa += o.pts;
      if (s.pts > o.pts) t.w++;
      else t.l++;
    }
    g.sides.forEach((s, si) => {
      const o = g.sides[1 - si];
      const slots = assignSlots(s.players);
      s.players.forEach((p, r) => {
        const d = (P[p.p] ||= { gp: 0, gsn: 0, gs: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, teams: {}, msum: 0, mn: 0 });
        d.gp++;
        d.pts += p.pts;
        d.reb += p.reb;
        d.ast += p.ast;
        d.stl += p.stl;
        d.blk += p.blk;
        d.teams[s.team] = (d.teams[s.team] || 0) + 1;
        if (!g.full) return;
        d.gs += gameScore(p);
        d.gsn++;
        if (p.note === 'Graded out') return;
        const qi = slots[r] ?? r;
        const q = o.players[qi] ?? o.players[Math.min(r, o.players.length - 1)];
        if (!q || q.note === 'Graded out') return;
        const oth = (log[q.p] || []).filter((x) => x.id !== g.id);
        if (oth.length >= 2) {
          const ep = oth.reduce((sum, x) => sum + x.pts, 0) / oth.length;
          d.msum += q.pts - ep;
          d.mn++;
        }
      });
    });
  }
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const players = Object.entries(P).map(([name, d]) => {
    let team = '';
    let best = -1;
    for (const [t, n] of Object.entries(d.teams)) {
      if (n > best) {
        best = n;
        team = t;
      }
    }
    const row = {
      player: name,
      team,
      teams: d.teams,
      gp: d.gp,
      w: 0,
      pts: round1(d.pts / d.gp),
      reb: round1(d.reb / d.gp),
      ast: round1(d.ast / d.gp),
      stl: round1(d.stl / d.gp),
      blk: round1(d.blk / d.gp),
      to: 0,
      fg: null,
      tp: null,
      ft: null,
      fgma: '',
      tpma: '',
      ftma: '',
      opp: 0,
      net: 0,
      ofg: null,
      ofgma: '',
      grd: '',
      partial: false,
      gs: d.gsn ? round1(d.gs / d.gsn) : null,
      pie: null,
      piep: null,
      drtg: null,
      drp: null,
      mpm: d.mn ? round1(d.msum / (d.mn + MSHRINK)) : null,
      mraw: null,
      mgsd: null,
      msum: d.msum,
      mn: d.mn,
      mlog: [],
      gsp: null,
      ts: null,
      tsp: null,
    } satisfies PlayerAvg;
    return row;
  });
  return {
    players,
    po_players: [],
    by_pos: {},
    po_by_pos: {},
    games,
    standings: Object.entries(stand).map(([team, v]) => ({ team, crew: '', sw: 0, sl: 0, ...v })),
    series: [],
  };
}

/** Regular-season games dated before the latest game date minus 7 days. */
export function gamesBeforeWeek(games: Game[]): Game[] {
  const reg = games.filter((g) => !g.playoff && g.date);
  const labels = reg.map((g) => g.date as string);
  const latest = latestSlateDate(labels);
  if (!latest) return [];
  const cut = daysEarlier(latest, 7);
  return reg.filter((g) => {
    const d = parseSlateDate(g.date as string, labels);
    return d != null && d.getTime() < cut.getTime();
  });
}

export function withMovement(current: RaceCard[], past: RaceCard[]): RaceCard[] {
  return current.map((card) => {
    const prev = past.find((c) => c.title === card.title);
    const previous = prev ? prev.rows.map((r) => r.name) : [];
    const names = card.rows.map((r) => r.name);
    return {
      ...card,
      rows: card.rows.map((r) => ({ ...r, move: rankMove(r.name, names, previous) })),
    };
  });
}
