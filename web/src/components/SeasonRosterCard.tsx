import { useLeague } from '../data/LeagueContext';
import { SEASONS, type Contract } from '../types';
import { deskRoster } from '../lib/captainDesk';
import rules from '../data/rules.json';
import { Card, PlayerLink, TeamLink, TeamMark } from './ui';

export function SeasonRosterCard({sheet,linkTeam=true}:{sheet:Contract;linkTeam?:boolean}){
  const {seasons,consts,live}=useLeague();
  const current=live?.teams.find(t=>t.name===sheet.team);
  const captain=live?(current?.captain_gamertag??''):consts.CAPT3[sheet.team]??'';
  const roster=deskRoster(sheet,captain,live,current?.id);
  const listed=roster.filter(r=>!r.benched).length;
  const remaining=sheet.cap!=null&&sheet.used!=null?sheet.cap-sheet.used:null;
  const lastPlayed=(tag:string)=>SEASONS.slice().reverse().find(k=>seasons[k].players.some(p=>p.player===tag)||seasons[k].po_players.some(p=>p.player===tag));
  const capSeason=captain&&lastPlayed(captain);
  return <Card>
    <div className="flex items-center gap-3"><TeamMark team={sheet.team} className="h-12 w-12 shrink-0"/><div className="min-w-0 flex-1"><h2 className="font-display text-2xl font-extrabold uppercase">{linkTeam?<TeamLink team={sheet.team} season="s4">{sheet.team}</TeamLink>:sheet.team+' · Current roster'}</h2><p className="text-xs text-muted">{captain?<>{capSeason?<PlayerLink name={captain} season={capSeason}/>:<PlayerLink name={captain} season="s4"/>} · Captain</>:'Captain unverified'}</p></div></div>
    <div className="my-3 grid grid-cols-2 gap-2 rounded-lg bg-soft p-3 text-center">
      <div><p className="text-xs text-muted">Roster listed · excludes captain</p><p className={'font-display text-2xl font-extrabold nums '+(listed>rules.rosterMax?'text-bad':'')}>{listed}/{rules.rosterMax}</p></div>
      <div><p className="text-xs text-muted">Tokens available</p><p className={'font-display text-2xl font-extrabold nums '+(remaining!=null&&remaining<0?'text-bad':'text-accent')}>{remaining??'–'}</p></div>
    </div>
    <ul className="divide-y divide-line">
      {roster.map((r,i)=><li className="flex justify-between gap-2 py-2.5 text-sm" key={i}>
        <div className="min-w-0 break-words"><strong>{r.tag?<PlayerLink name={r.tag} season="s4"/>:r.name}</strong>{!r.tag&&<span className="ml-2 text-[10px] text-muted">Unverified</span>}
        <p className="text-xs text-muted">{r.terms}</p>{r.benched&&<p className="text-xs text-muted">Commissioner benched · excluded from roster count</p>}{r.review&&<p className="text-xs font-semibold text-bad">Needs review</p>}</div>
        <span className="shrink-0 text-xs font-semibold text-muted">{r.years==null?'Unknown':r.years+' yr'+(r.years===1?'':'s')}</span>
      </li>)}
    </ul>
    <p className="mt-3 text-xs text-muted">{live?'Database revision '+live.revision:'Posted contract sheet'} · <a className="font-semibold text-accent hover:underline" href="#s4-league-contracts">Full terms →</a></p>
  </Card>;
}
