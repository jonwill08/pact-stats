import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestDuos, duoGameScore, topTeammates, type DuoGame, type DuoPlayer } from './duos.ts';

function line(name: string, extra: Partial<DuoPlayer> = {}): DuoPlayer {
  return { p: name, pts: 10, reb: 2, ast: 2, stl: 1, blk: 1, to: 1, fg: '4/8', ft: '2/2', ...extra };
}

function game(home: DuoPlayer[], away: DuoPlayer[], homePts = 40, awayPts = 30, full = true): DuoGame {
  return { full, sides: [{ pts: homePts, players: home }, { pts: awayPts, players: away }] };
}

test('game score matches the league formula', () => {
  const gs = duoGameScore({ pts: 20, reb: 5, ast: 4, stl: 1, blk: 1, to: 2, fg: '8/16', ft: '4/4' });
  assert.equal(gs, 17);
});

test('only teammates on the same side are paired, and graded-out lines are left out', () => {
  const games = [
    game(
      [line('Ace'), line('Bo', { note: 'Graded out' }), line('Cy')],
      [line('Dee')],
      50,
      40,
    ),
  ];
  const rows = bestDuos(games, 1);
  assert.deepEqual(rows.map((r) => [r.a, r.b, r.w, r.l]), [['Ace', 'Cy', 1, 0]]);
});

test('win percentage ranks first and combined game score breaks the tie', () => {
  const hot = line('Hot', { pts: 30, fg: '12/16', ft: '6/6' });
  const cold = line('Cold', { pts: 2, fg: '1/10', ft: '0/0', to: 4 });
  const games = [
    game([line('Ace'), hot], [line('X')], 40, 20),
    game([line('Ace'), hot], [line('X')], 20, 40),
    game([line('Bo'), cold], [line('Y')], 40, 20),
    game([line('Bo'), cold], [line('Y')], 20, 40),
  ];
  const rows = bestDuos(games, 2);
  const ace = rows.find((r) => r.a === 'Ace');
  const bo = rows.find((r) => r.a === 'Bo');
  assert.ok(ace && bo);
  assert.equal(ace.winPct, bo.winPct);
  assert.ok((ace.gs ?? 0) > (bo.gs ?? 0));
  assert.equal(rows[0].a, 'Ace');
});

test('a partial game counts in the record and the margin, not in game score', () => {
  const games = [game([line('Ace'), line('Bo')], [line('X')], 42, 30, false)];
  const [row] = bestDuos(games, 1);
  assert.equal(row.w, 1);
  assert.equal(row.margin, 12);
  assert.equal(row.gs, null);
});

test('the floor drops short samples, and top teammates follow the same ranking', () => {
  const games = [
    game([line('Ace'), line('Bo')], [line('X')]),
    game([line('Ace'), line('Cy')], [line('X')], 20, 40),
    game([line('Ace'), line('Cy')], [line('X')], 20, 40),
  ];
  assert.equal(bestDuos(games, 2).some((r) => r.b === 'Bo'), false);
  const mates = topTeammates(bestDuos(games, 1), 'Ace', 3);
  assert.deepEqual(mates.map((m) => m.teammate), ['Bo', 'Cy']);
  assert.equal(mates[0].row.winPct, 1);
  assert.equal(mates[1].row.w, 0);
  assert.equal(mates[1].row.l, 2);
});
