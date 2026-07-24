import * as StellarSdk from "@stellar/stellar-sdk";

export const NETWORK = process.env.NEXT_PUBLIC_STELLAR_NETWORK || "testnet";

// Human-readable label for the active network (footer indicator, etc.).
export const NETWORK_LABEL = NETWORK === "mainnet" ? "Mainnet" : "Testnet";

export const config = {
  testnet: {
    horizonUrl: "https://horizon-testnet.stellar.org",
    rpcUrl: "https://soroban-testnet.stellar.org",
    networkPassphrase: StellarSdk.Networks.TESTNET,
    friendbotUrl: "https://friendbot.stellar.org",
  },
  mainnet: {
    horizonUrl: "https://horizon.stellar.org",
    rpcUrl: process.env.NEXT_PUBLIC_STELLAR_MAINNET_RPC_URL || "",
    networkPassphrase: StellarSdk.Networks.PUBLIC,
    friendbotUrl: null,
  },
}[NETWORK]!;

export const horizon = new StellarSdk.Horizon.Server(config.horizonUrl);
export const rpc = new StellarSdk.rpc.Server(config.rpcUrl);

// Contract ID from env
export const CONTRACT_ID = process.env.NEXT_PUBLIC_ORAKEL_CONTRACT_ID || "";

// Admin account (the `initialize` admin). Used only to gate the /admin nav link
// client-side; the real authorization is enforced on-chain by require_admin().
// When unset, the Admin link stays hidden (the page is still reachable by URL).
export const ADMIN_ADDRESS = process.env.NEXT_PUBLIC_ADMIN_ADDRESS || "";

// Test-USDC Stellar Asset Contract (SAC), 7 decimals.
export const USDC_SAC = process.env.NEXT_PUBLIC_TEST_USDC_SAC || "";

// USDC decimals on Stellar = 7
export const USDC_DECIMALS = 7;
export const USDC_TO_stroop = (amount: number) =>
  BigInt(Math.round(amount * 10 ** USDC_DECIMALS));
export const stroopToUSDC = (stroops: bigint) =>
  Number(stroops) / 10 ** USDC_DECIMALS;
