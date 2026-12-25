import { join } from 'node:path';
import { readState, writeState } from '../shared/operations.js';

// Store only public identifiers. Never persist a secret or a signed envelope.
// A journal entry is written before RPC submission and is retained after ACK.
export function proposalJournal(directory, { network, contract }, marketId, persist) {
  const file = join(directory, String(marketId) + '.json');
  function load() {
    const entry = readState(file);
    if (entry && (entry.network !== network || entry.contract !== contract ||
        entry.marketId !== marketId || !/^[0-9a-f]{64}$/.test(entry.tx) ||
        !/^[0-9a-f]{64}$/.test(entry.hash) ||
        !['pending', 'confirmed', 'failed'].includes(entry.status))) {
      throw new Error('Invalid proposal journal for market ' + marketId);
    }
    return entry;
  }
  async function confirm(tx) {
    const entry = load();
    if (!entry || entry.tx !== tx) throw new Error('Proposal transaction hash mismatch');
    await persist(entry);
    writeState(file, { ...entry, status: 'confirmed' });
  }
  return {
    begin(tx, hash, cid, maxTime) {
      const old = load();
      if (old && old.status !== 'failed') throw new Error('Outstanding or confirmed proposal');
      writeState(file, { network, contract, marketId, tx, hash, cid, maxTime, status: 'pending' });
    },
    confirm,
    async reconcile(market, lookup) {
      const entry = load();
      if (!entry || entry.status === 'failed') return false;
      if (entry.status === 'confirmed') {
        if (market.state === 0 || Buffer.from(market.evidence_hash ?? []).toString('hex') !== entry.hash) {
          throw new Error('Confirmed proposal disagrees with market state. Check deployment and RPC freshness.');
        }
        return true;
      }
      const result = await lookup(entry.tx);
      if (result.status === 'SUCCESS') {
        if (Buffer.from(market.evidence_hash ?? []).toString('hex') !== entry.hash) {
          throw new Error('Waiting for matching on-chain evidence for ' + entry.tx);
        }
        await confirm(entry.tx);
        return true;
      }
      // NOT_FOUND is ambiguous until the envelope has expired in ledger time.
      // Never release the guard on a stale clock, a pruned result or a non-open market.
      const expired = result.status === 'NOT_FOUND' && market.state === 0 &&
        Number.isSafeInteger(entry.maxTime) && entry.maxTime > 0 &&
        Number(result.latestLedgerCloseTime) > entry.maxTime &&
        Number(result.oldestLedgerCloseTime) <= entry.maxTime - 30;
      if (result.status !== 'FAILED' && !expired) {
        throw new Error('Pending submission. Reconcile before retrying ' + entry.tx);
      }
      writeState(file, { ...entry, status: 'failed' });
      // Fetch a fresh market on the next scan before allowing another proposal.
      return true;
    },
  };
}
