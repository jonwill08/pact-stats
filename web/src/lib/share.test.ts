import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRoute } from './hash.ts';
import { sharePath, shareSlug, shareTarget } from './share.ts';

test('slugs are file-safe and distinct', () => {
  const names = ['B Evans 4', 'B_Evans_4', 'Philly(SF)', 'X-iEatBots-X', 'a~20b', 'a b', 'é', '../x'];
  const slugs = names.map(shareSlug);
  assert.equal(new Set(slugs).size, names.length);
  for (const s of slugs) assert.match(s, /^[A-Za-z0-9_~-]+$/);
  assert.equal(sharePath('player', 's3', 'EXGKILLA'), 'share/s3/player/EXGKILLA.html');
});

test('a share page points at the same season, player, team or game', () => {
  const player = parseRoute(shareTarget('player', 's2', 'Philly(SF)'));
  assert.ok(player.kind === 'player' && player.name === 'Philly(SF)' && player.season === 's2');
  const team = parseRoute(shareTarget('team', 's3', 'Team EJ'));
  assert.ok(team.kind === 'team' && team.team === 'Team EJ' && team.season === 's3');
  const game = parseRoute(shareTarget('game', 's3', 'p365'));
  assert.ok(game.kind === 'game' && game.key === 'p365' && game.season === 's3');
});
