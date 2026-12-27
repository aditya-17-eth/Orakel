// Replay the market 2 testnet rehearsal. The default path is offline.
// --live independently checks each successful transaction through public RPC.
// This tool has no signing, mutation, database or environment configuration.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Address, Keypair, Networks, StrKey, TransactionBuilder, scValToNative, xdr } from '@stellar/stellar-sdk';
import { digest, replay, rulesFor } from '../settlement.js';

const root = new URL('../../../docs/valantyr/12-validation/', import.meta.url);
const bytes = path => readFileSync(new URL(path, root));
const p1 = JSON.parse(bytes('runs/p1.json'));
const str = value => typeof value === 'bigint' ? String(value) :
  Buffer.isBuffer(value) ? value.toString('hex') : Array.isArray(value) ? value.map(str) : value;
const units = x => BigInt(x);
const sum = obj => Object.values(obj).reduce((n, v) => n + units(v), 0n);
const seconds = tx => Date.parse(tx.closedAt) / 1000;
const names = ['create','buy-yes','buy-no','sell-yes','add','remove','propose','finalize','claim','claim-lp','admin-lp'];
const methods = ['create_market','buy','buy','sell','add_liquidity','remove_liquidity','propose','finalize','claim','claim_lp','claim_lp'];
const roles = ['admin','trader','trader','trader','trader','trader','keeper','admin','trader','trader','admin'];
const eventNames = ['mkt_new','buy','buy','sell','liq_add','liq_rem','propose','evidence','final','claim','claim_lp','claim_lp'];

function event(encoded) {
  const raw = xdr.ContractEvent.fromXDR(encoded, 'base64');
  const body = raw.body().v0();
  return {
    contract: StrKey.encodeContract(raw.contractId()),
    topics: body.topics().map(t => str(scValToNative(t))),
    data: str(scValToNative(body.data())),
    type: body.data().switch().name,
  };
}

async function verifyLive(run, step) {
  const response = await fetch('https://soroban-testnet.stellar.org', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({jsonrpc:'2.0', id:1, method:'getTransaction', params:{hash:step.hash}}),
    signal: AbortSignal.timeout(20000), redirect:'error',
  });
  assert(response.ok, 'Stellar RPC HTTP ' + response.status);
  const { result } = await response.json();
  assert.equal(result?.status, 'SUCCESS', 'Check availability of ' + step.hash + ' in RPC history');
  assert.equal(result.ledger, step.ledger);
  assert.equal(Number(result.createdAt), seconds(step));
  assert.deepEqual(result.events.contractEventsXdr.flat(), step.events);
  assert.equal(xdr.TransactionResult.fromXDR(result.resultXdr, 'base64').feeCharged().toString(), step.chargedStroops);
  const tx = TransactionBuilder.fromXDR(result.envelopeXdr, Networks.TESTNET);
  assert.equal(tx.hash().toString('hex'), step.hash);
  assert.equal(tx.source, run[step.role]);
  assert(tx.signatures.some(sig => Keypair.fromPublicKey(tx.source).verify(tx.hash(), sig.signature())));
  assert.equal(tx.operations.length, 1);
  const op = tx.operations[0];
  assert.equal(op.source ?? tx.source, tx.source);
  const fn = op.func.invokeContract();
  assert.equal(Address.fromScAddress(fn.contractAddress()).toString(), run.contract);
  assert.equal(fn.functionName().toString(), step.method);
  assert.deepEqual(fn.args().map(x => str(scValToNative(x))), step.args);
}

export async function verifyWalletRun(run, live = false) {
  const { steps, events, market, feed, before, review, tick, receipt } = run;
  assert.equal(run.contract, p1.contract);
  assert.equal(run.token, p1.token);
  assert.equal(run.wasm, p1.wasmHash);
  for (const role of ['admin','keeper','trader','watcher']) assert.equal(run[role], p1.accounts[role]);
  assert.equal(market.id, 2);
  assert.equal(market.dispute_window, 900);
  assert.equal(feed.contract, run.contract);
  assert.equal(feed.oracle, p1.feed.oracle);
  assert.equal(feed.network, 'testnet');
  assert.equal(feed.resolution, 300);
  assert.equal(feed.decimals, 14);
  assert.deepEqual(steps.map(s => s.label), names);
  assert.deepEqual(steps.map(s => s.method), methods);
  assert.deepEqual(steps.map(s => s.role), roles);
  assert.equal(new Set(steps.map(s => s.hash)).size, steps.length);
  assert.deepEqual(events.map(row => row.name), eventNames);
  assert.equal(new Set(events.map(e => e.event_id)).size, events.length);
  const [create, buyYes, buyNo, sale, add, remove, proposal, final, claim, lp, seed] = steps;
  assert.deepEqual(create.args, [run.admin, market.question, market.category, market.criteria_ref,
    String(market.lock_time),String(market.resolve_time),'900','2500000000','100000000','1000000000']);
  assert.equal(receipt.market_id, '2');
  assert.equal(receipt.proposer, run.keeper);
  assert.equal(receipt.proposed_outcome, 0);
  assert.equal(receipt.final_outcome, 0);
  assert.equal(receipt.disputer, null);
  assert.equal(receipt.arbiter, null);
  assert.equal(receipt.bond, '100000000');
  assert.equal(receipt.resolution_ledger, final.ledger);
  assert.equal(Number(receipt.resolved_at), seconds(final));
  assert.equal(Number(receipt.proposal_time), seconds(proposal));
  assert(seconds(remove) < market.lock_time && market.lock_time < market.resolve_time);
  assert(seconds(proposal) >= market.resolve_time);
  assert(seconds(final) >= seconds(proposal) + market.dispute_window);
  assert.equal(run.earlyRejection.code, 14);
  assert.deepEqual(run.duplicateRejections, [
    {role:'trader',method:'claim',code:19}, {role:'trader',method:'claim_lp',code:19},
    {role:'admin',method:'claim_lp',code:19},
  ]);
  assert.match(market.criteria_ref, /^sha256:[0-9a-f]{64}$/);
  assert.match(receipt.evidence_hash, /^[0-9a-f]{64}$/);
  const rules = bytes('criteria/' + market.criteria_ref.slice(7) + '.json');
  assert.equal('sha256:' + digest(rules), market.criteria_ref);
  assert.deepEqual(JSON.parse(rules), rulesFor(market, feed));
  const evidence = bytes('evidence/' + receipt.evidence_hash + '.json');
  assert.match(proposal.hash, /^[a-f0-9]{64}$/);
  const record = JSON.parse(bytes('receipts/' + proposal.hash + '.json'));
  assert.equal(record.transaction, proposal.hash);
  assert.equal(record.market_id, '2');
  assert.equal(record.contract, run.contract);
  assert.equal(record.network, 'testnet');
  assert.equal(record.evidence_hash, receipt.evidence_hash);
  const verdict = replay(evidence, {...market, evidence_hash:Buffer.from(receipt.evidence_hash,'hex'),
    proposer:run.keeper, proposed_outcome:receipt.proposed_outcome, outcome:receipt.final_outcome}, feed);
  assert(verdict.agrees && verdict.expected === verdict.settled);
  assert.equal(JSON.parse(evidence).demo_inversion, false);
  assert.equal(JSON.parse(evidence).raw_price, tick.price);
  assert.equal(tick.sampledTimestamp, market.resolve_time);
  assert.equal(tick.queriedTimestamp, tick.sampledTimestamp);
  assert.equal(tick.decimals, feed.decimals);
  assert.deepEqual(review.tick, tick);
  assert.equal(review.hash, verdict.hash);
  assert.equal(review.dispute, false);
  assert(review.agrees && review.integrity);
  assert(Date.parse(review.at) >= Date.parse(proposal.closedAt) && Date.parse(review.at) < Date.parse(final.closedAt));

  // Compare raw Stellar event bytes to the separately indexed JSON. Track the
  // actual SAC transfer for every step, including the fee on LP removal.
  let previous = before;
  let cursor = 0;
  let protocolFees = 0n;
  for (const [i, step] of steps.entries()) {
    assert.match(step.hash, /^[a-f0-9]{64}$/);
    if (i) {
      assert(step.ledger >= steps[i-1].ledger);
      assert.equal(step.args[0], '2');
    }
    if (live) await verifyLive(run, step);
    const logs = step.events.map(event);
    const transfers = logs.filter(x => x.contract === run.token);
    const updates = logs.filter(x => x.contract === run.contract);
    assert.equal(updates.length, step === proposal ? 2 : 1);
    for (const change of updates) {
      const row = events[cursor++];
      assert.equal(row.tx_hash, step.hash);
      assert.equal(row.ledger, step.ledger);
      assert.equal(row.name, change.topics[0]);
      assert.equal(change.topics[1], '2');
      assert.deepEqual(row.topics, change.topics);
      assert.deepEqual(row.data, change.data);
      if (row.name === 'propose') assert.equal(change.type, 'scvU32');
      if (row.name === 'evidence') assert.equal(change.type, 'scvBytes');
    }
    assert.equal(transfers.length, 1);
    if ([create,add,claim,lp,seed].includes(step)) assert.equal(transfers[0].data, updates[0].data);
    if ([proposal,final].includes(step)) assert.equal(transfers[0].data, receipt.bond);
    const {topics, data} = transfers[0];
    assert.equal(topics[0], 'transfer');
    const wallet = step === final ? 'keeper' : step.role;
    const deposit = [create,buyYes,buyNo,add,proposal].includes(step);
    assert.deepEqual(topics.slice(1,3), deposit ? [run[wallet],run.contract] : [run.contract,run[wallet]]);
    const delta = units(data) * (deposit ? -1n : 1n);
    const s = step.after;
    const current = s.balances;
    assert.equal(sum(current), sum(before));
    for (const role of Object.keys(before)) {
      assert.equal(units(current[role])-units(previous[role]), role === wallet ? delta : role === 'contract' ? -delta : 0n);
    }
    if (i >= 1 && i <= 3) {
      const prev = steps[i-1].after;
      assert(units(s.yes_reserve)*units(s.no_reserve) >= units(prev.yes_reserve)*units(prev.no_reserve));
      const out = units(updates[0].data[2]);
      assert.equal(out, units(step.quote.output));
      assert.equal(out * 99n / 100n, units(step.quote.min));
      assert.deepEqual(step.args, ['2',run.trader,...updates[0].data.slice(0,2),step.quote.min]);
      const gross = step === sale ? units(prev.collateral_locked)-units(s.collateral_locked) : -delta;
      protocolFees += gross / 100n;
      if (step === sale) assert.equal(delta, out);
      else assert.equal(-delta, units(step.args[3]));
    }
    assert.equal(units(current.contract)-units(before.contract), units(s.collateral_locked) +
      units(s.lp_fees_accrued) + protocolFees + (step === proposal ? units(receipt.bond) : 0n));
    assert.equal(units(s.total_lp_shares), units(s.traderLP)+units(s.adminLP)+1000n);
    assert.equal(s.state, i < 6 ? 0 : i === 6 ? 1 : 3);
    previous = current;
  }
  assert.equal(cursor, events.length);
  assert.equal(protocolFees, 3106307n);
  assert.deepEqual(proposal.args,['2', run.keeper, 0, receipt.evidence_hash]);
  assert.equal(events[6].data,0);
  assert.equal(events[0].data, create.args[9]);
  assert.deepEqual(events[1].data.slice(0,2), [true,'200000000']);
  assert.deepEqual(events[2].data.slice(0,2), [false,'100000000']);
  assert.deepEqual(events[3].data.slice(0,2), [true,'20000000']);
  for (const [step,expected] of [[add,'50000000'],[remove,'10000000']]) {
    assert.deepEqual(step.args,['2',run.trader,expected]);
  }
  assert.deepEqual(final.args,['2']);
  for (const step of [claim,lp,seed]) assert.deepEqual(step.args,['2',run[step.role]]);
  assert.equal(events[7].data,receipt.evidence_hash);
  assert.equal(events[8].data,0);
  assert.equal(events[4].data,'50000000');
  assert.equal(events[5].data,'10000000');
  const burned = units(events[5].data);
  assert.equal(units(add.after.traderLP)-units(remove.after.traderLP), burned);
  const fraction = n => units(n)*burned/units(add.after.total_lp_shares);
  for (const side of ['yes','no']) {
    assert.equal(units(remove.after.position[side])-units(add.after.position[side]), fraction(add.after[side+'_reserve']));
  }
  assert.equal(units(remove.after.balances.trader)-units(add.after.balances.trader), fraction(add.after.lp_fees_accrued));
  assert.equal(proposal.after.balances.keeper, String(units(before.keeper)-units(receipt.bond)));
  assert.equal(final.after.balances.keeper,before.keeper);
  assert.equal(receipt.initial_pool_payout,final.after.pool_payout_total);
  assert.equal(units(final.after.pool_payout_total),units(remove.after.yes_reserve)+units(remove.after.lp_fees_accrued));
  assert.equal(final.after.lp_fees_accrued,'0');
  assert.equal(events[9].data,final.after.position.yes);
  assert.equal(claim.after.position.yes,'0');
  assert.equal(claim.after.position.no,'0');
  for (const [prior, paid, role, row] of [[claim,lp,'trader',10],[lp,seed,'admin',11]]) {
    const p = prior.after;
    assert.equal(units(events[row].data),units(p.pool_payout_total)*units(p[role+'LP'])/units(p.total_lp_shares));
    assert.equal(paid.after[role+'LP'],'0');
    assert.equal(units(p.pool_payout_total)-units(paid.after.pool_payout_total),units(events[row].data));
  }
  for (const [prior, paid, row] of [[final,claim,9],[claim,lp,10],[lp,seed,11]]) {
    assert.equal(units(prior.after.collateral_locked)-units(paid.after.collateral_locked), units(events[row].data));
  }
  assert.equal(units(claim.after.balances.trader) - units(final.after.balances.trader), units(final.after.position.yes));
  assert.equal(seed.after.collateral_locked,'947');
  assert.equal(seed.after.pool_payout_total,'947');
  return {mode:live?'RPC and archive':'offline archive', market:market.id, verdict, transactions:steps.length,
    indexedEvents:events.length, traderRaw:events[9].data, traderLpRaw:events[10].data,
    seedLpRaw:events[11].data, protocolFeesRaw:String(protocolFees), residualRaw:seed.after.collateral_locked};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = JSON.parse(bytes('runs/wallet-2.json'));
  console.log(await verifyWalletRun(run, process.argv.includes('--live')));
}
