import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Asset, Keypair, Horizon, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { buildFaucetChallenge, VUSD_ISSUER } from '../../../frontend/src/lib/faucet-proof.ts';

const folder = fileURLToPath(new URL('../../../target/valantyr-faucet/', import.meta.url));
const distributor = JSON.parse(readFileSync(folder + 'intent-fund.json')).distributor;
const seed = Buffer.from(process.env.VALANTYR_FAUCET_QA_SEED || '', 'base64');
delete process.env.VALANTYR_FAUCET_QA_SEED;
assert.equal(seed.length, 32);
const key = Keypair.fromRawEd25519Seed(seed);
seed.fill(0);
const address = key.publicKey();
assert.notEqual(address, distributor);
const faucetAsset = new Asset('VUSD', VUSD_ISSUER);
const horizon = new Horizon.Server('https://horizon-testnet.stellar.org');
const port = Number(process.argv[2] || 3293);
assert(Number.isInteger(port) && port >= 1024 && port <= 65535);
const endpoint = 'http://127.0.0.1:' + port + '/api/faucet';
const state = name => folder + 'qa-' + name + '.json';
const write = (name, data) => writeFileSync(state(name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx', flush: true });
const load = name => JSON.parse(readFileSync(state(name)));
const findLine = account => account?.balances.find(b => b.asset_code === 'VUSD' && b.asset_issuer === faucetAsset.getIssuer());
const account = async id => {
  try { return await horizon.loadAccount(id); }
  catch (error) { if (error.response?.status === 404) return null; throw error; }
};
const balance = async id => findLine(await account(id))?.balance ?? '0.0000000';
const getStatus = async () => {
  const response = await fetch(endpoint + '?address=' + address);
  assert(response.ok, 'Faucet status read failed');
  return await response.json();
};

async function send(name, operation) {
  if (existsSync(state('intent-' + name))) {
    const intent = load('intent-' + name);
    assert.equal(intent.address, address);
    const tx = await horizon.transactions().transaction(intent.hash).call();
    assert(tx.successful, 'Existing QA transaction failed: ' + intent.hash);
    if (!existsSync(state('receipt-' + name))) write('receipt-' + name, { hash: intent.hash, ledger: tx.ledger });
    return intent.hash;
  }
  const tx = new TransactionBuilder(await account(address), { fee: '1000', networkPassphrase: Networks.TESTNET })
    .addOperation(operation).setTimeout(120).build();
  const hash = tx.hash().toString('hex');
  write('intent-' + name, { address, hash });
  tx.sign(key);
  const receipt = await horizon.submitTransaction(tx);
  assert.equal(receipt.hash, hash);
  write('receipt-' + name, { hash, ledger: receipt.ledger });
  return hash;
}

async function main() {
  const status = await getStatus();
  assert.equal(status.configured, true, status.error || 'Faucet is not configured');
  if (existsSync(state('receipt-return'))) {
    console.log(JSON.stringify({ address, claim: load('receipt-claim').hash, returned: load('receipt-return').hash, distributorBalance: await balance(distributor) }));
    return;
  }
  const starting = await balance(distributor);
  let qa = await account(address);
  if (!qa) {
    const response = await fetch('https://friendbot.stellar.org/?addr=' + address, { signal: AbortSignal.timeout(30000) });
    assert(response.ok, 'Friendbot could not create QA account');
    qa = await account(address);
  }
  assert(qa, 'QA account unavailable');
  if (!findLine(qa)) await send('trustline', Operation.changeTrust({ asset: faucetAsset, limit: '25' }));
  try {
    if (!existsSync(state('receipt-claim'))) {
      const eligibility = await getStatus();
      assert(!eligibility.nextAvailableAt, 'Prior claim may have landed. Reconcile the QA wallet.');
      assert.equal(await balance(address), '0.0000000');
      assert.equal(starting, '500.0000000', 'Expected initial 500 VUSD');
      const issuedAt = Date.now();
      const tx = TransactionBuilder.fromXDR(buildFaucetChallenge(address, issuedAt), Networks.TESTNET);
      tx.sign(key);
      const payload = { address, issuedAt, signedXdr: tx.toXDR() };
      const claim = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await claim.json();
      assert(claim.ok && result.ok && result.amount === '25', result.error || 'Claim failed');
      write('receipt-claim', { hash: result.hash });
      assert.equal(await balance(address), '25.0000000');
      assert.equal(await balance(distributor), '475.0000000');
      const duplicate = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      assert.equal(duplicate.status, 429, 'Cooldown did not reject the duplicate');
      const after = await getStatus();
      assert(after.nextAvailableAt, 'Cooldown is not stored');
      console.log('Claim confirmed; repeated request rejected: ' + result.hash);
    }
  } finally {
    if (await balance(address) === '25.0000000') {
      const hash = await send('return', Operation.payment({ destination: distributor, asset: faucetAsset, amount: '25' }));
      assert.equal(await balance(address), '0.0000000');
      assert.equal(await balance(distributor), '500.0000000');
      console.log('Returned 25 test VUSD: ' + hash);
    }
  }
}

main().catch(error => {
  console.error('Faucet QA stopped: ' + (error instanceof Error ? error.message : 'unknown error'));
  process.exitCode = 1;
});
