import { test } from 'node:test';
import assert from 'node:assert/strict';
import fixtures from './fixtures/league_rule_fixtures.json' with { type: 'json' };
import { evaluateTeam } from './contractRules.ts';

const context = { aliases: {}, titles: {}, award_names: [], box_players: [] };
for (const item of fixtures.cases) {
  test('B2 fixture · ' + item.id, () => {
    const original = structuredClone(item);
    const result = evaluateTeam(item.team, item.context);
    assert.equal(result.version, fixtures.version);
    const codes = result.findings.map(f => f.code);
    if (item.id === 'captain-excluded-and-bench-excluded') {
      assert.equal(item.team.used, 3);
      assert.equal(result.used, 3);
      assert.equal(result.roster, 3);
    }
    assert.deepEqual(codes, item.expect_codes);
    assert.deepEqual(item, original);
  });
}

test('multiple titles, unknown years and free options', () => {
  const sheet = { team: 'Club', contracts: [{ gamertag: 'Ace', years_left: 1, deal: '1 yr + team option' }] };
  const result = evaluateTeam(sheet, { ...context, titles: { Club: 2 } });
  assert.equal(result.cap, 14);
  assert.equal(result.remaining, 13);
  const missing = evaluateTeam({ ...sheet, contracts: [{ gamertag: 'Ace', years_left: null }] }, context);
  assert.equal(missing.remaining, null);
  assert.equal(missing.used, null);
});

test('overages stay advisory and prior options do not count as new', () => {
  const contracts = Array.from({ length: 7 }, (_, i) => ({
    gamertag: 'Demo' + i, years_left: 2, option: i < 3 ? 'player' : 'team',
    guaranteed_starter: true, no_trade: true, prior_option: i === 6, confirmed_resign: i < 2,
  }));
  const result = evaluateTeam({ team: 'Club', contracts }, context);
  assert.equal(result.teamOptions, 3);
  assert.equal(result.playerOptions, 3);
  assert.equal(result.remaining, -2);
  for (const code of ['roster_over','ntc_limit','starter_limit','over_cap','player_option_limit',
    'pending_prior_option','resign_limit']) {
    assert.ok(result.findings.some(f => f.code === code), code);
  }
  assert.equal(result.findings.some(f => f.code.startsWith('team_option')), false);
});

test('only an immediate verified rookie without a reserve deal gets flagged', () => {
  const contracts = ['New', 'Unverified', 'Vet', 'Reserve'].map((display, i) => ({
    display, gamertag: i === 1 || i === 2 ? null : display, years_left: 1, immediate_signing: true, reserve: i === 3,
  }));
  const result = evaluateTeam({ team: 'Club', contracts }, { ...context, aliases: { vet: 'Played' }, box_players: ['Played'] });
  assert.deepEqual(result.findings.filter(f => f.code === 'rookie_not_reserve').map(f => f.player), ['New']);
});
