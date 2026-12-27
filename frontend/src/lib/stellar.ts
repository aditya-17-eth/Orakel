import * as StellarSdk from "@stellar/stellar-sdk";
import { NETWORK, preset, IS_P1, P1, CONTRACT_ID as PRESET_CONTRACT_ID } from "./networks";

export { NETWORK };

// Human-readable label for the active network (footer indicator, etc.).
export const NETWORK_LABEL = preset.label;
export const ASSET_LABEL = NETWORK === "mainnet" ? "USDC" :
  IS_P1 || process.env.NEXT_PUBLIC_TEST_ASSET === "VUSD" ? "test VUSD" : "test USDC";

// Individual env vars still override the preset, so a one-off RPC or a freshly
// deployed contract needs no code change.
export const config = {
  horizonUrl: preset.horizonUrl,
  rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL || process.env.NEXT_PUBLIC_RPC_URL ||
    (NETWORK === "mainnet" && process.env.NEXT_PUBLIC_STELLAR_MAINNET_RPC_URL) || preset.rpcUrl,
  submitRpcUrl:
    process.env.NEXT_PUBLIC_STELLAR_SUBMIT_RPC_URL || preset.submitRpcUrl,
  networkPassphrase: preset.networkPassphrase,
  friendbotUrl: preset.friendbotUrl,
  explorerPath: preset.explorerPath,
};

if (NETWORK === "mainnet" && ![config.rpcUrl, config.submitRpcUrl].every(url => url.startsWith("https://"))) {
  throw new Error("Mainnet RPC endpoints must use HTTPS.");
}

export const LEVERAGE_CONTRACT_ID = process.env.NEXT_PUBLIC_LEVERAGE_CONTRACT_ID || "";

export const horizon = new StellarSdk.Horizon.Server(config.horizonUrl);
export const rpc = new StellarSdk.rpc.Server(config.rpcUrl);
/**
 * Write-path RPC. Reads and writes are split because a node can serve one and
 * refuse the other: mainnet's primary RPC answers reads but returns HTTP 403 on
 * sendTransaction. Same instance when the network does not split them.
 */
export const submitRpc =
  config.submitRpcUrl === config.rpcUrl
    ? rpc
    : new StellarSdk.rpc.Server(config.submitRpcUrl);

// Contract ID for the active network (env override honoured in networks.ts).
export const CONTRACT_ID = PRESET_CONTRACT_ID;

// Admin account (the `initialize` admin). Used only to gate the /admin nav link
// client-side; the real authorization is enforced on-chain by require_admin().
// When unset, the Admin link stays hidden (the page is still reachable by URL).
export const ADMIN_ADDRESS = IS_P1 ? P1.admin : process.env.NEXT_PUBLIC_ADMIN_ADDRESS || "";

// P1 uses its own test VUSD SAC. Never pair it with a legacy balance.
export const USDC_SAC =
  IS_P1 ? P1.token : process.env.NEXT_PUBLIC_USDC_SAC ||
    (NETWORK === "testnet" && process.env.NEXT_PUBLIC_TEST_USDC_SAC) || preset.usdcSac;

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

/**
 * Default slippage tolerance for buys and sells, in basis points (1%).
 * The on-chain `min_shares_out` / `min_amount_out` guards are derived from the
 * simulated quote and this tolerance — never left at zero.
 */
export const DEFAULT_SLIPPAGE_BPS = 100;
