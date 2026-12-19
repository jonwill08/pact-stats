import { useMemo, useState } from 'react';
import { CURRENT, SEASONS, SEASON_NAME, prevSeason, seasonsThroughKey, type Contract, type SeasonKey, type TaggedGame } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { viewHash } from '../lib/hash';
import { awardRace, CHAMPION, gamesBeforeWeek, snapshotSeason, withMovement, type RankMove } from '../lib/awards';
import { career, tagGames } from '../lib/career';
import { cx, fmt, shortTeam } from '../lib/format';
import { deskRoster } from '../lib/captainDesk';
import rules from '../data/rules.json';
import { qualifyMin } from '../lib/standings';
import { Card, Empty, PageHead, PlayerLink, Rich, Seg, TeamLink, TeamMark } from '../components/ui';

/** Award race for Season 4 and later: the same stat projections as Season 3, against the previous season. */
function SeasonAwardRace({ season }: { season: SeasonKey }) {
  const { seasons } = useLeague();
  const data = seasons[season];
  const prev = prevSeason(season) ?? 's1';
  const before = seasonsThroughKey(prev);
  if (!data.games.some((g) => !g.playoff)) {
    return (
      <div>
        <PageHead kicker="League" title={SEASON_NAME[season] + ' awards'} />
        <Empty>No {SEASON_NAME[season]} games yet. The award race starts once regular-season games are logged.</Empty>
      </div>
    );
  }
  const qa = qualifyMin(data);
  const qp = qualifyMin(seasons[prev]);
  const prior = new Set<string>();
  for (const k of before) for (const g of seasons[k].games) for (const sd of g.sides) for (const p of sd.players) prior.add(p.p);
  const now = awardRace(data, seasons[prev], prior, qa, qp);
  const early = gamesBeforeWeek(data.games);
  const snap = snapshotSeason(early);
  const cards = withMovement(now, awardRace(snap, seasons[prev], prior, qualifyMin(snap), qp));
  const ng = data.games.filter((g) => !g.playoff).length;
  return (
    <div className="min-w-0">
      <PageHead
        kicker="League"
        title={data.final ? SEASON_NAME[season] + ' final award projections' : SEASON_NAME[season] + ' award race'}
        sub={'Stat projections from ' + ng + ' regular-season games. Only qualified players (' + qa + '+ games). These are not the league vote.'}
      />
      <div className="grid gap-3 md:grid-cols-2">
        {cards.map((c) => (
          <Card key={c.title}>
            <h2 className="min-w-0 font-display text-lg font-bold uppercase">{c.title}</h2>
            <p className="mt-1 text-xs text-muted">{c.how}</p>
            <ol className="mt-2 space-y-2">
              {c.rows.map((r, i) => (
                <li key={r.name + i} className="flex min-w-0 items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <PlayerLink name={r.name} className="min-w-0 truncate" />
                    <span className="block truncate text-xs text-muted">{r.sub}</span>
                  </span>
                  <span className="nums shrink-0 font-mono font-semibold">{r.value}</span>
                </li>
              ))}
              {!c.rows.length && <li className="text-sm text-muted">Nobody qualifies yet.</li>}
            </ol>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function Awards() {
  const { seasons, consts } = useLeague();
  const { season } = useRoute();
  if (season !== 's1' && season !== 's2' && season !== 's3') {
    // Season 4 and later: stat projections while the season runs. Official results get added when the league votes.
    return <SeasonAwardRace season={season} />;
  }
  if (season === 's3') {
    const qa = qualifyMin(seasons.s3);
    const qp = qualifyMin(seasons.s2);
    const prior = new Set<string>();
    for (const g of [...seasons.s1.games, ...seasons.s2.games]) for (const s of g.sides) for (const p of s.players) prior.add(p.p);
    const now = awardRace(seasons.s3, seasons.s2, prior, qa, qp);
    const early = gamesBeforeWeek(seasons.s3.games);
    const snap = snapshotSeason(early);
    const cards = withMovement(now, awardRace(snap, seasons.s2, prior, qualifyMin(snap), qp));
    const ng = seasons.s3.games.filter((g) => !g.playoff).length;
    const official = consts.AW3O.filter((a) => !a.pending);
    return (
      <div className="min-w-0">
        {official.length > 0 ? (
          <>
            <PageHead
              kicker="League"
              title="Season 3 awards"
              sub="Official results. Voted by a blind panel of five AI models (Claude, ChatGPT, DeepSeek, Grok and Gemini), one ballot each, from an anonymized regular-season stat sheet without matchup-based defensive stats. MVP points 10-7-5-3-1, other awards 5-3-1."
            />
            {CHAMPION.s3 && (
              <Card className="mb-3 border-gold">
                <h2 className="font-display text-lg font-bold uppercase">Champions</h2>
                <p className="mt-2 font-display text-3xl font-extrabold uppercase text-gold">{CHAMPION.s3}</p>
              </Card>
            )}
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
            <h2 className="mb-1 mt-8 font-display text-lg font-bold uppercase">Final stat projections</h2>
            <p className="mb-3 text-xs text-muted">{`The site's formula picks from the complete regular season (${ng} games, ${qa}+ games to qualify), kept for comparison. They are not the vote.`}</p>
          </>
        ) : (
          <PageHead
            kicker="League"
            title={seasons.s3.final ? 'Season 3 final award projections' : 'Season 3 award race'}
            sub={seasons.s3.final
              ? `Final projections from the complete regular season (${ng} games). Only qualified players (${qa}+ games). These are stat projections, not the league vote: official Season 3 awards haven’t been announced. Arrows compare to a week before the end. Official Season 1 and 2 awards are on those seasons.`
              : `Where the awards would land if the season ended today, from ${ng} games. Only qualified players (${qa}+ games). Arrows compare to a week ago. These are stat projections, not the league vote. Official Season 1 and 2 awards are on those seasons.`}
          />
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {cards.map((c) => (
            <Card key={c.title}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="min-w-0 font-display text-lg font-bold uppercase">{c.title}</h2>
                {seasons.s3.final
                  ? <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">Final projection</span>
                  : <span className="shrink-0 rounded-full bg-bad px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Live</span>}
              </div>
              <p className="mt-1 text-xs text-muted">{c.how}</p>
              <ol className="mt-2 space-y-2">
                {c.rows.map((r, i) => (
                  <li key={r.name + i} className="flex min-w-0 items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <PlayerLink name={r.name} className="min-w-0 truncate" />
                        {r.move && <MoveMark move={r.move} />}
                      </span>
                      <span className="block truncate text-xs text-muted">{r.sub}</span>
                    </span>
                    <span className="nums shrink-0 font-mono font-semibold">{r.value}</span>
                  </li>
                ))}
                {!c.rows.length && <li className="text-sm text-muted">Nobody qualifies yet.</li>}
              </ol>
            </Card>
          ))}
        </div>
      </div>
    );
  }
  if (season === 's1') {
    return (
      <div>
        <PageHead kicker="League" title="Season 1 awards" sub="Final results, voted by the league." />
        <div className="grid gap-3 md:grid-cols-2">
          {consts.AW.map((a) => (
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
      <PageHead kicker="League" title="Season 2 awards" sub="Voted by the league. Team EJ won the title." />
      <Card className="mb-3 border-gold">
        <h2 className="font-display text-lg font-bold uppercase">Champions</h2>
        <p className="mt-2 font-display text-3xl font-extrabold uppercase text-gold">{CHAMPION.s2}</p>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        {consts.AW2O.map((a) => (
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
    const lastPlayed=(tag:string)=>SEASONS.slice().reverse().find(k=>seasons[k].players.some(p=>p.player===tag)||seasons[k].po_players.some(p=>p.player===tag));
    return <div>
      <PageHead kicker="League" title="Season 4 rosters" sub={live?'Current league database · Revision '+live.revision:'Posted contracts · Includes players before their first game'}>
        <a className="hit font-bold text-accent" href="#s4-league-contracts">Contract books →</a>
      </PageHead>
      {!posted.length&&<Empty>No Season 4 sheets posted yet.</Empty>}
      <div className="grid gap-4 md:grid-cols-2">
        {posted.map(sheet=>{
          const current=live?.teams.find(t=>t.name===sheet.team);
          const captain=live?(current?.captain_gamertag??''):consts.CAPT3[sheet.team]??'';
          const roster=deskRoster(sheet,captain,live,current?.id);
          const listed=roster.filter(r=>!r.benched).length;
          const remaining=sheet.cap!=null&&sheet.used!=null?sheet.cap-sheet.used:null;
          const capSeason=captain&&lastPlayed(captain);
          return <Card key={sheet.team}>
            <div className="flex items-center gap-3"><TeamMark team={sheet.team} className="h-12 w-12 shrink-0"/><div className="min-w-0 flex-1"><h2 className="font-display text-2xl font-extrabold uppercase">{sheet.team}</h2><p className="text-xs text-muted">{captain?(capSeason?<PlayerLink name={captain} season={capSeason}/>:captain):'Captain unverified'} · Captain</p></div></div>
            <div className="my-3 grid grid-cols-2 gap-2 rounded-lg bg-soft p-3 text-center">
              <div><p className="text-xs text-muted">Roster listed · excludes captain</p><p className={'font-display text-2xl font-extrabold nums '+(listed>rules.rosterMax?'text-bad':'')}>{listed}/{rules.rosterMax}</p></div>
              <div><p className="text-xs text-muted">Tokens available</p><p className={'font-display text-2xl font-extrabold nums '+(remaining!=null&&remaining<0?'text-bad':'text-accent')}>{remaining??'–'}</p></div>
            </div>
            <ul className="divide-y divide-line">
              {roster.map((r,i)=>{
                const latest=r.tag?lastPlayed(r.tag):undefined;
                return <li className="flex justify-between gap-2 py-2.5 text-sm" key={i}>
                  <div className="min-w-0 break-words"><strong>{r.tag&&latest?<PlayerLink name={r.tag} season={latest}/>:r.name}</strong>{!r.tag&&<span className="ml-2 text-[10px] text-muted">Unverified</span>}
                  <p className="text-xs text-muted">{r.terms}</p>{r.benched&&<p className="text-xs text-muted">Commissioner benched · excluded from roster count</p>}{r.review&&<p className="text-xs font-semibold text-bad">Needs review</p>}</div>
                  <span className="shrink-0 text-xs font-semibold text-muted">{r.years==null?'Unknown':r.years+' yr'+(r.years===1?'':'s')}</span>
                </li>;
              })}
            </ul>
          </Card>;
        })}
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
                    <td>{r[3] || '–'}</td>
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
  const [team, setTeam] = useState('All');
  if (season === 's1') return <div><PageHead kicker="League" title="Transactions" /><Empty>The transaction log starts in the Season 2 offseason.</Empty></div>;
  const teams = ['All', ...new Set(consts.TX.map((t) => t.team))];
  const rows = consts.TX.slice().reverse().filter((t) => team === 'All' || t.team === team);
  return (
    <div>
      <PageHead kicker="League" title="Transactions" sub={live ? "Published moves · newest dated first; same-day sequence may be approximate." : "Offseason moves from the league Discord, newest first. Times are Eastern."} />
      <div className="mb-3 flex flex-wrap gap-2">
        {teams.map((t) => (
          <button key={t} type="button" className={`hit rounded-full border px-3 py-1 text-xs font-semibold ${team === t ? 'border-accent bg-accent text-ink' : 'border-line text-muted'}`} onClick={() => setTeam(t)}>{t === 'All' ? 'All' : shortTeam(t)}</button>
        ))}
      </div>
      <ol className="space-y-2">
        {rows.map((t, i) => (
          <li key={t.d + i} className="grid grid-cols-[auto_1fr] gap-3 rounded-lg border border-line bg-panel px-3 py-2">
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

function MoveMark({ move }: { move: RankMove }) {
  if (move.kind === 'new') {
    return <span className="shrink-0 rounded bg-accent px-1.5 py-px text-[10px] font-bold tracking-wider text-ink">NEW</span>;
  }
  if (move.kind === 'up') {
    return <span className="nums shrink-0 font-semibold text-good" aria-label={`Up ${move.spots}`}>▲{move.spots}</span>;
  }
  if (move.kind === 'down') {
    return <span className="nums shrink-0 font-semibold text-bad" aria-label={`Down ${move.spots}`}>▼{move.spots}</span>;
  }
  return <span className="shrink-0 text-muted" aria-label="No change">–</span>;
}

function tone(type: string) {
  const t = type.toLowerCase();
  if (['signed', 're-signed', 'extension', 'un-retired'].includes(t)) return 'bg-good/15 text-good';
  if (['waived', 'released', 'retired'].includes(t)) return 'bg-bad/15 text-bad';
  if (t === 'trade') return 'bg-soft text-accent';
  return 'bg-bg text-muted';
}
