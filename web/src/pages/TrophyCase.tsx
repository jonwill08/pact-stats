import { useMemo, useState } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { SEASONS, SEASON_NAME } from '../types';
import { trophyHash, playerHash, viewHash } from '../lib/hash';
import { playerHonors, TROPHIES, type Honor, type Trophy } from '../lib/trophies';
import { playerMembership } from '../lib/myPact';
import { careerCardTeam } from '../lib/teamTheme';
import { TeamMark } from '../components/ui';
import { TrophyArt } from '../components/TrophyArt';

const shelves = [
  {id:'signature',label:'Championship & MVP awards'},
  {id:'individual',label:'Individual honors'},
  {id:'teams',label:'All-Pact selections'},
] as const;
const other = {id:'other',name:'Other league honors',short:'Other honors',family:'teams',cell:10,description:'Additional officially recorded league awards.'} as const;
type Item = Trophy | typeof other;

function TrophyTile({item,honors,expanded,onClick}: {item:Item;honors:Honor[];expanded:boolean;onClick:()=>void}) {
  const earned=honors.length>0;
  return <button type="button" onClick={onClick} aria-expanded={expanded}
    aria-label={item.name+', '+(earned?honors.length+' earned':'not earned')}
    className={'trophy-slot hit '+(earned?'trophy-earned':'trophy-unearned')+(expanded?' trophy-selected':'')}>
    <div className="relative">
      <TrophyArt cell={item.cell} locked={!earned}/>
      {earned&&<span className="trophy-count">×{honors.length}</span>}
    </div>
    <div className="trophy-plaque">
      <div className="font-display text-base font-extrabold uppercase leading-tight sm:text-lg">{item.short}</div>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide">{earned?[...new Set(honors.map(h=>h.season.toUpperCase()))].join(' · '):'Not earned'}</p>
    </div>
  </button>;
}

export function TrophyCase({name}:{name:string}) {
  const {seasons,consts,live}=useLeague();
  const {season}=useRoute();
  const names=useMemo(()=>[...new Set([
    ...SEASONS.flatMap(s=>[...seasons[s].players,...seasons[s].po_players].map(p=>p.player)),
    ...consts.S1CHAMPS,...consts.S2CHAMPS,...consts.S3CHAMPS,
    ...consts.AW.flatMap(a=>a.players.map(p=>p[0])),
    ...consts.AW2O.flatMap(a=>a.w||[]),...consts.AW3O.flatMap(a=>a.w||[]),
    ...consts.CONTRACTS4.flatMap(t=>t.rows.map(r=>r[1]||'')),
    ...consts.FREE_AGENTS.map(r=>r[1]||''),...Object.values(consts.CAPT3),
  ].filter(p=>p&&!consts.HIDDEN[p]))].sort((a,b)=>a.localeCompare(b)),[seasons,consts]);
  const valid=names.includes(name);
  const honors=valid?playerHonors(consts,name):[];
  const all:Item[]=honors.some(h=>h.id==='other')?[...TROPHIES,other]:[...TROPHIES];
  const earned=all.filter(t=>honors.some(h=>h.id===t.id));
  const [filter,setFilter]=useState<'all'|'earned'>('all');
  const [selected,setSelected]=useState<string|null>(null);
  const featured=earned[0];
  const seasonWithProfile=SEASONS.slice(0,SEASONS.indexOf(season)+1).reverse().find(s=>[...seasons[s].players,...seasons[s].po_players].some(p=>p.player===name)) ||
    SEASONS.find(s=>[...seasons[s].players,...seasons[s].po_players].some(p=>p.player===name));
  const current = playerMembership(live?{...consts,CAPT3:Object.fromEntries(live.teams.filter(t=>t.captain_gamertag).map(t=>[t.name,t.captain_gamertag!]))}:consts,name);
  const team = careerCardTeam(name,current,'');
  return <div className="grid gap-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><a className="text-xs font-bold uppercase tracking-wider text-accent hover:underline" href={viewHash(season,'my-pact')}>My Pact</a>
      <h1 className="font-display text-4xl font-extrabold uppercase italic sm:text-5xl">Trophy case</h1></div>
      <label className="w-full text-sm font-semibold sm:w-64">View player
        <select className="mt-1 block w-full rounded-lg border border-line bg-panel p-2.5 text-base text-fg" value={valid?name:''} onChange={e=>{if(e.target.value)location.hash=trophyHash(season,e.target.value)}}>
          <option value="">Choose a gamertag</option>{names.map(p=><option key={p}>{p}</option>)}
        </select>
      </label>
    </div>
    {!valid?<section className="rounded-xl border border-line bg-panel p-6"><h2 className="font-display text-2xl font-extrabold uppercase">Player not found</h2><p className="mt-2 text-muted">Choose a league player above to view their career trophy collection.</p></section>:<>
      <section className="trophy-showcase">
        <div className="relative z-10 min-w-0 p-5 sm:p-8">
          <p className="trophy-kicker">Pact Elite · Career collection</p>
          <div className="mt-3 flex items-center gap-3">{team&&<TeamMark team={team} className="h-12 w-12 sm:h-16 sm:w-16"/>}<h2 className="mp-name min-w-0 break-words text-white">{name}</h2></div>
          <p className="mt-3 text-sm text-white/70">All recorded seasons</p>
          <div className="mt-5 flex flex-wrap gap-5 sm:gap-8">
            {[['Honors',honors.length],['Championships',honors.filter(h=>h.id==='champion').length],['Award types',earned.length]].map(([label,value])=><div key={label}><p className="font-display text-4xl font-extrabold nums text-[#f5c874]">{value}</p><p className="text-xs font-bold uppercase tracking-wide text-white/75">{label}</p></div>)}
          </div>
          {seasonWithProfile&&<a className="hit mt-5 inline-block rounded-lg border border-white/25 px-3 py-2 text-sm font-bold text-white hover:bg-white/10" href={playerHash(seasonWithProfile,name)}>Player profile →</a>}
        </div>
        <div className="trophy-featured">
          <TrophyArt cell={featured?.cell??0} locked={!featured}/>
          <div className="trophy-featured-caption"><div className="trophy-kicker">{featured?'Featured honor':'Collection begins here'}</div><p className="font-display text-xl font-extrabold uppercase text-white">{featured?featured.name:'League Championship'}</p></div>
        </div>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-extrabold uppercase italic">The collection</h2><p className="mt-1 text-xs text-muted">Select a trophy to inspect its award history.</p></div>
        <div className="inline-flex rounded-lg border border-line bg-soft p-0.5" aria-label="Collection filter">
          {([['all','Full case'],['earned','Earned only']] as const).map(([key,label])=><button key={key} className={'hit rounded-md px-3 py-2 text-sm font-bold '+(filter===key?'bg-navy text-white':'text-muted')} aria-pressed={filter===key} onClick={()=>{setFilter(key);setSelected(null)}}>{label}</button>)}
        </div>
      </div>
      {filter==='earned'&&earned.length===0?<div className="rounded-xl border border-line bg-panel p-6 text-sm text-muted">No recorded honors yet. New trophies appear when official awards are published.</div>:<div className="trophy-cabinet">
        {shelves.map(group=>{
          const family=all.filter(t=>t.family===group.id);
          const items=family.filter(t=>filter==='all'||honors.some(h=>h.id===t.id));
          if(!items.length)return null;
          const open=items.find(t=>t.id===selected);
          const wins=open?honors.filter(h=>h.id===open.id):[];
          return <section key={group.id} className="trophy-shelf">
            <div className="trophy-shelf-label"><span>{group.label}</span><span>{family.filter(t=>honors.some(h=>h.id===t.id)).length}/{family.length}</span></div>
            <div className={'trophy-slots '+(group.id==='signature'||(group.id==='teams'&&family.length===3)?'trophy-signature':'')}>
              {items.map(item=><TrophyTile key={item.id} item={item} honors={honors.filter(h=>h.id===item.id)} expanded={selected===item.id} onClick={()=>setSelected(selected===item.id?null:item.id)}/>)}
            </div>
            <div className="trophy-ledge" aria-hidden="true"/>
            {open&&<div className="trophy-inspect">
              <div className="max-w-[108px] shrink-0"><TrophyArt cell={open.cell} locked={!wins.length}/></div>
              <div className="min-w-0"><h3 className="font-display text-xl font-extrabold uppercase text-white">{open.name}</h3><p className="mt-1 text-sm text-white/70">{open.description}</p>
                {wins.length?<div className="mt-3 flex flex-wrap gap-2">{wins.map(w=><a key={w.season+w.name} href={viewHash(w.season,'league-awards')} className="hit trophy-season">{SEASON_NAME[w.season]}{open.id==='other'?' · '+w.name:''} →</a>)}</div>:<p className="mt-3 text-sm font-semibold text-[#f5c874]">Not earned yet.</p>}
              </div>
              <button type="button" className="ml-auto self-start px-2 py-1 text-xl text-white/80 hover:text-white" aria-label="Close trophy details" onClick={()=>setSelected(null)}>×</button>
            </div>}
          </section>;
        })}
      </div>}
      <p className="text-xs text-muted">The case displays original Pact collectible designs. Awards and championship memberships are from the published league record.</p>
    </>}
  </div>;
}
