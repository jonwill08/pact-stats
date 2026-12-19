import { useMemo } from 'react';
import { SEASON_NAME, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { newsHash } from '../lib/hash';
import { fmt, shortTeam } from '../lib/format';
import { publishedOffice, type FrontOfficeCard } from '../lib/frontOffice';
import { Card, Empty, PlayerLink, TeamLink, TeamMark } from '../components/ui';

function useOffice(season: SeasonKey) {
  const { frontOffice } = useLeague();
  return useMemo(() => publishedOffice(season, frontOffice, import.meta.env.VITE_PACT_LIVE === '1'), [season, frontOffice]);
}

function CalculatedMark() {
  return <span className="rounded border border-line px-1.5 py-px text-[10px] font-bold uppercase tracking-wider text-muted">Calculated</span>;
}

function RankBadge({ rank }: { rank: number | null }) {
  if (rank == null) return <span className="text-xs font-semibold text-muted">Unranked</span>;
  return <span className="nums text-sm font-bold">#{rank}</span>;
}

function CardBody({ card, season, open }: { card: FrontOfficeCard; season: SeasonKey; open?: boolean }) {
  return (
    <details open={open} className="border-b border-line last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="w-10 shrink-0"><RankBadge rank={card.rank} /></span>
        <TeamMark team={card.team} className="h-7 w-7" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <TeamLink team={card.team} season={season} className="font-semibold" />
            {card.captain && <PlayerLink name={card.captain} season={season} className="text-xs text-muted" />}
          </span>
          <span className="block text-xs text-muted">
            {card.remaining != null ? (card.remaining < 0 ? `${-card.remaining} over cap` : `${card.remaining} token${card.remaining === 1 ? '' : 's'} left`) : 'Tokens unknown'}
            {card.record ? ` · ${card.record}` : ''}
            {card.bestValue ? ` · best ${card.bestValue.player}` : ''}
          </span>
        </span>
      </summary>
      <div className="space-y-3 px-3 pb-3 text-sm">
        <p className="text-xs text-muted">{card.eligible ? 'Current-season management rank. Historical reputation is separate.' : card.ineligibleReason}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {card.categories.map((c) => (
            <div key={c.id} className="rounded-md border border-line bg-soft px-2 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">{c.label}</span>
                <span className="nums text-xs">{c.raw == null ? 'n/a' : fmt(c.raw, 2)}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">{c.detail}</p>
            </div>
          ))}
          <div className="rounded-md border border-line bg-soft px-2 py-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">{card.historical.label}</span>
              <span className="nums text-xs">{card.historicalRank ? '#' + card.historicalRank : 'n/a'}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">{card.historical.detail}</p>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <p><span className="font-semibold">Best qualified value. </span>{card.bestValue ? `${card.bestValue.player} · ${fmt(card.bestValue.perYear)} Game Score / year (${card.bestValue.gp} GP)` : 'None posted that meet the sample rules.'}</p>
          <p><span className="font-semibold">Lowest qualified value. </span>{card.lowestValue ? `${card.lowestValue.player} · ${fmt(card.lowestValue.perYear)} Game Score / year (${card.lowestValue.gp} GP)` : 'Need two qualified deals to name a low.'}</p>
        </div>
        <div>
          <p className="font-semibold">Roster</p>
          <ul className="mt-1 list-disc pl-5 text-xs text-muted">
            {card.strengths.map((s) => <li key={s}>{s}</li>)}
            {card.concerns.map((s) => <li key={'c-' + s}>{s}</li>)}
          </ul>
        </div>
        {card.notableMoves.length > 0 && (
          <div>
            <p className="font-semibold">Confirmed transactions</p>
            <ul className="mt-1 space-y-1 text-xs text-muted">
              {card.notableMoves.slice(0, 6).map((m, i) => (
                <li key={m.date + m.type + i}><span className="font-semibold text-fg">{m.type}</span> · {m.who || '—'} · {m.date}</li>
              ))}
            </ul>
          </div>
        )}
        {card.honors.length > 0 && <p className="text-xs text-muted">Historical: {card.honors.join(' · ')}</p>}
      </div>
    </details>
  );
}

export function FrontOfficeBoard({ season }: { season: SeasonKey }) {
  const board = useOffice(season);
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Front Office</h2>
            <CalculatedMark />
          </div>
          <p className="mt-1 text-xs text-muted">
            {SEASON_NAME[season]} GM Power Rankings · unofficial
            {board.gamesLogged ? ` · ${board.gamesLogged} logged regular-season games` : board.cards.length ? ' · offseason board' : ' · unavailable'}
          </p>
        </div>
      </div>
      <p className="mb-3 text-sm text-muted">{board.disclaimer}</p>
      {!board.ranked.length && (
        <Empty>
          {board.cards.length ? SEASON_NAME[season] + ' does not have enough confirmed current-season categories to publish a captain ranking.' : board.limitations[0]}
          {season !== 's3' && <> Historical boards live in the <a className="text-accent" href={newsHash('s3', 'office')}>Season 3 Newsroom</a>.</>}
        </Empty>
      )}
      {!!board.cards.length && (
        <div className="overflow-hidden rounded-lg border border-line bg-panel">
          {board.cards.map((card, i) => <CardBody key={card.team} card={card} season={season} open={i === 0} />)}
        </div>
      )}
      <ul className="mt-3 list-disc pl-5 text-xs text-muted">
        {board.limitations.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <details className="mt-4 rounded-lg border border-line bg-soft p-3">
        <summary className="cursor-pointer text-sm font-semibold">Methodology</summary>
        <p className="mt-2 text-sm leading-relaxed text-muted">{board.methodology}</p>
      </details>
    </section>
  );
}

export function FrontOfficeStrip({ season }: { season: SeasonKey }) {
  const board = useOffice(season);
  const href = newsHash(season, 'office');
  const rows = board.ranked.slice(0, 3);
  return (
    <section className="mb-6 rounded-lg border border-line bg-panel p-4 shadow-card">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="kicker">Pact Network</div>
          <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">Front Office</h2>
          <p className="mt-1 text-xs text-muted">{SEASON_NAME[season]} · unofficial GM rankings</p>
        </div>
        <a href={href} className="hit text-sm font-semibold text-accent">Full report cards →</a>
      </div>
      {rows.length ? (
        <ol className="mt-3 divide-y divide-line">
          {rows.map((row) => (
            <li key={row.team} className="flex items-center gap-2 py-2 text-sm">
              <span className="nums w-5 text-muted">{row.rank}</span>
              <TeamMark team={row.team} className="h-6 w-6" />
              <TeamLink team={row.team} season={season} className="min-w-0 flex-1 truncate font-semibold" />
              <span className="text-xs text-muted">{row.captain || 'Captain unverified'}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted">{board.limitations[0]}</p>
      )}
    </section>
  );
}

export function TeamFrontOfficeLine({ team, season }: { team: string; season: SeasonKey }) {
  const board = useOffice(season);
  const card = board.cards.find((c) => c.team === team);
  const href = newsHash(season, 'office');
  if (!card) return null;
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase">Front office</h2>
        <a href={href} className="hit text-xs font-semibold text-accent">Newsroom →</a>
      </div>
      <div className="mt-2 flex items-end gap-3">
        <p className="font-display nums text-4xl font-extrabold">{card.rank != null ? '#' + card.rank : '—'}</p>
        <p className="text-sm text-muted">{card.captain || 'Captain unverified'} · {card.remaining == null ? 'tokens unknown' : card.remaining < 0 ? `${-card.remaining} over cap` : `${card.remaining} token${card.remaining === 1 ? '' : 's'} left`}</p>
      </div>
      <p className="mt-2 text-sm">{card.strengths[0]}</p>
      <p className="mt-1 text-sm">{card.concerns[0]}</p>
      <p className="mt-2 text-xs text-muted">{board.disclaimer}</p>
    </Card>
  );
}

export function MyPactOfficeLine({ team, season }: { team: string; season: SeasonKey }) {
  const board = useOffice(season);
  const card = board.cards.find((c) => c.team === team);
  if (!card) return null;
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold uppercase italic">Front office card</h2>
        <a href={newsHash(season, 'office')} className="hit text-sm font-bold text-accent">Newsroom →</a>
      </div>
      <p className="mt-2 text-sm">
        {card.rank != null ? `#${card.rank} current-season GM rank` : 'Unranked this season'}
        {card.captain ? ` · ${card.captain}` : ''}
        {card.remaining == null ? '' : card.remaining < 0 ? ` · ${-card.remaining} over cap` : ` · ${card.remaining} token${card.remaining === 1 ? '' : 's'} left`}
      </p>
      <p className="mt-1 text-xs text-muted">{card.historical.detail}</p>
    </section>
  );
}

export function PlayerValueLine({ name, season }: { name: string; season: SeasonKey }) {
  const board = useOffice(season);
  const hit = board.cards.flatMap((c) => c.qualifiedValues.map((v) => ({ team: c.team, v }))).find((x) => x.v.player === name);
  if (!board.cards.length) return null;
  if (!hit) {
    return (
      <Card>
        <h2 className="font-display text-xl font-bold uppercase">Contract value</h2>
        <p className="mt-2 text-sm text-muted">
          No qualified {SEASON_NAME[season]} value for {name}. Unknown players, unresolved years, bench refunds, and samples under four games are not graded.
        </p>
        <a href={newsHash(season, 'office')} className="hit mt-2 inline-flex text-sm font-semibold text-accent">Front Office →</a>
      </Card>
    );
  }
  const card = board.cards.find((c) => c.team === hit.team)!;
  const place = 1 + card.qualifiedValues.filter((v) => v.perYear > hit.v.perYear).length;
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase">Contract value</h2>
        <a href={newsHash(season, 'office')} className="hit text-xs font-semibold text-accent">Front Office →</a>
      </div>
      <p className="mt-2 text-sm">
        {fmt(hit.v.perYear)} Game Score per remaining year · {hit.v.years} yr{hit.v.years === 1 ? '' : 's'} · {hit.v.gp} GP
        {' · '}{place} of {card.qualifiedValues.length} qualified {shortTeam(hit.team)} deals
      </p>
      <p className="mt-1 text-xs text-muted">{hit.v.window === 'season' ? SEASON_NAME[season] + ' production' : 'Prior-season production. Not a current-season box score.'}</p>
    </Card>
  );
}


