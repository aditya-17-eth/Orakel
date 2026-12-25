// Read-only P1 release checks. No wallet, environment files or network calls.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const records = join(root, 'docs/valantyr/12-validation');
const json = path => JSON.parse(readFileSync(join(records,path),'utf8'));
const frozen = json('freeze.json');
const sha256 = data => createHash('sha256').update(data).digest('hex');
const pinned = '9d7afc4f0f7546c5756f735839b92e0d37b69775a47e72017be6315186f6426a';
export const optimized = join(root,frozen.crate,'target/wasm32v1-none/release/orakel_prediction_market.optimized.wasm');

export function verifyFreeze(wasm) {
  const run = json('runs/p1.json');
  assert.equal(run.network, 'testnet');
  assert.equal(run.contract, frozen.contract);
  assert.equal(run.wasmHash, pinned);
  assert.equal(frozen.wasmSha256, pinned);
  const crate = join(root, frozen.crate);
  const sources = readdirSync(join(crate,'src'),{recursive:true})
    .filter(f => f.endsWith('.rs')).map(f => 'src/'+f.replaceAll('\\','/'));
  const files = ['Cargo.toml','Cargo.lock',...sources].sort();
  assert.deepEqual(files, Object.keys(frozen.sourceLF).sort(), 'Contract file list changed');
  for (const file of files) {
    const source = readFileSync(join(crate,file),'utf8').replaceAll('\r\n','\n');
    assert.equal(sha256(source),frozen.sourceLF[file], 'Contract freeze mismatch in '+file);
  }
  if (wasm !== undefined) {
    assert.equal(sha256(wasm),pinned,'Optimized WASM differs from the verified P1 deployment');
    assert.equal(wasm.length,frozen.bytes);
  }
  return pinned;
}

const epoch = s => Date.parse(s)/1000;
export const plan = Object.freeze({
  open:epoch('2026-12-27T12:30:00Z'), lock:epoch('2026-12-27T13:25:00Z'),
  observation:epoch('2026-12-27T13:30:00Z'), window:86400,
  check:epoch('2026-12-28T03:00:00Z'), challenge:epoch('2026-12-28T03:30:00Z'),
  archiveBy:epoch('2026-12-28T06:30:00Z'),
  target:epoch('2026-12-28T18:29:00Z'), cutoff:epoch('2026-12-29T20:00:00Z')
});

export function timing(proposed,retention,grid) {
  assert.equal(grid,300,'Unexpected price grid');
  assert.equal(plan.observation % grid,0);
  assert.ok(Number.isSafeInteger(proposed) && proposed >= plan.observation, 'Proposal precedes observation');
  assert.ok(Number.isSafeInteger(retention) && retention > 0, 'Invalid feed retention');
  const disputeUntil = proposed+plan.window;
  const historyUntil = plan.observation+retention;
  return {disputeUntil,historyUntil,challengeMargin:disputeUntil-plan.challenge,
    historyMargin:historyUntil-plan.archiveBy,submissionMargin:plan.cutoff-plan.target};
}

// Run before committing a new recording market. Once open, use actual ledger state
// and the current oracle. A delayed recording must not disable existing claims.
export function recordingWindow(feed, now) {
  const margins = timing(plan.observation,feed.retention,feed.resolution);
  assert.ok(margins.historyMargin>0,'Observation expires by the planned archive time');
  assert.ok(now>=plan.open && now<plan.lock,'Outside the planned Dec 27 trading window');
  return margins;
}
