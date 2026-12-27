import { createHash } from 'node:crypto';
import { CONTRACT_ID, config, validateIndexerConfig } from './config.js';
import { createFileCheckpoint, pollEvents } from './events.js';
import { ensureSchema, insertEvents } from './db.js';
import { heartbeat, supervise } from './operations.js';

// The high 32 bits of the TOID are the ledger sequence. Include the event
// ordinal when checking progress within a single ledger.
function position(cursor) {
  if (!/^\d+-\d+$/.test(cursor)) throw new Error('Malformed Stellar event cursor');
  const [toid, ordinal] = cursor.split('-').map(BigInt);
  if (ordinal > 0xffffffffn) throw new Error('Invalid Stellar event ordinal');
  return (toid << 32n) + ordinal;
}

export function indexScope() {
  // Do not reuse a local test database's cursor against an empty hosted project.
  const sink = createHash('sha256').update(new URL(config.SUPABASE_URL).origin).digest('hex');
  return config.NETWORK + ':' + CONTRACT_ID + ':' + sink;
}

// A returned page is committed only after the unique-key upsert succeeds.
// Restarting between those operations may replay rows, but cannot skip them.
export function indexPages({ checkpoint, startLedger, contract, schema = ensureSchema,
  poll = pollEvents, insert = insertEvents, limit = 100, now = Date.now, stallMs = 90000 }) {
  let schemaDue = 0, eventsIndexed = 0, lastAdvance;
  return async () => {
    // A quiet market must still detect a lost database connection.
    if (now() >= schemaDue) {
      await schema();
      schemaDue = now() + 60000;
    }
    const cursor = checkpoint.get();
    const previous = cursor ? position(cursor) : null;
    let result;
    try { result = await poll({ startLedger, cursor, limit }); }
    catch (error) {
      if (/ledger range|before oldest|outside.*retention/i.test(error.message)) {
        throw new Error('History unavailable. Restore missing ledgers before resuming. ' + error.message);
      }
      throw error;
    }
    const { events } = result;
    const latestLedger = Number(result.latestLedger);
    if (!Number.isSafeInteger(latestLedger) || latestLedger < 1) throw new Error('Missing RPC latest ledger');
    const last = events.at(-1)?.pagingToken;
    const next = result.cursor || last;
    const current = position(next);
    const ledger = Number(current >> 64n);
    if (ledger > latestLedger || (!cursor && ledger < startLedger) ||
        (previous !== null && current < previous)) throw new Error('Invalid or regressing index cursor');
    let prior = previous;
    for (const event of events) {
      const pos = position(event.pagingToken);
      if ((prior !== null && pos <= prior) || pos > current ||
          Number(pos >> 64n) !== event.ledger || (!cursor && event.ledger < startLedger) ||
          event.contractId?.toString() !== contract) {
        throw new Error('Out-of-order or foreign contract event');
      }
      prior = pos;
    }
    const more = ledger < latestLedger || events.length >= limit;
    if (more && previous === current) throw new Error('Stalled index cursor before chain tip');
    if (current === previous && lastAdvance !== undefined && now() - lastAdvance >= stallMs) {
      throw new Error('RPC tip has stopped advancing');
    }
    if (events.length) await insert(events, contract);
    if (current !== previous) checkpoint.set(next);
    if (current !== previous || lastAdvance === undefined) lastAdvance = now();
    eventsIndexed += events.length;
    if (events.length) console.info('[indexer] Processed ' + events.length + ' event(s).');
    return { cursor: next, latestLedger, ledger, eventsIndexed, more };
  };
}

// A read-only catch-up may move the local checkpoint across empty pages only.
// Stop before any event-bearing page rather than acknowledging unwritten rows.
export async function refuseWrites(events) {
  if (events.length) throw new Error('New events pending. Read-only catch-up stopped before insert.');
}

export async function runIndexer({ once = false, signal, readOnly = false } = {}) {
  validateIndexerConfig();
  const scope = indexScope();
  const path = config.INDEXER_CHECKPOINT_PATH;
  const checkpoint = createFileCheckpoint(path, scope, { strict: true });
  if (readOnly && (!once || !checkpoint.get())) throw new Error('Read-only catch-up requires --once and an existing checkpoint');
  const report = heartbeat(path + '.health', scope);
  const step = indexPages({ checkpoint, startLedger: Number(config.INDEXER_START_LEDGER), contract: CONTRACT_ID,
    insert: readOnly ? refuseWrites : insertEvents, stallMs: Math.max(90000, Number(config.INDEXER_POLL_MS) * 3) });
  return supervise({ name: 'indexer', once, signal, interval: Number(config.INDEXER_POLL_MS),
    status: state => report({ ...state, mode: readOnly ? 'check' : once ? 'sync' : 'watch',
      ok: state.ok && !state.more }),
    step,
  });
}
