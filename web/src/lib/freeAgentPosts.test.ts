import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayNote, draftPost, parseFreeAgentPosts, postFor, postLine, postMatches } from './freeAgentPosts.ts';

test('free agent posts keep a public build and drop private or empty rows', () => {
  const posts = parseFreeAgentPosts([
    { gamertag: 'Sam', build: '  Two-way wing ', positions: ['SF', 'PF', 'XX'], role: 'Starter', note: '[PACT availability:weeknights] Nights', user_id: 'secret' },
    { gamertag: 'Empty', build: '', positions: [], role: '', note: '' },
    { gamertag: 'Bad\n', build: 'Guard', positions: ['PG'] },
  ]);
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0], { gamertag: 'Sam', build: 'Two-way wing', positions: ['SF', 'PF'], role: 'Starter', note: '[PACT availability:weeknights] Nights', availability: 'weeknights' });
  assert.equal(postFor(posts, 'sam')?.build, 'Two-way wing');
  assert.equal(postLine(posts[0]), 'SF/PF · Two-way wing · Starter · Weeknights');
});

test('a free agent draft rejects a fourth position and a long note', () => {
  assert.deepEqual(draftPost(' Slasher ', ['C', 'PG'], ' Bench ', ' Ready ', 'open'), {
    build: 'Slasher', role: 'Bench', note: '[PACT availability:open] Ready', positions: ['PG', 'C'], availability: 'open',
  });
  assert.throws(() => draftPost('Guard', ['PG', 'SG', 'SF', 'PF'], '', ''), /three positions/);
  assert.throws(() => draftPost('', [], '', 'x'.repeat(281)), /280/);
});

test('scouting filters match posted position, build, role, and availability', () => {
  const post = parseFreeAgentPosts([{ gamertag: 'Sam', build: 'Two-way wing', positions: ['SF'], role: 'Starter', note: '[PACT availability:open]' }])[0];
  assert.equal(postMatches(post, { position: 'SF', build: 'wing', role: 'start', availability: 'open', postedOnly: true }), true);
  assert.equal(postMatches(post, { position: 'PG', build: '', role: '', availability: '', postedOnly: false }), false);
  assert.equal(postMatches(null, { position: '', build: '', role: '', availability: '', postedOnly: true }), false);
  assert.equal(postMatches(null, { position: '', build: '', role: '', availability: '', postedOnly: false }), true);
});


test('ordinary notes are not interpreted as availability or lost', () => {
  const note = 'Open. To any role';
  const [post] = parseFreeAgentPosts([{gamertag:'Sam', note}]);
  assert.equal(post.availability, '');
  assert.equal(displayNote(post), note);
  assert.equal(draftPost('', [], '', note).note, note);
  assert.equal(displayNote(parseFreeAgentPosts([{gamertag:'Sam', note:draftPost('', [], '', note, 'limited').note}])[0]), note);
});
