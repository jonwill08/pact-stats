import { recentMoves } from '../lib/recentMoves';
import { useMemo, useState } from 'react';
import { CURRENT, SEASONS, SEASON_NAME, prevSeason, type Contract, type SeasonKey, type TaggedGame } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { awardsHash, newsHash, trophyHash, viewHash, type AwardTab } from '../lib/hash';
import { AwardRaces } from './AwardRaces';
import { awardHonorLeaders, defaultAwardTab } from '../lib/awardRaces';
import { CHAMPION } from '../lib/awards';
import { career, tagGames } from '../lib/career';
import { cx, fmt, shortTeam } from '../lib/format';
import { SeasonRosterCard } from '../components/SeasonRosterCard';
import { Card, Empty, PageHead, PlayerLink, Rich, Seg, TeamLink, teamPillClass } from '../components/ui';
import { useThemeTeam } from '../data/TeamTheme';
import { publishedOffice } from '../lib/frontOffice';


function SeasonAwardRecord({ season }: { season: SeasonKey }) {
  const previous = prevSeason(season);
  return <Empty>
    {SEASON_NAME[season]} official awards have not been recorded.
    {previous && <> Browse <a className="text-accent" href={awardsHash(previous, 'official')}>{SEASON_NAME[previous]} official winners</a>.</>}
  </Empty>;
}

export function Awards() {
  const { consts, seasons } = useLeague();
  const route = useRoute();
  const season = route.season;
  const tab = (route.kind === 'view' ? route.awardTab : undefined) ?? defaultAwardTab(season, seasons[season]);
  const tabs: { id: AwardTab; label: string }[] = [
    { id: 'races', label: 'Award Races' },
    { id: 'official', label: 'Official Awards' },
    { id: 'all-time', label: 'All-Time Leaders' },
  ];
  return <div className="min-w-0">
    <PageHead kicker="League" title="Awards Center" sub="Follow the races, revisit official winners, and explore career honors.">
      <a href={newsHash(season, 'award')} className="hit rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-accent">Award coverage →</a>
    </PageHead>
    <nav aria-label="Awards Center" className="mb-4 flex flex-wrap gap-1 rounded-md border border-line bg-elev p-1">
      {tabs.map(t => <a key={t.id} href={awardsHash(season, t.id)} aria-current={tab === t.id ? 'page' : undefined} className={cx('hit flex-1 whitespace-nowrap rounded px-3 py-2 text-center text-sm font-semibold', tab === t.id ? 'bg-accent text-ink' : 'text-muted hover:text-fg')}>{t.label}</a>)}
    </nav>
    {tab === 'races' ? <AwardRaces key={season} /> : tab === 'official' ? <OfficialAwards /> : <Card>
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

function OfficialAwards() {
  const { consts } = useLeague();
  const { season } = useRoute();
  if (season !== 's1' && season !== 's2' && season !== 's3') {
    return <SeasonAwardRecord season={season} />;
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
      <PageHead kicker="League" title="All-time leaders" sub={`All seasons · ${games.length} ${phase === 'po' ? 'playoff ' : phase === 'reg' ? 'regular-season ' : ''}games. Graded-out games count as zeros.`} />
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

export function Rosters() {
  const { seasons, consts, live } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  if (season === 's4') {
    const posted=consts.CONTRACTS4;
    return <div>
      <PageHead kicker="League" title="Season 4 rosters" sub={live?'Current league database · Revision '+live.revision:'Posted contracts · Includes players before their first game'}>
        <a className="hit font-bold text-accent" href="#s4-league-contracts">Contract books →</a>
      </PageHead>
      {!posted.length&&<Empty>No Season 4 sheets posted yet.</Empty>}
      <div className="grid gap-4 md:grid-cols-2">
        {posted.map(sheet=><SeasonRosterCard key={sheet.team} sheet={sheet}/>)}
      </div>
      <p className="mt-3 text-xs text-muted">Listed roster and posted token totals are advisory; disputed contracts stay flagged until the commissioner resolves them.</p>
    </div>;
  }
  if (season === 's3') {
    return (
      <div>
        <PageHead kicker="League" title="Rosters" sub="Season 3 contracts, captain first. Players marked released or cut are left off. “Played” is who has actually appeared in a box score." />
        <div className="grid gap-3 md:grid-cols-2">
          {consts.CONTRACTS3.map((c) => {
            const cap = consts.CAPT3[c.team];
            const names = c.rows.filter((r) => r[1] && !String(r[0]).startsWith('Gone') && !String(r[0]).startsWith('Released') && !String(r[0]).startsWith('Cut'));
            const played = data.players.filter((p) => p.team === c.team);
            return (
              <Card key={c.team}>
                <h2 className="font-display text-xl font-bold uppercase"><TeamLink team={c.team} /></h2>
                <p className="text-xs text-muted">{c.note} · {c.used ?? '—'}/{c.cap ?? '—'} tokens</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {cap && <li><PlayerLink name={cap} /> <span className="text-xs text-muted">Captain</span></li>}
                  {names.filter((r) => r[1] !== cap).map((r) => (
                    <li key={r[0] + r[1]}>
                      {r[1] ? <PlayerLink name={r[1]} /> : r[0]}
                      <span className="ml-2 text-xs text-muted">{r[3] || r[2]}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Played</p>
                <p className="text-xs text-muted">{played.map((p) => p.player).join(', ') || 'Nobody yet.'}</p>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }
  const groups = data.standings.map((t) => ({
    team: t.team,
    players: data.players.filter((p) => p.team === t.team).sort((a, b) => (b.gs || 0) - (a.gs || 0)),
  }));
  return (
    <div>
      <PageHead kicker="League" title="Rosters" sub={`${SEASON_NAME[season]} players by the team they played the most games for.`} />
      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.team}>
            <h2 className="font-display text-xl font-bold uppercase"><TeamLink team={g.team} /></h2>
            <ul className="mt-2 space-y-1 text-sm">
              {g.players.map((p) => (
                <li key={p.player} className="flex justify-between gap-2"><PlayerLink name={p.player} /><span className="nums text-muted">{fmt(p.gs)} GmSc</span></li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}

function ContractBook({ book, season, linkTeams = true }: { book: Contract[]; season: SeasonKey; linkTeams?: boolean }) {
  const { frontOffice } = useLeague();
  const board = useMemo(() => publishedOffice(season, frontOffice, import.meta.env.VITE_PACT_LIVE === '1'), [season, frontOffice]);
  const values = useMemo(() => {
    const map = new Map<string, string>();
    for (const card of board.cards) {
      for (const v of card.qualifiedValues) map.set(card.team + '|' + v.player.toLowerCase(), fmt(v.perYear) + ' GS / yr');
    }
    return map;
  }, [board]);
  return (
    <div className="grid gap-3">
      {book.map((c) => (
        <Card key={c.team}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-bold uppercase">{linkTeams ? <TeamLink team={c.team} season={season} /> : c.team.replace(/^Team /, '')}</h2>
            <span className="nums text-sm font-semibold">{c.used ?? '—'}/{c.cap ?? '—'} tokens</span>
          </div>
          {c.note && <p className="text-xs text-muted">{c.note}</p>}
          <div className="scroll-table mt-2">
            <table>
              <thead><tr><th>Name</th><th>Posted</th><th>Years</th><th>Check</th></tr></thead>
              <tbody>
                {c.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r[1] ? <PlayerLink name={r[1]} season={season} /> : r[0]}{r[1] && r[0] !== r[1] ? <span className="ml-1 text-[11px] font-normal text-muted">{r[0]}</span> : null}</td>
                    <td className="!text-left font-normal">{r[2]}</td>
                    <td>{r[3] || '–'}{!board.cards.length || /^(gone|cut|released|waived)$/i.test((r[0] || '').trim()) ? null : values.get(c.team + '|' + (r[1] || '').toLowerCase()) ? <span className="ml-1 text-[11px] font-normal text-muted">{values.get(c.team + '|' + (r[1] || '').toLowerCase())}</span> : <span className="ml-1 text-[11px] font-normal text-muted">Not graded</span>}</td>
                    <td className={cx('!whitespace-normal !text-left font-normal', r[4] === 'ok' ? 'text-good' : r[4] === 'bad' ? 'text-bad' : 'text-accent')}><div className="w-max min-w-[14rem] max-w-[30rem] whitespace-normal leading-snug">{r[5] || r[4]}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {c.fix && <p className="mt-2 text-sm text-muted">{c.fix}</p>}
        </Card>
      ))}
    </div>
  );
}

function ContractRules() {
  const { consts } = useLeague();
  return (
    <>
      <h2 className="mb-2 mt-8 font-display text-2xl font-bold uppercase">Contract rules</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {consts.CRULES.map((rule) => (
          <Card key={String(rule[0])}>
            <h3 className="font-display text-lg font-bold uppercase">{String(rule[0])}</h3>
            <Rich html={String(rule[1] || '')} />
          </Card>
        ))}
      </div>
    </>
  );
}

export function Contracts() {
  const { consts, live } = useLeague();
  const { season } = useRoute();
  if (season === 's1') return <div><PageHead kicker="League" title="Contracts" /><Empty>Contract posts start with the Season 2 offseason. Switch to S2 or S3.</Empty></div>;
  if (season !== 's2' && season !== 's3') {
    // Season 4 sheets come in team by team before the season starts. Teams that haven't posted yet are listed
    // with a link to the offseason projection, which works them out from the Season 3 book.
    const posted = consts.CONTRACTS4;
    const waiting = live ? [] : consts.CONTRACTS3.map((c) => c.team).filter((t) => !posted.some((c) => c.team === t));
    return (
      <div>
        <PageHead
          kicker="League"
          title={SEASON_NAME[season] + ' contracts'}
          sub={live ? "Current terms and token usage by team" : `Pre-season sheets as each team posts them, checked against the Season 3 book and the written rules. ${posted.length} of ${posted.length + waiting.length} teams have posted.`}
        />
        {posted.length > 0 ? <ContractBook book={posted} season={season} linkTeams={false} /> : <Empty>No team has posted a Season 4 sheet yet.</Empty>}
        {waiting.length > 0 && (
          <Card className="mt-3">
            <h2 className="font-display text-lg font-bold uppercase">Not posted yet</h2>
            <p className="mt-1 text-sm">{waiting.map((t) => t.replace(/^Team /, '')).join(' · ')}</p>
            <p className="mt-2 text-sm text-muted">
              Until they post, the <a className="font-semibold text-accent" href={viewHash('s3', 'league-offseason')}>offseason projection</a> works out their Season 4 contracts from the <a className="font-semibold text-accent" href={viewHash('s3', 'league-contracts')}>Season 3 sheets</a>.
            </p>
          </Card>
        )}
        <ContractRules />
      </div>
    );
  }
  const book = season === 's2' ? consts.CONTRACTS : consts.CONTRACTS3;
  return (
    <div>
      <PageHead kicker="League" title={season === 's3' ? 'Season 3 contracts' : 'Season 2 contracts'} sub={season === 's3' ? 'Offseason posts, checked against the written rules. Years left are what count, because the year just played comes back.' : 'Every deal posted in the contract channels, checked against the token rules.'} />
      <ContractBook book={book} season={season} />
      <ContractRules />
    </div>
  );
}

export function Transactions() {
  const { consts, live } = useLeague();
  const { season } = useRoute();
  const userTeam = useThemeTeam();
  const [team, setTeam] = useState('All');
  if (season === 's1') return <div><PageHead kicker="League" title="Transactions" /><Empty>The transaction log starts in the Season 2 offseason.</Empty></div>;
  const teams = ['All', ...new Set(consts.TX.map((t) => t.team))];
  const rows = recentMoves(consts.TX).filter((t) => team === 'All' || t.team === team);
  return (
    <div>
      <PageHead kicker="League" title="Transactions" sub={live ? "Published moves · newest dated first; same-day sequence may be approximate." : "Offseason moves from the league Discord, newest first. Times are Eastern."} />
      <div className="mb-3 flex flex-wrap gap-2">
        {teams.map((t) => (
          <button key={t} type="button" className={`hit rounded-full border px-3 py-1 text-xs font-semibold ${teamPillClass(t, team === t, userTeam)}`} onClick={() => setTeam(t)}>{t === 'All' ? 'All' : shortTeam(t)}</button>
        ))}
      </div>
      <ol className="space-y-2">
        {rows.map((t, i) => (
          <li key={t.d + i} className="grid grid-cols-[auto_1fr] gap-3 rounded-lg border border-accent/35 bg-panel px-3 py-2">
            <span className={`h-fit rounded px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${tone(t.type)}`}>{t.type}</span>
            <span>
              <span className="text-[11px] text-muted">{t.d} · {t.team}</span>
              <span className="mt-0.5 block text-sm font-semibold">{t.who.join(', ')}</span>
              {t.note && <span className="mt-0.5 block text-sm text-muted">{t.note}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function tone(type: string) {
  const t = type.toLowerCase();
  if (['signed', 're-signed', 'extension', 'un-retired'].includes(t)) return 'bg-good/15 text-good';
  if (['waived', 'released', 'retired'].includes(t)) return 'bg-bad/15 text-bad';
  if (t === 'trade') return 'bg-soft text-accent';
  return 'bg-bg text-muted';
}

