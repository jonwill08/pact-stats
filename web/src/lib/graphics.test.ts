import { test } from 'node:test';
import assert from 'node:assert/strict';
import { champGraphicId, gameGraphic, gameGraphicId, mediaGraphic, storyGraphic, type GraphicRef } from './graphics.ts';
import type { Story } from './newsroom.ts';

function story(partial: Partial<Story>): Story {
  return {
    id: 'game-s3-g31',
    headline: 'Algorithm beat Cut, 72–61.',
    summary: 'Final',
    body: '',
    category: 'game',
    season: 's3',
    relatedPlayers: [],
    relatedTeams: ['Team Algorithm', 'Team Cut'],
    relatedGames: ['g31'],
    supporting: {},
    ...partial,
  };
}

test('game graphic paths stay under graphics/ and include season plus key', () => {
  assert.equal(gameGraphicId('s3', 'g31'), 'game-s3-g31');
  const g = gameGraphic('s3', 'g31', 'Algorithm beat Cut');
  assert.equal(g.src, 'graphics/preview/game-s3-g31.png');
  assert.match(g.poster || '', /poster/);
});

test('story graphic maps games, championships, and transactions without a new route', () => {
  const game = storyGraphic(story({}));
  assert.ok(game?.src.includes('game-s3-g31'));
  const champ = storyGraphic(story({ category: 'award', supporting: { champion: 'Team Algorithm' }, relatedGames: ['g31'] }));
  assert.equal(champ?.src, `graphics/preview/${champGraphicId('s3')}.png`);
  const tx = storyGraphic(story({ id: 'tx-s4-cut-signed-cashout', category: 'transaction', relatedGames: [], supporting: { type: 'Signed' }, headline: 'Cut lands CashoutAC.' }));
  assert.ok(tx?.alt.includes('CashoutAC'));
  assert.equal(tx?.src, 'graphics/preview/tx-s4-cut-signed-cashout.png');
  assert.equal(storyGraphic(story({ category: 'record', relatedGames: [] })), null);
});

test('graphic refs always carry alt text', () => {
  const g: GraphicRef = gameGraphic('s2', 'g9', 'EJ win');
  assert.ok(g.alt.length > 0);
});

test('media graphics are keyed by season, not sample filenames', () => {
  assert.equal(mediaGraphic('power', 's3', 50).src, 'graphics/preview/power-s3.png');
  assert.equal(mediaGraphic('mvp', 's3', 50).src, 'graphics/preview/mvp-s3.png');
});
