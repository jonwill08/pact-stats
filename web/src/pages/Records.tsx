import { useMemo, useState } from 'react';
import { SEASONS, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { tagGames } from '../lib/career';
import { hall, recordBook } from '../lib/records';
import { averageMin, FG_ATTEMPTS, PLAYOFF_AVG_MIN, seasonRecords, TP_ATTEMPTS, type SeasonRecordMode } from '../lib/seasonRecords';
import { fmt, shortTeam } from '../lib/format';
import { SEASON_NAME } from '../types';
import { viewHash } from '../lib/hash';
import { Leaders } from './LeaguePages';
import { Card, Empty, GameLink, PageHead, PageTabs, PlayerLink, Seg } from '../components/ui';

function useCut() {
  const { seasons } = useLeague();
  const { season } = useRoute();
  const [all, setAll] = useState(false);
  const [phase, setPhase] = useState<'reg' | 'po'>('reg');
  const games = useMemo(() => {
    const keys: SeasonKey[] = all ? SEASONS : [season];
    return tagGames(seasons, keys).filter((g) => (phase === 'po' ? g.playoff : !g.playoff));
  }, [seasons, season, all, phase]);
  return { seasons, season, all, setAll, phase, setPhase, games };
}

function Scope({ cut }: { cut: ReturnType<typeof useCut> }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      <Seg label="Phase" value={cut.phase} onChange={(id) => cut.setPhase(id as 'reg' | 'po')} options={[{ id: 'reg', label: 'Regular season' }, { id: 'po', label: 'Playoffs' }]} />
      <Seg label="Range" value={cut.all ? 'all' : 'season'} onChange={(id) => cut.setAll(id === 'all')} options={[{ id: 'season', label: 'This season' }, { id: 'all', label: 'All-time' }]} />
    </div>
  );
}

export function RecordBook({ tab = 'single-game' }: { tab?: string }) {
  return tab === 'career' ? <Leaders /> : tab === 'single-season' ? <SeasonRecords /> : <GameRecords />;
}

function SeasonRecords() {
  const { seasons } = useLeague();
  const [phase, setPhase] = useState<'reg' | 'po'>('reg');
  const [mode, setMode] = useState<SeasonRecordMode>('total');
  const playoff = phase === 'po';
  const cards = useMemo(() => seasonRecords(seasons, { playoff, mode }), [seasons, playoff, mode]);
  const mins = SEASONS.filter((s) => seasons[s].games.some((g) => !g.playoff)).map((s) => `${averageMin(seasons[s], false)} in ${SEASON_NAME[s]}`);
  const note = mode === 'total'
    ? playoff ? 'Totals from one playoff run.' : 'Season totals. Seasons differ in length, so check the games played.'
    : `Minimum games: ${playoff ? PLAYOFF_AVG_MIN : mins.join(', ')}. Shooting also needs ${FG_ATTEMPTS} shots or ${TP_ATTEMPTS} threes attempted per game.`;
  return (
    <div>
      <PageHead kicker="Records" title="Record book" sub="The best single seasons in league history, top five in each stat." />
      <PageTabs view="records-book" tab="single-season" label="Record book" />
      <div className="mb-3 flex flex-wrap gap-2">
        <Seg label="Phase" value={phase} onChange={(id) => setPhase(id as 'reg' | 'po')} options={[{ id: 'reg', label: 'Regular season' }, { id: 'po', label: 'Playoffs' }]} />
        <Seg label="Numbers" value={mode} onChange={(id) => setMode(id as SeasonRecordMode)} options={[{ id: 'total', label: 'Totals' }, { id: 'avg', label: 'Averages' }]} />
      </div>
      <p className="mb-4 text-sm text-muted">{note}</p>
      {!cards.length ? <Empty>No {playoff ? 'playoff' : 'regular-season'} games yet.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {cards.map((c) => (
            <Card key={c.id}>
              <h2 className="font-display text-lg font-bold uppercase">{c.title}</h2>
              <ol className="mt-2">
                {c.rows.map((r) => (
                  <li key={r.player + r.season} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2 border-b border-line py-2 last:border-0">
                    <span className="nums font-display text-lg font-bold text-muted">{r.rank}</span>
                    <span className="min-w-0">
                      <PlayerLink name={r.player} season={r.season} className="font-medium" />
                      <span className="block text-xs text-muted">
                        {SEASON_NAME[r.season]} · {shortTeam(r.team)} · {r.gp} {r.gp === 1 ? 'game' : 'games'}{r.shots ? ` · ${r.shots}` : ''}
                      </span>
                    </span>
                    <span className={`nums text-right font-mono font-semibold ${r.rank === 1 ? 'text-2xl text-accent' : 'text-base'}`}>{fmt(r.value, c.digits)}{c.suffix}</span>
                  </li>
                ))}
                {!c.rows.length && <li className="text-sm text-muted">Nobody qualifies yet.</li>}
              </ol>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function GameRecords() {
  const cut = useCut();
  const cards = useMemo(
    () => recordBook(cut.games, cut.all, cut.phase === 'po', cut.all ? null : cut.seasons[cut.season], cut.seasons),
    [cut.games, cut.all, cut.phase, cut.seasons, cut.season],
  );
  const scope = `${cut.phase === 'po' ? 'Playoffs' : 'Regular season'}${cut.all ? ', all seasons' : ', this season'}.`;
  return (
    <div>
      <PageHead kicker="Records" title="Record book" sub={`${scope} Single-game marks include everyone. Season-long marks use the qualified pool.`} />
      <PageTabs view="records-book" tab="single-game" label="Record book" />
      <Scope cut={cut} />
      {!cards.length ? <Empty>No {cut.phase === 'po' ? 'playoff' : 'regular-season'} games {cut.all ? 'yet' : 'this season yet'}.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {cards.map((c) => (
            <Card key={c.title}>
              <h2 className="font-display text-lg font-bold uppercase">{c.title}</h2>
              {c.note && <p className="mt-1 text-xs text-muted">{c.note}</p>}
              <ol className="mt-2 space-y-2">
                {c.rows.map((r, i) => (
                  <li key={c.title + i} className="border-b border-line pb-2 last:border-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold">{r.label}</span>
                      {r.value && <span className="nums font-mono text-sm font-semibold">{r.value}</span>}
                    </div>
                    <div className="text-xs text-muted">
                      {r.bits.map((b, j) => (
                        <span key={j} className="mr-2 inline-block">
                          {b.player && <PlayerLink name={b.player} season={b.season} className="font-medium" />}
                          {b.player && b.text ? ' ' : ''}
                          {b.gameKey ? <GameLink gameKey={b.gameKey} season={b.season}>{b.text}</GameLink> : b.text}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
                {!c.rows.length && <li className="text-sm text-muted">None yet.</li>}
              </ol>
              {c.title === 'Streaks' && (
                <a href={viewHash(cut.season, 'records-streaks')} className="hit mt-2 inline-block text-sm font-semibold text-accent">See all streaks</a>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function BestWorst({ tab = 'classics' }: { tab?: string }) {
  const cut = useCut();
  const rows = useMemo(() => hall(cut.games, cut.all), [cut.games, cut.all]);
  const list = tab === 'classics' ? rows.slice().reverse().slice(0, 10) : tab === 'stinkers' ? rows.filter((x) => x.grade !== 'F').slice(0, 10) : rows.filter((x) => x.grade === 'F');
  const blurb = tab === 'classics'
    ? 'The 10 best single games by Game Score.'
    : tab === 'stinkers'
      ? 'The 10 worst single games by Game Score, not counting F grades.'
      : 'Every game where 2K handed out an F.';
  const scope = `${cut.phase === 'po' ? 'Playoffs' : 'Regular season'}${cut.all ? ', all seasons.' : ', this season.'}`;
  return (
    <div>
      <PageHead kicker="Records" title="Best & worst games" sub="The greatest single-game lines in the league, and the ones people wish we'd forget." />
      <PageTabs view="records-games" tab={tab} label="Best and worst games" />
      <p className="mb-3 text-sm text-muted">{blurb} {scope}</p>
      <Scope cut={cut} />
      {!rows.length ? <Empty>No games in this cut.</Empty> : !list.length ? <Empty>Nobody has earned an F in this cut.</Empty> : (
        <ol className="space-y-2">
          {list.map((x, i) => (
            <li key={x.key + x.player + i} className={`grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-lg border bg-panel px-3 py-2 ${tab === 'classics' ? 'border-l-4 border-l-good border-line' : 'border-l-4 border-l-bad border-line'}`}>
              <span className="nums font-display text-xl font-bold text-muted">{i + 1}</span>
              <span>
                <PlayerLink name={x.player} season={x.season} /> <span className="rounded border border-line px-1 font-mono text-[11px]">{x.grade}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  <GameLink gameKey={x.key} season={x.season}>{x.label}</GameLink>
                  {' · '}{x.team.replace(/^Team /, '')} vs {x.opp.replace(/^Team /, '')} ({x.res} {x.score})
                </span>
                <span className="nums text-xs text-muted">{x.pts} pts · {x.reb} reb · {x.ast} ast · {x.to} TO · {x.fg} FG · {x.tp} 3P</span>
              </span>
              <span className="nums text-right font-mono text-lg font-semibold">{x.gs.toFixed(1)}<span className="block text-[10px] font-sans font-medium uppercase tracking-wider text-muted">GmSc</span></span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-xs text-muted">{SEASON_NAME[cut.season]} view. Switch seasons in the header to change the “this season” cut.</p>
    </div>
  );
}
