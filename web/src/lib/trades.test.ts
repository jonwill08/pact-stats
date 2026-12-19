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
