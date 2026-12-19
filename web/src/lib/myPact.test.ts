import test from 'node:test';
import assert from 'node:assert/strict';
import { preferences, recentGames } from './myPact.ts';
import type { Game } from '../types.ts';

test('corrupt settings and retired tags cannot leak into the dashboard', () => {
  for (const raw of [null, 'null', '{', '[]']) assert.deepEqual(preferences(raw, [], []), {player:'', team:''});
  assert.deepEqual(preferences('{"player":"X","team":"A"}', ['Y'], ['A']), {player:'', team:'A'});
});
test('combine both favorites once per game and show the latest five first', () => {
  const games = Array.from({length:8}, (_,id) => ({id, sides:[{team:id%2?'A':'B',players:[{p:id<7?'X':'Y'}]}]})) as Game[];
  assert.deepEqual(recentGames(games,'X','A').map(g=>g.id), [7,6,5,4,3]);
  assert.equal(recentGames(games,'X','')[0].id,6);
  assert.deepEqual(recentGames(games,'',''),[]);
});

import { latestStats, playerMembership, qualifiedRank, performanceGames } from './myPact.ts';
import type { Consts, PlayerAvg, SeasonData, SeasonKey } from '../types.ts';
test('current membership must come from a unique active deal or captain, never a past transfer',()=>{
  const consts = {CAPT3:{B:'Captain'},FREE_AGENTS:[['FA','FA','']],CONTRACTS4:[
    {team:'A',rows:[['Gone','X','Traded',null,'ok',''],['Y','Y','2 yrs','2 yrs','ok','']]},
    {team:'B',rows:[['X','X','2 yrs','2 yrs','ok','']]}
  ]} as unknown as Consts;
  assert.equal(playerMembership(consts,'X').team,'B');
  assert.equal(playerMembership(consts,'Captain').captain,true);
  assert.equal(playerMembership(consts,'FA').freeAgent,true);
  consts.CONTRACTS4[0].rows[0][0]='X';
  assert.equal(playerMembership(consts,'X').team,'');
  assert.equal(playerMembership(consts,'X').conflict,true);
});
test('stats fallback never uses a future season and ranks use the qualified pool',()=>{
  const row={player:'X',gp:5,pts:10} as PlayerAvg;
  const seasons=Object.fromEntries(['s1','s2','s3','s4'].map((s,i)=>[s,{players:i===2?[row]:[]}])) as Record<SeasonKey,SeasonData>;
  assert.equal(latestStats(seasons,'s2','X'),null);
  assert.equal(latestStats(seasons,'s4','X')?.season,'s3');
  assert.equal(qualifiedRank([row,{player:'Z',gp:1,pts:20} as PlayerAvg],'X','pts',5),1);
  assert.equal(qualifiedRank([row],'X','pts',7),null);
});
test('performance chart skips partial and graded out box scores',()=>{
  const games=[{id:1,full:true,sides:[{players:[{p:'X',pts:2}]}]},{id:2,full:false,sides:[{players:[{p:'X',pts:4}]}]},{id:3,full:true,sides:[{players:[{p:'X',note:'Graded out'}]}]}] as Game[];
  assert.deepEqual(performanceGames({games} as SeasonData,'X').map(x=>x.g.id),[1]);
});

import { activityFor } from './myPact.ts';
test('live activity matches canonical public ID, not another player mentioned in a move',()=>{
 const old={d:'Dec 1',team:'B',type:'sign',who:['X']};
 const matching={d:'Dec 2',team:'B',type:'trade',who:['B acquires X'],player_id:'p-x'};
 const other={d:'Dec 3',team:'A',type:'trade',who:['X'],player_id:'p-other'};
 const noId={d:'Dec 4',team:'B',type:'trade',who:['X'],player_id:null};
 assert.deepEqual(activityFor([old,matching,other,noId],'X','','p-x'),[matching,old]);
 assert.deepEqual(activityFor([old,matching,other,noId],'X','A','p-x'),[other,matching,old]);
 assert.deepEqual(activityFor([old,matching,other,noId],'X',''),[old]);
});
