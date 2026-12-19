import {useMemo,useState} from 'react';
import {useLeague} from '../data/LeagueContext';
import type {AccountProfile} from '../lib/myPactAccount';
import {captainTeam,deskRoster,teamDuos,deskKey,readDeskList,writeDeskList,isName,isSavedTrade} from '../lib/captainDesk';
import {TeamMark} from '../components/ui';
import {fmt,shortTeam} from '../lib/format';
import {SEASONS,SEASON_NAME} from '../types';
import {playerHash,teamHash,gameHash,viewHash} from '../lib/hash';
import {tagGames} from '../lib/career';
import {averages,freeAgentRows} from '../lib/freeAgents';
import {useFreeAgentPosts} from '../data/freeAgentPosts';
import {EMPTY_FA_FILTERS,displayNote,postFor,postLine,postMatches,type FaFilters} from '../lib/freeAgentPosts';
import {FreeAgentFilters} from '../components/FreeAgentFilters';
import {teamResults,sortedStandings,lastN} from '../lib/standings';
import {tradeSource,tradeHash,readTrade} from '../lib/trades';
import rules from '../data/rules.json';
import { TeamFrontOfficeLine } from './FrontOffice';

const panel='min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5';
const title='font-display text-2xl font-extrabold uppercase italic';
const action='hit text-sm font-bold text-accent hover:underline';
const btn='hit rounded-lg border border-line bg-panel px-3 py-2 text-sm font-bold hover:text-accent';
const num='font-display font-extrabold nums';
export function CaptainDesk({account,team:teamOverride,adminView=false}:{account:AccountProfile;team?:string;adminView?:boolean}){
  const {consts,seasons,live,liveStale}=useLeague();
  const team=teamOverride||captainTeam(account);
  const sheet=consts.CONTRACTS4.find(t=>t.team===team);
  const liveTeam=live?.teams.find(t=>t.name===team);
  const roster=deskRoster(sheet,adminView?(liveTeam?.captain_gamertag||''):(account.gamertag||''),live,liveTeam?.id);
  const active=roster.filter(r=>!r.benched);
  const used=live?liveTeam?.used:sheet?.used, cap=live?liveTeam?.cap:sheet?.cap;
  const left=used!=null&&cap!=null?cap-used:null;
  const expiring=active.filter(r=>r.years===1);
  const flagged=roster.filter(r=>r.review);
  const scoutKey=deskKey(account.user_id,team,'shortlist');
  const savedKey=deskKey(account.user_id,team,'trades');
  const [shortlist,setShortlist]=useState(()=>readDeskList(scoutKey,isName));
  const [saved,setSaved]=useState(()=>readDeskList(savedKey,isSavedTrade));
  const [search,setSearch]=useState('');
  const [sort,setSort]=useState<'gs'|'pts'|'reb'|'ast'>('gs');
  const [onlySaved,setOnlySaved]=useState(false);
  const [filters,setFilters]=useState<FaFilters>(EMPTY_FA_FILTERS);
  const [storageError,setStorageError]=useState(false);
  const agents=useMemo(()=>freeAgentRows(consts.FREE_AGENTS.filter(r=>!consts.HIDDEN[r[1]||'']),tagGames(seasons,SEASONS),SEASONS).map(r=>({...r,avg:averages(r.career),nameKey:r.gamertag||r.name})),[consts,seasons]);
  const {posts}=useFreeAgentPosts();
  const scouts=agents.filter(r=>(r.name+' '+r.gamertag).toLowerCase().includes(search.toLowerCase())&&(!onlySaved||shortlist.includes(r.nameKey))&&postMatches(postFor(posts,r.gamertag||r.name),filters)).sort((a,b)=>(b.avg?.[sort]??-Infinity)-(a.avg?.[sort]??-Infinity)||a.name.localeCompare(b.name));
  const statSeason=SEASONS.slice().reverse().find(s=>teamResults(seasons[s],team).length);
  const stats=statSeason?seasons[statSeason]:undefined;
  const standing=stats?.standings.find(s=>s.team===team);
  const rank=stats&&statSeason?sortedStandings(stats,statSeason).filter(s=>s.gp>0).findIndex(s=>s.team===team)+1:0;
  const results=stats?teamResults(stats,team):[];
  const duos=stats?teamDuos(stats,team).slice(0,3):[];
  const source=tradeSource(consts.CONTRACTS4,consts.CAPT3,import.meta.env.VITE_PACT_LIVE==='1',live,liveStale);
  const book=source??[];
  const teamIndex=book.findIndex(t=>t.team===team);
  const paused=!source||teamIndex<0||book.length<2;
  const launch=teamIndex>=0&&book.length>=2?tradeHash(book,[{team:teamIndex,out:[]},{team:teamIndex===0?1:0,out:[]}]):'#s4-league-trade';
  const moves=consts.TX.filter(m=>m.team===team).slice(-5).reverse().map(m=>({date:m.d,type:m.type,who:m.who.join(' · ')}));
  if(!team||!sheet||(!adminView&&live&&(!liveTeam||liveTeam.captain_gamertag?.toLowerCase()!==account.gamertag?.toLowerCase()))||(adminView&&live&&!liveTeam)) return <section className={panel}><h2 className={title}>Front office unavailable</h2><p className="mt-2 text-sm text-muted">{adminView?'This team could not be matched to the current league data.':'Your verified captain assignment could not be matched to the current league data. Refresh your account or ask a league admin.'}</p></section>;
  return <div className="grid gap-5">
    <section className="mp-hero p-5 sm:p-8">
      <div className="mp-watermark" aria-hidden="true"><img src={import.meta.env.BASE_URL+'images/pact-elite-logo.png'} alt=""/></div>
      <div className="relative z-10">
        <p className="mp-eyebrow">{adminView?'Season 4 · Admin view':'Season 4 · Verified captain'}</p>
        <div className="mt-3 flex items-center gap-4"><TeamMark team={team} className="h-16 w-16 shrink-0 sm:h-20 sm:w-20"/><div className="min-w-0"><h2 className="mp-name break-words">{team}</h2><p className="text-sm font-semibold text-white/80">{adminView?'Admin monitor':account.gamertag+' · Front office'}</p></div></div>
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[[left??'–','Tokens available',cap!=null&&used!=null?used+'/'+cap+' allocated':'Budget unavailable'],[active.length,'Roster listed',rules.rosterMin+'–'+rules.rosterMax+' players · excludes captain'],[expiring.length,'Final-year deals','Options may extend terms'],[flagged.length,'Review items','Posted contract flags']].map(([v,l,s])=><div className="mp-stat" key={l}><p className="text-[11px] font-bold uppercase tracking-wide text-white/70">{l}</p><p className={num+' text-4xl text-white sm:text-5xl'}>{v}</p><p className="mt-1 text-xs text-white/80">{s}</p></div>)}
        </div>
        <p className="mt-3 text-xs text-white/70">{live?'League database · Revision '+live.revision:'Published Season 4 contract sheets'}</p>
      </div>
    </section>
    <TeamFrontOfficeLine team={team} season="s4" />
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section className={panel}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className={title}>Roster & contracts</h2><a className={action} href="#s4-league-contracts">Contract books →</a></div>
        {roster.length?roster.map((r,i)=>{
          const s=SEASONS.slice().reverse().find(k=>seasons[k].players.some(p=>p.player===r.tag)||seasons[k].po_players.some(p=>p.player===r.tag));
          return <div className="border-t border-line py-3" key={i}><div className="flex justify-between gap-2"><div className="min-w-0 break-words font-bold">{r.tag&&s?<a className="hover:text-accent" href={playerHash(s,r.tag)}>{r.name}</a>:r.name}{!r.tag&&<span className="ml-2 text-xs font-normal text-muted">Unverified</span>}</div><span className={num+' shrink-0 text-lg'}>{r.years??'–'} {r.years===1?'yr':'yrs'}</span></div><div className="flex flex-wrap items-center gap-2 text-xs text-muted"><span>{r.terms}</span>{r.benched&&<span>· Benched</span>}{r.years===1&&<span className="font-semibold text-accent">· Final year</span>}</div>{r.review&&<details className="mt-1 text-xs"><summary className="cursor-pointer font-semibold text-bad">Needs review</summary><p className="mt-1 text-muted">{r.note||'Confirm player identity or contract terms.'}</p></details>}</div>
        }):<p className="text-sm text-muted">No current contracts posted.</p>}
      </section>
      <div className="grid gap-5">
        <section className={panel}><h2 className={title}>Token ledger</h2><div className="mt-3 flex items-end justify-between"><div><p className={num+' text-5xl '+(left!=null&&left<0?'text-bad':'text-accent')}>{left??'–'}</p><p className="text-xs text-muted">Tokens available</p></div><p className="text-sm font-bold">{used??'–'} / {cap??'–'} used</p></div><div className="mt-3 h-3 overflow-hidden rounded-full bg-soft"><div className={'h-full rounded-full '+(left!=null&&left<0?'bg-bad':'bg-baby')} style={{width:cap&&used!=null?Math.min(100,used/cap*100)+'%':'0%'}}/></div><div className="mt-4 flex justify-between border-t border-line pt-3 text-sm"><span>Listed roster</span><b className={active.length>rules.rosterMax?'text-bad':''}>{active.length}/{rules.rosterMax}</b></div><p className="mt-2 text-xs text-muted">Posted totals, not a new ruling. Options and disputed terms require commissioner confirmation.</p></section>
        <section className={panel}><h2 className={title}>Trade desk</h2><p className="my-2 text-sm text-muted">{paused?'Simulations are paused until live contract terms are verified.':'Explore deals for your team without changing league records.'}</p>{paused?<a className={action} href="#s4-league-contracts">View contracts →</a>:<a className="hit inline-block rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white" href={launch}>Build a trade →</a>}
          <h3 className="mt-5 border-t border-line pt-3 text-sm font-bold">Saved scenarios</h3>
          {saved.length?saved.map(item=><div key={item.hash} className="mt-2 flex items-center justify-between gap-2 text-sm"><div className="min-w-0 break-words">{!paused&&readTrade(item.hash,book)?<a className={action} href={item.hash}>{item.label} →</a>:<><b>{item.label}</b><p className="text-xs text-muted">{paused?'Simulation paused':'Outdated terms · rebuild trade'}</p></>}</div><button className={btn} aria-label={'Remove trade '+item.label} onClick={()=>{const next=saved.filter(s=>s.hash!==item.hash);if(writeDeskList(savedKey,next))setSaved(next);else setStorageError(true)}}>Remove</button></div>):<p className="mt-1 text-xs text-muted">Save a scenario from the Trade Machine to keep it here.</p>}
          <p className="mt-3 text-xs text-muted">Saved on this device only.</p>
        </section>
      </div>
    </div>
    <section className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className={title}>Scouting board</h2><p className="mt-1 text-xs text-muted">Available free agents · Career regular-season averages · {agents.filter(r=>shortlist.includes(r.nameKey)).length} shortlisted</p></div><a className={action} href="#s4-league-free-agents">Full free agents →</a></div>
      <FreeAgentFilters filters={filters} onChange={setFilters} search={search} onSearch={setSearch} />
      <div className="mb-4 flex flex-wrap items-center gap-2"><select aria-label="Sort free agents" className={btn} value={sort} onChange={e=>setSort(e.target.value as typeof sort)}>{[['gs','Game Score'],['pts','Points'],['reb','Rebounds'],['ast','Assists']].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select><button aria-pressed={onlySaved} className={btn+(onlySaved?' text-accent':'')} onClick={()=>setOnlySaved(!onlySaved)}>{onlySaved?'Show all':'Shortlist only'}</button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[570px] text-left text-sm nums"><thead><tr className="border-b border-line text-xs text-muted">{['Player','GP','PTS','REB','AST','GMSC','Shortlist'].map(h=><th key={h} className="px-2 py-2">{h}</th>)}</tr></thead><tbody>{scouts.map((r,i)=><tr className="border-b border-line last:border-0" key={r.nameKey+i}><td className="px-2 py-3"><div className="font-bold">{r.gamertag&&r.lastSeason?<a className="hover:text-accent" href={playerHash(r.lastSeason,r.gamertag)}>{r.gamertag}</a>:r.gamertag||r.name}</div><p className="text-xs text-muted">{r.lastTeam?shortTeam(r.lastTeam)+' · '+r.lastSeason?.toUpperCase():'No matched games'}</p>{postLine(postFor(posts,r.gamertag||r.name))&&<p className="text-xs text-muted">{postLine(postFor(posts,r.gamertag||r.name))}</p>}{displayNote(postFor(posts,r.gamertag||r.name))&&<p className="text-xs text-muted">{displayNote(postFor(posts,r.gamertag||r.name))}</p>}</td>{[r.avg?.gp,r.avg?.pts,r.avg?.reb,r.avg?.ast,r.avg?.gs].map((v,j)=><td key={j} className="px-2 py-3">{j===0?v??'–':fmt(v)}</td>)}<td className="px-2 py-3"><button className={btn} aria-label={(shortlist.includes(r.nameKey)?'Remove ':'Shortlist ')+r.nameKey} aria-pressed={shortlist.includes(r.nameKey)} onClick={()=>{const next=shortlist.includes(r.nameKey)?shortlist.filter(s=>s!==r.nameKey):[...shortlist,r.nameKey];if(writeDeskList(scoutKey,next))setShortlist(next);else setStorageError(true)}}>{shortlist.includes(r.nameKey)?'★ Saved':'☆ Add'}</button></td></tr>)}</tbody></table></div>
      {!scouts.length&&<p className="py-4 text-sm text-muted">No available free agents match these filters.</p>}<p className="mt-3 text-xs text-muted">Shortlist stays on this device; signed players disappear from availability.</p>
    </section>
    <div className="grid gap-5 lg:grid-cols-2">
      <section className={panel}><div className="flex flex-wrap justify-between gap-2"><h2 className={title}>Team performance</h2>{statSeason&&<a className={action} href={teamHash(statSeason,team)}>Team stats →</a>}</div><p className="mt-1 text-xs text-muted">{statSeason?SEASON_NAME[statSeason]+' · Regular season'+(statSeason!=='s4'?' · Last season with games':''):'No games recorded yet'}</p>
        <div className="my-4 grid grid-cols-3 gap-2 rounded-lg bg-soft p-3 text-center">{[['Record',standing?standing.w+'–'+standing.l:'–'],['Rank',rank?'#'+rank:'–'],['Last 5',lastN(results)]].map(([l,v])=><div key={l}><p className="text-xs text-muted">{l}</p><p className={num+' text-2xl'}>{v}</p></div>)}</div>
        <h3 className="mb-2 text-sm font-bold">Top duos · 8+ games together</h3>{duos.length?duos.map(d=><div className="flex justify-between gap-2 border-t border-line py-2 text-sm" key={d.a+d.b}><div className="min-w-0 break-words font-semibold">{d.a} + {d.b}<p className="text-xs font-normal text-muted">{d.gp} games · {fmt(d.margin)} avg margin</p></div><b className="shrink-0">{d.w}–{d.l}</b></div>):<p className="text-sm text-muted">No qualifying pairings yet.</p>}
        {statSeason&&results.slice(-3).reverse().map(r=><a key={r.g.key} href={gameHash(statSeason,r.g.key)} className="hit flex justify-between gap-2 border-t border-line py-2 text-sm"><span>vs {shortTeam(r.op.team)}</span><b className={r.w?'text-good':'text-bad'}>{r.w?'W':'L'} {r.me.pts}–{r.op.pts}</b></a>)}
      </section>
      <section className={panel}><div className="flex justify-between gap-2"><h2 className={title}>Transaction wire</h2><a className={action} href={viewHash('s4','league-moves')}>All →</a></div><p className="mt-1 text-xs text-muted">Latest published team moves</p>{moves.length?moves.map((m,i)=><div className="border-t border-line py-3 first:border-0" key={i}><p className="text-xs text-muted">{m.date}</p><p className="font-bold">{m.type}</p><p className="break-words text-sm text-muted">{m.who}</p></div>):<p className="mt-4 text-sm text-muted">No matching moves recorded.</p>}</section>
    </div>
    {storageError&&<p role="alert" className="text-sm text-bad">Device storage is unavailable. Changes could not be saved.</p>}
  </div>;
}
