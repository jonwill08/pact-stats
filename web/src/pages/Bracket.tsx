import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { viewHash } from '../lib/hash';
import { buildBracket, seedingNow, type BracketSeries, type BracketTeam } from '../lib/bracket';
import { sortedStandings } from '../lib/standings';
import { cx, shortTeam } from '../lib/format';
import { CURRENT, SEASONS, SEASON_NAME, type SeasonKey } from '../types';
import { Card, Empty, GameLink, PageHead, Seg, TeamLink } from '../components/ui';

const PICKER = [...SEASONS].reverse().map((s) => ({ id: s, label: s.toUpperCase() }));

function TeamRow({ t, won, lost, season }: { t: BracketTeam; won: boolean; lost: boolean; season: SeasonKey }) {
  return (
    <div className={cx('flex items-center gap-3 rounded-md px-2 py-1.5', won ? 'bg-elev' : '', lost && 'text-muted')}>
      <span
        className={cx('nums inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded border px-1 text-[11px] font-bold', won ? 'border-accent text-accent' : 'border-line text-muted')}
        aria-label={t.seed != null ? `Seed ${t.seed}` : 'Unseeded'}
      >
        {t.seed ?? '–'}
      </span>
      <TeamLink team={t.team} season={season} className={cx('min-w-0 flex-1 truncate font-display text-xl font-extrabold uppercase leading-none', won && 'text-fg')} />
      <span className={cx('nums font-display text-3xl font-extrabold leading-none', won ? 'text-accent' : '')}>{t.wins}</span>
    </div>
  );
}

function SeriesCard({ s, season }: { s: BracketSeries; season: SeasonKey }) {
  const final = s.status === 'final';
  const lo = s.winner === s.a.team ? s.b : s.a;
  const hi = lo === s.a ? s.b : s.a;
  const text = final ? `${shortTeam(s.winner!)} won ${hi.wins}–${lo.wins}` : s.summary.replace(/^Team /, '');
  return (
    <article className="min-w-0 rounded-lg border border-line bg-panel p-3 shadow-card" aria-label={`${s.a.team} vs ${s.b.team}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={cx('rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', final ? 'border-line text-muted' : 'border-accent text-accent')}>
          {final ? 'Final' : s.games.length ? 'In progress' : 'Up next'}
        </span>
        <span className="truncate text-xs text-muted">{text}</span>
      </div>
      <div className="grid gap-1">
        <TeamRow t={s.a} season={season} won={s.winner === s.a.team} lost={!!s.winner && s.winner !== s.a.team} />
        <TeamRow t={s.b} season={season} won={s.winner === s.b.team} lost={!!s.winner && s.winner !== s.b.team} />
      </div>
      {s.games.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.games.map((g) => (
            <GameLink
              key={g.key}
              gameKey={g.key}
              season={season}
              className="nums inline-flex items-center gap-1.5 rounded border border-line bg-bg px-2 py-1 text-xs"
            >
              <span className="font-semibold">{g.short}</span>
              <span>{g.aPts}–{g.bPts}</span>
              {g.date && <span className="text-muted">{g.date}</span>}
            </GameLink>
          ))}
        </div>
      )}
    </article>
  );
}

export function Bracket() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const bracket = buildBracket(data);
  const picker = (
    <Seg label="Season" value={season} options={PICKER} onChange={(id) => { location.hash = viewHash(id as SeasonKey, 'games-bracket'); }} />
  );

  if (!bracket) {
    if (season !== CURRENT && data.games.length > 0) {
      return (
        <div>
          <PageHead kicker="Games" title="Bracket">{picker}</PageHead>
          <Empty>No playoff bracket was recorded for {SEASON_NAME[season]}.</Empty>
        </div>
      );
    }
    const rows = seedingNow(data, season, sortedStandings(data, season));
    return (
      <div>
        <PageHead kicker="Games" title="Bracket">{picker}</PageHead>
        <Empty>{data.games.length ? 'The playoffs haven’t started.' : 'No games yet this season. The bracket shows up once the ' + SEASON_NAME[season] + ' playoffs start.'}</Empty>
        {rows.length > 0 && (
          <Card className="mt-4">
            <h2 className="font-display text-xl font-bold uppercase">Seeding right now</h2>
            <p className="mt-1 text-sm text-muted">Today’s standings. Seeds aren’t locked, and the playoff format for this season hasn’t been set.</p>
            <ol className="mt-3 divide-y divide-line">
              {rows.map((r) => (
                <li key={r.team} className="flex items-center gap-3 py-1.5">
                  <span className="nums inline-flex h-6 min-w-6 items-center justify-center rounded border border-line px-1 text-[11px] font-bold text-muted">{r.seed}</span>
                  <TeamLink team={r.team} season={season} className="min-w-0 flex-1 truncate font-semibold" />
                  <span className="nums text-sm">{r.w}–{r.l}</span>
                  <span className="nums w-16 text-right text-xs text-muted">{r.left} left</span>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    );
  }

  const nSeries = bracket.rounds.reduce((n, r) => n + r.series.length, 0);
  const sub = `${SEASON_NAME[season]} · best of 3 · ${nSeries} series${!bracket.champion && data.playoff_note ? ` · ${data.playoff_note.replace(/^Round 1 is best of 3\. /, '')}` : ''}`;
  const first = bracket.rounds[0]?.name;
  const second = bracket.rounds[1]?.name;
  return (
    <div>
      <PageHead kicker="Games" title="Bracket" sub={sub}>{picker}</PageHead>
      {bracket.champion && (
        <div className="mb-4 rounded-lg border border-gold bg-panel px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gold">Champion</div>
          <div className="font-display text-3xl font-extrabold uppercase leading-none text-gold">
            <TeamLink team={bracket.champion} season={season} />
          </div>
        </div>
      )}
      {bracket.byes.length > 0 && (
        <p className="mb-4 text-sm text-muted">
          <span className="font-semibold uppercase tracking-wider text-fg">Bye{second ? ` to ${second}` : ''}</span>
          {first ? ` (skipped ${first})` : ''}:{' '}
          {bracket.byes.map((b, i) => (
            <span key={b.team}>
              {i > 0 && ', '}
              <span className="nums">#{b.seed ?? '–'}</span> <TeamLink team={b.team} season={season} className="font-semibold text-fg" />
            </span>
          ))}
        </p>
      )}
      <div className="grid gap-6 lg:flex lg:items-stretch lg:gap-8">
        {bracket.rounds.map((r) => (
          <section key={r.name} className="flex min-w-0 flex-col lg:flex-1" aria-label={r.name}>
            <h2 className="mb-2 font-display text-xl font-bold uppercase tracking-wide">{r.name}</h2>
            <div className="flex flex-1 flex-col gap-3 lg:justify-around">
              {r.series.map((s) => (
                <SeriesCard key={s.a.team + s.b.team} s={s} season={season} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
