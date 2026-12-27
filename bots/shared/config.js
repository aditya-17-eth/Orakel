import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { Keypair, rpc } from '@stellar/stellar-sdk';
import { DEFAULT_NETWORK, presetFor } from './networks.js';
import { validateDeployment } from './settlement.js';

// The isolated P1 launcher supplies its own environment and never inherits
// legacy local file settings, including signing and notification secrets.
if (process.env.VALANTYR_HOSTED_PROJECT === undefined) {
  dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env') });
}

// One switch selects the whole network: RPC hosts, passphrase, contract, oracles,
// explorer and indexer start ledger. Every individual value below still honours
// its own env var first, so a one-off override never requires touching networks.js.
export const NETWORK = process.env.NETWORK ?? process.env.STELLAR_NETWORK?.toLowerCase() ?? DEFAULT_NETWORK;
export const STELLAR_NETWORK = NETWORK;
const preset = presetFor(NETWORK);

export const RPC_URL = process.env.RPC_URL ?? preset.rpcUrl;
// Reads and writes are split because a node can serve one and refuse the other:
// mainnet's primary RPC answers reads but returns HTTP 403 on sendTransaction.
export const SUBMIT_RPC_URL = process.env.SUBMIT_RPC_URL ?? preset.submitRpcUrl ?? RPC_URL;
export const NETWORK_PASSPHRASE = process.env.NETWORK_PASSPHRASE ?? preset.networkPassphrase;
if (NETWORK === 'mainnet') {
  if (NETWORK_PASSPHRASE !== preset.networkPassphrase) {
    throw new Error('Mainnet requires the public Stellar network passphrase.');
  }
  if (![RPC_URL, SUBMIT_RPC_URL].every(url => url.startsWith('https://'))) {
    throw new Error('Mainnet requires trusted HTTPS RPC endpoints.');
  }
}
export const LEVERAGE_CONTRACT_ID = process.env.LEVERAGE_CONTRACT_ID ?? '';
export const CONTRACT_ID = process.env.CONTRACT_ID ?? preset.contractId ?? '';
export const USDC_SAC = process.env.USDC_SAC ?? preset.usdcSac ?? '';
export const REFLECTOR_CONTRACT = process.env.REFLECTOR_CONTRACT ?? preset.reflectorContract ?? '';
// Reflector's Foreign-Exchange oracle (fiat feeds like EUR, GBP) — a SEPARATE
// contract from the crypto CEX/DEX oracle above. Unset -> forex markets skipped.
export const REFLECTOR_FX_CONTRACT = process.env.REFLECTOR_FX_CONTRACT ?? preset.reflectorFxContract ?? '';
export const EXPLORER_PATH = preset.explorerPath;
export const PINATA_JWT = process.env.PINATA_JWT ?? '';
export const KEEPER_SECRET = process.env.KEEPER_SECRET ?? '';
export const LIE_MODE = (process.env.LIE_MODE ?? 'false').toLowerCase() === 'true';
// An ABI mismatch must stop writers. Never try the old signature on failure.
export const deployment = {
  abi: process.env.MARKET_ABI ?? 'legacy',
  network: NETWORK, passphrase: NETWORK_PASSPHRASE, contract: CONTRACT_ID,
  invert: LIE_MODE, demoContract: process.env.DEMO_CONTRACT_ID,
  demoMarket: process.env.DEMO_MARKET_ID,
};
export function checkDeployment() {
  validateDeployment(deployment);
  if (LIE_MODE && ['testnet', 'mainnet'].some(name => presetFor(name).contractId === CONTRACT_ID)) {
    throw new Error('Demo mode requires a separate deployment');
  }
}
export const COINGECKO_API_KEY = process.env.COINGECKO_API_KEY ?? '';
export const WATCHER_DIVERGENCE_BPS = Number(process.env.WATCHER_DIVERGENCE_BPS ?? '300');
export const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
export const INDEXER_START_LEDGER = process.env.INDEXER_START_LEDGER ?? preset.indexerStartLedger ?? '1';
// Cursors only apply to one deployment. An explicitly configured file is
// scoped again inside its contents, including Docker volumes.
export const INDEXER_CHECKPOINT_PATH = process.env.INDEXER_CHECKPOINT_PATH ??
  path.join(process.env.INDEXER_CHECKPOINT_DIR ?? '.', `.orakel-indexer-checkpoint.${NETWORK}.${CONTRACT_ID}.json`);
export const INDEXER_POLL_MS = process.env.INDEXER_POLL_MS ?? '5000';
// null on networks without a faucet (mainnet).
export const FAUCET_URL = process.env.FAUCET_URL ?? preset.faucetUrl ?? '';
export const FAUCET_COOLDOWN_SECONDS = process.env.FAUCET_COOLDOWN_SECONDS ?? '86400';
export const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? '';
export const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID ?? '';
function boundedRpc(url) {
  const rpcServer = new rpc.Server(url);
  rpcServer.httpClient.interceptors.request.use(options => ({ ...options, timeout: 15000 }));
  return rpcServer;
}
export const server = boundedRpc(RPC_URL);
/** Write-path RPC. Same host as `server` unless the network splits them. */
export const submitServer = SUBMIT_RPC_URL === RPC_URL ? server : boundedRpc(SUBMIT_RPC_URL);

export const config = { NETWORK, STELLAR_NETWORK, LEVERAGE_CONTRACT_ID, RPC_URL, SUBMIT_RPC_URL, NETWORK_PASSPHRASE, CONTRACT_ID, USDC_SAC, REFLECTOR_CONTRACT, REFLECTOR_FX_CONTRACT, EXPLORER_PATH, PINATA_JWT, KEEPER_SECRET, LIE_MODE, COINGECKO_API_KEY, WATCHER_DIVERGENCE_BPS, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, INDEXER_START_LEDGER, INDEXER_CHECKPOINT_PATH, INDEXER_POLL_MS, FAUCET_URL, FAUCET_COOLDOWN_SECONDS, server, submitServer };

export function validateIndexerConfig() {
  if (process.env.VALANTYR_HOSTED_PROJECT !== undefined &&
      (process.env.VALANTYR_HOSTED_PROJECT !== 'wjgrcwrzolutluwdinwn' ||
       SUPABASE_URL !== 'https://wjgrcwrzolutluwdinwn.supabase.co' ||
       !SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_secret_') || NETWORK !== 'testnet' ||
       CONTRACT_ID !== 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT' ||
       RPC_URL !== 'https://soroban-testnet.stellar.org' || Number(INDEXER_START_LEDGER) !== 6388855)) {
    throw new Error('Invalid hosted P1 indexer profile');
  }
  const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} required to run the indexer.`);
  if (!/^C[A-Z2-7]{55}$/.test(CONTRACT_ID)) throw new Error('CONTRACT_ID must be a Stellar contract ID beginning with C.');
  try {
    const url = new URL(SUPABASE_URL);
    if (url.protocol !== 'https:') throw new Error('not HTTPS');
  } catch {
    throw new Error('SUPABASE_URL must be a valid HTTPS URL.');
  }
  if (!Number.isSafeInteger(Number(INDEXER_START_LEDGER)) || Number(INDEXER_START_LEDGER) < 1) {
    throw new Error('INDEXER_START_LEDGER must be a positive integer.');
  }
  if (!Number.isInteger(Number(INDEXER_POLL_MS)) || Number(INDEXER_POLL_MS) < 1000) {
    throw new Error('INDEXER_POLL_MS must be an integer of at least 1000 milliseconds.');
  }
}

export function loadKeypair(envName = 'KEEPER_SECRET') {
  const secret = process.env[envName];
  if (!secret) throw new Error(`${envName} is not configured.`);
  return Keypair.fromSecret(secret);
}
