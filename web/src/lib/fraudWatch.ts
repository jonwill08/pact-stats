import type { SeasonData, SeasonKey } from '../types.ts';
import { SEASON_NAME } from '../types.ts';
import { qualifyMin, teamResults } from './standings.ts';
import { regularSeasonGames } from './awardRaces.ts';
import { JOURNALIST_BY_ID } from './journalists.ts';
import { ratings, teamStats } from './teamStats.ts';
import { buildPowerBoard, type PowerBoard } from './powerRankings.ts';

export const FRAUD_MIN_GAMES = 5;
export const FRAUD_DISCLAIMER =
  'Fraud Watch is a public editorial column. It is basketball trash talk backed by logged stats. It is not an official rating, badge, award, or Legacy mark.';

export interface FraudItem {
  subject: string;
  team?: string;
  kind: 'player' | 'team';
  charge: string;
  facts: string[];
  sample: string;
}

export interface FraudColumn {
  season: SeasonKey;
  ready: boolean;
  reason: string;
  disclaimer: string;
  authorId: string;
  author: string;
  column: string;
  items: FraudItem[];
  paragraphs: { kind: 'fact' | 'opinion'; text: string }[];
  source: 'calculated';
}

const DAX = JOURNALIST_BY_ID['dax-bramble'];

function tsPct(pts: number, fga: number, fta: number) {
  const den = 2 * (fga + 0.44 * fta);
  return den ? (100 * pts) / den : 0;
}

export function buildFraudWatch(season: SeasonKey, seasons: Record<SeasonKey, SeasonData>, board?: PowerBoard): FraudColumn {
  const data = seasons[season];
  const reg = regularSeasonGames(data.games);
  const sample = `${SEASON_NAME[season]} · ${reg.length} logged regular-season games`;
  const base = {
    season,
    disclaimer: FRAUD_DISCLAIMER,
    authorId: DAX.id,
    author: DAX.name,
    column: DAX.column,
    source: 'calculated' as const,
  };
  if (reg.length < FRAUD_MIN_GAMES) {
    return {
      ...base,
      ready: false,
      reason: `${SEASON_NAME[season]} does not have ${FRAUD_MIN_GAMES} logged regular-season games, so Fraud Watch stays in the drawer.`,
      items: [],
      paragraphs: [],
    };
  }

  const power = board ?? buildPowerBoard(season, seasons);
  const need = qualifyMin({ ...data, games: reg });
  const items: FraudItem[] = [];

  const stats = teamStats(reg, false);
  const ranked = power.rows;
  const standingsPos = (team: string) => {
    const row = data.standings.find((s) => s.team === team);
    if (!row) return 99;
    const ordered = data.standings.slice().sort((a, b) => (b.gp ? b.w / b.gp : 0) - (a.gp ? a.w / a.gp : 0) || b.w - a.w);
    return ordered.findIndex((s) => s.team === team) + 1;
  };

  for (const row of ranked) {
    const place = standingsPos(row.team);
    if (Math.abs(row.rank - place) >= 2 && row.gp >= FRAUD_MIN_GAMES) {
      items.push({
        subject: row.team,
        kind: 'team',
        charge: 'Record is doing some heavy lifting',
        facts: [
          `${row.team} is ${row.record} and ${place} in the standings, but only No. ${row.rank} in reconstructed Power Rankings.`,
          `Quality-win rate ${Math.round(row.components.qualityWins * 100)} percent, bad-loss rate ${Math.round(row.components.badLosses * 100)} percent.`,
        ],
        sample: `${row.gp} GP`,
      });
    }
    const t = stats.find((s) => s.team === row.team);
    if (t && t.gp >= FRAUD_MIN_GAMES) {
      const r = ratings(t);
      if (row.w / (row.gp || 1) >= 0.6 && r.net < 0) {
        items.push({
          subject: row.team,
          kind: 'team',
          charge: 'Winning ugly, and not in a cute way',
          facts: [
            `${row.team} is ${row.record} with a ${r.net.toFixed(1)} net rating.`,
            `Point differential ${r.margin >= 0 ? '+' : ''}${r.margin.toFixed(1)} per game.`,
          ],
          sample: `${t.gp} GP`,
        });
      }
    }
  }

  const qualified = data.players.filter((p) => p.gp >= Math.max(need, FRAUD_MIN_GAMES) && p.gs != null);
  const byPts = qualified.slice().sort((a, b) => (b.pts ?? 0) - (a.pts ?? 0));
  for (const p of byPts.slice(0, 8)) {
    const res = teamResults({ ...data, games: reg }, p.team).filter((x) => x.me.players.some((pl) => pl.p === p.player));
    if (res.length < FRAUD_MIN_GAMES) continue;
    const w = res.filter((x) => x.w).length;
    const ts = tsPct(
      p.pts * p.gp,
      p.fgma ? Number(p.fgma.split('/')[1] || 0) * p.gp : 0,
      p.ftma ? Number(p.ftma.split('/')[1] || 0) * p.gp : 0,
    );
    const empty = (p.pts ?? 0) >= 14 && w / res.length <= 0.45;
    const cold = (p.pts ?? 0) >= 15 && p.ts != null && p.ts < 50;
    if (!empty && !cold) continue;
    const facts = [
      `${p.player} averages ${p.pts.toFixed(1)} points on ${p.team} across ${p.gp} games.`,
      `When ${p.player} is in the logged box, ${p.team} is ${w}–${res.length - w}.`,
    ];
    if (p.ts != null) facts.push(`True shooting ${p.ts.toFixed(1)} percent.`);
    else if (ts) facts.push(`Estimated true shooting ${ts.toFixed(1)} percent.`);
    items.push({
      subject: p.player,
      team: p.team,
      kind: 'player',
      charge: empty ? 'Volume without the W column' : 'Buckets that do not travel',
      facts,
      sample: `${p.gp} GP · qualify line ${need}`,
    });
  }

  const unique: FraudItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const key = item.kind + ':' + item.subject;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    if (unique.length >= 6) break;
  }

  const paragraphs: FraudColumn['paragraphs'] = [
    { kind: 'fact', text: `Dax Bramble opened the ${sample} ledger. This is trash talk with a box-score paper trail, not a badge.` },
  ];
  for (const item of unique) {
    const who = item.kind === 'team' ? item.subject : item.subject;
    paragraphs.push({ kind: 'fact', text: item.facts.join(' ') });
    paragraphs.push({
      kind: 'opinion',
      text:
        item.kind === 'team'
          ? `${who} can keep waving the record around. ${item.charge}. The tape still has questions, and the group chat already filed the appeal.`
          : `${who} can fill up a box and still lose the room. ${item.charge}. That's the bit — not a trophy, not Legacy, just the whistle at the end of the night.`,
    });
  }
  if (!unique.length) {
    paragraphs.push({
      kind: 'opinion',
      text: 'Nobody on this ledger earned a Fraud Watch item with the sample we have. Enjoy that while it lasts. Tomorrow night is still allowed to be ugly.',
    });
  }

  return {
    ...base,
    ready: true,
    reason: FRAUD_DISCLAIMER,
    items: unique,
    paragraphs,
  };
}

/** Fact packet for the editorial draft/review desk. Never auto-published. */
export function fraudWatchFacts(column: FraudColumn) {
  return {
    angle: 'fraud-watch',
    kind: 'column',
    season: column.season,
    sample_size: column.items[0]?.sample || `${SEASON_NAME[column.season]} logged games`,
    disclaimer: FRAUD_DISCLAIMER,
    items: column.items,
    related_players: column.items.filter((i) => i.kind === 'player').map((i) => i.subject),
    related_teams: [...new Set(column.items.map((i) => i.team || (i.kind === 'team' ? i.subject : '')).filter(Boolean))],
  };
}
