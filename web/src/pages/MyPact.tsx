import { useMyPactAuth } from '../data/MyPactAuth';
import { accountFavorites, playerId, teamId, type AccountProfile, type PreferencePatch } from '../lib/myPactAccount';
import { playerHonors, TROPHIES } from '../lib/trophies';
import { TrophyArt } from '../components/TrophyArt';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { SEASONS, SEASON_NAME } from '../types';
import { gameHash, playerHash, teamHash, trophyHash, viewHash } from '../lib/hash';
import { preferences, preferenceKey, recentGames, latestStats, playerMembership, qualifiedRank, performanceGames, activityFor } from '../lib/myPact';
import { fmt, shortTeam } from '../lib/format';
import { career, tagGames } from '../lib/career';
import { careerMilestones } from '../lib/milestones';
import { qualifyMin, sortedStandings, teamResults, lastN } from '../lib/standings';
import { useEraViews } from './Legacy';
import { TeamMark } from '../components/ui';
import { CaptainDesk } from './CaptainDesk';
import { EditorialDesk } from './EditorialDesk';
import { FreeAgentPostForm } from '../components/FreeAgentPostForm';
import { displayNote, postLine } from '../lib/freeAgentPosts';
import { loadVisiblePlayerPosts } from '../data/freeAgentPosts';
import { captainTeam } from '../lib/captainDesk';
import { notifyFavoritesChanged } from '../lib/teamTheme';
import { useThemeTeam } from '../data/TeamTheme';
import { MyPactAwardRaces } from './AwardRaces';
import { MyPactPowerLine } from './PowerRankings';
import { MyPactOfficeLine } from './FrontOffice';

const panel = 'min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5';
const heading = 'font-display text-2xl font-extrabold uppercase italic leading-tight';
const action = 'hit inline-flex items-center gap-1 text-sm font-bold text-accent hover:underline';
const tabular = 'font-display font-extrabold nums';
const button = 'hit rounded-lg border border-line bg-panel px-3 py-2 text-sm font-bold hover:text-accent';

function PanelHead({title, sub, children}: {title:string;sub?:string;children?:ReactNode}) {
  return <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
    <div><h2 className={heading}>{title}</h2>{sub && <p className="mt-1 text-xs text-muted">{sub}</p>}</div>{children}
  </div>;
}
function Meter({value, label}: {value:number;label:string}) {
  return <div className="h-2 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label={label} aria-valuenow={Math.round(Math.max(0,Math.min(1,value))*100)} aria-valuemin={0} aria-valuemax={100}>
    <div className="h-full rounded-full bg-baby" style={{width:Math.max(0,Math.min(100,100*value))+'%'}}/>
  </div>;
}
function EmptyText({children}: {children:ReactNode}) { return <p className="rounded-lg bg-soft p-4 text-sm text-muted">{children}</p>; }

function GamertagRequest({players}:{players:string[]}) {
  const auth=useMyPactAuth();
  const request=auth.linkRequest;
  const [tag,setTag]=useState(request?.gamertag||'');
  useEffect(()=>{if(request)setTag(request.gamertag)},[request?.gamertag,request?.status]);
  const pending=request?.status==='pending';
  const declined=request?.status==='declined';
  const ready=!!tag.trim()&&(!pending||tag.trim()!==request?.gamertag);
  return <section className="min-w-0 rounded-xl border border-accent/40 bg-panel p-4 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className={heading}>Link your gamertag</h2><p className="mt-1 max-w-xl text-sm text-muted">Enter your NBA 2K gamertag. A league admin will confirm the request in Discord, then your career and contract dashboard will follow your account automatically.</p></div>
      {pending&&<span className="rounded-full border border-line bg-soft px-3 py-1 text-xs font-bold text-accent">Awaiting approval</span>}
    </div>
    {pending&&<p role="status" className="mt-4 rounded-lg bg-soft p-3 text-sm">Request sent for <strong>{request.gamertag}</strong>. Once approved, click Refresh account. You can correct the gamertag below if needed.</p>}
    {declined&&<p role="status" className="mt-4 rounded-lg bg-soft p-3 text-sm">Your last request was declined. Check your spelling and submit again, or message a league admin.</p>}
    {request?.status==='approved'&&<p role="status" className="mt-4 rounded-lg bg-soft p-3 text-sm">This request was approved previously. Refresh account, or ask an admin if your link no longer appears.</p>}
    <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();if(ready)void auth.requestLink(tag);}}>
      <label className="min-w-0 flex-[1_1_16rem] text-sm font-bold">Your gamertag
        <input className="mt-2 block w-full rounded-lg border border-line bg-panel p-3 text-base font-normal text-fg" required maxLength={50} autoComplete="off" list="pact-player-tags" placeholder="Enter your exact gamertag" value={tag} disabled={auth.busy||auth.linkLoading} onChange={e=>setTag(e.target.value)} />
        <datalist id="pact-player-tags">{players.map(player=><option key={player} value={player}/>)}</datalist>
      </label>
      <button type="submit" className="hit rounded-lg bg-navy px-5 py-3 font-bold text-white disabled:opacity-50" disabled={!ready||auth.busy||auth.linkLoading}>{auth.linkLoading?'Checking request…':pending?'Update request':'Request verification'}</button>
    </form>
    {auth.linkError&&<p role="alert" className="mt-3 text-sm text-bad">{auth.linkError}</p>}
  </section>
}

export function MyPact() {
  const { seasons, consts, live } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const auth=useMyPactAuth();
  const themeTeam = useThemeTeam();
  const [buildPosts,setBuildPosts]=useState<import('../lib/freeAgentPosts').FreeAgentPost[]>([]);
  const [loadedPostTag,setLoadedPostTag]=useState('');
  const [postLoadError,setPostLoadError]=useState('');
  const [postRetry,setPostRetry]=useState(0);
  const connectedTag=auth.profile?.linked?auth.profile.gamertag||'':'';
  useEffect(()=>{
    setLoadedPostTag('');
    setPostLoadError('');
    if(!connectedTag){setBuildPosts([]);return;}
    let stopped=false;
    loadVisiblePlayerPosts().then(posts=>{if(!stopped){setBuildPosts(posts);setLoadedPostTag(connectedTag);}}).catch(()=>{if(!stopped){setBuildPosts([]);setPostLoadError('Could not load your existing post.');}});
    return()=>{stopped=true;};
  },[connectedTag,postRetry]);
  // Public league membership is for display only. A captain account is confirmed by the server.
  const players = useMemo(()=>[...new Set([
    ...SEASONS.flatMap(k=>[...seasons[k].players,...seasons[k].po_players].map(p=>p.player)),
    ...consts.CONTRACTS4.flatMap(t=>t.rows.map(r=>r[1]||'')),
    ...Object.values(consts.CAPT3), ...(live?.teams.map(t=>t.captain_gamertag||'')??[]), ...consts.FREE_AGENTS.map(r=>r[1]||''),
  ].filter(p=>p&&!consts.HIDDEN[p]))].sort((a,b)=>a.localeCompare(b)),[seasons,consts,live]);
  const teams = useMemo(()=>[...new Set([...SEASONS.flatMap(k=>seasons[k].standings.map(t=>t.team)),...consts.CONTRACTS4.map(t=>t.team)])].sort(),[seasons,consts]);
  const [localPrefs, setLocalPrefs] = useState(()=>{
    try {return preferences(localStorage.getItem(preferenceKey),players,teams);}
    catch {return preferences(null,players,teams);}
  });
  const [resolved,setResolved]=useState<{profile:AccountProfile;value:{player:string;team:string}}|null>(null);
  const [editing,setEditing] = useState(!localPrefs.player&&!localPrefs.team);
  const [failed,setFailed] = useState(false);
  const [chartStat,setChartStat] = useState<'pts'|'reb'|'ast'>('pts');
  const account = auth.profile;
  const signed = !!account;
  const connected=!!(account?.linked&&account.gamertag);
  const hasLinkedStats=connected&&players.some(tag=>tag.toLowerCase()===account?.gamertag?.toLowerCase());
  const accountReady=!!account&&resolved?.profile===account;
  const prefs = account ? accountReady ? resolved!.value : {player:hasLinkedStats?(players.find(tag=>tag.toLowerCase()===account.gamertag?.toLowerCase())||''):'',team:''}
    : auth.authenticated||auth.status==='loading' ? {player:'',team:''}:localPrefs;
  const locked=auth.busy||auth.status==='loading'||(auth.authenticated&&!accountReady);
  const sections=account?.preferences.sections??{logs:true,ranks:true,contracts:true};
  useEffect(()=>{
    let canceled=false;
    if(account)void accountFavorites(account,players,teams).then(value=>{
      if(!canceled)setResolved({profile:account,value});
    }).catch(()=>{if(!canceled)setFailed(true)});
    else setResolved(null);
    return()=>{canceled=true};
  },[account,players,teams]);
  async function save(next:typeof prefs) {
    if(locked)return;
    if(account){
      try{
        const patch:PreferencePatch={favorite_team_id:next.team?teamId(next.team):null};
        if(!account.linked)patch.favorite_player_id=next.player?await playerId(next.player):null;
        await auth.save(patch);
        notifyFavoritesChanged();
      }catch{setFailed(true);}
      return;
    }
    setLocalPrefs(next);
    try {
      if(next.player||next.team) localStorage.setItem(preferenceKey,JSON.stringify(next));
      else localStorage.removeItem(preferenceKey);
      setFailed(false);
      notifyFavoritesChanged();
    } catch {setFailed(true);}
  }
  const {player,team:followed} = prefs;
  const member = playerMembership(live?{...consts,CAPT3:Object.fromEntries(live.teams.filter(t=>t.captain_gamertag).map(t=>[t.name,t.captain_gamertag!]))}:consts,player);
  const confirmedCaptain=!!captainTeam(account);
  const adminView=account?.is_admin===true;
  const canOpenDesk=confirmedCaptain||adminView;
  const [deskFor,setDeskFor]=useState('');
  const [adminTeam,setAdminTeam]=useState('');
  const deskTeam=confirmedCaptain?captainTeam(account):adminTeam;
  const deskId=account?.user_id+':'+deskTeam;
  const frontOffice=canOpenDesk&&deskFor===account?.user_id+':desk';
  const snapshot = latestStats(seasons,season,player);
  const stats = snapshot?.row;
  const statSeason = snapshot?.season ?? season;
  const recent = performanceGames(seasons[statSeason],player);
  const max = Math.max(1,...recent.map(x=>x.line[chartStat]));
  const team = followed || (season==='s4' ? member.team : data.players.find(p=>p.player===player)?.team || '');
  const standing = data.standings.find(t=>t.team===team);
  const place = sortedStandings(data,season).filter(t=>t.gp>0).findIndex(t=>t.team===team)+1;
  const sheet = season==='s4' ? consts.CONTRACTS4.find(t=>t.team===team) : undefined;
  const roster = sheet?.rows.filter(r=>!/^(gone|cut|released|waived)$/i.test(r[0].trim())) || [];
  const historical = data.players.filter(p=>p.team===team);
  const games = recentGames(data.games,player,team);
  const careerRow = useMemo(()=>career(tagGames(seasons,SEASONS).filter(g=>!g.playoff)).find(p=>p.n===player),[seasons,player]);
  const marks = useMemo(()=>careerMilestones(SEASONS.map(season=>({season,games:seasons[season].games}))),[seasons]);
  const goals = marks.next.filter(x=>x.player===player).slice(0,3);
  const legacy = useEraViews().find(x=>x.era.seasons.includes(statSeason));
  const legacyRow = legacy?.rows.find(x=>x.player===player);
  const honors = playerHonors(consts,player);
  const previewTrophies = [...TROPHIES, {id:"other",cell:10,short:"Other honors"} as const].filter(t=>honors.some(h=>h.id===t.id)).slice(0,3);
  const [activityIdentity,setActivityIdentity]=useState<{tag:string;id:string}|null>(null);
  useEffect(()=>{let canceled=false;if(live&&player)void playerId(player).then(id=>{if(!canceled)setActivityIdentity({tag:player,id})}).catch(()=>{});return()=>{canceled=true};},[!!live,player]);
  const activity=activityFor(consts.TX,player,team,activityIdentity?.tag===player?activityIdentity.id:undefined);
  const hasPicks = !!(player||team);
  return <div className="grid gap-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="kicker">{frontOffice?(adminView&&!confirmedCaptain?'Season 4 · Admin hub':'Season 4 · Captain hub'):SEASON_NAME[season]+' · Player hub'}</p><h1 className="font-display text-4xl font-extrabold uppercase italic sm:text-5xl">My Pact</h1>{themeTeam&&<p className="mt-2 inline-flex rounded-full border border-accent bg-soft px-3 py-1 text-xs font-bold text-accent">Team · {shortTeam(themeTeam)}</p>}</div>
      <button className={button} hidden={frontOffice} disabled={locked} onClick={()=>setEditing(!editing)} aria-expanded={editing}>{editing?'Close settings':'Personalize'}</button>
    </div>
    {auth.status!=='disabled'&&<section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel p-4">
      <div className="min-w-0"><p className="kicker">My Pact account</p><p className="mt-1 break-words font-bold">{connected?account?.gamertag:account?.linked?'Linked account':signed?'Discord connected':auth.status==='loading'?'Checking session…':'Sign in with Discord'}</p>
        <p className="mt-1 text-sm text-muted">{connected?(confirmedCaptain?'Verified captain · '+account?.captain_team_name:adminView?'League admin · Captain tools for testing':hasLinkedStats?'Verified gamertag · Preferences sync across devices':'Verified gamertag · Your stats will appear once your player data is available'):signed?(account.link_status==='unverified'&&account.gamertag?'Your gamertag is awaiting roster verification. Ask an admin if your player data is missing.':'Connect your gamertag below to make this your personal player dashboard.'):auth.authenticated?'Your session is active. Refresh to load your account.':'Keep your My Pact dashboard synced across devices.'}</p>
        {auth.error&&<p role="status" className="mt-1 text-sm text-bad">{auth.error}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {(signed||auth.authenticated)?<><button className={button} disabled={auth.busy} onClick={()=>void auth.refresh()}>Refresh account</button><button className={button} disabled={auth.busy} onClick={()=>void auth.signOut()}>Sign out</button></>:<button className="hit rounded-lg bg-[#5865f2] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" disabled={auth.busy||auth.status==='loading'} onClick={()=>void auth.signIn()}>Sign in with Discord</button>}
      </div>
    </section>}
    {signed&&!account.linked&&!account.gamertag&&account.link_status!=='no_discord_identity'&&<GamertagRequest key={account.user_id} players={players}/>}
    {connected&&!frontOffice&&(loadedPostTag===connectedTag?<FreeAgentPostForm key={connectedTag} posts={buildPosts} onSaved={setBuildPosts}/>:<p className="text-sm text-muted">{postLoadError||'Loading your build…'} {postLoadError&&<button className={button} onClick={()=>setPostRetry(n=>n+1)}>Retry</button>}</p>)}
    {connected&&!frontOffice&&loadedPostTag===connectedTag&&member.team&&buildPosts.some(post=>post.gamertag.toLowerCase()!==(account?.gamertag||'').toLowerCase()&&!consts.FREE_AGENTS.some(row=>(row[1]||'').toLowerCase()===post.gamertag.toLowerCase()))&&<section className="rounded-xl border border-line bg-panel p-4 sm:p-5">
      <h2 className="font-display text-xl font-bold uppercase">Team builds</h2>
      <p className="mt-1 text-sm text-muted">Visible to players on {member.team}.</p>
      <ul className="mt-3 grid gap-2">
        {buildPosts.filter(post=>post.gamertag.toLowerCase()!==(account?.gamertag||'').toLowerCase()&&!consts.FREE_AGENTS.some(row=>(row[1]||'').toLowerCase()===post.gamertag.toLowerCase())).map(post=><li key={post.gamertag} className="border-t border-line pt-2 text-sm"><span className="font-semibold">{post.gamertag}</span><span className="mt-0.5 block text-muted">{postLine(post)||'No build line'}{displayNote(post)?` · ${displayNote(post)}`:''}</span></li>)}
      </ul>
    </section>}
    {canOpenDesk&&<div className="flex gap-1 rounded-xl border border-line bg-soft p-1" aria-label="My Pact dashboard"><button className={'hit flex-1 rounded-lg px-4 py-3 text-sm font-bold '+(!frontOffice?'bg-navy text-white':'text-muted')} aria-pressed={!frontOffice} onClick={()=>setDeskFor('')}>My career</button><button className={'hit flex-1 rounded-lg px-4 py-3 text-sm font-bold '+(frontOffice?'bg-navy text-white':'text-muted')} aria-pressed={frontOffice} onClick={()=>setDeskFor(account?.user_id+':desk')}>Front office</button></div>}
    {frontOffice&&account?<div className="grid gap-4">{adminView&&!confirmedCaptain&&<label className="text-sm font-bold">Team<select className="ml-2 rounded-md border border-line bg-panel p-2 font-normal" value={adminTeam} onChange={e=>setAdminTeam(e.target.value)}><option value="">Choose a team</option>{consts.CONTRACTS4.map(sheet=><option key={sheet.team} value={sheet.team}>{sheet.team}</option>)}</select></label>}{adminView ? <EditorialDesk /> : null}{deskTeam?<CaptainDesk key={deskId} account={account} team={deskTeam} adminView={adminView&&!confirmedCaptain}/>:<p className="text-sm text-muted">Choose a team to open its front office.</p>}</div>:<>
    {editing && <section className="rounded-xl border border-line bg-soft p-4 sm:p-5">
      <PanelHead title="Your dashboard" sub={signed?"Account preferences sync across devices.":"Choose a gamertag and optionally follow a team. Guest picks stay on this device."}>
        <span className="rounded-full border border-line bg-panel px-3 py-1 text-xs font-semibold">{signed?"Account preferences":"Local preview"}</span>
      </PanelHead>
      <div className="flex flex-wrap items-end gap-3">
        {(['player','team'] as const).filter(key=>key!=='player'||!account?.linked).map(key=><label key={key} className="min-w-0 flex-[1_1_14rem] text-sm font-bold">
          {key==='player'?'Favorite player':'Favorite team'}
          <select className="mt-2 block w-full rounded-lg border border-line bg-panel p-3 text-base text-fg" disabled={locked} value={prefs[key]} onChange={e=>void save({...prefs,[key]:e.target.value})}>
            <option value="">{key==='player'?'Choose a gamertag':'Auto / choose a team'}</option>
            {(key==='player'?players:teams).map(name=><option key={name}>{name}</option>)}
          </select>
        </label>)}
        <button className={button} disabled={locked||(!prefs.player&&!prefs.team)} onClick={()=>{void save({player:'',team:''});setEditing(true);}}>{connected?"Reset followed team":"Clear picks"}</button>
        <button className="hit rounded-lg bg-navy px-4 py-3 text-sm font-bold text-white" onClick={()=>setEditing(false)}>Done</button>
      </div>
      {signed&&<div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4 text-sm">
        <label className="font-semibold">Default season <select className="ml-1 rounded-md border border-line bg-panel p-2" disabled={locked} value={account.preferences.default_season||''} onChange={e=>void auth.save({default_season:(e.target.value||null) as AccountProfile['preferences']['default_season']})}>
          <option value="">Latest</option>{SEASONS.map(s=><option value={s} key={s}>{SEASON_NAME[s]}</option>)}
        </select></label>
        {([['logs','Recent games'],['ranks','League ranks'],['contracts','Contract details']] as const).map(([k,label])=><label className="flex items-center gap-1.5 font-semibold" key={k}><input type="checkbox" disabled={locked} checked={sections[k]} onChange={e=>void auth.save({sections:{[k]:e.target.checked}})}/>{label}</label>)}
      </div>}
    </section>}
    {failed && <p role="status" className="text-sm text-bad">Preferences could not be loaded or saved. Please refresh.</p>}
    {!hasPicks && <section className="mp-hero p-6 sm:p-10"><p className="mp-eyebrow">Your story starts here</p><h2 className="mp-name">Make Pact yours.</h2><p className="mt-3 max-w-md text-sm text-white/80">Follow your career, track league milestones and keep up with the roster you care about.</p>{!editing&&<button className="mt-4 rounded-lg bg-baby px-4 py-2 font-bold text-navy" onClick={()=>setEditing(true)}>Choose your player</button>}</section>}
    {hasPicks && <>
      <section className="mp-hero p-5 sm:p-8">
        <div className="mp-watermark" aria-hidden="true"><img src={import.meta.env.BASE_URL+'images/pact-elite-logo.png'} alt=""/></div>
        <div className="relative z-10 min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className="mp-eyebrow">{player?'Career dashboard':'Team dashboard'}</span><span className="rounded-full border border-white/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white/80">{connected?"Verified account":signed?"Following":"Local preview"}</span></div>
          <h2 className="mp-name mt-3 break-words">{player||team}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-white/85">{member.team&&<TeamMark team={member.team} className="h-7 w-7"/>}
            {player ? (member.conflict?'Contract sheets need review':member.team?member.team+((signed?confirmedCaptain:member.captain)?' · Captain':' · Season 4 roster'):member.freeAgent?'Free agent':'No verified Season 4 team') : 'Following '+team}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {player&&stats&&<a href={playerHash(statSeason,player)} className="hit rounded-lg bg-baby px-4 py-2 text-sm font-bold text-navy">Player profile →</a>}
            {team&&<a href={viewHash(season, season==='s4'?'league-contracts':'league-rosters')} className="hit rounded-lg border border-white/30 px-4 py-2 text-sm font-bold text-white">League roster →</a>}
          </div>
        </div>
        {(stats||player)&&<div className="relative z-10 mt-7">
          <div className="mb-2 flex flex-wrap justify-between gap-1 text-xs font-semibold text-white/75"><span>{stats?SEASON_NAME[statSeason]+' · Regular season averages':SEASON_NAME[season]+' · Regular season'}</span>{snapshot&&statSeason!==season&&<span>Most recent season with stats</span>}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([['PPG','pts'],['RPG','reb'],['APG','ast'],['Game Score','gs']] as const).map(([label,key])=>{
              const rank=stats&&sections.ranks?qualifiedRank(seasons[statSeason].players,player,key,qualifyMin(seasons[statSeason])):null;
              return <div key={key} className="mp-stat"><div className="text-[11px] font-bold uppercase tracking-wide text-white/70">{label}</div><div className="font-display text-4xl font-extrabold nums text-white sm:text-5xl">{fmt(stats?.[key])}</div><div className="mt-1 text-xs font-semibold text-accent">{sections.ranks?(rank!=null?'#'+rank+' in league':stats?'Unranked':'Awaiting games'):null}</div></div>;
            })}
          </div>
        </div>}
      </section>

      {player && <MyPactAwardRaces player={player} season={statSeason} />}
      {team && <MyPactPowerLine team={team} season={statSeason} player={player || undefined} />}
      {team && <MyPactOfficeLine team={team} season={season === 's4' ? 's4' : statSeason} />}

      {player && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[
          ['Career games',careerRow?.gp??0,'Regular season'],
          ['Career points',careerRow?.pts??0,'Regular season'],
          ['Legacy score',legacyRow ? fmt(legacyRow.total) : '–',legacyRow?'#'+legacyRow.rank+' · '+legacy?.era.name:'No Legacy rank'],
          ['Honors',honors.length,'Career awards & titles'],
        ].map(([label,value,sub])=><div key={label} className="rounded-xl border border-line bg-panel p-3 sm:p-4"><p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p><p className={tabular+' text-3xl leading-tight sm:text-4xl'}>{value}</p><p className="text-xs text-muted">{sub}</p></div>)}
      </div>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-5">
          {player&&<section className={panel}>
            <PanelHead title="Performance" sub={SEASON_NAME[statSeason]+' · Last '+recent.length+' complete appearances (including playoffs)'}>
              <div className="flex rounded-lg border border-line bg-soft p-0.5" aria-label="Chart stat">
                {([['pts','PTS'],['reb','REB'],['ast','AST']] as const).map(([id,label])=><button className={'hit rounded-md px-3 py-1.5 text-xs font-bold '+(chartStat===id?'bg-navy text-white':'text-muted')} key={id} aria-pressed={chartStat===id} onClick={()=>setChartStat(id)}>{label}</button>)}
              </div>
            </PanelHead>
            {recent.length?<div className="grid grid-flow-col auto-cols-fr gap-1.5 sm:gap-3">{recent.map(({g,line,opponent,side})=><a key={g.key} href={gameHash(statSeason,g.key)} className="group min-w-0 text-center" aria-label={g.label+', '+line[chartStat]+' '+chartStat+' vs '+opponent?.team}>
              <div className="flex h-32 flex-col justify-end sm:h-44"><div className={tabular+' text-lg'}>{line[chartStat]}</div><div className="rounded-t-md bg-baby group-hover:opacity-70" style={{height:Math.max(2,line[chartStat]/max*80)+'%'}}/></div>
              <div className="mt-1 truncate text-[10px] font-bold text-muted">{shortTeam(opponent?.team||'')}</div><div className={'text-[10px] font-bold '+(side.pts>(opponent?.pts??0)?'text-good':'text-bad')}>{side.pts>(opponent?.pts??0)?'W':'L'}{g.playoff?' · PO':''}</div>
            </a>)}</div>:<EmptyText>Game trends will appear after complete box scores are posted.</EmptyText>}
            {stats && <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line pt-4 text-center">
              {[['FG%',stats.fg],['3P%',stats.tp],['TS%',stats.ts]].map(([label,value])=><div key={label}><p className="text-xs text-muted">{label}</p><p className={tabular+' text-2xl'}>{typeof value==='number'?fmt(value)+'%':'–'}</p></div>)}
            </div>}
          </section>}

          {sections.logs&&<section className={panel}>
            <PanelHead title="Recent games" sub={SEASON_NAME[season]+' · Your player and followed team'}><a className={action} href={viewHash(season,'games-scores')}>All games →</a></PanelHead>
            {games.length?games.map(g=>{
              const line=player&&g.sides.flatMap(s=>s.players).find(p=>p.p===player);
              return <a key={g.key} href={gameHash(season,g.key)} className="hit grid gap-1 border-t border-line py-3 first:border-t-0 hover:text-accent">
                <div className="text-xs text-muted">{g.label||'Game '+g.id}</div><div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-wrap items-center gap-2 font-bold">{g.sides.map((s,i)=><span key={s.team} className="flex items-center gap-1.5">{i>0&&<span className="text-muted">–</span>}<TeamMark team={s.team} className="h-6 w-6"/>{shortTeam(s.team)} <b className="nums">{s.pts}</b></span>)}</span><span className="text-accent">→</span></div>
                {line&&<span className="text-xs text-muted">{line.note==='Graded out'?'Graded out · ':''}{line.pts} PTS · {line.reb} REB · {line.ast} AST</span>}
              </a>;
            }):<EmptyText>No games for your picks in {SEASON_NAME[season]} yet. {statSeason!==season&&<a className={action} href={viewHash(statSeason,'my-pact')}>View {SEASON_NAME[statSeason]} →</a>}</EmptyText>}
          </section>}

          {player&&<section className={panel}>
            <PanelHead title="Career history" sub="Regular season · By season"><a className={action} href={playerHash(statSeason,player)}>Full career →</a></PanelHead>
            {SEASONS.some(s=>seasons[s].players.some(p=>p.player===player))?<div className="overflow-x-auto"><table className="w-full text-left text-sm nums"><thead className="text-xs text-muted"><tr>{['Season','GP','PTS','REB','AST','GMSC'].map(x=><th className="px-1 py-2 sm:px-2" key={x}>{x}</th>)}</tr></thead><tbody>{SEASONS.slice().reverse().map(s=>{
              const row=seasons[s].players.find(p=>p.player===player);
              return row?<tr className="border-t border-line" key={s}><td className="px-1 py-3 sm:px-2"><a className="font-bold text-accent" href={playerHash(s,player)}>S{s.slice(1)}</a></td>{[row.gp,fmt(row.pts),fmt(row.reb),fmt(row.ast),fmt(row.gs)].map((v,i)=><td className="px-1 py-3 sm:px-2" key={i}>{v}</td>)}</tr>:null;
            })}</tbody></table></div>:<EmptyText>Career history begins with your first game.</EmptyText>}
          </section>}
          {player&&<section className={panel}>
            <PanelHead title="Milestone chase" sub="Career · Regular season & playoffs"><a href={viewHash(season,'records-milestones')} className={action}>All →</a></PanelHead>
            {goals.length?goals.map(g=><div key={g.stat} className="mb-3 last:mb-0"><div className="mb-1 flex justify-between text-sm"><b>{g.mark} {g.label}</b><span className="nums text-muted">{g.total}/{g.mark}</span></div><Meter label={g.label+' milestone'} value={g.total/g.mark}/><p className="mt-1 text-xs text-muted">{g.mark-g.total} to go</p></div>):<EmptyText>{careerRow?'No remaining tracked milestone for this player.':'Play games to start tracking career totals.'}</EmptyText>}
          </section>}
        </div>
        <div className="grid min-w-0 gap-5">
          {player&&sections.contracts&&<section className={panel}>
            <PanelHead title="My contract" sub="Season 4 · Posted contract books"><a className={action} href="#s4-league-contracts">Books →</a></PanelHead>
            {member.conflict?<EmptyText>Multiple active entries found. A commissioner needs to verify the sheet.</EmptyText>:member.deal?<div className="rounded-lg bg-soft p-4">
              <div className="flex items-center justify-between gap-2"><span className="font-bold">{member.deal.sheet.team}</span><span className="text-xs font-semibold text-muted">{member.deal.row[4]==='ok'?'Posted':'Check sheet'}</span></div>
              <div className="mt-2 font-display text-4xl font-extrabold">{member.deal.row[3]||'–'}</div><p className="text-xs uppercase tracking-wide text-muted">Remaining</p><p className="mt-2 break-words text-sm font-semibold">{member.deal.row[2]}</p>
            </div>:<EmptyText>{member.captain?'Listed as a captain.':member.freeAgent?'Listed as a free agent.':'No verified active contract on the current sheets.'}</EmptyText>}
          </section>}

          {team&&<section className={panel}>
            <PanelHead title={team} sub={SEASON_NAME[season]+(followed?' · Following':' · Team overview')}><TeamMark team={team} className="h-10 w-10"/></PanelHead>
            {standing?.gp?<div className="mb-4 grid grid-cols-3 gap-2 rounded-lg bg-soft p-3 text-center">{[['Record',standing.w+'–'+standing.l],['Rank',place?'#'+place:'–'],['Last 5',lastN(teamResults(data,team))]].map(([l,v])=><div key={l}><p className="text-xs text-muted">{l}</p><p className={tabular+' text-xl'}>{v}</p></div>)}</div>:<p className="mb-4 text-xs text-muted">No regular-season record yet.</p>}
            {sheet&&sheet.used!=null&&sheet.cap!=null&&<div className="mb-4"><div className="mb-2 flex justify-between text-sm font-semibold"><span>Token budget</span><span>{sheet.used}/{sheet.cap}</span></div><Meter value={sheet.cap?sheet.used/sheet.cap:0} label="Tokens used"/><p className="mt-1 text-xs text-muted"><span className="font-bold text-accent">{sheet.cap-sheet.used}</span> tokens remaining · Posted sheet</p></div>}
            <div className="space-y-2">
              {sheet?roster.map((r,i)=><div className="flex justify-between gap-3 text-sm" key={i}>{r[1]?<span className="min-w-0 break-words font-semibold">{r[1]}</span>:<span className="text-muted">Unverified player</span>}<span className="shrink-0 text-muted">{r[3]||'–'}</span></div>):historical.slice(0,8).map(p=><a className="block break-words text-sm font-semibold hover:text-accent" key={p.player} href={playerHash(season,p.player)}>{p.player}</a>)}
            </div>
            <a className={action+' mt-4'} href={standing?.gp?teamHash(season,team):viewHash(season,'league-rosters')}>Full team view →</a>
            
          </section>}
          {player&&<section className={panel}>
            <PanelHead title="Trophy case" sub={honors.length+' recorded honors'}><a className={action} href={trophyHash(season,player)}>Open case →</a></PanelHead>
            <a href={trophyHash(season,player)} className="trophy-mini hit block rounded-xl p-3 text-center">
              <div className="grid gap-1" style={{gridTemplateColumns:"repeat("+Math.max(1,previewTrophies.length)+",minmax(0,1fr))"}}>{previewTrophies.map(t=><div key={t.id} className="min-w-0"><TrophyArt cell={t.cell}/><p className="text-xs font-bold text-white/90">{t.short} <span className="text-[#f5c874]">×{honors.filter(h=>h.id===t.id).length}</span></p></div>)}</div>
              {honors.length===0?<div className="mx-auto max-w-[120px]"><TrophyArt cell={0} locked/><p className="text-xs text-white/70">Start your collection</p></div>:null}
              <p className="mt-3 border-t border-white/15 pt-2 text-xs font-bold text-[#f5c874]">View full collection →</p>
            </a>
          </section>}
          <section className={panel}>
            <PanelHead title="League activity" sub="Recent published moves · All seasons"><a className={action} href={viewHash('s4','league-moves')}>All →</a></PanelHead>
            {activity.length?activity.map((tx,i)=><div className="border-t border-line py-2 text-sm" key={i}><p className="text-xs text-muted">{tx.d}</p><p className="mt-1 font-bold">{tx.team} · {tx.type}</p><p className="break-words text-xs text-muted">{tx.who.join(' · ')}</p></div>):<EmptyText>No matching transactions recorded.</EmptyText>}
          </section>
        </div>
      </div>
    </>}
    </>}
  </div>;
}

