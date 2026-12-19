import { SEASONS, type SeasonKey } from '../types.ts';

export type AccountPreferences = {
  favorite_player_id: string | null;
  favorite_team_id: string | null;
  default_season: SeasonKey | null;
  sections: {logs:boolean;ranks:boolean;contracts:boolean};
};
export type PreferencePatch = Partial<Omit<AccountPreferences,'sections'>> & {sections?:Partial<AccountPreferences['sections']>};
export type AccountProfile = {
  signed_in:true; user_id:string; linked:boolean;
  link_status:'no_discord_identity'|'unlinked'|'unverified'|'linked';
  gamertag:string|null; is_captain:boolean; captain_team_name:string|null;
  preferences:AccountPreferences;
};
function obj(v:unknown): Record<string,unknown> {
  if(!v || typeof v!=='object'||Array.isArray(v))throw Error('Invalid account response');
  return v as Record<string,unknown>;
}
function optional(v:unknown):string|null {
  if(v===null)return null;
  if(typeof v!=='string'||!v.trim())throw Error('Invalid account response');
  return v;
}
export function parseAccount(payload:unknown,userId:string):AccountProfile {
  const p=obj(payload), prefs=obj(p.preferences), sections=obj(prefs.sections);
  if(p.schema_version!==1||p.signed_in!==true||p.user_id!==userId||typeof p.linked!=='boolean'||
    !['no_discord_identity','unlinked','unverified','linked'].includes(String(p.link_status)) ||
    p.linked!==(p.link_status==='linked')||typeof p.is_captain!=='boolean'||
    (p.is_captain&&(!p.linked||!p.captain_team_name)))throw Error('Invalid account response');
  for(const k of ['logs','ranks','contracts'])if(typeof sections[k]!=='boolean')throw Error('Invalid account preferences');
  const tag=optional(p.gamertag);
  if(p.linked&&!tag)throw Error('Missing linked player');
  const season=optional(prefs.default_season);
  return {signed_in:true,user_id:userId,linked:p.linked,link_status:p.link_status as AccountProfile['link_status'],
    gamertag:tag,is_captain:p.is_captain,captain_team_name:optional(p.captain_team_name),
    preferences:{favorite_player_id:optional(prefs.favorite_player_id),favorite_team_id:optional(prefs.favorite_team_id),
      default_season:SEASONS.includes(season as SeasonKey)?season as SeasonKey:null,
      sections:{logs:sections.logs as boolean,ranks:sections.ranks as boolean,contracts:sections.contracts as boolean}}};
}

// Same deterministic IDs as pact-bot league_import.py. These identify public
// favorites when league tables have not been imported. They grant no role.
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,'');
export function teamId(name:string) {return 'team-'+norm(name).replace(/^team/,'');}
export async function playerId(tag:string) {
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(norm(tag)));
  return 'p'+Array.from(new Uint8Array(digest).slice(0,8),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function accountFavorites(profile:AccountProfile,players:string[],teams:string[]) {
  const ids=await Promise.all(players.map(async tag=>({tag,id:await playerId(tag)})));
  return {
    player:profile.linked ? players.find(tag=>tag===profile.gamertag)||'' : ids.find(p=>p.id===profile.preferences.favorite_player_id)?.tag||'',
    team:teams.find(t=>teamId(t)===profile.preferences.favorite_team_id)||'',
  };
}
