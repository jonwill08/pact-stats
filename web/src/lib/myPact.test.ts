import test from 'node:test';
import assert from 'node:assert/strict';
import { preferences, recentGames } from './myPact.ts';
import type { Game } from '../types.ts';

test('corrupt settings and retired tags cannot leak into the dashboard', () => {
  for (const raw of [null, 'null', '{', '[]']) assert.deepEqual(preferences(raw, [], []), {player:'', team:''});
  assert.deepEqual(preferences('{"player":"X","team":"A"}', ['Y'], ['A']), {player:'', team:'A'});
});
test('combine both favorites once per game and show the latest five first', () => {
  const games = Array.from({length:8}, (_,id) => ({id, sides:[{team:id%2?'A':'B',players:[{p:id<7?'X':'Y'}]}]})) as Game[];
  assert.deepEqual(recentGames(games,'X','A').map(g=>g.id), [7,6,5,4,3]);
  assert.equal(recentGames(games,'X','')[0].id,6);
  assert.deepEqual(recentGames(games,'',''),[]);
});
