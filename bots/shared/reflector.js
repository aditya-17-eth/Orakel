// Reflector oracle read helpers (testnet contract
// CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63).
//
// Confirmed interface (stellar contract info interface):
//   price(asset: Asset, timestamp: u64) -> Option<PriceData{price:i128, timestamp:u64}>
//   decimals() -> u32           (== 14 on testnet)
//   resolution() -> u32         (== 300, i.e. a 5-minute sampling grid, in seconds)
//   assets() -> Vec<Asset>
//   Asset::Other(Symbol)  encodes as  vec([sym('Other'), sym('BTC')])
//
// We read the price AT a specific timestamp (the market's resolve_time, floored
// to the 300s grid), never lastprice — so the keeper and the watcher, sampling
// the same boundary, derive identical readings.

import { simulate } from './simulate.js';
import { sym, u64, vec } from './scval.js';
import { REFLECTOR_CONTRACT, CONTRACT_ID, NETWORK } from './config.js';

export const REFLECTOR_RESOLUTION_SECONDS = 300;

/** Build the Reflector `Asset::Other(SYMBOL)` ScVal, e.g. Other(BTC). */
export function otherAsset(symbol) {
  return vec([sym('Other'), sym(symbol)]);
}

/** Floor a unix-seconds timestamp to Reflector's 5-minute sampling boundary. */
export function roundToBoundary(unixSeconds, resolution = REFLECTOR_RESOLUTION_SECONDS) {
  return Math.floor(Number(unixSeconds) / resolution) * resolution;
}

/** Bind v1 rules to the actual oracle metadata, without assuming the default grid. */
export async function feedFor(oracle) {
  const [resolution, decimals] = await Promise.all([
    simulate(oracle, 'resolution', []), simulate(oracle, 'decimals', []),
  ]);
  return { network: NETWORK, contract: CONTRACT_ID, oracle,
    resolution: Number(resolution), decimals: Number(decimals) };
}

// Decimals are cached per oracle contract for the process lifetime — the crypto
// and FX oracles may report different scales.
const cachedDecimals = new Map();

/** Read (and cache) `contract`'s price decimals (14 on the crypto oracle). */
export async function getDecimals(contract = REFLECTOR_CONTRACT) {
  if (!cachedDecimals.has(contract)) {
    cachedDecimals.set(contract, Number(await simulate(contract, 'decimals', [])));
  }
  return cachedDecimals.get(contract);
}

/** The set of asset symbols `contract` currently tracks as `Other(...)`. */
export async function getSupportedAssets(contract = REFLECTOR_CONTRACT) {
  const assets = await simulate(contract, 'assets', []);
  const symbols = new Set();
  for (const a of assets ?? []) {
    // scValToNative decodes Asset::Other(Sym) as ['Other', 'BTC'].
    if (Array.isArray(a) && a[0] === 'Other' && typeof a[1] === 'string') symbols.add(a[1]);
  }
  return symbols;
}

/**
 * Historical price for `symbol` at `unixSeconds`, floored to the sampling grid,
 * read from `contract` (defaults to the crypto oracle).
 * Returns { price: bigint, decimals, sampledTimestamp, queriedTimestamp } or
 * null when the oracle has no record for that boundary.
 */
export async function priceAt(symbol, unixSeconds, contract = REFLECTOR_CONTRACT, resolution = REFLECTOR_RESOLUTION_SECONDS) {
  const queriedTimestamp = roundToBoundary(unixSeconds, resolution);
  const decimals = await getDecimals(contract);
  const data = await simulate(contract, 'price', [otherAsset(symbol), u64(queriedTimestamp)]);
  if (data == null) return null; // Option::None
  if (Number(data.timestamp) !== queriedTimestamp || BigInt(data.price) <= 0n) {
    throw new Error('Invalid Reflector observation at ' + queriedTimestamp);
  }
  return {
    price: BigInt(data.price),
    decimals,
    sampledTimestamp: Number(data.timestamp),
    queriedTimestamp,
  };
}
