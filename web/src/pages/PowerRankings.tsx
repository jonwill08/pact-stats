import { useMemo } from 'react';
import { SEASON_NAME, type SeasonData, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { authorHash, newsHash, teamHash } from '../lib/hash';
import { cx, shortTeam } from '../lib/format';
import { JOURNALISTS } from '../lib/journalists';
import { buildPowerBoard, RANKING_DISCLAIMER, type TeamRanking } from '../lib/powerRankings';
import { buildStockBoard, type StockBoard, type StockEntry } from '../lib/stock';
import { buildFraudWatch, FRAUD_DISCLAIMER, type FraudColumn } from '../lib/fraudWatch';
import { buildOutlook, OUTLOOK_DISCLAIMER, type OutlookBoard } from '../lib/outlook';
import { Card, Empty, TeamLink, TeamMark } from '../components/ui';
import { MoveMark, RankSpark } from './AwardRaces';
import { JournalistMark } from '../components/JournalistMark';
import { GraphicDownload } from '../components/LeagueGraphic';
import { mediaGraphic } from '../lib/graphics';

type PowerCoverage = { board: ReturnType<typeof buildPowerBoard>; stock: StockBoard; fraud: FraudColumn; outlook: OutlookBoard };
const coverageCache = new WeakMap<Record<SeasonKey, SeasonData>, Map<SeasonKey, PowerCoverage>>();
function usePower(season: SeasonKey) {
  const { seasons } = useLeague();
  return useMemo(() => {
    let bySeason = coverageCache.get(seasons);
    if (!bySeason) coverageCache.set(seasons, bySeason = new Map());
    const existing = bySeason.get(season);
    if (existing) return existing;
    const board = buildPowerBoard(season, seasons);
    const coverage = { board, stock: buildStockBoard(season, seasons, board), fraud: buildFraudWatch(season, seasons, board), outlook: buildOutlook(season, seasons) };
    bySeason.set(season, coverage);
    return coverage;
  }, [season, seasons]);
}

function CalculatedMark() {
  return <span className="rounded border border-line px-1.5 py-px text-[10px] font-bold uppercase tracking-wider text-muted">Calculated</span>;
}

function RankRow({ row, season, open }: { row: TeamRanking; season: SeasonKey; open?: boolean }) {
  return (
    <details open={open} className="border-b border-line last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="nums w-6 shrink-0 text-sm font-bold">{row.rank}</span>
        <TeamMark team={row.team} className="h-7 w-7" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <TeamLink team={row.team} season={season} className="font-semibold" />
            <MoveMark move={row.move} />
          </span>
          <span className="block text-xs text-muted">{row.record} · form {row.form} · {Math.round(row.rating)} Elo</span>
        </span>
        <RankSpark history={row.history} invert />
      </summary>
      <div className="space-y-2 px-3 pb-3 text-sm">
        <p>{row.analysis}</p>
        <p className="text-sm">{row.strength.note}</p>
        <p className="text-sm">{row.concern.note}</p>
        {row.previousRank != null && <p className="text-xs text-muted">Previous reconstructed rank: #{row.previousRank}</p>}
      </div>
    </details>
  );
}

export function PowerRankingsBoard({ season }: { season: SeasonKey }) {
  const { board } = usePower(season);
  if (!board.started) {
    return (
      <Empty>
        {SEASON_NAME[season]} Power Rankings have not started. No regular-season games are logged, so there is no movement.
        {season !== 's3' && <> Historical reconstructed rankings live in the <a className="text-accent" href={newsHash('s3', 'rankings')}>Season 3 Newsroom</a>.</>}
      </Empty>
    );
  }
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Power Rankings</h2>
            <CalculatedMark />
          </div>
          <p className="mt-1 text-xs text-muted">
            {SEASON_NAME[season]}
            {board.historical ? ' · historical reconstructed' : ' · live reconstructed'}
            {' · '}{board.gamesLogged} logged regular-season games
          </p>
        </div>
        <GraphicDownload graphic={mediaGraphic('power', season, board.gamesLogged)} />
      </div>
      <p className="mb-3 text-sm text-muted">{board.disclaimer} {board.historyNote}</p>
      <div className="overflow-hidden rounded-lg border border-line bg-panel">
        {board.rows.map((row, i) => <RankRow key={row.team} row={row} season={season} open={i === 0} />)}
      </div>
      <details className="mt-4 rounded-lg border border-line bg-soft p-3">
        <summary className="cursor-pointer text-sm font-semibold">Methodology</summary>
        <p className="mt-2 text-sm leading-relaxed text-muted">{board.methodology}</p>
      </details>
    </section>
  );
}

export function PowerRankingsStrip({ season, compact = true }: { season: SeasonKey; compact?: boolean }) {
  const { board } = usePower(season);
  const href = newsHash(season, 'rankings');
  if (!board.started) {
    return (
      <Card>
        <div className="kicker">Pact Network</div>
        <h2 className="mt-1 font-display text-xl font-extrabold uppercase italic">Power Rankings</h2>
        <p className="mt-2 text-sm text-muted">{SEASON_NAME[season]} rankings wait on a logged game.</p>
        <a href={href} className="hit mt-3 inline-flex text-sm font-semibold text-accent">Newsroom rankings →</a>
      </Card>
    );
  }
  const rows = compact ? board.rows.slice(0, 3) : board.rows;
  return (
    <section className="rounded-lg border border-line bg-panel p-4 shadow-card">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="kicker">Pact Network</div>
          <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">Power Rankings</h2>
          <p className="mt-1 text-xs text-muted">{SEASON_NAME[season]} · reconstructed · not standings</p>
        </div>
        <a href={href} className="hit text-sm font-semibold text-accent">Full rankings →</a>
      </div>
      <ol className="mt-3 divide-y divide-line">
        {rows.map((row) => (
          <li key={row.team} className="flex items-center gap-2 py-2 text-sm">
            <span className="nums w-5 text-muted">{row.rank}</span>
            <TeamMark team={row.team} className="h-6 w-6" />
            <TeamLink team={row.team} season={season} className="min-w-0 flex-1 truncate font-semibold" />
            <MoveMark move={row.move} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function TeamPowerLine({ team, season }: { team: string; season: SeasonKey }) {
  const { board } = usePower(season);
  const row = board.rows.find((r) => r.team === team);
  const href = newsHash(season, 'rankings');
  if (!board.started) {
    return (
      <Card>
        <h2 className="font-display text-xl font-bold uppercase">Power ranking</h2>
        <p className="mt-2 text-sm text-muted">No {SEASON_NAME[season]} ranking until a game is logged.</p>
        <a href={href} className="hit mt-3 inline-flex text-sm font-semibold text-accent">Newsroom →</a>
      </Card>
    );
  }
  if (!row) return null;
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase">Power ranking</h2>
        <a href={href} className="hit text-xs font-semibold text-accent">Newsroom rankings →</a>
      </div>
      <div className="mt-2 flex items-end gap-3">
        <p className="font-display nums text-4xl font-extrabold">#{row.rank}</p>
        <MoveMark move={row.move} />
        <RankSpark history={row.history} invert />
        <p className="text-sm text-muted">{row.record} · {Math.round(row.rating)} Elo · form {row.form}</p>
      </div>
      <p className="mt-2 text-sm">{row.strength.note}</p>
      <p className="mt-1 text-sm">{row.concern.note}</p>
      <CoverageLinks season={season} team={team} />
      <p className="mt-2 text-xs text-muted">{RANKING_DISCLAIMER} {board.historyNote}</p>
    </Card>
  );
}

function StockList({ title, rows, season }: { title: string; rows: StockEntry[]; season: SeasonKey }) {
  return (
    <div>
      <h3 className="font-display text-lg font-extrabold uppercase italic">{title}</h3>
      {!rows.length && <p className="mt-2 text-sm text-muted">No {title.toLowerCase()} trends under the sample rules.</p>}
      <ul className="mt-2 divide-y divide-line">
        {rows.map((row) => (
          <li key={row.kind + row.name} className="py-2 text-sm">
            <div className="font-semibold">
              {row.kind === 'team' ? <a className="hit text-accent" href={teamHash(season, row.name)}>{shortTeam(row.name)}</a> : row.name}
            </div>
            <div className="text-xs text-muted">{row.note} · {row.sample}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StockDesk({ stock, season }: { stock: StockBoard; season: SeasonKey }) {
  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Stock Up / Stock Down</h2>
        <CalculatedMark />
        {stock.ready && <GraphicDownload className="ml-auto" graphic={mediaGraphic('stock', season, 0)} />}
      </div>
      {stock.ready ? (
        <p className="mt-1 text-sm text-muted">{stock.rules}</p>
      ) : (
        <p className="mt-3 text-sm text-muted">{stock.reason}</p>
      )}
      {stock.ready ? (
        <div className="mt-3 grid gap-6 sm:grid-cols-2">
          <StockList title="Stock Up" rows={stock.up} season={season} />
          <StockList title="Stock Down" rows={stock.down} season={season} />
        </div>
      ) : null}
    </section>
  );
}

export function FraudDesk({ fraud }: { fraud: FraudColumn }) {
  return (
    <section className="mt-8 rounded-lg border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-2">
        <JournalistMark id={fraud.authorId} className="h-10 w-10" />
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Fraud Watch</h2>
          <p className="text-xs text-muted">{fraud.column} · Automated analysis · not an official rating</p>
        </div>
        <CalculatedMark />
        {fraud.ready && <GraphicDownload className="ml-auto" graphic={mediaGraphic('fraud', fraud.season, 0)} />}
      </div>
      <p className="mt-2 text-sm text-muted">{FRAUD_DISCLAIMER}</p>
      {!fraud.ready ? (
        <p className="mt-3 text-sm text-muted">{fraud.reason}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {fraud.paragraphs.map((p, i) => (
            <p key={i} className={cx('text-sm leading-relaxed', p.kind === 'opinion' ? 'border-l-2 border-accent pl-3' : 'text-muted')}>
              {p.kind === 'opinion' && <span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-accent">Opinion</span>}
              {p.kind === 'fact' && <span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-muted">Fact</span>}
              {p.text}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

export function OutlookDesk({ outlook }: { outlook: OutlookBoard }) {
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Championship outlook</h2>
        <CalculatedMark />
      </div>
      <p className="mt-1 text-sm text-muted">{OUTLOOK_DISCLAIMER}</p>
      {!outlook.available ? (
        <p className="mt-3 text-sm text-muted">{outlook.reason}</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">{outlook.reason} {outlook.sims.toLocaleString()} simulations. Best of {outlook.need * 2 - 1}. Probabilities are rounded to one decimal and sum to 100%.</p>
          {outlook.actualChampion && (
            <p className="mt-2 text-sm">Actual champion: <strong>{outlook.actualChampion}</strong>. The table below is the reconstructed pre-playoff outlook, not that result.</p>
          )}
          <ol className="mt-3 divide-y divide-line rounded-lg border border-line bg-panel">
            {outlook.rows.map((row) => (
              <li key={row.team} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <span className="nums text-xs text-muted">#{row.seed}</span>
                  <TeamMark team={row.team} className="h-6 w-6" />
                  <span className="font-semibold">{shortTeam(row.team)}</span>
                </span>
                <span className="nums font-bold">{row.pct.toFixed(1)}%</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

export function AnalysisDesk({ season }: { season: SeasonKey }) {
  const { stock, fraud, outlook } = usePower(season);
  return (
    <div>
      <StockDesk stock={stock} season={season} />
      <FraudDesk fraud={fraud} />
      <OutlookDesk outlook={outlook} />
    </div>
  );
}

export function ColumnistArchives({ season }: { season: SeasonKey }) {
  return (
    <section className="mb-6">
      <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Columnist archives</h2>
      <p className="mt-1 text-sm text-muted">AI columns stay in the draft/review desk until an editor publishes them. Automatic publishing stays off.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {JOURNALISTS.map((j) => (
          <li key={j.id} className="flex items-center gap-3 rounded-lg border border-line bg-panel p-3">
            <JournalistMark id={j.id} className="h-10 w-10" />
            <div className="min-w-0">
              <a className="hit font-semibold text-accent" href={authorHash(season, j.id)}>{j.name}</a>
              <div className="text-xs text-muted">{j.column} · {j.title} · AI columnist</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function NewsroomRankTeaser({ season }: { season: SeasonKey }) {
  return <div className="mb-6"><PowerRankingsStrip season={season} /></div>;
}

function CoverageLinks({ season, team, player }: { season: SeasonKey; team?: string; player?: string }) {
  const { stock, fraud } = usePower(season);
  const stockHit = [...stock.up, ...stock.down].find((e) =>
    (player && e.kind === 'player' && e.name === player) || (team && e.kind === 'team' && e.name === team),
  );
  const fraudHit = fraud.items.find((i) => i.subject === player || (i.kind === 'team' && i.subject === team));
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
      <a className="hit text-accent" href={newsHash(season, 'rankings')}>Power Rankings</a>
      {stockHit && (
        <a className="hit text-accent" href={newsHash(season, 'analysis')}>
          {stockHit.direction === 'up' ? 'Stock Up' : 'Stock Down'}
        </a>
      )}
      {fraudHit && <a className="hit text-accent" href={newsHash(season, 'analysis')}>Fraud Watch</a>}
    </div>
  );
}

export function PlayerStockLine({ name, season, team }: { name: string; season: SeasonKey; team?: string }) {
  const { stock, fraud } = usePower(season);
  const hit = [...stock.up, ...stock.down].find((e) => e.kind === 'player' && e.name === name);
  const fraudHit = fraud.items.find((i) => i.subject === name || (team && i.kind === 'team' && i.subject === team));
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase">Coverage</h2>
      </div>
      {hit ? (
        <p className="mt-2 text-sm">{hit.direction === 'up' ? 'Stock Up' : 'Stock Down'} · {hit.note}</p>
      ) : (
        <p className="mt-2 text-sm text-muted">{stock.ready ? `No Stock Up/Down trend for ${name} under the sample rules.` : stock.reason}</p>
      )}
      {fraudHit && <p className="mt-2 text-sm">Fraud Watch · {fraudHit.charge}. {fraudHit.facts[0]}</p>}
      <CoverageLinks season={season} team={team} player={name} />
    </Card>
  );
}

export function MyPactPowerLine({ team, season, player }: { team: string; season: SeasonKey; player?: string }) {
  const { board, stock, fraud } = usePower(season);
  const row = board.rows.find((r) => r.team === team);
  const stockHit = [...stock.up, ...stock.down].find((e) =>
    (player && e.kind === 'player' && e.name === player) || e.kind === 'team' && e.name === team,
  );
  const fraudHit = fraud.items.find((i) => i.subject === player || (i.kind === 'team' && i.subject === team));
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold uppercase italic">Power ranking</h2>
        <a href={newsHash(season, 'rankings')} className="hit text-sm font-bold text-accent">Newsroom →</a>
      </div>
      {row ? (
        <div className="mt-2 flex items-end gap-3">
          <p className="text-sm">#{row.rank} · {row.record} · form {row.form}</p>
          <RankSpark history={row.history} invert />
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">{SEASON_NAME[season]} rankings wait on logged games.</p>
      )}
      {stockHit && <p className="mt-2 text-sm">{stockHit.direction === 'up' ? 'Stock Up' : 'Stock Down'} · {stockHit.note}</p>}
      {fraudHit && <p className="mt-2 text-sm">Fraud Watch · {fraudHit.charge}</p>}
      <CoverageLinks season={season} team={team} player={player} />
    </section>
  );
}
