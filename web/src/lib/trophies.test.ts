import test from 'node:test';
import assert from 'node:assert/strict';
import { playerHonors, trophyId } from './trophies.ts';
import { parseRoute, trophyHash } from './hash.ts';
import type { Consts } from '../types.ts';
const c = {
  S1CHAMPS:['X'],S2CHAMPS:['X'],S3CHAMPS:[],
  AW:[{name:'Champions',team:'Team A',players:[]},{name:'Coach / GM of the Year',final:true,players:[['X','']]},{name:'MVP',final:false,players:[['X','']]}],
  AW2O:[{name:'MVP',w:['X']},{name:'MVP',w:['X']},{name:'Most Improved',pending:true,w:['X']}],
  AW3O:[{name:'All-Pact 1st Team',w:['X','Y']},{name:'Future award',w:['X']}]
} as unknown as Consts;
test('trophy case reflects official awards, counts repeated seasonal wins and ignores pending duplicates',()=>{
  const h=playerHonors(c,'X');
  assert.equal(h.length,6);
  assert.equal(h.filter(x=>x.id==='champion').length,2);
  assert.equal(h.filter(x=>x.id==='mvp').length,1);
  assert.equal(h.filter(x=>x.id==='captain').length,1);
  assert.equal(h.filter(x=>x.id==='other').length,1);
  assert.equal(playerHonors(c,'Y').length,1);
  assert.deepEqual(playerHonors(c,''),[]);
});
test('season 1 coaching award and later captain award share one trophy type',()=>{
  assert.equal(trophyId('Coach / GM of the Year'),trophyId('Captain/GM of the Year'));
});
test('sharing a trophy case roundtrips an encoded gamertag and explicit season',()=>{
  const r=parseRoute(trophyHash('s4','A / B # C'));
  assert.equal(r.kind,'trophies');
  if(r.kind==='trophies'){assert.equal(r.name,'A / B # C');assert.equal(r.season,'s4');}
});
