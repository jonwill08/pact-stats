import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { offseasonHome } from './homeSeason.ts';

test('S4 offseason opens on default and S4 home only', () => {
  for (const hash of ['', '#home', '#s4-home']) assert.equal(offseasonHome(hash, 0), true);
  for (const hash of ['#s3-home', '#s2-home', '#players']) assert.equal(offseasonHome(hash, 0), false);
});

test('first S4 game retires the banner', () => {
  for (const hash of ['#home', '#s4-home']) assert.equal(offseasonHome(hash, 1), false);
});
