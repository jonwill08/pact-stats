import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseSnapshot } from '../data/leagueSnapshot.ts';
import type { Contract } from '../types.ts';
import { teamBook } from './contractBook.ts';

const raw = JSON.parse(readFileSync(new URL('./fixtures/league_snapshot_s4.json', import.meta.url), 'utf8'));
const base = { ...raw.contracts[0], team_id: raw.teams[0].id, status: 'active', option: null, no_trade: false, reserve: false, guaranteed_starter: false, bench_status: null, unresolved: [] };

test('live terms are plain words, and only open questions are listed to confirm', () => {
  const live = parseSnapshot([{
    ...raw, free_agents: [], transactions: [],
    teams: [{ ...raw.teams[0], cap: 12, used: 9, captain_player_id: 'cap', captain_gamertag: 'Cap' }],
    contracts: [
      { ...base, player_id: 'cap', gamertag: 'Cap', years_left: 1 },
      { ...base, player_id: 'p1', gamertag: 'Clean', years_left: 1 },
      { ...base, player_id: 'p2', gamertag: 'Star', years_left: 2, option: 'player', no_trade: true, guaranteed_starter: true, unresolved: ['pending_resign'] },
      { ...base, player_id: 'u3', gamertag: 'New Guy', years_left: null, no_trade: null, unresolved: ['unverified_identity', 'new_code'] },
      { ...base, player_id: 'p4', gamertag: 'Sat Out', years_left: 1, bench_status: 'commissioner_benched' },
    ],
  }]);
  const book = teamBook({ team: raw.teams[0].name, used: 9, cap: 12, rows: [] }, {}, live);
  assert.equal(book.captain, 'Cap');
  assert.equal(book.left, 3);
  assert.equal(book.count, 4, 'captain counts, a benched player does not');
  const [clean, star, fresh, benched] = book.rows;
  assert.deepEqual([clean.years, clean.terms, clean.confirm], ['1 yr', '', []]);
  assert.deepEqual([star.years, star.terms, star.confirm], ['2 yrs', 'Guaranteed starter · Player option · No-trade', ['re-signing']]);
  assert.equal(fresh.tag, null);
  assert.deepEqual([fresh.years, fresh.confirm], ['?', ['gamertag', 'new code', 'years', 'clauses']]);
  assert.equal(benched.terms, 'Benched');
});

test('a posted sheet separates players who left and shows only flagged notes', () => {
  const sheet: Contract = {
    team: 'Team EJ', used: 13, cap: 13,
    rows: [
      ['Boss', 'Boss', 'Captain', null, 'ok', ''],
      ['Joker', 'IICertifiedII', '3 yrs · player option', '3 yrs', 'ok', 'Within the limit.'],
      ['M50', null, '1 yr · team option exercised', '1 yr', 'warn', 'Who is M50?'],
      ['Gone', 'Symmph', 'Traded', null, 'warn', 'Sent to Ahmad.'],
    ],
  };
  const book = teamBook(sheet, { 'Team EJ': 'Boss' });
  assert.equal(book.count, 3);
  assert.deepEqual(book.rows.map((r) => [r.name, r.tag, r.years, r.terms, r.note]), [
    ['IICertifiedII', 'IICertifiedII', '3 yrs', 'player option', ''],
    ['M50', null, '1 yr', 'team option exercised', 'Who is M50?'],
  ]);
  assert.deepEqual(book.gone.map((r) => [r.name, r.terms]), [['Symmph', 'Traded']]);
});
