import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Deal } from './contractRules.ts';
import { sheetWarnings } from './sheetWarnings.ts';

const honors = { AW: [], AW2O: [], AW3O: [] };
const deal = (n: number, extra: Partial<Deal> = {}): Deal => ({ display: `P${n}`, gamertag: `P${n}`, years_left: 1, deal: '1 yr', ...extra });
const sheet = (contracts: Deal[]) => ({ team: 'Team Vee', captain: 'Cap', cap: 12, used: null, contracts });

test('a legal sheet has no warnings', () => {
  assert.deepEqual(sheetWarnings(sheet([1, 2, 3, 4].map((n) => deal(n))), honors), []);
});

test('seven players besides the captain is legal, an eighth and a blown cap are named', () => {
  assert.deepEqual(sheetWarnings(sheet([1, 2, 3, 4, 5, 6, 7].map((n) => deal(n))), honors), []);
  assert.deepEqual(sheetWarnings(sheet([1, 2, 3, 4, 5, 6, 7, 8].map((n) => deal(n, { years_left: 2 }))), honors), ['16 tokens, cap 12', '8 players, max 7']);
});

test('team options are never a breach, whatever the number or length', () => {
  assert.deepEqual(sheetWarnings(sheet([1, 2, 3, 4].map((n) => deal(n, { deal: '2 yrs + team option', years_left: 2 }))), honors), []);
});

test('a player option is only legal for an award winner', () => {
  const rows = [deal(1, { deal: '2 yrs + player option' }), deal(2), deal(3), deal(4)];
  assert.deepEqual(sheetWarnings(sheet(rows), honors), ['P1 has a player option but no award']);
  assert.deepEqual(sheetWarnings(sheet(rows), { ...honors, AW3O: [{ name: 'MVP', w: ['P1'] }] }), []);
  const three = [1, 2, 3].map((n) => deal(n, { deal: '2 yrs + player option' }));
  assert.deepEqual(sheetWarnings(sheet([...three, deal(4)]), { ...honors, AW3O: [{ name: 'All-Pact 1st Team', w: ['P1', 'P2', 'P3'] }] }), []);
});

test('unverified tags and open rulings are not called breaches', () => {
  const rows = [deal(1, { gamertag: null }), deal(2, { note: 'Signed back after his deal ended.' }), deal(3), deal(4)];
  assert.deepEqual(sheetWarnings(sheet(rows), honors), []);
});
