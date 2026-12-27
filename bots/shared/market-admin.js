// Admin-side market creation.
//
// create_market is admin-gated. On testnet the admin is a 2-of-3 native multisig
// (master + admin-signer-1 + admin-signer-2, thresholds 1/2/2) so a create needs
// TWO signatures — mirroring scripts/admin-tx.sh; on mainnet the admin is a single
// key and one signature is enough. `signers` is therefore any-length: pass exactly
// the keys that account's thresholds require. This builds/simulates/assembles the
// call, applies all provided signatures, submits, and confirms by watching
// market_count grow. Confirmation deliberately avoids getTransaction: some SDK
// builds throw decoding this contract's result meta ("Bad union switch"), so we
// prove application by re-reading state instead.

import { rpc } from '@stellar/stellar-sdk';
import { buildInvokeTx, simulate } from './index.js';
import { server, submitServer, CONTRACT_ID } from './config.js';
import { addr, str, sym, u64, i128 } from './scval.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Current on-chain market count (also the id the next create_market returns). */
export const marketCount = async () => Number(await simulate(CONTRACT_ID, 'market_count', []));

/** The id of an existing market with this exact question, or null. Makes seeds idempotent. */
export async function existingMarketId(question) {
  const count = await marketCount();
  for (let i = 0; i < count; i++) {
    const m = await simulate(CONTRACT_ID, 'get_market', [u64(i)]);
    if (m.question === question) return i;
  }
  return null;
}

/**
 * Create a market, signing with all `signers` (a 2-of-3 admin needs two, a
 * single-key admin just one).
 * `p` fields: creator, question, category, criteriaRef, lockTime, resolveTime,
 * disputeWindow (s), positionCap, bond, initialLiquidity (all amounts in 7-decimal
 * stroops as bigint/number). Returns { id, hash }.
 */
export async function createMarketMultisig(p, signers, { timeoutMs = 60000 } = {}) {
  const args = [
    addr(p.creator),
    str(p.question),
    sym(p.category),
    str(p.criteriaRef),
    u64(p.lockTime),
    u64(p.resolveTime),
    u64(p.disputeWindow),
    i128(p.positionCap),
    i128(p.bond),
    i128(p.initialLiquidity),
  ];

  const idBefore = await marketCount();
  const source = await server.getAccount(signers[0].publicKey());
  const raw = buildInvokeTx(source, CONTRACT_ID, 'create_market', args);
  const sim = await server.simulateTransaction(raw);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`simulation reverted: ${sim.error}`);
  const prepared = rpc.assembleTransaction(raw, sim).build();
  for (const s of signers) prepared.sign(s);
  const sent = await submitServer.sendTransaction(prepared);
  if (sent.status === 'ERROR') throw new Error(`submit rejected: ${JSON.stringify(sent.errorResult ?? sent)}`);

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await sleep(1500);
    if (await marketCount() > idBefore) return { id: idBefore, hash: sent.hash };
  }
  throw new Error(`submitted (tx ${sent.hash}) but market_count did not increase — check manually`);
}
