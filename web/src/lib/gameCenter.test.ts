import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardAfter, boardNow, countsKnown, leftText, parseBoard, problemText, type BoardFeed } from './gameCenter.ts';
import { parseRoute } from './hash.ts';
import { NAV, hiddenPage } from './nav.ts';
import { pageTitle } from './pageTitle.ts';

const NOW = Date.parse('2027-01-10T20:00:00Z');
const at = (min: number) => new Date(NOW + min * 60000).toISOString();
const raw = (over = {}) => ({
  schema_version: 1, server_time: at(0), enabled: true, season: 's4', problem: '', games_read_at: at(-1), deadline: null,
  board_url: 'https://discord.com/channels/1/2',
  ready: [{ team: 'Team Vee', until: at(10) }, { team: 'Team Mace', until: at(30) }],
  confirmed: [{ teams: ['Team Tre', 'Team Tone'], games: 2, game_ids: [7], needs_admin: false, updated_at: at(-5) }],
  awaiting: [{ teams: ['Team Cut', 'Team Ahmad'], games: 1, game_ids: [], needs_admin: true, updated_at: at(-9) }],
  remaining: [{ teams: ['Team Ahmad', 'Team Cut'], left: 1, reserved: 1 }, { teams: ['Team Mace', 'Team Vee'], left: 2, reserved: 0 }],
  ...over,
});
const feed = (over = {}): BoardFeed => boardAfter({ board: null, at: 0, loading: true, failed: false }, parseBoard(raw(over)), NOW);

test('an expired team leaves the page even when nothing has refreshed', () => {
  const left = (min: number) => boardNow(feed(), NOW + min * 60000)!.ready.map((r) => [r.team, r.minutes]);
  assert.deepEqual(left(0), [['Team Vee', 10], ['Team Mace', 30]]);
  assert.deepEqual(left(9.5), [['Team Vee', 1], ['Team Mace', 21]]);
  assert.deepEqual(left(10), [['Team Mace', 20]]);
  assert.deepEqual(left(30), []);
});

test('time left follows the server clock, not a wrong clock on the device', () => {
  const wrong = NOW + 5 * 3600000;
  const f = boardAfter(feed(), parseBoard(raw()), wrong);
  assert.deepEqual(boardNow(f, wrong + 60000)!.ready.map((r) => r.minutes), [9, 29]);
  assert.equal(boardNow(f, wrong - 3600000)!.ready.length, 2, 'a clock set back mid-visit never adds time');
  assert.equal(boardNow(f, wrong - 3600000)!.ready[0].minutes, 10);
});

test('a failed refresh keeps the last board and marks it old', () => {
  const f = boardAfter(feed(), null, NOW + 60000);
  assert.equal(f.failed, true);
  assert.equal(f.at, NOW, 'the time shown is when the board was read, not when the refresh failed');
  assert.equal(boardNow(f, NOW)!.confirmed.length, 1);
  assert.deepEqual(boardAfter({ board: null, at: 0, loading: true, failed: false }, null, NOW), { board: null, at: 0, loading: false, failed: true });
  assert.equal(boardAfter(f, parseBoard(raw()), NOW + 90000).failed, false);
});

test('a captain sees their own team and matchup first', () => {
  const b = boardNow(feed(), NOW, 'Team Mace')!;
  assert.equal(b.ready[0].team, 'Team Mace');
  assert.deepEqual(b.remaining[0].teams, ['Team Mace', 'Team Vee']);
  assert.deepEqual(boardNow(feed(), NOW)!.ready[0].team, 'Team Vee');
});

test('a malformed board is refused, not half shown', () => {
  for (const over of [
    { schema_version: 2 }, { enabled: 'yes' }, { server_time: 'soon' }, { season: '' }, { ready: null },
    { ready: [{ team: 'Team Vee', until: null }] }, { remaining: [{ teams: ['Team Vee'], left: 1, reserved: 0 }] },
    { remaining: [{ teams: ['Team Vee', 'Team Tre'], left: -1, reserved: 0 }] },
    { confirmed: [{ teams: ['A', 'B'], games: 1, needs_admin: false, updated_at: at(0) }] },
    { board_url: 'javascript:alert(1)' }, { board_url: 'https://example.com/channels/1' },
  ]) assert.throws(() => parseBoard(raw(over)), /Invalid Game Center board/, JSON.stringify(over));
  assert.throws(() => parseBoard(null));
  assert.throws(() => parseBoard([]));
});

test('a board that is switched off needs nothing else', () => {
  const b = parseBoard({ schema_version: 1, server_time: at(0), enabled: false });
  assert.equal(b.enabled, false);
  assert.deepEqual(b.ready, []);
});

test('wording for counts and problems', () => {
  assert.equal(leftText({ teams: ['A', 'B'], left: 2, reserved: 0 }), '2 left');
  assert.equal(leftText({ teams: ['A', 'B'], left: 2, reserved: 1 }), '2 left, 1 booked');
  assert.equal(leftText({ teams: ['A', 'B'], left: 1, reserved: 1 }), '1 left, booked');
  assert.equal(problemText(''), '');
  assert.match(problemText('season_over'), /regular season is final/);
  assert.match(problemText('feed_unreadable'), /paused/);
  assert.match(problemText('something new'), /paused/);
  assert.equal(countsKnown('season_mismatch'), false);
  assert.equal(countsKnown('unknown_team'), false);
  assert.equal(countsKnown('feed_unreadable'), true);
});

test('Game Center is off unless the build switches it on, and only lists under the newest season', () => {
  assert.equal(hiddenPage('games-center', 's4'), true);
  assert.equal(hiddenPage('games-center', 's4', true), false);
  assert.equal(hiddenPage('games-center', 's3', true), true);
  assert.equal(NAV.find((n) => n.id === 'games')!.pages[0].id, 'games-center');
});

test('#game-center opens the page, and game links still work', () => {
  const r = parseRoute('#game-center');
  assert.equal(r.kind === 'view' && r.view, 'games-center');
  assert.equal(r.season, 's4', 'even before Season 4 has a game');
  const s = parseRoute('#s4-games-center');
  assert.equal(s.kind === 'view' && s.view, 'games-center');
  assert.equal(parseRoute('#s3-game-12').kind, 'game');
  assert.match(pageTitle(r), /^Game Center/);
});
