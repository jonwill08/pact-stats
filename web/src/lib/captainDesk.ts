import type { AccountProfile } from './myPactAccount.ts';
import type { Contract, SeasonData } from '../types.ts';
import type { LeagueSnapshot } from '../data/leagueSnapshot.ts';
import { bestDuos } from './duos.ts';
import { resolvedTag } from '../data/liveSeason.ts';

export function captainTeam(profile: AccountProfile | null | undefined) {
  return profile?.linked && profile.gamertag && profile.is_captain === true ? profile.captain_team_name || '' : '';
}
export function deskRoster(sheet: Contract | undefined, captain: string, live?: LeagueSnapshot, teamId?: string) {
  if (live) return live.contracts.filter(c=>c.team_id===teamId && c.player_id!==live.teams.find(t=>t.id===teamId)?.captain_player_id && (!captain||c.gamertag.toLowerCase()!==captain.toLowerCase())).map(c=>({
    name:c.gamertag, tag:resolvedTag(c), years:c.years_left,
    terms:[c.status,c.option&&c.option+' option',c.no_trade&&'no-trade',c.guaranteed_starter&&'guaranteed starter'].filter(Boolean).join(' · '),
    review:c.unresolved.length>0||c.status==='pending'||!resolvedTag(c)||c.years_left===null||c.no_trade===null||c.guaranteed_starter===null||c.reserve===null, note:c.unresolved.join(', ').replaceAll('_',' '),
    benched:c.bench_status==='commissioner_benched',
  }));
  return (sheet?.rows??[]).filter(r=>! /^(gone|cut|released|waived)$/i.test(r[0].trim()) && r[1]?.toLowerCase()!==captain.toLowerCase()).map(r=>({
    name:r[1]||r[0], tag:r[1], years:/^\s*\d+\b/.test(r[3]??'')?parseInt(r[3]!,10):null,
    terms:r[2], review:!r[1]||['warn','bad'].includes(r[4]??''), note:r[5], benched:false,
  }));
}
export function teamDuos(data: SeasonData, team:string) {
  return bestDuos(data.games.filter(g=>!g.playoff&&g.sides.some(s=>s.team===team)).map(g=>({
    ...g,sides:g.sides.map(s=>s.team===team?s:{...s,players:[]}),
  })));
}
export type SavedTrade = {hash:string;label:string};
export const deskKey=(uid:string,team:string,kind:'shortlist'|'trades')=>'pact.desk.v1:'+uid+':'+team+':'+kind;
export function readDeskList<T>(key:string, valid:(item:unknown)=>item is T):T[] {
  try {const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value.filter(valid).slice(0,100):[];}catch{return [];}
}
export function writeDeskList<T>(key:string, value:T[]) {
  try{localStorage.setItem(key,JSON.stringify(value.slice(0,100)));return true;}catch{return false;}
}
export const isName=(v:unknown):v is string=>typeof v==='string'&&v.length<=128;
export function isSavedTrade(v:unknown):v is SavedTrade {
  if(!v||typeof v!=='object')return false;
  const item=v as SavedTrade;
  return typeof item.hash==='string'&&item.hash.startsWith('#s4-league-trade/v1/')&&item.hash.length<=512&&typeof item.label==='string'&&item.label.length<=500;
}
