import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPair, tradeBook, tradeHash, readTrade, simulate } from './trades.ts';

const book = tradeBook(['A', 'B'].map((team, i) => ({
  team, cap: 12, used: 2+i, rows: [
    ['Gone','Old','Traded',null,'ok',''],
    [team,team,'NTC', (1+i)+' yrs','ok',''],
    ['Unknown',null,'1 yr','1 yr','warn',''],
    ['Cap','Cap','1 yr','1 yr','ok',''],
  ],
})), { A:'Cap', B:'Cap' });
const ctx = { award_names: [], box_players: [], aliases: {}, titles: {} };
const pair = emptyPair();
pair[0].out.push(0);
pair[1].out.push(0);

test('trade swaps committed years without changing the source', () => {
  const copy = structuredClone(book);
  const result = simulate(book, pair, ctx);
  assert.deepEqual(result.map(x => x.after.used), [3, 2]);
  assert.equal(result[0].incoming[0].no_trade, true);
  assert.deepEqual(book, copy);
});

test('versioned links reject changed terms, duplicates, invalid teams and locked deals', () => {
  const hash = tradeHash(book, pair);
  assert.deepEqual(readTrade(hash, book), pair);
  assert.equal(readTrade(hash, [...book].reverse()), null);
  const changed = structuredClone(book);
  changed[0].contracts[0].years_left = 3;
  assert.equal(readTrade(hash, changed), null);
  for (const end of ['0.0.0/1','0/0','0.1/1','0.2/1','0.999/1','0/9','0/-1','0/1/2']) {
    assert.equal(readTrade(hash.split('/').slice(0,3).join('/') + '/' + end, book), null);
  }
});

test('one-sided proposals move a roster spot and keep unresolved players counted', () => {
  const result = simulate(book, [pair[0], emptyPair()[1]], ctx);
  assert.deepEqual(result.map(x => x.after.roster), [1,3]);
  assert.equal(result[0].before.roster, 2);
});

import { liveTradeBook, tradeSource, locked } from './trades.ts';
import { parseSnapshot } from '../data/leagueSnapshot.ts';
import fixture from './fixtures/league_snapshot_s4.json' with {type:'json'};
const row=fixture.contracts[0];
const liveFixture={
 ...fixture,
 teams:[
  {...fixture.teams[0],id:'t1',name:'A',captain_player_id:'p-cap-a',captain_gamertag:'CapA',used:3},
  {...fixture.teams[0],id:'t2',name:'B',captain_player_id:'p-cap-b',captain_gamertag:'CapB',used:3},
 ],
 contracts:[
  {...row,team_id:'t1',player_id:'p-cap-a',gamertag:'CapA',years_left:1,option:null},
  {...row,team_id:'t1',player_id:'p-a',gamertag:'AceA',years_left:2,option:'team',unresolved:['pending_prior_option','sheet_warning'],no_trade:true},
  {...row,team_id:'t1',player_id:'u-a',gamertag:'Unresolved',years_left:1,option:null},
  {...row,team_id:'t1',player_id:'p-bench',gamertag:'Bench',status:'benched',bench_status:'commissioner_benched',roster_status:'bench',years_left:5},
  {...row,team_id:'t2',player_id:'p-b',gamertag:'AceB',years_left:3,option:'player',unresolved:[]},
 ],
};
test('live projections preserve typed clauses, captain exclusion, bench refunds, and uncertainty',()=>{
 const snapshot=parseSnapshot([liveFixture]);const b=liveTradeBook(snapshot);
 assert.equal(locked(b[0],b[0].contracts[0]),'Captain');
 assert.equal(locked(b[0],b[0].contracts[2]),'Unverified');
 assert.equal(locked(b[0],b[0].contracts[3]),'Benched');
 const p:[{team:number;out:number[]},{team:number;out:number[]}]=[{team:0,out:[1]},{team:1,out:[0]}];
 const original=structuredClone(b);
 const result=simulate(b,p,{...ctx,award_names:['AceB']});
 assert.deepEqual(result.map(x=>x.before.used),[3,3]);
 assert.deepEqual(result.map(x=>x.after.used),[4,2]);
 assert.equal(result[1].incoming[0].no_trade,true);
 assert.equal(result[0].before.teamOptions,0);
 assert.ok(result[1].after.findings.some(f=>f.code==='pending_prior_option'));
 assert.ok(result[1].after.findings.some(f=>f.code==='sheet_warning'));
 assert.deepEqual(b,original);
 assert.deepEqual(readTrade(tradeHash(b,p),b),p);
 assert.equal(readTrade(tradeHash(b,p),liveTradeBook(parseSnapshot([{...liveFixture,revision:43}]))),null);
});
test('live source refuses stale or missing snapshots; does not fall back to legacy sheets',()=>{
 const snap=parseSnapshot([liveFixture]);
 assert.equal(tradeSource([],{},true),null);
 assert.equal(tradeSource([],{},true,snap,true),null);
 assert.equal(tradeSource([],{},true,parseSnapshot([{...liveFixture,teams:liveFixture.teams.map(t=>({...t,captain_player_id:null}))}])),null);
 assert.equal(tradeSource([],{},true,snap)?.length,2);
});
test('unknown live clauses and years are never selectable or expressed as known totals',()=>{
 const changed=structuredClone(liveFixture);
 changed.contracts[4].no_trade=null as any;
 changed.contracts[4].years_left=null as any;
 const b=liveTradeBook(parseSnapshot([changed]));
 assert.equal(locked(b[1],b[1].contracts[0]),'Unknown clause');
 const sides=simulate(b,emptyPair(),ctx);
 assert.equal(sides[1].before.used,null);
 assert.equal(sides[1].before.ntcs,null);
 assert.ok(sides[1].before.findings.some(f=>f.code==='unknown_clauses'));
});
