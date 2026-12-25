// Seed the two launch Forex markets (EUR/USD, GBP/USD) on-chain.
//
// Pins each market's criteria doc to IPFS, then creates it via the admin 2-of-3
// multisig (see ../market-admin.js). Run once:
//
//   ADMIN_SECRET=S... [ADMIN_COSIGNER_SECRET=S...] PINATA_JWT=... node scripts/seed-forex-markets.js
//   node scripts/seed-forex-markets.js --dry-run   # offline preview: prints params only
//
// The admin/creator must hold enough test-USDC for the initial liquidity (1,000
// USDC per market). Resolution needs REFLECTOR_FX_CONTRACT set (the keeper/watcher
// skip forex until it is). The script warns if it is unset but still creates.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Keypair } from '@stellar/stellar-sdk';

import { config } from '../index.js';
import { PINATA_JWT, REFLECTOR_FX_CONTRACT } from '../config.js';
import { existingMarketId, createMarketMultisig } from '../market-admin.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CRITERIA_DIR = path.resolve(DIR, '../../../docs/criteria');
const DRY_RUN = process.argv.includes('--dry-run');

const STROOPS_PER_USDC = 10_000_000n; // collateral is 7-decimal

// Shared market parameters (match existing conventions; bond >= liquidity, M-1).
const CATEGORY = 'forex';
const DISPUTE_WINDOW = 7200;                          // 2 h
const POSITION_CAP = 5000n * STROOPS_PER_USDC;        // 5,000 USDC
const BOND = 1000n * STROOPS_PER_USDC;                // 1,000 USDC
const INITIAL_LIQUIDITY = 1000n * STROOPS_PER_USDC;   // 1,000 USDC

/** unix seconds from an ISO-8601 UTC string. */
const ts = (iso) => Math.floor(Date.parse(iso) / 1000);

const MARKETS = [
  {
    question: 'Will EUR/USD be at or above $1.10 at 2026-08-08 16:00:00 UTC?',
    criteriaFile: 'market-forex-eurusd.md',
    lockTime: ts('2026-08-07T16:00:00Z'),
    resolveTime: ts('2026-08-08T16:00:00Z'),
  },
  {
    question: 'Will GBP/USD be at or above $1.30 at 2026-08-08 16:00:00 UTC?',
    criteriaFile: 'market-forex-gbpusd.md',
    lockTime: ts('2026-08-07T16:00:00Z'),
    resolveTime: ts('2026-08-08T16:00:00Z'),
  },
];

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not configured.`);
  return v;
}

/**
 * Pin a criteria markdown doc to IPFS via Pinata; returns its CID. Uses the JSON
 * pinning endpoint (the scope the project's PINATA_JWT holds — same as the keeper
 * evidence pins), wrapping the markdown in a small JSON envelope.
 */
async function pinCriteria(filename) {
  if (!PINATA_JWT) throw new Error('PINATA_JWT is not configured — cannot pin criteria.');
  const markdown = await readFile(path.join(CRITERIA_DIR, filename), 'utf8');
  const res = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${PINATA_JWT}` },
    body: JSON.stringify({
      pinataMetadata: { name: filename },
      pinataContent: { type: 'orakel-criteria', format: 'markdown', filename, content: markdown },
    }),
  });
  if (!res.ok) throw new Error(`Pinata pin failed: ${res.status} ${await res.text().catch(() => '')}`);
  const data = await res.json().catch(() => ({}));
  const cid = data.IpfsHash ?? data.cid;
  if (!cid) throw new Error('Pinata returned no CID.');
  return cid;
}

async function main() {
  console.log(`network       = ${config.NETWORK_PASSPHRASE}`);
  console.log(`fx oracle     = ${REFLECTOR_FX_CONTRACT || '(UNSET — forex will not resolve until set!)'}`);
  console.log(`dry run       = ${DRY_RUN}\n`);

  if (!REFLECTOR_FX_CONTRACT) {
    console.warn('⚠️  REFLECTOR_FX_CONTRACT is unset. Markets can be created, but the keeper/watcher\n' +
                 '    will skip them until it is configured. Verify EUR/GBP are tracked first.\n');
  }

  const admin = DRY_RUN ? null : Keypair.fromSecret(requireEnv('ADMIN_SECRET'));
  // Cosigner only when the admin account is a multisig (testnet 2-of-3); the
  // mainnet admin is a single key.
  const cosignerSecret = DRY_RUN ? null : process.env.ADMIN_COSIGNER_SECRET;
  const cosigner = cosignerSecret ? Keypair.fromSecret(cosignerSecret) : null;
  const signers = admin ? (cosigner ? [admin, cosigner] : [admin]) : [];
  if (admin) console.log(`admin/creator = ${admin.publicKey()}`);
  console.log(`cosigner      = ${cosigner ? cosigner.publicKey() : '(none — signing single-sig)'}\n`);

  for (const m of MARKETS) {
    console.log(`▶ ${m.question}`);
    console.log(`  category=${CATEGORY}  lock=${new Date(m.lockTime * 1000).toISOString()}  resolve=${new Date(m.resolveTime * 1000).toISOString()}`);
    console.log(`  disputeWindow=${DISPUTE_WINDOW}s  positionCap=5000  bond=1000  initialLiquidity=1000 USDC`);

    if (DRY_RUN) {
      console.log(`  criteria=${m.criteriaFile} (would pin to IPFS)\n`);
      continue;
    }

    const existing = await existingMarketId(m.question);
    if (existing != null) {
      console.log(`  ⏭ already exists as market #${existing} — skipping\n`);
      continue;
    }

    const criteriaRef = `ipfs://${await pinCriteria(m.criteriaFile)}`;
    console.log(`  criteria_ref = ${criteriaRef}`);

    const { id, hash } = await createMarketMultisig({
      creator: admin.publicKey(),
      question: m.question,
      category: CATEGORY,
      criteriaRef,
      lockTime: m.lockTime,
      resolveTime: m.resolveTime,
      disputeWindow: DISPUTE_WINDOW,
      positionCap: POSITION_CAP,
      bond: BOND,
      initialLiquidity: INITIAL_LIQUIDITY,
    }, signers);
    console.log(`  ✓ created market id=${id}  tx=${hash}\n`);
  }

  console.log('seed complete.');
}

main().catch((err) => {
  console.error(`\n✗ seed failed: ${err?.message ?? err}`);
  process.exitCode = 1;
});
