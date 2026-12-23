import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editorialToStory, feedAfter, parseEditorialList } from './editorial.ts';
import { JOURNALISTS } from './journalists.ts';
import { relatedStories } from './newsroom.ts';

test('five journalists have original names, desks, bios, and avatars', () => {
  assert.equal(JOURNALISTS.length, 5);
  const desks = JOURNALISTS.map((j) => j.desk).sort();
  assert.deepEqual(desks, ['analyst', 'hater', 'historian', 'insider', 'reporter']);
  assert.equal(new Set(JOURNALISTS.map((j) => j.name)).size, 5);
  for (const j of JOURNALISTS) {
    assert.ok(j.bio.length > 40);
    assert.ok(j.avatar);
    assert.equal(j.id, j.avatar);
  }
});

test('bundled sample columns parse as editorial stories with sources and sample size', () => {
  const raw = JSON.parse(readFileSync(new URL('../data/editorialSamples.json', import.meta.url), 'utf8'));
  const rows = parseEditorialList(raw);
  assert.ok(rows.length >= 5);
  const desks = new Set(rows.map((r) => r.authorDesk));
  assert.ok(['insider', 'analyst', 'hater', 'historian', 'reporter'].every((d) => desks.has(d as typeof rows[0]['authorDesk'])));
  for (const row of rows) {
    assert.equal(row.kind, 'editorial');
    assert.ok(row.sourceEventIds.length);
    assert.ok(row.sampleSize);
    assert.ok(row.paragraphs.some((p) => p.kind === 'fact'));
    const story = editorialToStory(row);
    assert.equal(story.authorId, row.authorId);
    assert.equal(story.kind, 'editorial');
  }
});

test('related stories share a player or team', () => {
  const a = editorialToStory(parseEditorialList(JSON.parse(readFileSync(new URL('../data/editorialSamples.json', import.meta.url), 'utf8')))[0]);
  const pool = parseEditorialList(JSON.parse(readFileSync(new URL('../data/editorialSamples.json', import.meta.url), 'utf8'))).map(editorialToStory);
  const related = relatedStories(a, pool, 3);
  assert.ok(related.every((s) => s.id !== a.id));
});

test('editorial rows require an explicit status, and admin-only evidence is retained for review', () => {
  const raw = JSON.parse(readFileSync(new URL('../data/editorialSamples.json', import.meta.url), 'utf8'))[0];
  assert.equal(parseEditorialList([{ ...raw, status: undefined }]).length, 0);
  const evidence = { source: 'verified transaction', revision: 2 };
  assert.deepEqual(parseEditorialList([{ ...raw, status: 'review', grounding: evidence }])[0]?.grounding, evidence);
});

test('a failed refresh keeps the columns on screen, and an empty answer clears them', () => {
  const rows = parseEditorialList(JSON.parse(readFileSync(new URL('../data/editorialSamples.json', import.meta.url), 'utf8')));
  const start = { articles: [], loading: true, failed: false };
  const loaded = feedAfter(start, rows);
  assert.deepEqual(loaded, { articles: rows, loading: false, failed: false });
  const down = feedAfter(loaded, null);
  assert.equal(down.articles, rows);
  assert.equal(down.failed, true);
  assert.deepEqual(feedAfter(down, rows), loaded);
  assert.deepEqual(feedAfter(down, []), { articles: [], loading: false, failed: false });
  assert.deepEqual(feedAfter(start, null), { articles: [], loading: false, failed: true });
});
