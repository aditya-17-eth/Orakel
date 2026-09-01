// Create a single market on-chain from an already-pinned criteria CID.
//
// Use this when the criteria doc is pinned out-of-band (you hold the CID). Signs
// with the admin key, plus ADMIN_COSIGNER_SECRET when the admin account is a
// multisig (testnet is 2-of-3; mainnet is a single key, so the cosigner is
// omitted). Idempotent — a market with the same question is skipped. Amounts are
// whole USDC.
//
//   ADMIN_SECRET=S... [ADMIN_COSIGNER_SECRET=S...] node scripts/create-market.js \
//     --question "Will XLM/USD be at or above \$0.20 at 2026-08-15 16:00:00 UTC?" \
//     --category crypto_price \
//     --lock 2026-08-14T16:00:00Z --resolve 2026-08-15T16:00:00Z \
//     --criteria-ref ipfs://Qm...
//
// Defaults: category=crypto_price, dispute-window=7200s, position-cap=5000,
// bond=1000, liquidity=1000. The creator (admin) must hold >= liquidity USDC.

import { Keypair } from '@stellar/stellar-sdk';
import { config } from '../index.js';
import { existingMarketId, createMarketMultisig } from '../market-admin.js';

const STROOPS_PER_USDC = 10_000_000n;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (!a.startsWith('--')) continue;
    a = a.slice(2);
    const eq = a.indexOf('=');
    if (eq >= 0) { out[a.slice(0, eq)] = a.slice(eq + 1); }
    else { out[a] = argv[i + 1]; i++; }
  }
  return out;
}

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not configured.`);
  return v;
}

/** Whole-USDC string/number -> 7-decimal stroops bigint. Rejects fractions below 1 stroop. */
function usdcToStroops(v) {
  const [int, frac = ''] = String(v).trim().split('.');
  if (!/^\d+$/.test(int) || frac.length > 7 || (frac && !/^\d+$/.test(frac))) {
    throw new Error(`invalid USDC amount: ${v}`);
  }
  return BigInt(int) * STROOPS_PER_USDC + BigInt(frac.padEnd(7, '0') || '0');
}

const tsOf = (iso) => {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error(`invalid ISO time: ${iso}`);
  return Math.floor(ms / 1000);
};

async function main() {
  const a = parseArgs(process.argv.slice(2));

  if (!a.question) throw new Error('--question is required');
  if (!a['criteria-ref']) throw new Error('--criteria-ref is required (ipfs://<CID> or bare CID)');
  if (!a.lock) throw new Error('--lock is required (ISO-8601 UTC, e.g. 2026-08-14T16:00:00Z)');
  if (!a.resolve) throw new Error('--resolve is required (ISO-8601 UTC)');

  const question = a.question;
  const category = a.category ?? 'crypto_price';
  const criteriaRef = a['criteria-ref'].startsWith('ipfs://') ? a['criteria-ref'] : `ipfs://${a['criteria-ref']}`;
  const lockTime = tsOf(a.lock);
  const resolveTime = tsOf(a.resolve);
  const disputeWindow = Number(a['dispute-window'] ?? 7200);
  const positionCap = usdcToStroops(a['position-cap'] ?? 5000);
  const bond = usdcToStroops(a.bond ?? 1000);
  const initialLiquidity = usdcToStroops(a.liquidity ?? 1000);

  const admin = Keypair.fromSecret(requireEnv('ADMIN_SECRET'));
  // The testnet admin is a 2-of-3 multisig and needs a cosigner; the mainnet
  // admin is a single key. Sign with whatever is configured.
  const cosignerSecret = process.env.ADMIN_COSIGNER_SECRET;
  const cosigner = cosignerSecret ? Keypair.fromSecret(cosignerSecret) : null;
  const signers = cosigner ? [admin, cosigner] : [admin];

  console.log(`network       = ${config.NETWORK} (${config.NETWORK_PASSPHRASE})`);
  console.log(`contract      = ${config.CONTRACT_ID}`);
  console.log(`admin/creator = ${admin.publicKey()}`);
  console.log(`cosigner      = ${cosigner ? cosigner.publicKey() : '(none — signing single-sig)'}\n`);
  console.log(`▶ ${question}`);
  console.log(`  category=${category}  lock=${new Date(lockTime * 1000).toISOString()}  resolve=${new Date(resolveTime * 1000).toISOString()}`);
  console.log(`  criteria_ref = ${criteriaRef}`);

  const existing = await existingMarketId(question);
  if (existing != null) {
    console.log(`  ⏭ already exists as market #${existing} — nothing to do.`);
    return;
  }

  const { id, hash } = await createMarketMultisig({
    creator: admin.publicKey(),
    question, category, criteriaRef,
    lockTime, resolveTime, disputeWindow,
    positionCap, bond, initialLiquidity,
  }, signers);
  console.log(`  ✓ created market id=${id}  tx=${hash}`);
}

main().catch((err) => {
  console.error(`\n✗ create failed: ${err?.message ?? err}`);
  process.exitCode = 1;
});
