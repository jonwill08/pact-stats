import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Tx } from '../types.ts';
import { recentMoves } from './recentMoves.ts';

const tx = (d: string, who: string): Tx => ({ d, team: 'Team Cut', type: 'Signed', who: [who] });
const order = (rows: Tx[]) => recentMoves(rows).map((r) => r.who[0]);

test('moves on one day are newest first by posted time', () => {
  assert.deepEqual(order([tx('Dec 17 · 1:27 PM', 'b'), tx('Dec 17 · 12:43 PM', 'a'), tx('Dec 17 · 1:58 PM', 'c'), tx('Dec 17 · 11:05 AM', 'z')]), ['c', 'b', 'a', 'z']);
});

test('days keep their logged order across a new year', () => {
  assert.deepEqual(order([tx('Dec 31 · 9:00 PM', 'old'), tx('Jan 1 · 1:00 AM', 'new')]), ['new', 'old']);
});

test('moves without a time stay where they were logged', () => {
  const log = [tx('Dec 16 · 3:00 PM', 'a'), tx('Dec 16', 'b'), tx('Dec 16 · 1:00 PM', 'c')];
  assert.deepEqual(order(log), ['c', 'b', 'a']);
  assert.equal(log[0].who[0], 'a');
});
