// Which Reflector oracle contract prices a given market category.
//
// Both `crypto_price` and `forex` markets share the identical `<ASSET>/USD`
// question grammar (parse.js); they differ ONLY in which Reflector oracle holds
// the feed. Crypto assets live in the CEX/DEX oracle (REFLECTOR_CONTRACT); fiat
// pairs live in the Foreign-Exchange oracle (REFLECTOR_FX_CONTRACT). This module
// is the single source of that mapping so the keeper and watcher never drift.
//
// Graceful degradation: if REFLECTOR_FX_CONTRACT is unset, `forex` is absent
// from the map, `oracleForCategory('forex')` returns null, and both bots simply
// skip forex markets instead of crashing.

import { REFLECTOR_CONTRACT, REFLECTOR_FX_CONTRACT } from './config.js';

/** Category (Soroban Symbol) -> Reflector oracle contract that prices it. */
export const ORACLE_BY_CATEGORY = {
  crypto_price: REFLECTOR_CONTRACT,
  ...(REFLECTOR_FX_CONTRACT ? { forex: REFLECTOR_FX_CONTRACT } : {}),
};

/** The Reflector contract that prices `category`, or null if none is configured. */
export function oracleForCategory(category) {
  return ORACLE_BY_CATEGORY[category] ?? null;
}

/** Distinct Reflector oracle contracts in use — for loading supported assets once each. */
export function configuredOracles() {
  return [...new Set(Object.values(ORACLE_BY_CATEGORY).filter(Boolean))];
}
