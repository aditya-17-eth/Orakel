import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/verify-hosted.js', import.meta.url));
const project = 'wjgrcwrzolutluwdinwn';
const profile = { VALANTYR_HOSTED_PROJECT: project, SUPABASE_URL: 'https://' + project + '.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_placeholder' };
for (const [description, override] of [
  ['wrong project', { VALANTYR_HOSTED_PROJECT: 'different' }],
  ['foreign origin', { SUPABASE_URL: 'https://example.org' }],
  ['missing key', { SUPABASE_SERVICE_ROLE_KEY: '' }],
  ['browser key', { SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_local_test_placeholder' }],
]) {
  test('hosted P1 fails closed before network access for ' + description, () => {
    const run = spawnSync(process.execPath, [script], {
      env: { ...process.env, ...profile, ...override }, encoding: 'utf8', timeout: 10000,
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Invalid hosted P1 profile/);
    assert.doesNotMatch(run.stderr + run.stdout, /placeholder/);
  });
}

for (const [description, override] of [
  ['wrong contract', { CONTRACT_ID: 'C' + 'A'.repeat(55) }],
  ['wrong RPC origin', { RPC_URL: 'https://example.org' }],
  ['late start', { INDEXER_START_LEDGER: '6388866' }],
]) {
  test('hosted indexer rejects ' + description + ' before polling', () => {
    const indexer = fileURLToPath(new URL('../scripts/indexer.js', import.meta.url));
    const run = spawnSync(process.execPath, [indexer, '--once'], {
      env: { ...process.env, ...profile, NETWORK: 'testnet',
        CONTRACT_ID: 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT',
        INDEXER_START_LEDGER: '6388855', RPC_URL: 'https://soroban-testnet.stellar.org', ...override },
      encoding: 'utf8', timeout: 15000,
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Invalid hosted P1 indexer profile/);
    assert.doesNotMatch(run.stderr + run.stdout, /placeholder/);
  });
}
