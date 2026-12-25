import { indexScope } from '../indexer.js';
import { checkHealth } from '../operations.js';
import { CONTRACT_ID, config, server, validateIndexerConfig } from '../config.js';
import { ensureSchema } from '../db.js';

try {
  validateIndexerConfig();
  if (process.argv.includes('--worker')) {
    const state = checkHealth(config.INDEXER_CHECKPOINT_PATH + '.health', indexScope(),
      Math.max(90000, Number(config.INDEXER_POLL_MS) * 3));
    console.log(JSON.stringify(state));
  } else {
    await ensureSchema();
    const latestLedger = await server.getLatestLedger();
    console.log(JSON.stringify({ status: 'ok', contractId: CONTRACT_ID, latestLedger }, null, 2));
  }
} catch (error) {
  console.error(`[status] ${error.message}`);
  process.exitCode = 1;
}
