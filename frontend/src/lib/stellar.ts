import * as StellarSdk from "@stellar/stellar-sdk";

export const NETWORK = process.env.NEXT_PUBLIC_STELLAR_NETWORK || "testnet";

if (NETWORK !== "testnet" && NETWORK !== "mainnet") {
  throw new Error(
    `Unsupported NEXT_PUBLIC_STELLAR_NETWORK "${NETWORK}". Use "testnet" or "mainnet".`
  );
}

// Human-readable label for the active network (footer indicator, etc.).
export const NETWORK_LABEL = NETWORK === "mainnet" ? "Mainnet" : "Testnet";

export const config = {
  testnet: {
    horizonUrl: "https://horizon-testnet.stellar.org",
    rpcUrl:
      process.env.NEXT_PUBLIC_RPC_URL ||
      "https://soroban-testnet.stellar.org",
    networkPassphrase: StellarSdk.Networks.TESTNET,
    friendbotUrl: "https://friendbot.stellar.org",
  },
  mainnet: {
    horizonUrl: "https://horizon.stellar.org",
    rpcUrl:
      process.env.NEXT_PUBLIC_RPC_URL ||
      process.env.NEXT_PUBLIC_STELLAR_MAINNET_RPC_URL ||
      "",
    networkPassphrase: StellarSdk.Networks.PUBLIC,
    friendbotUrl: null,
  },
}[NETWORK]!;

if (NETWORK === "mainnet" && !config.rpcUrl.startsWith("https://")) {
  throw new Error(
    "NEXT_PUBLIC_RPC_URL must be a trusted HTTPS endpoint for Mainnet."
  );
}

// Contract ID from env
export const CONTRACT_ID =
  process.env.NEXT_PUBLIC_ORAKEL_CONTRACT_ID ||
  process.env.NEXT_PUBLIC_CONTRACT_ID ||
  "";

// Isolated leverage pool. The leverage page remains read-only until this
// separate contract is deployed and configured.
export const LEVERAGE_CONTRACT_ID =
  process.env.NEXT_PUBLIC_LEVERAGE_CONTRACT_ID || "";

// Admin account (the `initialize` admin). Used only to gate the /admin nav link
// client-side; the real authorization is enforced on-chain by require_admin().
// When unset, the Admin link stays hidden (the page is still reachable by URL).
export const ADMIN_ADDRESS = process.env.NEXT_PUBLIC_ADMIN_ADDRESS || "";

// Test-USDC Stellar Asset Contract (SAC), 7 decimals.
export const USDC_SAC =
  process.env.NEXT_PUBLIC_USDC_SAC ||
  (NETWORK === "testnet" ? process.env.NEXT_PUBLIC_TEST_USDC_SAC || "" : "");

if (NETWORK === "mainnet") {
  const requiredAddresses = [
    ["NEXT_PUBLIC_ORAKEL_CONTRACT_ID", CONTRACT_ID, "C"],
    ["NEXT_PUBLIC_LEVERAGE_CONTRACT_ID", LEVERAGE_CONTRACT_ID, "C"],
    ["NEXT_PUBLIC_USDC_SAC", USDC_SAC, "C"],
    ["NEXT_PUBLIC_ADMIN_ADDRESS", ADMIN_ADDRESS, "G"],
  ] as const;
  for (const [name, value, prefix] of requiredAddresses) {
    const valid =
      prefix === "C"
        ? StellarSdk.StrKey.isValidContract(value)
        : StellarSdk.StrKey.isValidEd25519PublicKey(value);
    if (!valid) {
      throw new Error(`${name} must be a valid Stellar ${prefix} address for Mainnet.`);
    }
  }
}

export const horizon = new StellarSdk.Horizon.Server(config.horizonUrl);
export const rpc = new StellarSdk.rpc.Server(config.rpcUrl);

// USDC decimals on Stellar = 7
export const USDC_DECIMALS = 7;

/**
 * Convert a decimal token amount without passing through IEEE-754 floating
 * point. Contract-bound values must never be rounded by JavaScript numbers.
 */
export function USDC_TO_stroop(amount: string | number): bigint {
  const value = String(amount).trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{0,7})?$/.test(value)) {
    throw new Error("Enter a positive USDC amount with at most 7 decimals.");
  }
  const [whole, fraction = ""] = value.split(".");
  return (
    BigInt(whole) * 10n ** BigInt(USDC_DECIMALS) +
    BigInt(fraction.padEnd(USDC_DECIMALS, "0") || "0")
  );
}

export const stroopToUSDC = (stroops: bigint) =>
  Number(stroops) / 10 ** USDC_DECIMALS;
