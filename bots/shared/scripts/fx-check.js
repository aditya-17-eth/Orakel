// Verify the Reflector FX oracle before creating forex markets.
//
// Gates the whole forex plan: confirms REFLECTOR_FX_CONTRACT tracks the assets
// our questions reference (EUR, GBP) and that it quotes them in USD-per-unit
// (EUR ~1.0-1.2), NOT inverted (~0.9). An inverted quote would flip every
// forex market's YES/NO, so STOP and reconcile if the sanity check fails.
//
//   REFLECTOR_FX_CONTRACT=C... node scripts/fx-check.js
//   node scripts/fx-check.js EUR GBP JPY   # check specific symbols
//
// Read-only: simulate calls only, never submits a transaction.

import { getDecimals, getSupportedAssets, priceAt, roundToBoundary } from '../reflector.js';
import { REFLECTOR_FX_CONTRACT } from '../config.js';

// Expected USD-per-unit range for a correctly-oriented (non-inverted) quote.
const SANITY = {
  EUR: [0.9, 1.3],
  GBP: [1.1, 1.6],
  AUD: [0.5, 0.9],
  NZD: [0.5, 0.8],
  CAD: [0.6, 0.9],
  CHF: [0.9, 1.4],
};

const symbols = process.argv.slice(2).length ? process.argv.slice(2).map((s) => s.toUpperCase()) : ['EUR', 'GBP'];

async function main() {
  if (!REFLECTOR_FX_CONTRACT) {
    console.error('✗ REFLECTOR_FX_CONTRACT is not set. Set it to the Reflector testnet FX oracle and re-run.');
    process.exitCode = 1;
    return;
  }
  console.log(`fx oracle = ${REFLECTOR_FX_CONTRACT}`);

  const decimals = await getDecimals(REFLECTOR_FX_CONTRACT);
  console.log(`decimals  = ${decimals}`);

  const tracked = await getSupportedAssets(REFLECTOR_FX_CONTRACT);
  console.log(`assets    = ${[...tracked].sort().join(', ') || '(none)'}\n`);

  // A recent past grid boundary that should already have a sample.
  const at = roundToBoundary(Math.floor(Date.now() / 1000) - 900);

  let ok = true;
  for (const sym of symbols) {
    if (!tracked.has(sym)) {
      console.log(`✗ ${sym}: NOT tracked by this oracle — forex market for ${sym}/USD can't resolve here.`);
      ok = false;
      continue;
    }
    const data = await priceAt(sym, at, REFLECTOR_FX_CONTRACT);
    if (!data) {
      console.log(`⚠ ${sym}: tracked, but no sample at ${new Date(at * 1000).toISOString()} (try an earlier boundary).`);
      continue;
    }
    const usd = Number(data.price) / 10 ** data.decimals;
    const [lo, hi] = SANITY[sym] ?? [0, Infinity];
    const oriented = usd >= lo && usd <= hi;
    console.log(`${oriented ? '✓' : '✗'} ${sym}/USD = ${usd.toFixed(4)}  (sample @ ${new Date(data.sampledTimestamp * 1000).toISOString()})`);
    if (!oriented) {
      console.log(`   expected ~${lo}-${hi} USD per ${sym}. If it reads ~${(1 / usd).toFixed(4)}, the quote is INVERTED — flip the market comparators.`);
      ok = false;
    }
  }

  console.log(`\n${ok ? '✓ FX oracle looks good — safe to seed forex markets.' : '✗ Resolve the issues above BEFORE seeding forex markets.'}`);
  if (!ok) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`\n✗ fx-check failed: ${err?.message ?? err}`);
  process.exitCode = 1;
});
