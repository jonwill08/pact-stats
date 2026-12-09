import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysEarlier, latestSlateDate, parseSlateDate, rankMove } from './rankMove.ts';

const dates = ['Nov 29', 'Nov 30', 'Dec 1', 'Dec 8'];

test('climbed spots are the old index minus the new one', () => {
  const previous = ['a', 'b', 'c'];
  const current = ['c', 'a', 'b'];
  assert.deepEqual(rankMove('c', current, previous), { kind: 'up', spots: 2 });
  assert.deepEqual(rankMove('b', current, previous), { kind: 'down', spots: 1 });
  assert.deepEqual(rankMove('a', current, previous), { kind: 'down', spots: 1 });
});

test('same place is a dash, and a name missing a week ago is new', () => {
  assert.deepEqual(rankMove('a', ['a', 'b'], ['a', 'b']), { kind: 'same' });
  assert.deepEqual(rankMove('c', ['c', 'a'], ['a', 'b']), { kind: 'new' });
  assert.deepEqual(rankMove('a', ['a'], []), { kind: 'new' });
});

test('a week earlier is the latest date minus 7 days, and that morning is excluded', () => {
  const latest = latestSlateDate(dates);
  assert.ok(latest);
  const cut = daysEarlier(latest, 7);
  assert.equal(cut.getMonth(), 11);
  assert.equal(cut.getDate(), 1);
  const dec1 = parseSlateDate('Dec 1', dates);
  const nov30 = parseSlateDate('Nov 30', dates);
  assert.ok(dec1 && nov30);
  assert.equal(dec1.getTime() < cut.getTime(), false);
  assert.equal(nov30.getTime() < cut.getTime(), true);
});
