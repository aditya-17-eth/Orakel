import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { heartbeat, checkHealth, backoff, supervise, readState } from '../operations.js';
import { indexPages, refuseWrites } from '../indexer.js';
import { createFileCheckpoint } from '../events.js';
import { proposalJournal } from '../../keeper/journal.js';
import { recordProposal } from '../evidence-files.js';

const dir = () => mkdtempSync(join(tmpdir(), 'valantyr-recovery-'));
const cursor = (n, i = 1) => (BigInt(n) << 32n) + '-' + i;
const evt = (ledger, i = 1) => ({ ledger, pagingToken: cursor(ledger, i), contractId: 'C' });
function fixture(overrides = {}) {
  const checkpoint = createFileCheckpoint(join(dir(), 'state'), 'test:C:database', { strict: true });
  const rows = new Map();
  const insert = async batch => { for (const e of batch) rows.set(e.pagingToken, e); };
  const options = { checkpoint, contract: 'C', schema: async () => {}, startLedger: 2, insert, ...overrides };
  return { options, checkpoint, rows, step: indexPages(options) };
}

test('transient startup and read failures recover serially with a bounded delay', async () => {
  let passes = 0, running = 0;
  const waits = [], alarms = [], recovered = [], states = [];
  const stop = new AbortController();
  await supervise({ name: 'test', interval: 60000, signal: stop.signal,
    step: async () => {
      assert.equal(++running, 1);
      await Promise.resolve();
      running--;
      if (++passes < 3) throw Error('offline');
      return { count: 3 };
    },
    onFailure: (_, count) => alarms.push(count), onRecovery: count => recovered.push(count),
    status: s => states.push(s.ok),
    sleep: async ms => { waits.push(ms); if (passes === 3) stop.abort(); },
  });
  assert.deepEqual(states, [false, false, true]);
  assert.deepEqual(alarms, [1]);
  assert.deepEqual(recovered, [2]);
  assert.ok(waits[0] <= 1000 && waits[1] <= 2000 && waits[2] === 60000);
  assert.equal(backoff(1000, () => 1), 60000);
  await assert.rejects(supervise({ name: 'check', once: true, step: async () => { throw Error('offline'); } }), /offline/);
});

test('a worker must be fresh, healthy and serving the correct deployment', () => {
  const file = join(dir(), 'worker');
  const update = heartbeat(file, 'scope');
  assert.throws(() => checkHealth(file, 'scope', 1000));
  update({ ok: true });
  const { updated } = checkHealth(file, 'scope', 1000);
  assert.throws(() => checkHealth(file, 'wrong', 1000));
  assert.throws(() => checkHealth(file, 'scope', 1000, updated + 1001));
  update({ ok: false });
  assert.throws(() => checkHealth(file, 'scope', 1000));
});

test('interrupted upsert replays from the last durable page, deduplicating partial writes', async () => {
  let schema = 0;
  const polls = [];
  const f = fixture({ schema: async () => { if (!schema++) throw Error('db offline'); },
    poll: async q => {
      polls.push(q.cursor);
      return { latestLedger: 4, cursor: cursor(4, 2), events: [evt(4), evt(4, 2)] };
    } });
  const insert = f.options.insert;
  let failed = false;
  const run = indexPages({ ...f.options, insert: async events => {
    await insert(events.slice(0, 1));
    if (!failed) { failed = true; throw Error('lost response'); }
    await insert(events);
  } });
  await assert.rejects(run(), /db offline/);
  await assert.rejects(run(), /lost response/);
  assert.equal(f.checkpoint.get(), null);
  assert.equal(f.rows.size, 1);
  assert.equal((await run()).more, false);
  assert.equal(f.rows.size, 2);
  assert.equal(f.checkpoint.get(), cursor(4, 2));
  assert.deepEqual(polls, [null, null]);
});

test('empty windows advance and a full page drains additional events at the tip', async () => {
  const pages = [
    { cursor: cursor(3), events: [] },
    { cursor: cursor(7, 2), events: [evt(7), evt(7, 2)] },
    { cursor: cursor(7, 3), events: [evt(7, 3)] },
    { cursor: cursor(7, 3), events: [] },
  ];
  const f = fixture({ limit: 2, poll: async () => ({ latestLedger: 7, ...pages.shift() }) });
  const result = await supervise({ name: 'backfill', step: f.step, once: true });
  assert.equal(result.eventsIndexed, 3);
  assert.equal((await indexPages(f.options)()).eventsIndexed, 0);
  assert.equal(f.rows.size, 3);
});

test('expired, stalled, regressing and foreign pages cannot advance the checkpoint', async () => {
  const f = fixture();
  f.checkpoint.set(cursor(4));
  for (const page of [
    { cursor: cursor(4), events: [] }, { cursor: cursor(3), events: [] },
    { cursor: 'broken', events: [] }, { cursor: cursor(6), events: [evt(7)] },
    { cursor: cursor(8), events: [{ ...evt(7), contractId: 'OTHER' }] },
  ]) {
    await assert.rejects(indexPages({ ...f.options, poll: async () => ({ latestLedger: 8, ...page }) })());
    assert.equal(f.checkpoint.get(), cursor(4));
  }
  const expired = indexPages({ ...f.options, poll: async () => { throw Error('startLedger must be within the ledger range: 123-500'); } });
  await assert.rejects(expired(), /Restore missing ledgers/);
  assert.equal(f.checkpoint.get(), cursor(4));
  assert.equal(f.rows.size, 0);
});

test('a corrupt live checkpoint raises an error instead of quietly resetting history', () => {
  const file = join(dir(), 'cursor');
  writeFileSync(file, '{');
  assert.throws(() => createFileCheckpoint(file, 'test', { strict: true }).get(), SyntaxError);
});

const tx = 'b'.repeat(64), hash = 'a'.repeat(64);
const open = { state: 0 };
const market = { state: 1, evidence_hash: Buffer.from(hash, 'hex') };
const deployment = { network: 'testnet', contract: 'C' };
function journal(root, persist = data => recordProposal(data, root)) {
  return proposalJournal(root, deployment, 2, persist);
}

test('interruption after submit recovers a matching receipt once, even after another restart', async () => {
  const root = dir();
  journal(root).begin(tx, hash, null, 200);
  await assert.rejects(journal(root).reconcile(open, async () => ({ status: 'NOT_FOUND' })), /Pending/);
  assert.throws(() => journal(root).begin(tx, hash, null, 201), /Outstanding/);
  const confirmed = async id => { assert.equal(id, tx); return { status: 'SUCCESS' }; };
  await assert.rejects(journal(root).reconcile(open, confirmed), /matching/);
  await assert.rejects(journal(root, async entry => {
    await recordProposal(entry, root);
    throw Error('crashed after receipt');
  }).reconcile(market, confirmed), /crashed/);
  assert.equal(await journal(root).reconcile(market, confirmed), true);
  assert.equal(readState(join(root, 'receipts', tx + '.json')).evidence_hash, hash);
  assert.equal(await journal(root).reconcile(market, assert.fail), true);
  await assert.rejects(journal(root).reconcile(open, assert.fail), /disagrees/);
  await assert.rejects(recordProposal({ ...deployment, tx, hash: 'c'.repeat(64), marketId: 2, cid: null }, root));
});

test('only a definite failure or a retained, expired envelope permits another scan', async () => {
  for (const status of ['FAILED', 'NOT_FOUND']) {
    const root = dir();
    journal(root).begin(tx, hash, null, 200);
    for (const [latestLedgerCloseTime, oldestLedgerCloseTime] of [[200, 100], [250, 180]]) {
      await assert.rejects(journal(root).reconcile(open, async () => ({
        status: 'NOT_FOUND', latestLedgerCloseTime, oldestLedgerCloseTime,
      })), /Pending/);
    }
    assert.equal(await journal(root).reconcile(open, async () => ({
      status, latestLedgerCloseTime: 201, oldestLedgerCloseTime: 100,
    })), true);
    assert.equal(await journal(root).reconcile(open, assert.fail), false);
  }
});

test('a signed local envelope is journaled before a simulated disconnect and never resubmitted', async t => {
  const { server, submitServer } = await import('../config.js');
  const { invoke } = await import('../invoke.js');
  const { Keypair, Account, SorobanDataBuilder } = await import('@stellar/stellar-sdk');
  const signer = Keypair.random();
  const root = dir();
  const pending = journal(root);
  t.mock.method(server, 'getAccount', async () => new Account(signer.publicKey(), '0'));
  t.mock.method(server, 'simulateTransaction', async () => ({
    _parsed: true, transactionData: new SorobanDataBuilder(), result: { auth: [] },
  }));
  const send = t.mock.method(submitServer, 'sendTransaction', async prepared => {
    const entry = readState(join(root, '2.json'));
    assert.equal(entry.tx, prepared.hash().toString('hex'));
    assert.equal(entry.maxTime, Number(prepared.timeBounds.maxTime));
    assert.equal(entry.status, 'pending');
    throw Error('lost acknowledgement');
  });
  const contract = 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT';
  await assert.rejects(invoke(contract, 'propose', [], { signer,
    beforeSubmit: async () => { throw Error('disk full'); },
  }), /disk full/);
  assert.equal(send.mock.callCount(), 0);
  await assert.rejects(invoke(contract, 'propose', [], { signer,
    beforeSubmit: (id, maxTime) => pending.begin(id, hash, null, maxTime),
  }), /lost acknowledgement/);
  assert.equal(await journal(root).reconcile(market, async () => ({ status: 'SUCCESS' })), true);
  assert.equal(send.mock.callCount(), 1);
});

test('strict checkpoint refuses to reuse or overwrite another destination', () => {
  const path = join(dir(), 'cursor');
  createFileCheckpoint(path, 'first').set(cursor(12));
  assert.throws(() => createFileCheckpoint(path, 'second', { strict: true }).get(), /scope changed/);
  assert.equal(createFileCheckpoint(path, 'first').get(), cursor(12));
});

test('hosted history audit rejects missing, duplicated, foreign and altered rows', async () => {
  const { verifyIndexed, verifySnapshot } = await import('../scripts/verify-hosted.js');
  const run = name => readState(new URL('../../../docs/valantyr/12-validation/runs/' + name + '.json', import.meta.url));
  const p1 = run('p1'), wallet = run('wallet-2');
  const rows = [];
  const names = { create: 'mkt_new', 'buy-yes': 'buy', 'buy-no': 'buy',
    propose: 'propose', arbitrate: 'arb_res', finalize: 'final', dispute: 'dispute',
    claim: 'claim', lp: 'claim_lp' };
  for (const [step, receipt] of Object.entries(p1.tx)) {
    const tag = step.split('-')[0];
    const market = p1.markets[tag];
    if (!market) continue;
    const action = step.slice(tag.length + 1);
    for (const name of action === 'propose' ? ['propose', 'evidence'] : [names[action]]) {
      rows.push({ name, event_id: 'stub-' + rows.length, tx_hash: receipt.hash, ledger: receipt.ledger,
        topics: [name, String(market.id)], data: name === 'evidence' ? market.evidence_hash : null });
    }
  }
  rows.push(...wallet.events);
  assert.deepEqual(verifyIndexed(rows), { verifiedEvents: 29, transactions: 26 });
  // Transaction references alone cannot certify the original events.
  const synthetic = rows.map(r => ({ ...r, ledger_closed_at: '2026-12-22T19:33:07Z', contract_id: p1.contract }));
  assert.throws(() => verifySnapshot(synthetic), /snapshot mismatch/);
  assert.throws(() => verifyIndexed(rows.slice(1)));
  assert.throws(() => verifyIndexed([...rows.slice(0, -1), rows[0]]));
  for (const mutation of [{ data: 'incorrect' }, { topics: ['claim_lp', '0'] }, { ledger: 100 }]) {
    assert.throws(() => verifyIndexed([...rows.slice(0, -1), { ...rows.at(-1), ...mutation }]));
  }
});

test('read-only catch-up stops before the first unacknowledged event and restarts safely', async () => {
  const f = fixture({ insert: refuseWrites, poll: async ({cursor: prev}) => prev
    ? { latestLedger: 4, cursor: cursor(4), events: [evt(4)] }
    : { latestLedger: 4, cursor: cursor(3), events: [] } });
  assert.equal((await f.step()).more, true);
  await assert.rejects(f.step(), /before insert/);
  assert.equal(f.checkpoint.get(), cursor(3));
  const restart = indexPages({ ...f.options, insert: async rows => assert.deepEqual(rows, [evt(4)]) });
  assert.equal((await restart()).ledger, 4);
});

test('quiet workers recheck database reachability and detect a frozen chain tip', async () => {
  let time = 0, online = true, tip = 5, probes = 0;
  const f = fixture({
    now: () => time,
    schema: async () => { probes++; if (!online) throw Error('offline'); },
    poll: async () => ({ latestLedger: tip, cursor: cursor(tip), events: [] }),
  });
  await f.step();
  time = 59000;
  await f.step();
  assert.equal(probes, 1);
  time = 60000;
  online = false;
  await assert.rejects(f.step(), /offline/);
  online = true;
  await f.step();
  assert.equal(probes, 3);
  time = 90000;
  await assert.rejects(f.step(), /stopped advancing/);
  assert.equal(f.checkpoint.get(), cursor(5));
  tip++;
  assert.equal((await f.step()).ledger, 6);
});
