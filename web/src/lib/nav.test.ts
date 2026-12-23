import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRoute, viewHash } from './hash.ts';
import { NAV, hiddenPage } from './nav.ts';
import { pageTitle } from './pageTitle.ts';
import { pageKey } from './scrollMemory.ts';

function at(hash: string) {
  const r = parseRoute(hash);
  assert.equal(r.kind, 'view');
  return r.kind === 'view' ? { season: r.season, view: r.view, tab: r.tab } : null;
}

test('links to the old separate pages open the matching tab and keep their season', () => {
  assert.deepEqual(at('#s2-records-fame'), { season: 's2', view: 'records-games', tab: 'classics' });
  assert.deepEqual(at('#s2-records-stinkers'), { season: 's2', view: 'records-games', tab: 'stinkers' });
  assert.deepEqual(at('#s2-records-ass'), { season: 's2', view: 'records-games', tab: 'ass' });
  assert.deepEqual(at('#s2-players-map'), { season: 's2', view: 'players-compare', tab: 'map' });
  assert.deepEqual(at('#s2-players-ladder'), { season: 's2', view: 'players-compare', tab: 'ladder' });
  assert.deepEqual(at('#s2-analytics'), { season: 's2', view: 'players-compare', tab: 'map' });
});

test('tabbed pages open on their first tab, including for an unknown tab', () => {
  for (const hash of ['#s3-players-compare', '#s3-players-compare/nope']) assert.equal(at(hash)?.tab, 'head-to-head');
  assert.equal(at('#s3-records-games')?.tab, 'classics');
  assert.equal(at('#s3-records-gamesx')?.tab, undefined);
});

test('every tab link opens its own tab, and tabs count as one page for scrolling', () => {
  for (const page of NAV.flatMap((n) => n.pages)) {
    for (const t of page.tabs ?? []) {
      const hash = viewHash('s2', `${page.id}/${t.id}`);
      assert.deepEqual(at(hash), { season: 's2', view: page.id, tab: t.id });
      assert.equal(pageKey(parseRoute(hash)), `view:${page.id}`);
    }
  }
});

test('browser titles name the tab', () => {
  const title = (hash: string) => pageTitle(parseRoute(hash), {} as never);
  assert.equal(title('#s2-records-stinkers'), 'Hall of Stinkers · Season 2 · Pact Elite');
  assert.equal(title('#s2-players-compare'), 'Compare · Season 2 · Pact Elite');
  assert.equal(title('#s2-records-book'), 'Record book · Season 2 · Pact Elite');
  assert.equal(title('#s2-records-book/single-season'), 'Single season · Season 2 · Pact Elite');
});

test('links to the League pages that were merged or removed still land somewhere useful', () => {
  assert.deepEqual(at('#s4-league-rosters'), { season: 's4', view: 'league-contracts', tab: 'teams' });
  assert.deepEqual(at('#s4-league-contracts'), { season: 's4', view: 'league-contracts', tab: 'teams' });
  assert.deepEqual(at('#s4-league-free-agents'), { season: 's4', view: 'league-moves', tab: 'free-agents' });
  assert.deepEqual(at('#s4-fa'), { season: 's4', view: 'league-moves', tab: 'free-agents' });
  assert.deepEqual(at('#s4-league-moves'), { season: 's4', view: 'league-moves', tab: 'transactions' });
  assert.deepEqual(at('#s2-league-leaders'), { season: 's2', view: 'records-book', tab: 'career' });
  assert.deepEqual(at('#s4-league-offseason'), { season: 's4', view: 'league-contracts', tab: 'teams' });
  assert.deepEqual(at('#s4-offseason'), { season: 's4', view: 'league-contracts', tab: 'teams' });
});

test('Moves is hidden in Season 1 and Trades outside Season 4', () => {
  const league = (season: string) => NAV.find((n) => n.id === 'league')!.pages.filter((p) => !hiddenPage(p.id, season)).map((p) => p.label);
  assert.deepEqual(league('s4'), ['Newsroom', 'Contracts', 'Moves', 'Trades', 'Awards']);
  assert.deepEqual(league('s3'), ['Newsroom', 'Contracts', 'Moves', 'Awards']);
  assert.deepEqual(league('s1'), ['Newsroom', 'Contracts', 'Awards']);
});
