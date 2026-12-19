import type { Consts, SeasonKey } from '../types.ts';

export const TROPHIES = [
  {id:'champion',name:'League Championship',short:'Champion',family:'signature',cell:0,description:'Awarded to members of a championship roster.'},
  {id:'mvp',name:'Most Valuable Player',short:'MVP',family:'signature',cell:1,description:'Pact’s official regular-season MVP.'},
  {id:'finals-mvp',name:'Finals Most Valuable Player',short:'Finals MVP',family:'signature',cell:2,description:'Pact’s official Finals MVP.'},
  {id:'dpoy',name:'Defensive Player of the Year',short:'DPOY',family:'individual',cell:3,description:'The league’s official individual defensive award.'},
  {id:'mip',name:'Most Improved Player',short:'Most Improved',family:'individual',cell:4,description:'The official Most Improved award.'},
  {id:'newcomer',name:'Newcomer of the Year',short:'Newcomer',family:'individual',cell:5,description:'Awarded to the league’s official top newcomer.'},
  {id:'captain',name:'Captain / GM of the Year',short:'Captain / GM',family:'individual',cell:6,description:'Recognizes excellence in league team management.'},
  {id:'first-team',name:'All-Pact First Team',short:'All-Pact 1st Team',family:'teams',cell:7,description:'Selected to the official All-Pact First Team.'},
  {id:'second-team',name:'All-Pact Second Team',short:'All-Pact 2nd Team',family:'teams',cell:8,description:'Selected to the official All-Pact Second Team.'},
  {id:'defense-team',name:'All-Pact First Team Defense',short:'All-Pact Defense',family:'teams',cell:9,description:'Selected to the official All-Pact defensive team.'},
] as const;
export type Trophy = typeof TROPHIES[number];
export type TrophyId = Trophy['id'];
export type Honor = {season:SeasonKey; name:string; id:TrophyId|'other'};

const IDS: Record<string,TrophyId> = {
  'champions':'champion','champion':'champion',
  'mvp':'mvp','finals mvp':'finals-mvp',
  'defensive player of the year':'dpoy',
  'most improved':'mip','most improved player':'mip',
  'newcomer of the year':'newcomer',
  'captain/gm of the year':'captain','coach/gm of the year':'captain',
  'all-pact 1st team':'first-team','all-pact 2nd team':'second-team',
  'all-pact 1st team defense':'defense-team',
};

export function trophyId(name:string): Honor['id'] {
  return IDS[name.toLowerCase().trim().replace(/\s*\/\s*/g,'/')] || 'other';
}

export function playerHonors(c:Consts,player:string): Honor[] {
  if(!player)return [];
  const honors:Honor[]=[];
  const add=(season:SeasonKey,name:string)=>{
    const id=trophyId(name);
    if(!honors.some(h=>h.season===season && h.id===id && (id!=='other'||h.name===name))) honors.push({season,name,id});
  };
  for(const [s,tags] of [['s1',c.S1CHAMPS],['s2',c.S2CHAMPS],['s3',c.S3CHAMPS]] as const) {
    if(tags.includes(player))add(s,'Champion');
  }
  for(const award of c.AW) if(!award.team && award.final!==false && award.players.some(p=>p[0]===player))add('s1',award.name);
  for(const [s,awards] of [['s2',c.AW2O],['s3',c.AW3O]] as const)
    for(const award of awards)if(!award.pending&&award.w?.includes(player))add(s,award.name);
  return honors.sort((a,b)=>b.season.localeCompare(a.season)||a.name.localeCompare(b.name));
}
