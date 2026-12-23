import { recentMoves } from '../lib/recentMoves';
import { useMemo, useState } from 'react';
import { CURRENT, SEASONS, SEASON_NAME, prevSeason, type SeasonKey, type TaggedGame } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { awardsHash, trophyHash, type AwardTab } from '../lib/hash';
import { AwardRaces } from './AwardRaces';
import { awardHonorLeaders, defaultAwardTab } from '../lib/awardRaces';
import { CHAMPION } from '../lib/awards';
import { career, tagGames } from '../lib/career';
import { cx, fmt, shortTeam } from '../lib/format';
import { FreeAgents } from './FreeAgents';
import { Card, Empty, PageHead, PageTabs, PlayerLink, Seg, teamPillClass } from '../components/ui';
import { useThemeTeam } from '../data/TeamTheme';


export function Awards() {
  const { consts, seasons } = useLeague();
  const route = useRoute();
  const season = route.season;
  const previous = prevSeason(season);
  // Before a season's first game there is no race to follow, so show the last season's winners.
  const waiting = !!previous && !seasons[season].games.length;
  const asked = route.kind === 'view' ? route.awardTab : undefined;
  const tab = waiting ? (asked === 'all-time' ? asked : 'official') : asked ?? defaultAwardTab(season, seasons[season]);
  const tabs: { id: AwardTab; label: string }[] = [
    ...(waiting ? [] : [{ id: 'races' as const, label: 'Award races' }]),
    { id: 'official', label: waiting ? `${SEASON_NAME[previous]} winners` : 'Winners' },
    { id: 'all-time', label: 'Most awards' },
  ];
  return <div className="min-w-0">
    <PageHead kicker="League" title="Awards" sub={waiting ? `${SEASON_NAME[season]} award races start with the first game. Until then, here are the ${SEASON_NAME[previous]} winners.` : 'Follow the races, revisit the winners and see who has the most awards.'} />
    <nav aria-label="Awards" className="mb-4 flex flex-wrap gap-1 rounded-md border border-line bg-elev p-1">
      {tabs.map(t => <a key={t.id} href={awardsHash(season, t.id)} aria-current={tab === t.id ? 'page' : undefined} className={cx('hit flex-1 whitespace-nowrap rounded px-3 py-2 text-center text-sm font-semibold', tab === t.id ? 'bg-accent text-ink' : 'text-muted hover:text-fg')}>{t.label}</a>)}
    </nav>
    {tab === 'races' ? <AwardRaces key={season} /> : tab === 'official' ? <OfficialAwards season={waiting ? previous : season} /> : <Card>
      <h2 className="font-display text-xl font-bold uppercase">Career award leaders</h2>
      <p className="mb-3 text-sm text-muted">Across all seasons, regardless of the season selector. One count per official player honor; excludes team titles and projections.</p>
      <ol className="divide-y divide-line">
        {awardHonorLeaders(consts).map((r, i) => <li key={r.player} className="flex items-center gap-3 py-3">
          <span className="nums w-6 shrink-0 text-muted">{i + 1}</span>
          <div className="min-w-0 flex-1"><PlayerLink name={r.player} season={r.latestSeason} /><p className="text-xs text-muted">{r.breakdown.join(' · ')}</p></div>
          <span className="nums font-display text-xl font-bold text-gold">{r.total}</span>
          <a className="hit shrink-0 text-xs font-semibold text-accent" href={trophyHash(r.latestSeason, r.player)}>Trophy case →</a>
        </li>)}
      </ol>
    </Card>}
  </div>;
}

function OfficialAwards({ season }: { season: SeasonKey }) {
  const { consts } = useLeague();
  if (season !== 's1' && season !== 's2' && season !== 's3') {
    const previous = prevSeason(season);
    return <Empty>
      {SEASON_NAME[season]} awards haven’t been voted on yet.
      {previous && <> See the <a className="text-accent" href={awardsHash(previous, 'official')}>{SEASON_NAME[previous]} winners</a>.</>}
    </Empty>;
  }
  if (season === 's3') {
    const official = consts.AW3O.filter((a) => !a.pending);
    return (
      <div className="min-w-0">
        <PageHead
          kicker="League"
          title="Season 3 awards"
          sub="Official results. Voted by a blind panel of five AI models (Claude, ChatGPT, DeepSeek, Grok and Gemini), one ballot each, from an anonymized regular-season stat sheet without matchup-based defensive stats. MVP points 10-7-5-3-1, other awards 5-3-1."
        >
        </PageHead>
        {CHAMPION.s3 && (
          <Card className="mb-3 border-gold">
            <h2 className="font-display text-lg font-bold uppercase">Champions</h2>
            <p className="mt-2 font-display text-3xl font-extrabold uppercase text-gold">{CHAMPION.s3}</p>
          </Card>
        )}
        {official.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {official.map((a) => (
              <Card key={a.name} className={a.name === 'MVP' ? 'border-gold' : ''}>
                <h2 className="font-display text-lg font-bold uppercase">{a.name}</h2>
                <ol className="mt-2 space-y-1 text-sm">
                  {(a.w || []).map((n) => (
                    <li key={n}>{n.startsWith('~') ? n.slice(1) : <PlayerLink name={n} season="s3" />}</li>
                  ))}
                </ol>
                {a.note && <p className="mt-2 text-xs text-muted">{a.note}</p>}
              </Card>
            ))}
          </div>
        ) : (
          <Empty>Official Season 3 awards have not been recorded yet.</Empty>
        )}
      </div>
    );
  }
  if (season === 's1') {
    return (
      <div>
        <PageHead kicker="League" title="Season 1 awards" sub="Final results, voted by the league.">
        </PageHead>
        <div className="grid gap-3 md:grid-cols-2">
          {consts.AW.filter(a => a.final !== false).map((a) => (
            <Card key={a.name} className={a.team ? 'border-gold' : ''}>
              <h2 className="font-display text-lg font-bold uppercase">{a.name}</h2>
              {a.team ? <p className="mt-2 font-display text-3xl font-extrabold uppercase text-gold">{a.team}</p> : (
                <ol className="mt-2 space-y-1 text-sm">
                  {a.players.map(([p, nick]) => (
                    <li key={p}><PlayerLink name={p} season="s1" /><span className="ml-2 text-xs text-muted">{nick}</span></li>
                  ))}
                </ol>
              )}
            </Card>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div>
      <PageHead kicker="League" title="Season 2 awards" sub="Voted by the league. Team EJ won the title.">
      </PageHead>
      <Card className="mb-3 border-gold">
        <h2 className="font-display text-lg font-bold uppercase">Champions</h2>
        <p className="mt-2 font-display text-3xl font-extrabold uppercase text-gold">{CHAMPION.s2}</p>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        {consts.AW2O.filter(a => !a.pending).map((a) => (
          <Card key={a.name}>
            <h2 className="font-display text-lg font-bold uppercase">{a.name}</h2>
            <ol className="mt-2 space-y-1 text-sm">
              {(a.w || []).map((n) => (
                <li key={n}>{n.startsWith('~') ? n.slice(1) : <PlayerLink name={n} season="s2" />}</li>
              ))}
            </ol>
            {a.note && <p className="mt-2 text-xs text-muted">{a.note}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function Leaders() {
  const { seasons } = useLeague();
  const [phase, setPhase] = useState<'reg' | 'po' | 'all'>('reg');
  const games = useMemo(() => {
    const all = tagGames(seasons, SEASONS);
    return all.filter((g) => phase === 'all' || (phase === 'po' ? g.playoff : !g.playoff));
  }, [seasons, phase]);
  const rows = useMemo(() => career(games as TaggedGame[]), [games]);
  const minG = phase === 'po' ? 3 : 8;
  const minFG = phase === 'po' ? 20 : 60;
  const min3 = phase === 'po' ? 10 : 30;
  const tot = (k: 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'tpm' | 'gp' | 'w', title: string) =>
    board(title, rows.slice().sort((a, b) => b[k] - a[k] || a.gp - b.gp).slice(0, 10), (a) => String(a[k]));
  const per = (k: 'gs' | 'pts' | 'reb' | 'ast' | 'stl' | 'blk', title: string) =>
    board(title, rows.filter((a) => a.gp >= minG).sort((a, b) => b[k] / b.gp - a[k] / a.gp).slice(0, 10), (a) => fmt(a[k] / a.gp));
  return (
    <div>
      <PageHead kicker="Records" title="Record book" sub={`Career leaders across all seasons · ${games.length} ${phase === 'po' ? 'playoff ' : phase === 'reg' ? 'regular-season ' : ''}games. Graded-out games count as zeros.`} />
      <PageTabs view="records-book" tab="career" label="Record book" />
      <Seg label="Games included" value={phase} onChange={(id) => setPhase(id as 'reg' | 'po' | 'all')} options={[{ id: 'reg', label: 'Regular season' }, { id: 'po', label: 'Playoffs' }, { id: 'all', label: 'Combined' }]} />
      <h2 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-muted">Career totals</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {tot('pts', 'Points')}{tot('reb', 'Rebounds')}{tot('ast', 'Assists')}{tot('stl', 'Steals')}{tot('blk', 'Blocks')}{tot('tpm', 'Threes made')}{tot('gp', 'Games played')}{tot('w', 'Wins')}
      </div>
      <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Per game (min. {minG})</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {per('gs', 'Game Score')}{per('pts', 'Points')}{per('reb', 'Rebounds')}{per('ast', 'Assists')}{per('stl', 'Steals')}{per('blk', 'Blocks')}
      </div>
      <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Shooting</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {board(`FG% (min. ${minFG} FGA)`, rows.filter((a) => a.fga >= minFG).sort((a, b) => b.fgm / b.fga - a.fgm / a.fga).slice(0, 10), (a) => `${((100 * a.fgm) / a.fga).toFixed(1)}%`)}
        {board(`3P% (min. ${min3} 3PA)`, rows.filter((a) => a.tpa >= min3).sort((a, b) => b.tpm / b.tpa - a.tpm / a.tpa).slice(0, 10), (a) => `${((100 * a.tpm) / a.tpa).toFixed(1)}%`)}
      </div>
    </div>
  );
}

function board<T extends { n: string; team: string; gp: number; seasons: SeasonKey[] }>(title: string, list: T[], val: (a: T) => string) {
  return (
    <Card key={title}>
      <h3 className="font-display text-lg font-bold uppercase">{title}</h3>
      <ol className="mt-2 space-y-1">
        {list.map((a, i) => (
          <li key={a.n} className="grid grid-cols-[1.25rem_1fr_auto] items-baseline gap-2 text-sm">
            <span className="nums text-xs text-muted">{i + 1}</span>
            <span>
              <PlayerLink name={a.n} season={a.seasons[a.seasons.length - 1] || CURRENT} />
              <span className="block text-[11px] text-muted">{shortTeam(a.team)} · {a.gp} GP · {a.seasons.map((s) => 'S' + s.slice(1)).join('+')}</span>
            </span>
            <span className="nums font-mono font-semibold">{val(a)}</span>
          </li>
        ))}
        {!list.length && <li className="text-sm text-muted">Not enough games yet.</li>}
      </ol>
    </Card>
  );
}

const MOVES_PAGE = 20;

export function Moves({ tab = 'transactions' }: { tab?: string }) {
  return tab === 'free-agents' ? <FreeAgents /> : <Transactions />;
}

function Transactions() {
  const { consts, live } = useLeague();
  const { season } = useRoute();
  const userTeam = useThemeTeam();
  const [team, setTeam] = useState('All');
  const [shown, setShown] = useState(MOVES_PAGE);
  const head = <>
    <PageHead kicker="League" title="Moves" sub={live ? 'Every signing, trade and release, newest first.' : 'Every signing, trade and release, newest first. Times are Eastern.'} />
    <PageTabs view="league-moves" tab="transactions" label="Moves" />
  </>;
  if (season === 's1') return <div>{head}<Empty>The transaction log starts in the Season 2 offseason.</Empty></div>;
  const teams = ['All', ...new Set(consts.TX.map((t) => t.team))];
  const rows = recentMoves(consts.TX).filter((t) => team === 'All' || t.team === team);
  const more = rows.length - shown;
  return (
    <div>
      {head}
      <div className="mb-3 flex flex-wrap gap-2">
        {teams.map((t) => (
          <button key={t} type="button" aria-pressed={team === t} className={`hit rounded-full border px-3 py-1 text-xs font-semibold ${teamPillClass(t, team === t, userTeam)}`} onClick={() => { setTeam(t); setShown(MOVES_PAGE); }}>{t === 'All' ? 'All' : shortTeam(t)}</button>
        ))}
      </div>
      <ol className="space-y-2">
        {rows.slice(0, shown).map((t, i) => (
          <li key={t.d + i} className="grid grid-cols-[auto_1fr] gap-3 rounded-lg border border-accent/35 bg-panel px-3 py-2">
            <span className={`h-fit rounded px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${tone(t.type)}`}>{t.type}</span>
            <span className="min-w-0">
              <span className="text-[11px] text-muted">{t.d} · {t.team}</span>
              <span className="mt-0.5 block break-words text-sm font-semibold">{t.who.join(', ')}</span>
              {t.note && <span className="mt-0.5 block text-sm text-muted">{t.note}</span>}
            </span>
          </li>
        ))}
      </ol>
      {more > 0 && (
        <button type="button" className="hit mt-3 rounded-md border border-line px-3 py-1.5 text-sm font-semibold" onClick={() => setShown((n) => n + MOVES_PAGE)}>
          Show {Math.min(MOVES_PAGE, more)} more · {more} older
        </button>
      )}
    </div>
  );
}

function tone(type: string) {
  const t = type.toLowerCase();
  if (['signed', 're-signed', 'extension', 'un-retired'].includes(t)) return 'bg-good/15 text-good';
  if (['waived', 'released', 'cut', 'retired'].includes(t)) return 'bg-bad/15 text-bad';
  if (t === 'trade') return 'bg-soft text-accent';
  return 'bg-bg text-muted';
}

