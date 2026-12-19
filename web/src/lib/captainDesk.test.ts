import test from 'node:test';
import assert from 'node:assert/strict';
import {captainTeam,deskRoster,deskKey,isSavedTrade} from './captainDesk.ts';
import type {AccountProfile} from './myPactAccount.ts';
import type {Contract} from '../types.ts';
test('only server-verified captain receives a front office team',()=>{
 const p={linked:true,gamertag:'captain',is_captain:true,captain_team_name:'Team EJ'} as AccountProfile;
 assert.equal(captainTeam(p),'Team EJ');
 assert.equal(captainTeam({...p,is_captain:false}),'');
 assert.equal(captainTeam({...p,linked:false}),'');
 assert.equal(captainTeam(null),'');
 assert.notEqual(deskKey('one','Team EJ','shortlist'),deskKey('two','Team EJ','shortlist'));
});
test('roster excludes historical departures and captain, retains unverified players and unknown terms',()=>{
 const sheet={team:'Team EJ',rows:[['Captain','Captain','2 yrs','2 yrs','ok',''],['Gone','Player','Traded',null,'ok',''],['Unknown',null,'Unknown',null,'warn','Check'],['Active','Active','1 yr','1 yr','ok','']]} as Contract;
 const roster=deskRoster(sheet,'captain');
 assert.equal(roster.length,2);
 assert.equal(roster[0].years,null);
 assert.equal(roster[0].review,true);
 assert.equal(roster[1].years,1);
});
test('saved links must be versioned local trade routes',()=>{
 assert.equal(isSavedTrade({hash:'https://wrong.com',label:'x'}),false);
 assert.equal(isSavedTrade({hash:'#s4-league-trade/v1/abc/0.1/2',label:'Trade'}),true);
});
test('live desk honors explicit commissioner bench status and does not guess player identity',async()=>{
 const {parseSnapshot}=await import('../data/leagueSnapshot.ts');
 const {default:fixture}=await import('./fixtures/league_snapshot_s4.json',{with:{type:'json'}});
 const live=parseSnapshot([{...fixture,contracts:[
  fixture.contracts[0],
  {...fixture.contracts[0],player_id:'u-new',gamertag:'Unresolved',status:'benched',bench_status:'commissioner_benched',years_left:null},
 ],free_agents:[]}]);
 const roster=deskRoster(undefined,'DemoGuard',live,'t1');
 assert.equal(roster.length,1);
 assert.equal(roster[0].tag,null);
 assert.equal(roster[0].benched,true);
 assert.equal(roster[0].years,null);
 assert.equal(roster[0].review,true);
});
