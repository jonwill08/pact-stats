import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseAccount, playerId, teamId, accountFavorites, parseLinkRequest, validateGamertag } from './myPactAccount.ts';
const payload={schema_version:1,signed_in:true,user_id:'u1',linked:true,link_status:'linked',gamertag:'DemoTag',is_captain:true,captain_team_name:'Team Demo',preferences:{favorite_player_id:null,favorite_team_id:'team-demo',default_season:'s4',sections:{logs:true,ranks:false,contracts:true}}};
test('account parser validates caller and prevents a favorite from claiming captain status',()=>{
  assert.equal(parseAccount(payload,'u1').is_captain,true);
  assert.equal(parseAccount(payload,'u1').is_admin,false);
  assert.equal(parseAccount({...payload,is_captain:false,captain_team_name:null,is_admin:true},'u1').is_admin,true);
  assert.equal(parseAccount({...payload,is_captain:false,captain_team_name:null,is_admin:true},'u1').is_captain,false);
  assert.throws(()=>parseAccount(payload,'other'));
  assert.throws(()=>parseAccount({...payload,linked:false,link_status:'unlinked'},'u1'));
  assert.throws(()=>parseAccount({...payload,is_admin:'yes'},'u1'));
});
test('static roster preference IDs match backend normalization',async()=>{
  const want='p'+createHash('sha256').update('demotag').digest('hex').slice(0,16);
  assert.equal(await playerId('Demo_Tag'),want);
  assert.equal(teamId('Team Demo'),'team-demo');
  assert.deepEqual(await accountFavorites(parseAccount(payload,'u1'),['DemoTag','Other'],['Team Demo']),{player:'DemoTag',team:'Team Demo'});
  assert.equal((await accountFavorites(parseAccount({...payload,linked:false,link_status:'unlinked',is_captain:false,captain_team_name:null,preferences:{...payload.preferences,favorite_player_id:want}},'u1'),['DemoTag'],[])).player,'DemoTag');
});

test('gamertag request parsing keeps verification status separate from identity',()=>{
  assert.equal(parseLinkRequest(null),null);
  const request={gamertag:'Demo Tag',status:'pending',requested_at:'2026-12-18T00:00:00Z'};
  assert.deepEqual(parseLinkRequest(request),request);
  assert.equal(validateGamertag('  Demo Tag  '),'Demo Tag');
  assert.throws(()=>validateGamertag(''));
  assert.throws(()=>validateGamertag('a'.repeat(51)));
  assert.throws(()=>parseLinkRequest({...request,status:'verified'}));
  assert.throws(()=>parseLinkRequest({...request,requested_at:'bad'}));
});
test('verified player lookup tolerates a casing difference',async()=>{
  assert.equal((await accountFavorites(parseAccount(payload,'u1'),['demotag'],[])).player,'demotag');
});
