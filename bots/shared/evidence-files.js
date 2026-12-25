import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { digest, serialize, replay } from './settlement.js';

export const publicRoot = fileURLToPath(new URL('../../docs/valantyr/12-validation/', import.meta.url));

export async function saveBytes(kind, bytes, root = publicRoot) {
  if (!['criteria', 'evidence'].includes(kind)) throw new Error('Unknown public file type');
  const directory = join(root, kind);
  await mkdir(directory, { recursive: true });
  const path = join(directory, digest(bytes) + '.json');
  try {
    await writeFile(path, bytes, { flag: 'wx', flush: true });
  } catch (error) {
    if (error.code !== 'EEXIST' || !(await readFile(path)).equals(bytes)) throw error;
  }
  return path;
}

// Advisory only. Even when evidence is inaccessible the watcher must use
// the independently retrieved oracle result and challenge an incorrect answer.
export async function inspectEvidence(market, feed, observation, root = publicRoot) {
  const hash = Buffer.from(market.evidence_hash ?? []).toString('hex');
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('Invalid commitment');
  const bytes = await readFile(join(root, 'evidence', hash + '.json'));
  const result = replay(bytes, market, feed);
  const bundle = JSON.parse(bytes.toString('utf8'));
  if (bundle.raw_price !== String(observation.price) ||
      bundle.observed_at !== observation.sampledTimestamp ||
      bundle.rules.decimals !== observation.decimals) {
    throw new Error('Saved evidence differs from independent observation');
  }
  return result;
}

export async function recordProposal({ network, contract, marketId, hash, tx, cid }, root = publicRoot) {
  if (!/^[0-9a-f]{64}$/.test(tx)) throw new Error('Expected confirmed transaction hash');
  const dir = join(root, 'receipts');
  await mkdir(dir, { recursive: true });
  const path = join(dir, tx + '.json');
  const bytes = serialize({
    network, contract, market_id: String(marketId), evidence_hash: hash, transaction: tx, cid
  });
  try { await writeFile(path, bytes, { flag: 'wx', flush: true }); }
  catch (error) {
    if (error.code !== 'EEXIST' || !(await readFile(path)).equals(bytes)) throw error;
  }
}
