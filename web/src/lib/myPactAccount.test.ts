import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseAccount, playerId, teamId, accountFavorites } from './myPactAccount.ts';
const payload={schema_version:1,signed_in:true,user_id:'u1',linked:true,link_status:'linked',gamertag:'DemoTag',is_captain:true,captain_team_name:'Team Demo',preferences:{favorite_player_id:null,favorite_team_id:'team-demo',default_season:'s4',sections:{logs:true,ranks:false,contracts:true}}};
test('account parser validates caller and prevents a favorite from claiming captain status',()=>{
  assert.equal(parseAccount(payload,'u1').is_captain,true);
  assert.throws(()=>parseAccount(payload,'other'));
  assert.throws(()=>parseAccount({...payload,linked:false,link_status:'unlinked'},'u1'));
});
test('static roster preference IDs match backend normalization',async()=>{
  const want='p'+createHash('sha256').update('demotag').digest('hex').slice(0,16);
  assert.equal(await playerId('Demo_Tag'),want);
  assert.equal(teamId('Team Demo'),'team-demo');
  assert.deepEqual(await accountFavorites(parseAccount(payload,'u1'),['DemoTag','Other'],['Team Demo']),{player:'DemoTag',team:'Team Demo'});
  assert.equal((await accountFavorites(parseAccount({...payload,linked:false,link_status:'unlinked',is_captain:false,captain_team_name:null,preferences:{...payload.preferences,favorite_player_id:want}},'u1'),['DemoTag'],[])).player,'DemoTag');
});
