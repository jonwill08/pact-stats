import { SEASONS, SEASON_NAME, type Consts, type SeasonData, type SeasonKey } from '../types.ts';
import { playerHash, teamHash } from './hash.ts';
import { shortTeam } from './format.ts';
import type { LeagueSnapshot } from '../data/leagueSnapshot.ts';

export function leagueSearch(query:string,seasons:Record<SeasonKey,SeasonData>,consts:Consts,season:SeasonKey,live?:LeagueSnapshot){
  const q=query.trim().toLowerCase();
  if(!q)return [];
  const score=(s:string)=>{const t=s.toLowerCase();return t===q?0:t.startsWith(q)?1:t.includes(q)?2:9;};
  const players=new Map<string,{sub:string;season:SeasonKey}>();
  const add=(tag:string|null|undefined,sub:string,k:SeasonKey)=>{
    if(tag&&!consts.HIDDEN[tag]&&!players.has(tag))players.set(tag,{sub,season:k});
  };
  const addCurrent=()=>{
    for(const team of consts.CONTRACTS4)for(const row of team.rows)
      if(!/^(gone|cut|released|waived)$/i.test(row[0].trim()))add(row[1],team.team+' · S4 contract','s4');
    for(const [team,tag] of live?live.teams.map(t=>[t.name,t.captain_gamertag] as const):Object.entries(consts.CAPT3))add(tag,team+' · Captain','s4');
    for(const row of consts.FREE_AGENTS)add(row[1],'Listed free agent','s4');
  };
  // On S4, current verified participants take precedence over historical stats.
  if(season==='s4')addCurrent();
  for(const k of SEASONS.slice().reverse())for(const p of [...seasons[k].players,...seasons[k].po_players])add(p.player,p.team+' · '+SEASON_NAME[k],k);
  // Historical views still find S4 participants with no prior games.
  if(season!=='s4')addCurrent();
  const ps=[...players.entries()].map(([name,info])=>({kind:'p' as const,label:name,sub:info.sub,hash:playerHash(info.season,name),s:Math.min(score(name),consts.NICK[name]?score(consts.NICK[name])+1:9)}));
  const teams=[...new Set([...seasons[season].standings.map(t=>t.team),...(season==='s4'?consts.CONTRACTS4.map(t=>t.team):[])])];
  const ts=teams.map(team=>({kind:'t' as const,label:team,sub:'Team · '+SEASON_NAME[season],hash:teamHash(season,team),s:Math.min(score(team),score(shortTeam(team)))}));
  return [...ts,...ps].filter(x=>x.s<9).sort((a,b)=>a.s-b.s||a.label.localeCompare(b.label)).slice(0,8);
}
