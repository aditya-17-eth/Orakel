// Lossless wire formats for the public P1 rehearsal and its offline replay.
import assert from 'node:assert/strict';
import { scValToNative, xdr } from '@stellar/stellar-sdk';

export function receiptRecord(receipt) {
  return {
    market_id: String(receipt.market_id),
    proposed_outcome: receipt.proposed_outcome,
    final_outcome: receipt.final_outcome,
    evidence_hash: Buffer.from(receipt.evidence_hash).toString('hex'),
    proposer: receipt.proposer,
    disputer: receipt.disputer ?? null,
    arbiter: receipt.arbiter ?? null,
    proposal_time: String(receipt.proposal_time),
    resolved_at: String(receipt.resolved_at),
    resolution_ledger: receipt.resolution_ledger,
    initial_pool_payout: String(receipt.initial_pool_payout),
    bond: String(receipt.bond),
  };
}

// Evidence bytes must never be coerced through an outcome/number decoder.
export function eventValue(name, value) {
  if (value === undefined && name !== 'evidence') return undefined;
  if (name === 'evidence') {
    if (value?.switch().name !== 'scvBytes' || value.bytes().length !== 32 ||
        !value.bytes().some(byte => byte !== 0)) throw new Error('Invalid evidence event');
    return Buffer.from(value.bytes()).toString('hex');
  }
  return scValToNative(value);
}

// Preserve the original typed topics and values for later verification.
export function archiveEvent(event) {
  return {
    id: event.id, ledger: Number(event.ledger), contract: event.contractId.toString(),
    transaction: event.txHash,
    topics: event.topic.map(v => v.toXDR('base64')),
    value: event.value.toXDR('base64'),
  };
}

export function verifyProposalEvents(events, contract, tx, market, proposer, proposed) {
  const decode = s => xdr.ScVal.fromXDR(s, 'base64');
  assert.equal(events.length, 2, 'Expected the proposal and its evidence event');
  assert.equal(new Set(events.map(e => e.id)).size, 2, 'Duplicate event');
  for (const [index,event] of events.entries()) {
    assert.ok(event.id);
    assert.equal(event.contract, contract);
    assert.equal(event.transaction, tx.hash);
    assert.equal(event.ledger, tx.ledger);
    const topics = event.topics.map(decode);
    assert.deepEqual(topics.map(t => t.switch().name), index === 0
      ? ['scvSymbol', 'scvU64', 'scvAddress'] : ['scvSymbol', 'scvU64']);
    const values = topics.map(t => scValToNative(t));
    const value = decode(event.value);
    if (index === 0) {
      assert.deepEqual(values, ['propose', BigInt(market.id), proposer]);
      assert.equal(value.switch().name, 'scvU32');
      assert.equal(eventValue('propose', value), proposed);
    } else {
      assert.deepEqual(values, ['evidence', BigInt(market.id)]);
      assert.equal(eventValue('evidence', value), market.evidence_hash);
    }
  }
}

// Applies only to this isolated run, where one account supplies all liquidity.
export function verifyResolution(state, name, record, receipt) {
  const m = state.markets[name];
  const challenged = name === 'challenge';
  const close = state.tx[name + (challenged ? '-arbitrate' : '-finalize')];
  const proposal = state.tx[name + '-propose'];
  const seconds = tx => BigInt(Date.parse(tx.closedAt) / 1000);
  const deadline = seconds(proposal) + BigInt(m.dispute_window);
  assert.equal(seconds(proposal), BigInt(m.proposal_time));
  if (challenged) {
    const dispute = state.tx[name+'-dispute'];
    assert.ok(dispute.ledger >= proposal.ledger && dispute.ledger <= close.ledger);
    assert.ok(seconds(dispute) >= seconds(proposal) && seconds(dispute) < deadline);
  } else {
    assert.ok(seconds(close) >= deadline);
  }
  assert.deepEqual(receipt, {
    market_id: String(m.id), proposed_outcome: record.proposed_outcome, final_outcome: record.outcome,
    evidence_hash: m.evidence_hash, proposer: state.accounts.keeper,
    disputer: challenged ? state.accounts.watcher : null,
    arbiter: challenged ? state.accounts.arbiter : null,
    proposal_time: String(m.proposal_time), resolved_at: String(seconds(close)),
    resolution_ledger: close.ledger,
    initial_pool_payout: String(BigInt(m.lpRaw) + BigInt(record.pool_payout_total)),
    bond: String(record.bond),
  });
  assert.equal(receipt.bond,'100000000');
  assert.deepEqual(receipt, m.receiptBeforeClaims);
  assert.deepEqual(receipt, m.receiptAfterClaims);
}
