import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftPost, parseFreeAgentPosts, postFor, postLine } from './freeAgentPosts.ts';

test('free agent posts keep a public build and drop private or empty rows', () => {
  const posts = parseFreeAgentPosts([
    { gamertag: 'Sam', build: '  Two-way wing ', positions: ['SF', 'PF', 'XX'], role: 'Starter', note: 'Nights', user_id: 'secret' },
    { gamertag: 'Empty', build: '', positions: [], role: '', note: '' },
    { gamertag: 'Bad\n', build: 'Guard', positions: ['PG'] },
  ]);
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0], { gamertag: 'Sam', build: 'Two-way wing', positions: ['SF', 'PF'], role: 'Starter', note: 'Nights' });
  assert.equal(postFor(posts, 'sam')?.build, 'Two-way wing');
  assert.equal(postLine(posts[0]), 'SF/PF · Two-way wing · Starter');
});

test('a free agent draft rejects a fourth position and a long note', () => {
  assert.deepEqual(draftPost(' Slasher ', ['C', 'PG'], ' Bench ', ' Ready '), {
    build: 'Slasher', role: 'Bench', note: 'Ready', positions: ['PG', 'C'],
  });
  assert.throws(() => draftPost('Guard', ['PG', 'SG', 'SF', 'PF'], '', ''), /three positions/);
  assert.throws(() => draftPost('', [], '', 'x'.repeat(281)), /280/);
});
