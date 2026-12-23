import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareCells } from './sortRows.ts';

const sorted = (values: (number | string | null)[], dir: number) => values.slice().sort((a, b) => compareCells(a, b, dir));

test('blanks sort last in both directions, below zero and negatives', () => {
  const values = [null, 0, -1, 50, null, -3, -1];
  assert.deepEqual(sorted(values, 1), [-3, -1, -1, 0, 50, null, null]);
  assert.deepEqual(sorted(values, -1), [50, 0, -1, -1, -3, null, null]);
});

test('names sort alphabetically and ties compare equal', () => {
  assert.deepEqual(sorted(['b', 'a', null], 1), ['a', 'b', null]);
  assert.equal(compareCells(4, 4, -1) || 0, 0);
  assert.equal(compareCells(null, undefined, 1), 0);
});
