import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSnapshot, snapshotReader, snapshotStore } from '../data/leagueSnapshot.ts';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/league_snapshot_s4.json', import.meta.url), 'utf8'));
const sample = (revision = 42) => parseSnapshot([{ ...fixture, revision }]);

test('reads the public bot fixture and drops unlisted fields', () => {
  const result = parseSnapshot([{ ...fixture, private_note: 'hidden' }]);
  assert.equal(result.teams[0].used, 2);
  assert.equal(result.contracts[0].gamertag, 'DemoGuard');
  assert.equal(result.free_agents[0].gamertag, 'DemoWing');
  assert.equal(result.transactions[0].id, 'tx42');
  assert.ok(!('private_note' in result));
});

test('rejects missing, mixed, malformed and unsupported snapshots', () => {
  for (const payload of [[], [fixture, fixture], ...[
    { season: 's3' }, { schema_version: 2 }, { updated_at: 'bad' }, { revision: -1 },
    { teams: [] }, { contracts: null }, { transactions: [{ id: 't' }] },
    { free_agents: [{ ...fixture.free_agents[0], player_id: 'p1' }] },
  ].map(p => [{ ...fixture, ...p }])]) assert.throws(() => parseSnapshot(payload));
});

test('disabled reader needs no configuration and makes no request', () => {
  assert.equal(snapshotReader({ enabled: false, origin: '', publishableKey: '' }), null);
});

test('only reads the public season endpoint and rejects failed responses', async () => {
  const config = { enabled: true, origin: 'https://example.test', publishableKey: 'sb_publishable_demo' };
  const read = snapshotReader(config, async url => {
    assert.equal(String(url), 'https://example.test/rest/v1/league_snapshots?season=eq.s4&select=*');
    return Response.json([fixture]);
  })!;
  assert.equal((await read(new AbortController().signal)).revision, 42);
  assert.throws(() => snapshotReader({ ...config, publishableKey: 'private' }));
  const fail = snapshotReader(config, async () => new Response('', { status: 503 }))!;
  await assert.rejects(fail(new AbortController().signal));
});

test('late responses and cancellation cannot overwrite a fresh snapshot', async () => {
  let resolve;
  const slow = new Promise(done => { resolve = done; });
  let calls = 0;
  const store = snapshotStore(async () => ++calls === 1 ? slow : sample(calls + 40));
  const first = store.refresh();
  await store.refresh();
  resolve(sample(41));
  await first;
  const last = store.refresh();
  store.cancel();
  await last;
  assert.equal(store.state().current.revision, 42);
});

test('failed reconnect and older revisions retain the last good snapshot until recovery', async () => {
  const inputs = [42, null, 41, 43];
  const store = snapshotStore(async () => sample(inputs.shift()));
  await store.refresh();
  assert.equal((await store.refresh()).stale, true);
  assert.equal((await store.refresh()).current.revision, 42);
  assert.deepEqual(await store.refresh(), { current: sample(43), stale: false });
});
