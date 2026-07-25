import { CONTRACT_ID, config, validateIndexerConfig } from './config.js';
import { createFileCheckpoint, pollEvents } from './events.js';
import { ensureSchema, insertEvents } from './db.js';

// The high 32 bits of an event cursor's toid encode the ledger sequence.
function cursorLedger(cursor) {
  try { return Number(BigInt(String(cursor).split('-')[0]) >> 32n); } catch { return 0; }
}

export async function runIndexer({ once = false } = {}) {
  validateIndexerConfig();
  await ensureSchema();
  const checkpoint = createFileCheckpoint(config.INDEXER_CHECKPOINT_PATH);
  let cursor = checkpoint.get();
  let startLedger = Number(config.INDEXER_START_LEDGER ?? 1);
  let eventsIndexed = 0;

  while (true) {
    let result;
    try {
      result = await pollEvents({ startLedger, cursor, limit: 100 });
    } catch (error) {
      const earliestLedger = !cursor && /startLedger must be within the ledger range:\s*(\d+)\s*-\s*\d+/.exec(error.message)?.[1];
      if (!earliestLedger) throw error;
      // Keep clear of the moving retention boundary. Testnet can advance while
      // the retry is in flight, making its exact earliest ledger immediately
      // invalid again.
      startLedger = Number(earliestLedger) + 100;
      console.warn(`[indexer] Requested start ledger is no longer retained; starting safely at ${startLedger}.`);
      continue;
    }
    if (result.events.length) {
      await insertEvents(result.events, CONTRACT_ID);
      eventsIndexed += result.events.length;
      console.info(`[indexer] Indexed ${result.events.length} event(s).`);
    }
    const nextCursor = result.events.at(-1)?.pagingToken ?? result.cursor;
    const latest = Number(result.latestLedger);

    // Advance the cursor even across empty windows. The Soroban RPC scans a
    // bounded ledger window per call and returns an advancing cursor with zero
    // events in the gaps between activity — stopping on the first empty window
    // (the old behavior) stranded every event past the first gap. Keep paging
    // until the cursor reaches the chain tip.
    if (nextCursor && nextCursor !== cursor && cursorLedger(nextCursor) < latest) {
      cursor = nextCursor;
      checkpoint.set(cursor);
      continue;
    }

    // Caught up to the tip — persist the tip cursor so the next run resumes here.
    if (nextCursor && nextCursor !== cursor) {
      cursor = nextCursor;
      checkpoint.set(cursor);
    }

    if (once) return { cursor, latestLedger: result.latestLedger, eventsIndexed };

    await new Promise((resolve) => setTimeout(resolve, Number(config.INDEXER_POLL_MS ?? 5000)));
  }
}
