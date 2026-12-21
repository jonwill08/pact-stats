import rules from '../data/rules.json';
import { useMyPactAuth } from '../data/MyPactAuth';
import {captainTeam,deskKey,readDeskList,writeDeskList,isSavedTrade} from '../lib/captainDesk';
import { CHAMPION } from '../lib/awards';
import { useMemo, useState } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { shortTeam } from '../lib/format';
import { TeamMark } from '../components/ui';
import { emptyPair, locked, readTrade, simulate, tradeSource, tradeHash, bookVersion, type TradeTeam, type Pair } from '../lib/trades';

const messages: Record<string, string> = {
  roster_under: 'Below the four-player minimum', roster_over: 'Above the six-player limit',
  over_cap: 'Over the token cap', starter_limit: 'More than three guaranteed starters',
  player_option_limit: 'More than two player options', team_option_limit: 'More than one team option',
  ntc_limit: 'More than two no-trade clauses', reserve_limit: 'More than two reserves',
  team_option_years: 'Team option requires a one-year deal',
  player_option_ineligible: 'Check player option eligibility', pending_prior_option: 'Prior option ruling pending',
  pending_resign: 'Re-sign ruling pending', unverified_identity: 'Unverified gamertag',
  sheet_warning: 'Contract sheet flag', unknown_years: 'Unknown contract length',
  rookie_not_reserve: 'Check reserve eligibility', cap_mismatch: 'Check title bonus',
  posted_used_mismatch: 'Posted budget differs from contract years',
  unknown_clauses:'Contract clauses are incomplete', pending_roster_status:'Roster status needs commissioner review',
  resign_limit:'More than one confirmed re-signing',
};

export function TradeMachine() {
  const { consts, live, liveStale } = useLeague();
  const route=useRoute();
  const liveMode=import.meta.env.VITE_PACT_LIVE==='1';
  const book=useMemo(()=>tradeSource(consts.CONTRACTS4,consts.CAPT3,liveMode,live,liveStale),[consts,liveMode,live,liveStale]);
  if(route.season!=='s4'||!book||book.length<2)return <section className="rounded-xl border border-line bg-panel p-6">
    <h1 className="font-display text-3xl font-bold uppercase">Trade Machine</h1>
    <p className="my-3">Simulation paused until current contract terms can be verified. {liveStale?'Live updates are delayed.':''}</p>
    <a className="font-bold text-accent" href="#s4-league-contracts">View contracts →</a>
  </section>;
  return <TradeWorkspace key={bookVersion(book)} book={book} revision={live?.revision}/>;
}
function TradeWorkspace({book,revision}:{book:TradeTeam[];revision?:number}){
  const {consts,seasons}=useLeague();
  // The address bar is updated without navigation while editing. Re-read it
  // when a revision remounts this workspace rather than reusing stale row indices.
  const [pair,setPair]=useState<Pair|null>(()=>readTrade(window.location.hash,book));
  const [copy,setCopy]=useState('');
  const {profile}=useMyPactAuth();
  const captain=captainTeam(profile);
  const adminView=profile?.is_admin===true;
  const [saveStatus,setSaveStatus]=useState('');
  if(!pair)return <section className="rounded-xl border border-line bg-panel p-6">
    <h1 className="font-display text-3xl font-bold uppercase">Trade Machine</h1>
    <p className="my-3" role="status">This scenario is outdated or invalid. League terms or the live revision changed. Start again with current contracts.</p>
    <button className="hit rounded-lg bg-navy px-4 py-2 font-bold text-white" onClick={()=>{setPair(emptyPair());history.replaceState(history.state,'','#s4-league-trade');}}>Start over</button>
  </section>;
  const context = {
    titles: Object.values(CHAMPION).reduce<Record<string, number>>((titles, team) => {
      if (team) titles[team] = (titles[team] ?? 0) + 1;
      return titles;
    }, {}),
    award_names: [...consts.AW.filter(a => a.name !== 'Champions').flatMap(a => a.players.map(p => p[0])),
      ...[...consts.AW2O, ...consts.AW3O].filter(a => !a.pending).flatMap(a => a.w ?? [])],
    box_players: Object.values(seasons).flatMap(s => [...s.players, ...s.po_players].map(p => p.player)),
    aliases: {},
  };
  const sides = simulate(book, pair, context);
  const count = pair[0].out.length + pair[1].out.length;
  const update = (next: Pair) => {
    setPair(next);
    setCopy('');
    setSaveStatus('');
    history.replaceState(history.state, '', tradeHash(book, next));
  };
  const share = async () => {
    const url = new URL(tradeHash(book, pair), location.href).href;
    try { await navigator.clipboard.writeText(url); setCopy('Copied'); }
    catch { setCopy(url); }
  };

  const saveTeam=captain||(adminView?book[pair[0].team]?.team||'':'');
  const canSave=!!profile&&!!saveTeam&&(adminView||pair.some(p=>book[p.team].team===captain&&(revision==null||book[p.team].captain?.toLowerCase()===profile.gamertag?.toLowerCase())));
  const saveScenario=()=>{
    if(!profile||!canSave||!count)return;
    const hash=tradeHash(book,pair);
    const label=sides.map(s=>shortTeam(s.team.team)+' receives '+(s.incoming.map(p=>p.gamertag).join(', ')||'no players')).join(' / ');
    const teams=adminView&&!captain?[...new Set(pair.map(side=>book[side.team].team))]:[saveTeam];
    const saved=teams.every(team=>{
      const key=deskKey(profile.user_id,team,'trades');
      const list=readDeskList(key,isSavedTrade);
      return writeDeskList(key,[{hash,label:label.slice(0,500)},...list.filter(s=>s.hash!==hash)]);
    });
    setSaveStatus(saved?'Scenario saved on this device':'Could not save scenario');
  };
  return <div className="grid gap-5">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="kicker">Season 4 · Front office{revision!=null?' · Revision '+revision:''}</p>
        <h1 className="font-display text-4xl font-extrabold uppercase italic sm:text-5xl">Trade Machine</h1>
        <p className="mt-1 text-sm text-muted">Pick two teams and select the players each sends. Simulations leave league records unchanged.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {canSave&&<button className="hit rounded-lg border border-line px-4 py-2 text-sm font-bold disabled:opacity-50" disabled={!count} onClick={saveScenario}>Save scenario</button>}
        <button className="hit rounded-lg border border-line px-4 py-2 text-sm font-bold" onClick={() => update(emptyPair())}>Reset</button>
        <button className="hit rounded-lg bg-baby px-4 py-2 text-sm font-bold text-navy disabled:opacity-50" disabled={!count} onClick={share}>
          {copy === 'Copied' ? 'Copied' : 'Copy trade link'}
        </button>
      </div>
    </div>
    {saveStatus&&<p role="status" className="text-sm text-muted">{saveStatus}</p>}
    {copy && copy !== 'Copied' && <input aria-label="Trade link" className="w-full rounded border border-line bg-panel p-2" readOnly value={copy} onFocus={e => e.target.select()} />}
    <div aria-live="polite" className="grid gap-4 rounded-xl border border-accent/40 bg-soft p-4 sm:grid-cols-2">
      {sides.map(({ team, incoming, after }) => <div key={team.team} className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="kicker">{shortTeam(team.team)} receives</span>
          <span className={after.remaining != null && after.remaining < 0 ? 'font-bold text-bad' : 'font-bold text-accent'}>{after.remaining ?? '—'} tokens left</span>
        </div>
        <p className="mt-1 break-words font-semibold">{incoming.map(p => p.gamertag).join(', ') || 'No players selected'}</p>
      </div>)}
    </div>
    <div className="grid items-start gap-4 md:grid-cols-2">
      {sides.map(({ team, before, after, outgoing }, i) => {
        const pick = pair[i];
        const previous = new Set(before.findings.map(f => f.code + ':' + f.player));
        const issues = after.findings.filter(f => f.code !== 'alias_matched');
        const clauses = outgoing.filter(p => p.no_trade);
        return <section key={i} className="min-w-0 overflow-hidden rounded-xl border border-line bg-panel shadow-card">
          <div className="flex items-center gap-3 px-4 pt-4">
            <TeamMark team={team.team} className="h-11 w-11" />
            <select aria-label={i ? 'Second team' : 'First team'} className="min-w-0 flex-1 rounded-lg border border-line bg-panel px-3 py-2 font-display text-xl font-bold uppercase"
              value={pick.team} onChange={e => {
                const next: Pair = [...pair];
                next[i] = { team: Number(e.target.value), out: [] };
                update(next);
              }}>
              {book.map((t, j) => <option key={t.team} value={j} disabled={pair[1-i].team === j}>{t.team}</option>)}
            </select>
          </div>
          <p className="px-4 pt-2 text-xs text-muted">Posted budget: {team.used??'—'} / {team.cap??'—'} · Projections use recorded guaranteed years.</p>
          <div className="grid grid-cols-3 gap-1 px-4 py-4">
            {[
              ['Tokens used', before.used, after.used, after.cap],
              ['Roster', before.roster, after.roster, rules.rosterMax],
              ['Starters', before.starters, after.starters, rules.starterMax],
              ['Player options', before.playerOptions, after.playerOptions, rules.playerOptionMax],
              ['Team options', before.teamOptions, after.teamOptions, rules.teamOptionMax],
              ['No-trade', before.ntcs, after.ntcs, rules.noTradeMax],
            ].map(([label, from, to, limit]) => <div key={label} className="py-1">
              <div className="text-xs text-muted">{label}</div>
              <div className="nums font-display text-lg font-bold"><span className="text-muted">{from ?? '—'} → </span>
                <span className={Number(to) > Number(limit) ? 'text-bad' : 'text-accent'}>{to ?? '—'}</span> / {limit}</div>
            </div>)}
          </div>
          <div className="flex justify-between bg-soft px-4 py-2 text-xs font-bold uppercase tracking-wide">
            <span>{shortTeam(team.team)} sends</span><span>{pick.out.length} selected</span>
          </div>
          {team.contracts.map((row, n) => {
            const selected = pick.out.includes(n);
            const reason = locked(team, row);
            return <label key={n} className={'flex items-center gap-3 border-b border-line px-4 py-3 ' + (reason ? 'cursor-not-allowed text-muted' : selected ? 'cursor-pointer bg-soft' : 'cursor-pointer hover:bg-soft')}>
              <input type="checkbox" disabled={!!reason} checked={selected} className="h-4 w-4 shrink-0 accent-[var(--accent)]" onChange={() => {
                const next: Pair = [...pair];
                next[i] = { ...pick, out: selected ? pick.out.filter(x => x !== n) : [...pick.out, n] };
                update(next);
              }} />
              <span className="min-w-0 flex-1 break-words text-sm font-bold">{row.gamertag || row.display || 'Unverified player'}
                <span className="block text-xs font-normal text-muted">{[reason, row.no_trade && 'No-trade clause', row.deal?.split(' · signed')[0]].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="text-sm font-semibold">{row.years_left ?? '?'} yr{row.years_left === 1 ? '' : 's'}</span>
            </label>;
          })}
          <div className="p-4 text-sm">
            {clauses.map(p => <p key={p.gamertag} className="mb-2 font-semibold text-bad">{p.gamertag} has a no-trade clause. Confirm consent before proceeding.</p>)}
            {issues.length ? <details open={issues.some(f => !previous.has(f.code + ':' + f.player))}>
              <summary className="cursor-pointer font-semibold">{issues.length} review item{issues.length === 1 ? '' : 's'}</summary>
              <ul className="mt-2 space-y-1">{issues.map((f, j) => <li key={j}>
                <strong className="text-accent">{previous.has(f.code + ':' + f.player) ? 'Existing' : 'New'} · </strong>
                {messages[f.code] ?? f.code.replaceAll('_', ' ')}
                {f.player && team.contracts.concat(sides[i].incoming).some(p => p.gamertag === f.player) ? ' · ' + f.player : ''}
              </li>)}</ul>
            </details> : <p className="text-muted">No roster or contract flags found.</p>}
          </div>
        </section>;
      })}
    </div>
    <p className="text-xs text-muted">Advisory only. Unknown terms are not treated as confirmed; recorded review items still require the commissioner. Limits exclude captains from roster and token totals. Unverified players count toward team totals but cannot be selected. The commissioner decides disputed terms.</p>
  </div>;
}
