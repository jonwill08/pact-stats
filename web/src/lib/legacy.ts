/**
 * All-time Legacy score. Weights live here so the page and the math stay together.
 * Milestone rungs are the marks from milestones.ts; each rung adds its own points.
 */
export const LEGACY_WEIGHTS = {
  title: 10,
  awards: {
    mvp: 12,
    finalsMvp: 8,
    dpoy: 6,
    allPact1: 5,
    newcomer: 3,
    mip: 3,
    allPact2: 2,
    allDefense: 2,
    coachGm: 2,
    captainGm: 2,
  },
  /** Split evenly when more than one player currently holds the mark. */
  record: { game: 3, season: 4 },
  /** Cumulative. Index 0 is the first rung of that stat. */
  milestones: {
    pts: [1, 2, 3, 4],
    reb: [1, 2, 3],
    ast: [1, 2, 3],
    stl: [1, 2, 3],
    blk: [1, 2, 3],
  },
  /** Places 1 through 10. A player keeps every run that lands in the top 10. */
  playoffRun: [6, 5, 4, 3.5, 3, 2, 2, 2, 2, 2],
  /** Places 1 through 10, once per season, qualified regular-season Game Score. */
  sustained: [6, 5, 4, 3, 2, 1, 1, 1, 1, 1],
} as const;

export const HOF_SIZE = 10;

const RECORD_STATS = ['pts', 'reb', 'ast', 'stl', 'blk'] as const;
type RecordStat = (typeof RECORD_STATS)[number];

const STAT_LABEL: Record<RecordStat, string> = {
  pts: 'points',
  reb: 'rebounds',
  ast: 'assists',
  stl: 'steals',
  blk: 'blocks',
};

export type LegacySource = 'title' | 'award' | 'record' | 'milestone' | 'playoffs' | 'sustained';

export interface LegacyLine {
  source: LegacySource;
  label: string;
  points: number;
}

export interface LegacyRow {
  player: string;
  total: number;
  titles: number;
  awards: number;
  records: number;
  milestones: number;
  playoffs: number;
  sustained: number;
  /** Total minus championship points. First tiebreak. */
  individual: number;
  /** Regular-season average Game Score. Second tiebreak. */
  careerGs: number | null;
  rank: number;
  hof: boolean;
  lines: LegacyLine[];
}

export interface LegacyPlayer {
  p: string;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  fg: string;
  ft: string;
  note?: string;
}

export interface LegacyGame {
  season: string;
  playoff: boolean;
  full: boolean;
  sides: { players: LegacyPlayer[] }[];
}

export interface LegacyMark {
  stat: RecordStat;
  marks: number[];
}

export interface LegacyInput {
  champs: { season: string; players: string[] }[];
  awards: { season: string; name: string; players: string[] }[];
  games: LegacyGame[];
  runs: { player: string; season: string; gs: number }[];
  qualifyMin: Record<string, number>;
  marks: LegacyMark[];
}

export function awardPoints(name: string): number | null {
  const n = name.toLowerCase().replace(/\s+/g, ' ').trim();
  const w = LEGACY_WEIGHTS.awards;
  if (n.startsWith('finals mvp')) return w.finalsMvp;
  if (n === 'mvp') return w.mvp;
  if (n.includes('defensive player') || n === 'dpoy') return w.dpoy;
  if (n.includes('defense')) return w.allDefense;
  if (n.includes('1st team') || n.includes('first team')) return w.allPact1;
  if (n.includes('2nd team') || n.includes('second team')) return w.allPact2;
  if (n.includes('newcomer')) return w.newcomer;
  if (n.includes('most improved') || n === 'mip') return w.mip;
  if (n.includes('coach') && n.includes('gm')) return w.coachGm;
  if (n.includes('captain') && n.includes('gm')) return w.captainGm;
  return null;
}

function shot(s: string | undefined): [number, number | null] {
  const [a, b] = String(s ?? '0/0').split('/');
  return [+a || 0, b === '?' || b === undefined ? null : +b];
}

/** Same formula as format.gameScore. */
export function legacyGameScore(p: Pick<LegacyPlayer, 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'fg' | 'ft'>): number {
  const [fm, fa0] = shot(p.fg);
  const [ftm, f0] = shot(p.ft);
  const fa = fa0 || 0;
  const fta = f0 === null ? ftm : f0;
  return p.pts + 0.4 * fm - 0.7 * fa - 0.4 * (fta - ftm) + 0.5 * p.reb + p.stl + 0.7 * p.ast + 0.7 * p.blk - p.to;
}

function seasonTag(season: string) {
  return season.replace(/^s/i, 'S');
}

function placeWord(place: number) {
  const mod = place % 100;
  const suffix = mod >= 11 && mod <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] || 'th');
  return `${place}${suffix}`;
}

function nearly(a: number, b: number) {
  return Math.abs(a - b) < 1e-9;
}

interface Bag {
  lines: LegacyLine[];
  gs: number;
  gp: number;
}

function bag(): Bag {
  return { lines: [], gs: 0, gp: 0 };
}

export function scoreLegacy(input: LegacyInput): LegacyRow[] {
  const bags = new Map<string, Bag>();
  const take = (name: string) => {
    let b = bags.get(name);
    if (!b) {
      b = bag();
      bags.set(name, b);
    }
    return b;
  };

  for (const group of input.champs) {
    for (const name of group.players) {
      take(name).lines.push({
        source: 'title',
        label: `${seasonTag(group.season)} championship`,
        points: LEGACY_WEIGHTS.title,
      });
    }
  }

  for (const award of input.awards) {
    const points = awardPoints(award.name);
    if (points == null) continue;
    const seen = new Set<string>();
    for (const raw of award.players) {
      const name = raw.replace(/^~/, '');
      if (!name || seen.has(name)) continue;
      seen.add(name);
      take(name).lines.push({
        source: 'award',
        label: `${seasonTag(award.season)} ${award.name}`,
        points,
      });
    }
  }

  const seasonStat = new Map<string, Map<string, number>>();
  const gameHigh = new Map<RecordStat, { value: number; players: Set<string> }>();
  const seasonGs = new Map<string, Map<string, { gs: number; gp: number; full: number }>>();

  for (const g of input.games) {
    if (g.playoff || g.sides.length < 2) continue;
    for (const side of g.sides) {
      for (const p of side.players) {
        if (p.note === 'Graded out') continue;
        const b = take(p.p);
        if (g.full) {
          b.gs += legacyGameScore(p);
          b.gp++;
        }
        const ss = seasonGs.get(g.season) ?? new Map();
        const cur = ss.get(p.p) ?? { gs: 0, gp: 0, full: 0 };
        cur.gp++;
        if (g.full) {
          cur.gs += legacyGameScore(p);
          cur.full++;
        }
        ss.set(p.p, cur);
        seasonGs.set(g.season, ss);

        for (const stat of RECORD_STATS) {
          const key = `${g.season}|${stat}`;
          const totals = seasonStat.get(key) ?? new Map<string, number>();
          totals.set(p.p, (totals.get(p.p) ?? 0) + p[stat]);
          seasonStat.set(key, totals);

          const value = p[stat];
          const high = gameHigh.get(stat);
          if (!high || value > high.value) gameHigh.set(stat, { value, players: new Set([p.p]) });
          else if (value === high.value) high.players.add(p.p);
        }
      }
    }
  }

  for (const stat of RECORD_STATS) {
    const high = gameHigh.get(stat);
    if (!high || high.value <= 0 || high.players.size === 0) continue;
    const share = LEGACY_WEIGHTS.record.game / high.players.size;
    const split = high.players.size > 1 ? `, split ${high.players.size} ways` : '';
    for (const name of high.players) {
      take(name).lines.push({
        source: 'record',
        label: `Single-game ${STAT_LABEL[stat]} record, ${high.value}${split}`,
        points: share,
      });
    }

    let best = 0;
    const holders = new Set<string>();
    for (const [key, totals] of seasonStat) {
      if (!key.endsWith(`|${stat}`)) continue;
      for (const [name, total] of totals) {
        if (total > best) {
          best = total;
          holders.clear();
          holders.add(name);
        } else if (total === best) holders.add(name);
      }
    }
    if (best <= 0 || holders.size === 0) continue;
    const seasonShare = LEGACY_WEIGHTS.record.season / holders.size;
    const seasonSplit = holders.size > 1 ? `, split ${holders.size} ways` : '';
    for (const name of holders) {
      take(name).lines.push({
        source: 'record',
        label: `Single-season ${STAT_LABEL[stat]} record, ${best}${seasonSplit}`,
        points: seasonShare,
      });
    }
  }

  for (const [name, b] of bags) {
    const totals: Record<RecordStat, number> = { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0 };
    for (const [key, map] of seasonStat) {
      const stat = key.split('|')[1] as RecordStat;
      if (!RECORD_STATS.includes(stat)) continue;
      totals[stat] += map.get(name) ?? 0;
    }
    for (const spec of input.marks) {
      const weights = LEGACY_WEIGHTS.milestones[spec.stat];
      spec.marks.forEach((mark, i) => {
        const points = weights[i];
        if (points == null || totals[spec.stat] < mark) return;
        b.lines.push({
          source: 'milestone',
          label: `${mark} ${STAT_LABEL[spec.stat]}`,
          points,
        });
      });
    }
  }

  const runs = input.runs.slice().sort((a, b) => b.gs - a.gs || a.player.localeCompare(b.player) || a.season.localeCompare(b.season));
  runs.slice(0, LEGACY_WEIGHTS.playoffRun.length).forEach((run, i) => {
    take(run.player).lines.push({
      source: 'playoffs',
      label: `${seasonTag(run.season)} playoff run, ${placeWord(i + 1)}`,
      points: LEGACY_WEIGHTS.playoffRun[i],
    });
  });

  const seasonOrder = ['s1', 's2', 's3'];
  const seasons = [...seasonGs.keys()].sort((a, b) => seasonOrder.indexOf(a) - seasonOrder.indexOf(b) || a.localeCompare(b));
  for (const season of seasons) {
    const min = input.qualifyMin[season] ?? 1;
    const ranked = [...(seasonGs.get(season)?.entries() ?? [])]
      .filter(([, v]) => v.gp >= min && v.full > 0)
      .map(([player, v]) => ({ player, gs: v.gs / v.full }))
      .sort((a, b) => b.gs - a.gs || a.player.localeCompare(b.player));
    ranked.slice(0, LEGACY_WEIGHTS.sustained.length).forEach((row, i) => {
      take(row.player).lines.push({
        source: 'sustained',
        label: `${seasonTag(season)} Game Score, ${placeWord(i + 1)}`,
        points: LEGACY_WEIGHTS.sustained[i],
      });
    });
  }

  const rows: LegacyRow[] = [];
  for (const [player, b] of bags) {
    const sum = (source: LegacySource) => b.lines.filter((l) => l.source === source).reduce((n, l) => n + l.points, 0);
    const titles = sum('title');
    const awards = sum('award');
    const records = sum('record');
    const milestones = sum('milestone');
    const playoffs = sum('playoffs');
    const sustained = sum('sustained');
    const total = titles + awards + records + milestones + playoffs + sustained;
    if (total <= 0) continue;
    rows.push({
      player,
      total,
      titles,
      awards,
      records,
      milestones,
      playoffs,
      sustained,
      individual: total - titles,
      careerGs: b.gp ? b.gs / b.gp : null,
      rank: 0,
      hof: false,
      lines: b.lines.slice().sort((a, c) => a.source.localeCompare(c.source) || c.points - a.points || a.label.localeCompare(c.label)),
    });
  }

  rows.sort(compareLegacy);
  rows.forEach((row, i) => {
    row.rank = i + 1;
    row.hof = row.rank <= HOF_SIZE;
  });
  return rows;
}

export interface EraSpec {
  name: string;
  closed: boolean;
  inducted?: string[];
}

export interface EraChaser {
  player: string;
  total: number;
  rank: number;
  /** Points behind the 10th-place score. Zero means tied on points. */
  gap: number;
}

export interface EraRace {
  status: 'live' | 'inducted';
  /** Heading for the class or the live race. */
  label: string;
  /** Class order. Live: current top 10. Closed: the frozen list, or the computed top 10. */
  names: string[];
  /** Closed era with no stored class, so the names were computed and can still move. */
  computed: boolean;
  /** 10th-place score while the era is open. */
  line: number | null;
  /** 11th and 12th, while the era is open. */
  behind: EraChaser[];
}

export function scopeLegacy(input: LegacyInput, seasons: string[]): LegacyInput {
  const keep = new Set(seasons);
  return {
    ...input,
    champs: input.champs.filter((c) => keep.has(c.season)),
    awards: input.awards.filter((a) => keep.has(a.season)),
    games: input.games.filter((g) => keep.has(g.season)),
    runs: input.runs.filter((r) => keep.has(r.season)),
  };
}

/** Higher total, then individual points (total minus titles), then career Game Score. */
export function compareLegacy(
  a: { total: number; individual: number; careerGs: number | null; player: string },
  b: { total: number; individual: number; careerGs: number | null; player: string },
): number {
  if (!nearly(a.total, b.total)) return b.total - a.total;
  if (!nearly(a.individual, b.individual)) return b.individual - a.individual;
  const ag = a.careerGs ?? -Infinity;
  const bg = b.careerGs ?? -Infinity;
  if (!nearly(ag, bg)) return bg - ag;
  return a.player.localeCompare(b.player);
}

/**
 * Live race or frozen class. Rows must already be in compareLegacy order and
 * limited to the era. `floor` drops anyone under the score; the class still
 * holds at most 10. A short class means the line to beat is the floor itself.
 */
export function eraRace(rows: { player: string; total: number }[], era: EraSpec, floor = 0): EraRace {
  const clear = rows.filter((row) => row.total + 1e-9 >= floor);
  const top = clear.slice(0, HOF_SIZE);
  const line = top.length >= HOF_SIZE ? top[HOF_SIZE - 1].total : floor;
  const chosen = new Set(top.map((row) => row.player));
  const behind = rows.filter((row) => !chosen.has(row.player)).slice(0, 2).map((row) => ({
    player: row.player,
    total: row.total,
    rank: rows.findIndex((item) => item.player === row.player) + 1,
    gap: line - row.total,
  }));
  if (!era.closed) {
    return {
      status: 'live',
      label: `On track for the ${era.name} Hall of Fame`,
      names: top.map((row) => row.player),
      computed: false,
      line,
      behind,
    };
  }
  const stored = era.inducted?.filter(Boolean) ?? [];
  const frozen = stored.length > 0;
  return {
    status: 'inducted',
    label: `${era.name} Hall of Fame`,
    names: frozen ? stored : top.map((row) => row.player),
    computed: !frozen,
    line: null,
    behind: [],
  };
}

export function legacyFmt(n: number) {
  const r = Math.round(n * 100) / 100;
  if (Number.isInteger(r)) return String(r);
  return r.toFixed(2);
}
