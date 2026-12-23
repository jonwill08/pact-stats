import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importedMove, kindLabel } from './liveMoves.ts';

test('an imported label splits into the move and the players, without repeating the team', () => {
  assert.deepEqual(importedMove('Team Vee Re-signed Sam_iwnl1', 'Team Vee'), { type: 'Re-signed', who: ['Sam_iwnl1'] });
  assert.deepEqual(importedMove('Team EJ Trade IvFlight, IICertifiedII', 'Team EJ'), { type: 'Trade', who: ['IvFlight', 'IICertifiedII'] });
  assert.deepEqual(importedMove('League Ruling CashoutAC', 'League'), { type: 'Ruling', who: ['CashoutAC'] });
});

test('a sentence written by PactBot is not taken apart', () => {
  assert.equal(importedMove('Cut extends CashoutAC, 1 yr', 'Team Cut'), null);
  assert.equal(importedMove(null, 'Team Cut'), null);
});

test('database kinds read as words', () => {
  assert.equal(kindLabel('contract_change'), 'Contract');
  assert.equal(kindLabel('sign'), 'Signed');
  assert.equal(kindLabel('un-retired'), 'Un-retired');
  assert.equal(kindLabel('some_new_kind'), 'Some new kind');
});
