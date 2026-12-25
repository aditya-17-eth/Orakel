// Read-only P1 diagnostics. Explicit deployment overrides prevent a local
// .env for another contract or network from selecting a different target.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifySnapshot } from './verify-hosted.js';

const root = new URL('../../../', import.meta.url);
const run = JSON.parse(readFileSync(new URL('docs/valantyr/12-validation/runs/p1.json', root)));
const latest = JSON.parse(readFileSync(new URL('docs/valantyr/12-validation/runs/wallet-2.json', root)));
const endpoint = 'https://soroban-testnet.stellar.org';
Object.assign(process.env, {
  NETWORK: 'testnet', NETWORK_PASSPHRASE: 'Test SDF Network ; September 2015',
  RPC_URL: endpoint, SUBMIT_RPC_URL: endpoint, CONTRACT_ID: run.contract, MARKET_ABI: 'v1',
  REFLECTOR_CONTRACT: latest.feed.oracle, LIE_MODE: 'false',
  KEEPER_SECRET: '', PINATA_JWT: '', TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '',
  SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '',
});
execFileSync(process.execPath, [fileURLToPath(new URL('bots/keeper/index.js', root)), '--check'],
  { stdio: 'inherit' });

const { indexPages } = await import('../indexer.js');
const { feedFor, getSupportedAssets } = await import('../reflector.js');
const feed = await feedFor(latest.feed.oracle);
const assets = await getSupportedAssets(feed.oracle);
if (!assets.has('BTC') || feed.decimals !== latest.feed.decimals || feed.resolution !== latest.feed.resolution) {
  throw new Error('Feed metadata changed. Review published criteria.');
}
console.log('BTC feed metadata', { decimals: feed.decimals, resolution: feed.resolution });

const rows = [], startLedger = run.tx.deploy.ledger;
const lastLedger = Math.max(...latest.events.map(e => e.ledger));
let cursor = null;
const checkpoint = { get: () => cursor, set: value => { cursor = value; } };
const options = { contract: run.contract, startLedger, checkpoint, schema: async () => {},
  insert: async events => {
    for (const e of events) {
      if (e.ledger > lastLedger) continue;
      const row = { event_id: e.id, tx_hash: e.txHash, ledger_closed_at: e.ledgerClosedAt,
        contract_id: e.contractId.toString(), name: e.name, topics: e.topics, data: e.data, ledger: e.ledger };
      rows.push(JSON.parse(JSON.stringify(row, (_, v) => typeof v === 'bigint' ? String(v) : v)));
    }
  },
};
const next = indexPages(options);
let page;
do { page = await next(); } while (page.more);
const restart = await indexPages(options)();
console.log('Stellar RPC to memory', { ...verifySnapshot(rows), tip: page.ledger,
  resumedThrough: restart.ledger, eventsSinceFirstPass: restart.eventsIndexed });
