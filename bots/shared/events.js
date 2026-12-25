import { readState, writeState } from './operations.js';
import { eventValue } from './resolution.js';
import { scValToNative } from '@stellar/stellar-sdk';
import { CONTRACT_ID, server } from './config.js';

export function decodeEvent(raw) {
  const topics = (raw.topic ?? []).map((topic) => scValToNative(topic));
  const data = eventValue(topics[0], raw.value);
  return { ledger: Number(raw.ledger), ledgerClosedAt: raw.ledgerClosedAt, txHash: raw.txHash, id: raw.id, contractId: raw.contractId, topics, name: topics[0], data, pagingToken: raw.pagingToken ?? raw.id };
}

export async function pollEvents({ startLedger, cursor, limit = 100 } = {}) {
  const result = await server.getEvents({
    ...(cursor ? { cursor } : { startLedger }),
    filters: [{ type: 'contract', contractIds: [CONTRACT_ID] }],
    limit,
  });
  const events = (result.events ?? []).map(decodeEvent);
  return { events, latestLedger: result.latestLedger, cursor: result.cursor };
}

export function createFileCheckpoint(filePath, deployment, { strict = false } = {}) {
  return {
    get() {
      try {
        const checkpoint = readState(filePath);
        if (!checkpoint) return null;
        if (deployment && checkpoint.deployment !== deployment) {
          if (strict) throw new Error('Checkpoint scope changed. Use a new path and audit the backfill.');
          return null;
        }
        if (strict && !checkpoint.cursor) throw new Error('Checkpoint has no cursor');
        return checkpoint.cursor ?? checkpoint.ledger ?? null;
      } catch (error) { if (strict || !(error instanceof SyntaxError)) throw error; return null; }
    },
    set(cursor) { writeState(filePath, { deployment, cursor }); },
  };
}
