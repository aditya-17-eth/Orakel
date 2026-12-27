// Public, read-only replay for the two BTC testnet rehearsal paths.
// No dotenv, secret, wallet or database required.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Contract, Keypair, TransactionBuilder, scValToNative, Address } from '@stellar/stellar-sdk';
import { addr, sym, vec, u64 } from '../scval.js';
import { digest, replay, labels } from '../settlement.js';
import { publicRoot } from '../evidence-files.js';
import { checkNetwork, read, passphrase, server } from './testnet-rpc.js';
import { archiveEvent, receiptRecord, verifyProposalEvents, verifyResolution } from '../resolution.js';
import { NETWORKS } from '../networks.js';

const args = process.argv.slice(2);
const run = args.find(a => !a.startsWith('--')) ?? 'rehearsal';
assert.match(run, /^[a-z0-9-]{1,40}$/);
const archive = args.includes('--archive');
const live = archive || args.includes('--live');
const json = async (...path) => JSON.parse(await readFile(join(publicRoot,...path), 'utf8'));
const state = await json('runs',run+'.json');
const {contract, feed, accounts, tx, markets, token} = state;
// Only the original, identified rehearsal predates the P1 receipt and event extension.
// A changed manifest must not be able to opt out of the P1 checks.
assert.equal(state.run, run);
const historical = run === 'rehearsal';
if (historical) {
  assert.equal(contract, 'CBHZH7E4B57MMKJ7ENQZFXWWQCLNRCHDOHDHSDL4NQHRBFGCBAH2UAL7');
  assert.equal(state.wasmHash, '4ff59a8d01ac61ca5814733b5eba3b3fddc21ff18c3b3969532ef5cc058f0541');
  assert.equal(state.settlementVersion, undefined);
} else {
  assert.equal(state.settlementVersion, 'p1', 'Missing settlement version');
  if (run === 'p1') {
    assert.equal(contract, 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT');
    assert.equal(state.wasmHash, '9d7afc4f0f7546c5756f735839b92e0d37b69775a47e72017be6315186f6426a');
  }
}
const paths = state.mode === 'overnight' ? ['challenge'] : ['challenge','honest'];
assert.equal(Object.keys(markets).length,paths.length);
assert.equal(state.network, 'testnet');
assert.equal(feed.network, 'testnet');
assert.equal(feed.contract, contract);
assert.equal(feed.oracle, NETWORKS.testnet.reflectorContract);
assert.equal(new Set(Object.values(accounts)).size, 8);
assert.deepEqual(state.arbiterThresholds, [1,2,2,2]);
const snapshotPath = join(publicRoot,'runs',run+'.audit.json');
const snapshot = live ? {contract, markets:{}, transactions:{}, balances:{}} : JSON.parse(await readFile(snapshotPath,'utf8'));
assert.equal(snapshot.contract, contract);
if (live) {
  await checkNetwork();
  const entry = (await server.getLedgerEntries(new Contract(contract).getFootprint())).entries[0];
  const instance = entry.val.contractData().val().instance();
  const settings = new Map(instance.storage().map(pair => [scValToNative(pair.key())[0],scValToNative(pair.val())]));
  assert.equal(settings.get('Admin'),accounts.admin);
  assert.equal(settings.get('Arbiter'),accounts.arbiter);
  assert.equal(settings.get('Token'),token);
  assert.equal(instance.executable().wasmHash().toString('hex'), state.wasmHash);
  snapshot.protocolFees = String(settings.get('ProtocolFees'));
  for (const role of ['contract','admin','trader','keeper','watcher']) {
    snapshot.balances[role] = String(await read(token,'balance',[addr(role==='contract'?contract:accounts[role])]));
  }
}
const raw = n => BigInt(n)*10000000n;
let residual = BigInt(snapshot.protocolFees), claims=0n, pools=0n;
const actions = {
  create:['create_market','admin'], 'buy-yes':['buy','trader'], 'buy-no':['buy','trader'],
  propose:['propose','keeper'], dispute:['dispute','watcher'], arbitrate:['arbiter_resolve','arbiter'],
  finalize:['finalize','admin'], claim:['claim','trader'], lp:['claim_lp','admin']
};
async function envelopeFor(step) {
  const {hash,ledger} = tx[step];
  assert.match(hash,/^[0-9a-f]{64}$/);
  if (live) {
    const response = await fetch('https://soroban-testnet.stellar.org', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0', id:1, method:'getTransaction', params:{hash}}),
      signal:AbortSignal.timeout(20000)
    });
    const {result} = await response.json();
    assert.equal(result?.status,'SUCCESS','Transaction missing or unsuccessful: '+hash+' (RPC history expires)');
    assert.equal(result.ledger,ledger);
    assert.equal(new Date(result.createdAt*1000).toISOString(),tx[step].closedAt);
    snapshot.transactions[step] = result.envelopeXdr;
  }
  const envelope = TransactionBuilder.fromXDR(snapshot.transactions[step],passphrase);
  assert.equal(envelope.hash().toString('hex'),hash);
  return envelope.innerTransaction ?? envelope;
}
for (const name of paths) {
  const m = markets[name], id = m.id;
  if (live) {
    const record = await read(contract,'get_market',[u64(id)]);
    assert.equal(record.state,3,'Complete both settlement paths before replay');
    const {proposer, proposed_outcome, outcome, criteria_ref, collateral_locked, evidence_hash} = record;
    const extra = {};
    if (!historical) {
      const proposal = tx[name+'-propose'];
      const events = await server.getEvents({
        startLedger: proposal.ledger, endLedger: proposal.ledger+1, limit:100,
        filters:[{type:'contract',contractIds:[contract]}],
      });
      extra.proposalEvents = events.events.filter(e => e.txHash === proposal.hash).map(archiveEvent);
      extra.resolution = receiptRecord(await read(contract,'get_resolution_receipt',[u64(id)]));
      extra.bond = String(record.bond);
      extra.pool_payout_total = String(record.pool_payout_total);
      extra.disputer = record.disputer ?? null;
    }
    for (const k of ['question','category','lock_time','resolve_time','dispute_window','proposal_time','id']) {
      assert.equal(String(record[k]),String(m[k]),'On-chain '+k+' mismatch');
    }
    const point = await read(feed.oracle,'price',[vec([sym('Other'),sym('BTC')]),u64(m.resolve_time)]);
    assert.ok(point,'Oracle retention expired. Run offline for the archived observation.');
    const decimals = Number(await read(feed.oracle,'decimals'));
    snapshot.markets[name] = {...extra, proposer, proposed_outcome, outcome, criteria_ref, collateral_locked:String(collateral_locked),
      evidence_hash:Buffer.from(evidence_hash).toString('hex'), observation:{price:String(point.price),timestamp:Number(point.timestamp),decimals}};
  }
  const recorded = snapshot.markets[name];
  assert.equal(recorded.criteria_ref,m.criteria_ref);
  assert.equal(recorded.proposer,accounts.keeper);
  assert.equal(recorded.evidence_hash,m.evidence_hash);
  assert.match(m.evidence_hash,/^[a-f0-9]{64}$/);
  assert.match(m.criteria_ref,/^sha256:[a-f0-9]{64}$/);
  const bytes = await readFile(join(publicRoot,'evidence',m.evidence_hash+'.json'));
  const rules = await readFile(join(publicRoot,'criteria',m.criteria_ref.slice(7)+'.json'));
  assert.equal('sha256:'+digest(rules),m.criteria_ref);
  const result = replay(bytes,{...m,...recorded,evidence_hash:Buffer.from(recorded.evidence_hash,'hex')},feed);
  const bundle = JSON.parse(bytes);
  assert.deepEqual(recorded.observation,{price:bundle.raw_price,timestamp:m.resolve_time,decimals:feed.decimals});
  assert.equal(result.agrees,name==='honest');
  assert.equal(result.settled,result.expected);
  assert.deepEqual(result,m.review);
  const proposalTx = tx[name+'-propose'].hash;
  assert.match(proposalTx,/^[a-f0-9]{64}$/);
  const receipt = await json('receipts', proposalTx+'.json');
  assert.deepEqual(receipt,{network:'testnet',contract,market_id:String(id),evidence_hash:result.hash,transaction:proposalTx});
  for (const step of ['create','buy-yes','buy-no','propose',...(name==='challenge'?['dispute','arbitrate']:['finalize']),'claim','lp']) {
    const [fn,role] = actions[step];
    const signed = await envelopeFor(name+'-'+step);
    assert.equal(signed.source,accounts[role]);
    for (const signer of role==='arbiter'?['arbiter','second']:[role]) {
      assert.ok(signed.signatures.some(s => Keypair.fromPublicKey(accounts[signer]).verify(signed.hash(),s.signature())));
    }
    assert.equal(signed.operations.length,1);
    const call = signed.operations[0].func.invokeContract();
    assert.equal(Address.fromScAddress(call.contractAddress()).toString(),contract);
    assert.equal(call.functionName().toString(),fn);
    const values = call.args().map(arg=>scValToNative(arg));
    if (step==='create') {
      assert.equal(values[1],m.question);
      assert.equal(values[3],m.criteria_ref);
      assert.equal(Number(values[4]),m.lock_time);
      assert.equal(Number(values[5]),m.resolve_time);
      assert.equal(Number(values[6]),m.dispute_window);
      assert.equal(values[8],raw(10));
      assert.equal(values[9],raw(1000));
    } else assert.equal(Number(values[0]),id);
    if (step==='propose') {
      assert.equal(labels[values[2]],result.proposed);
      assert.equal(Buffer.from(values[3]).toString('hex'),result.hash);
    }
    if (step==='arbitrate') assert.equal(labels[values[1]],result.expected);
    if (step.startsWith('buy-')) {
      const yes = step==='buy-yes';
      assert.equal(values[2],yes);
      assert.equal(values[3],raw(yes?20:10));
      assert.equal(String(values[4]),(yes?m.yesQuote:m.noQuote).minOut);
    }
  }
  if (!historical) {
    verifyProposalEvents(recorded.proposalEvents, contract, tx[name+'-propose'], m, accounts.keeper, recorded.proposed_outcome);
    verifyResolution(state,name,recorded,recorded.resolution);
    assert.equal(recorded.disputer, recorded.resolution.disputer);
    assert.ok(BigInt(recorded.pool_payout_total) >= 0n && BigInt(recorded.pool_payout_total) <= BigInt(m.remainingRaw));
    console.log(name, 'proposal + evidence events verified, stable receipt at ledger',
      recorded.resolution.resolution_ledger, 'initial pool', recorded.resolution.initial_pool_payout);
  }
  assert.equal(recorded.collateral_locked,m.remainingRaw);
  assert.ok(BigInt(m.remainingRaw)>=0n);
  assert.equal(m.claimRaw,(result.expected==='YES'?m.yesQuote:m.noQuote).quoted);
  residual += BigInt(m.remainingRaw);
  claims += BigInt(m.claimRaw);
  pools += BigInt(m.lpRaw);
  console.log(name, result, 'trader',m.claimRaw,'LP',m.lpRaw,'residual',m.remainingRaw);
}
assert.equal(BigInt(snapshot.balances.contract),residual);
assert.equal(BigInt(snapshot.balances.admin),raw(5000-1000*paths.length)+pools);
assert.equal(BigInt(snapshot.balances.trader),raw(5000-30*paths.length)+claims);
assert.equal(BigInt(snapshot.balances.keeper),raw(4990));
assert.equal(BigInt(snapshot.balances.watcher),raw(5005));
assert.equal(Object.values(snapshot.balances).reduce((s,x)=>s+BigInt(x),0n),raw(20000));
if (archive) await writeFile(snapshotPath,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx'});
console.log(live?'Public RPC verified':'Offline replay against saved records. No fresh network check.',
  'VUSD raw balances',snapshot.balances,'including protocol fees',snapshot.protocolFees);
