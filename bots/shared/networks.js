// Per-network presets. Selecting a network is a single `NETWORK` env var; every
// individual value below can still be overridden by its own env var (see
// config.js), so an ad-hoc RPC or a freshly redeployed contract needs no edit here.
//
// Everything in this file is PUBLIC, non-secret configuration — contract IDs,
// oracle addresses and RPC hosts. Secrets stay in .env and never appear here.
//
// NOTE: `frontend/src/lib/networks.ts` mirrors this map for the browser bundle.
// The duplication is deliberate: Turbopack refuses to bundle imports from outside
// `frontend/`. Keep the two in sync when a value changes.
//
// `mainnet.json` at the repo root remains the authoritative deploy record (tx
// hashes, wasm hashes, toolchain); this file is only what the runtime needs.

import { Networks } from '@stellar/stellar-sdk';

export const NETWORKS = {
  testnet: {
    rpcUrl: 'https://soroban-testnet.stellar.org',
    // Testnet's public RPC accepts both reads and submissions.
    submitRpcUrl: 'https://soroban-testnet.stellar.org',
    networkPassphrase: Networks.TESTNET,
    contractId: 'CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY',
    usdcSac: 'CDI5NQEKCZ67GAL57E3CUFQ3P6WCB3O4Q4DQIJDLP3UCLEJLFCYGXKKX',
    reflectorContract: 'CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63',
    reflectorFxContract: 'CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W',
    // Ledger the testnet contract was deployed at.
    indexerStartLedger: '3546205',
    explorerPath: 'testnet',
    faucetUrl: 'https://friendbot.stellar.org',
  },
  mainnet: {
    // Reads work on the primary; sendTransaction returns HTTP 403 there, so
    // writes go through the gateway relay — the same one that carried the
    // recorded upload/deploy/initialize transactions. See mainnet.json
    // deploy_record.submit_rpc_note.
    rpcUrl: 'https://mainnet.sorobanrpc.com',
    submitRpcUrl: 'https://soroban-rpc.mainnet.stellar.gateway.fm',
    networkPassphrase: Networks.PUBLIC,
    contractId: 'CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF',
    usdcSac: 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
    reflectorContract: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN',
    // Mainnet Foreign-Exchange oracle is NOT verified yet. Blank = forex markets
    // are skipped (config.js contract). Verify an address with
    // `node bots/shared/scripts/fx-check.js` before filling this in.
    reflectorFxContract: '',
    // Ledger of the mainnet deploy tx (2026-07-25T17:27:14Z). The RPC only
    // retains ~120,960 ledgers (~7 days), so this is already outside the
    // window and the indexer's retention-retry will start it at the earliest
    // retained ledger instead. Nothing is lost: market_count is 0, so the
    // contract has emitted no market activity to backfill.
    indexerStartLedger: '63644475',
    explorerPath: 'public',
    // No friendbot on mainnet.
    faucetUrl: null,
  },
};

export const DEFAULT_NETWORK = 'testnet';

/** Resolve a network name to its preset. Throws on an unknown name. */
export function presetFor(name) {
  const preset = NETWORKS[name];
  if (!preset) {
    throw new Error(
      `Unknown NETWORK "${name}". Expected one of: ${Object.keys(NETWORKS).join(', ')}.`
    );
  }
  return preset;
}
