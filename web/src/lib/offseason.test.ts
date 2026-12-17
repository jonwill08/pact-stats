import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { project, yearsOf, optionOf, norm, type Moves } from './offseason.ts';

const root = new URL('../../../', import.meta.url);
const moves = JSON.parse(readFileSync(new URL('league_moves.json', root), 'utf8')) as Moves;
const games = JSON.parse(readFileSync(new URL('games_s3.json', root), 'utf8')) as { sides: { team: string; players: { p: string }[] }[] }[];
const aliases = JSON.parse(readFileSync(new URL('knowledge/aliases.json', root), 'utf8')).aliases as Record<string, string>;
const box: [string, string][] = games.flatMap((g) => g.sides.flatMap((s) => s.players.map((p) => [p.p, s.team] as [string, string])));

const mk = (rows: Moves['CONTRACTS3'][number]['rows'], tx: Moves['TX'] = [], caps: Record<string, string> = {}): Moves => ({
  CONTRACTS3: [{ team: 'Team A', used: 0, cap: 12, rows }], CAPT3: caps, TX: tx,
});

test('years left drop by one; 1 yr expires', () => {
  const o = project(mk([
    ['a', 'three', '3 yrs', '3 yrs', 'ok', ''],
    ['b', 'one', '1 yr', '1 yr', 'ok', ''],
  ]), [], {});
  const t = o.teams[0];
  assert.deepEqual(t.expiring.map((e) => e.player), ['one']);
  assert.deepEqual(t.carry.map((c) => [c.player, c.years_s4]), [['three', 2]]);
  assert.equal(t.projected_tokens, 2);
});

test('reserve expiring cannot be re-signed; open team option is flagged', () => {
  const o = project(mk([
    ['r', 'res', '1 yr · reserve', '1 yr', 'ok', ''],
    ['t', 'opt', '1 yr + team option', '1 yr', 'ok', ''],
    ['u', 'done', '1 yr · team option exercised', '1 yr', 'ok', ''],
  ]), [], {});
  const e = Object.fromEntries(o.teams[0].expiring.map((x) => [x.player, x]));
  assert.equal(e.res.can_resign, false);
  assert.equal(e.opt.option, 'team');
  assert.equal(e.done.option, null);
  assert.deepEqual(o.teams[0].options.map((x) => x.player), ['opt']);
});

test('released player signed elsewhere is not a free agent; same player under two names is one entry', () => {
  const m: Moves = {
    CONTRACTS3: [
      { team: 'Team A', used: 0, cap: 12, rows: [['Released', 'mover', 'Released', null, 'ok', ''], ['Cut', 'X-iEatBots-X', 'Cut Dec 14', null, 'ok', '']] },
      { team: 'Team B', used: 0, cap: 12, rows: [['m', 'mover', '2 yrs', '2 yrs', 'ok', '']] },
    ],
    CAPT3: {},
    TX: [{ d: 'Dec 14', team: 'Team A', type: 'Cut', who: ['Leek 2wavey'] }],
  };
  assert.deepEqual(project(m, [], {}).free_agents.map((f) => f.player), ['X-iEatBots-X']);
});

test('helpers', () => {
  assert.equal(yearsOf('2 yrs'), 2);
  assert.equal(yearsOf(null), null);
  assert.deepEqual(optionOf('1 yr + player option (opted in)'), ['player', 'used']);
  assert.equal(norm('Backdoor_K3'), norm('Backdoor__K3'));
});

test('staged offseason.json matches the TypeScript port of the rules', { skip: !existsSync(new URL('web/public/data/offseason.json', root)) }, () => {
  const staged = JSON.parse(readFileSync(new URL('web/public/data/offseason.json', root), 'utf8'));
  assert.deepEqual(staged, JSON.parse(JSON.stringify(project(moves, box, aliases))));
});

test('real data: expiring players all have 1 year left and free agents are unique', () => {
  const o = project(moves, box, aliases);
  for (const t of o.teams) for (const e of t.expiring) assert.equal(yearsOf(e.years_left), 1);
  const names = o.free_agents.map((f) => norm(f.player));
  assert.equal(new Set(names).size, names.length);
});
