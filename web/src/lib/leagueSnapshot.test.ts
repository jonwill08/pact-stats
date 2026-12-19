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

test('maps one signing across the book, budget, available players and move log', async () => {
  const { seasonFields } = await import('../data/liveSeason.ts');
  const before = seasonFields(sample());
  const contract = { ...fixture.contracts[0], player_id: 'p2', gamertag: 'DemoWing' };
  const after = seasonFields(parseSnapshot([{
    ...fixture, revision: 43, teams: [{ ...fixture.teams[0], used: 4 }],
    contracts: [...fixture.contracts, contract], free_agents: [],
    transactions: [...fixture.transactions, { ...fixture.transactions[0], id: 'tx43', player_id: 'p2', display: 'Demo signs DemoWing' }],
  }]));
  assert.equal(before.FREE_AGENTS[0][0], 'DemoWing');
  assert.equal(before.CONTRACTS4[0].used, 2);
  assert.equal(after.CONTRACTS4[0].used, 4);
  assert.equal(after.CONTRACTS4[0].rows[1][0], 'DemoWing');
  assert.equal(after.CONTRACTS4[0].rows[1][1], 'DemoWing');
  assert.equal(after.FREE_AGENTS.length, 0);
  assert.equal(after.TX.at(-1).who[0], 'Demo signs DemoWing');
});

test('unknown budgets and clauses are not converted to zero or false', () => {
  const value = parseSnapshot([{ ...fixture,
    teams: [{ ...fixture.teams[0], cap: null, used: null }],
    contracts: [{ ...fixture.contracts[0], no_trade: null }],
  }]);
  assert.equal(value.teams[0].cap, null);
  assert.equal(value.teams[0].used, null);
  assert.equal(value.contracts[0].no_trade, null);
});

test('live display retains canonical IDs, flags unresolved names and orders dated moves',async()=>{
 const {seasonFields}=await import('../data/liveSeason.ts');
 const row=fixture.transactions[0];
 const snap=parseSnapshot([{...fixture,contracts:[{...fixture.contracts[0],unresolved:['unverified_identity']}],
 transactions:[{...row,id:'tx1000',date:'2026-12-19'},{...row,id:'tx9',date:'2026-12-17'},{...row,id:'tx1001',date:null}]}]);
 const fields=seasonFields(snap);
 assert.equal(fields.CONTRACTS4[0].rows[0][1],null);
 assert.deepEqual(fields.TX.map(t=>t.player_id),['p1','p1','p1']);
 assert.deepEqual(snap.transactions.map(m=>m.id),['tx1000','tx9','tx1001']);
 const {orderedMoves}=await import('../data/liveSeason.ts');
 assert.deepEqual(orderedMoves(snap).map(m=>m.id),['tx1001','tx9','tx1000']);
});
