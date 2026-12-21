import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRoute } from './hash.ts';
import { pageKey, scrollMove } from './scrollMemory.ts';

const key = (hash: string) => pageKey(parseRoute(hash));

test('a different player, team, game or view is a different page', () => {
  assert.notEqual(key('#p/EXGKILLA'), key('#p/szning'));
  assert.notEqual(key('#t/Team%20EJ'), key('#t/Team%20Cut'));
  assert.notEqual(key('#s2-game-g1'), key('#s3-game-g1'));
  assert.notEqual(key('#players-stats'), key('#p/EXGKILLA'));
  assert.notEqual(key('#p/EXGKILLA'), key('#trophy-case/EXGKILLA'));
});

test('season, filter and tab changes stay on the same page', () => {
  assert.equal(key('#s2-players-stats'), key('#s3-players-stats'));
  assert.equal(key('#s3-league-news/rankings'), key('#s3-league-news/analysis'));
  assert.equal(key('#s3-league-awards/races'), key('#s3-league-awards/official'));
  assert.equal(key('#s2-p/EXGKILLA'), key('#s3-p/EXGKILLA'));
});

test('new pages open at the top and visited entries restore', () => {
  assert.equal(scrollMove(false, 'view:players-stats', 'player:EXGKILLA'), 'top');
  assert.equal(scrollMove(false, 'view:league-news', 'view:league-news'), 'stay');
  assert.equal(scrollMove(true, 'player:EXGKILLA', 'view:players-stats'), 'restore');
});
