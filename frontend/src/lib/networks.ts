// Per-network presets for the browser bundle.
//
// MIRRORS `bots/shared/networks.js` — keep the two in sync when a value changes.
// The duplication is deliberate: Turbopack refuses to bundle imports from
// outside `frontend/` (the same constraint that forced the fs+API indirection
// for docs/adversarial-run.json).
//
// Deliberately free of any @stellar/stellar-sdk import so server-only modules
// (route handlers, supabase-server) can read a contract id without pulling the
// SDK into their bundle. Passphrases are hardcoded constants rather than
// `Networks.*` for the same reason — they are fixed by the protocol.
//
// Everything here is PUBLIC config. Secrets never live in a NEXT_PUBLIC_ world.

export type NetworkName = "testnet" | "mainnet";

export interface NetworkPreset {
  label: string;
  horizonUrl: string;
  rpcUrl: string;
  /** Write-path RPC; differs when a network's primary node refuses submissions. */
  submitRpcUrl: string;
  networkPassphrase: string;
  contractId: string;
  usdcSac: string;
  /** stellar.expert path segment. */
  explorerPath: "testnet" | "public";
  friendbotUrl: string | null;
}

export const NETWORKS: Record<NetworkName, NetworkPreset> = {
  testnet: {
    label: "Testnet",
    horizonUrl: "https://horizon-testnet.stellar.org",
    rpcUrl: "https://soroban-testnet.stellar.org",
    submitRpcUrl: "https://soroban-testnet.stellar.org",
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY",
    usdcSac: "CDI5NQEKCZ67GAL57E3CUFQ3P6WCB3O4Q4DQIJDLP3UCLEJLFCYGXKKX",
    explorerPath: "testnet",
    friendbotUrl: "https://friendbot.stellar.org",
  },
  mainnet: {
    label: "Mainnet",
    horizonUrl: "https://horizon.stellar.org",
    // Reads work on the primary; sendTransaction returns HTTP 403 there, so
    // writes go through the gateway relay — the same one that carried the
    // recorded deploy transactions. See mainnet.json deploy_record.
    rpcUrl: "https://mainnet.sorobanrpc.com",
    submitRpcUrl: "https://soroban-rpc.mainnet.stellar.gateway.fm",
    networkPassphrase: "Public Global Stellar Network ; September 2015",
    contractId: "CDWO75XQFF5DDPBDZKYYN2INFRX3PY4N6XW45WGASE3MVLGZOQXJ5EHF",
    usdcSac: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    explorerPath: "public",
    friendbotUrl: null,
  },
};

export const DEFAULT_NETWORK: NetworkName = "testnet";

const requestedNetwork = process.env.NEXT_PUBLIC_STELLAR_NETWORK;
if (requestedNetwork && requestedNetwork !== "testnet" && requestedNetwork !== "mainnet") {
  throw new Error("Unsupported NEXT_PUBLIC_STELLAR_NETWORK. Use testnet or mainnet.");
}
export const NETWORK: NetworkName =
  process.env.NEXT_PUBLIC_STELLAR_NETWORK === "mainnet" ? "mainnet" : DEFAULT_NETWORK;

export const preset: NetworkPreset = NETWORKS[NETWORK];

/**
 * Contract id for the active network. Env wins so a fresh deploy needs no code
 * change. Shared by the browser (stellar.ts) and the server-only Supabase
 * reads, which must filter `contract_events` on the exact same id.
 */
export const P1 = {
  contract: "CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT",
  token: "CBORQKUZVGXANCLIIY23H2GXGO6ZFEHAEGQ7M3MJLB52LJLNKUAM2OZX",
  admin: "GDLEMOXSQFXCXVJMW7RSKFVH4V3JVGUHTTLTUQENAWDY6PBHC4LPYQU5",
} as const;

export const CONTRACT_ID = process.env.NEXT_PUBLIC_ORAKEL_CONTRACT_ID || process.env.NEXT_PUBLIC_CONTRACT_ID ||
  (NETWORK === "testnet" ? P1.contract : preset.contractId);
export const IS_P1 = NETWORK === "testnet" && CONTRACT_ID === P1.contract;
