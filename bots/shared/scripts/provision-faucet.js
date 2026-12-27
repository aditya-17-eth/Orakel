import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Asset, Keypair, Horizon, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';

const mode = process.argv[2];
const folder = fileURLToPath(new URL('../../../target/valantyr-faucet/', import.meta.url));
const seed = Buffer.from(process.env.VALANTYR_FAUCET_SEED || '', 'base64');
delete process.env.VALANTYR_FAUCET_SEED;
assert.equal(seed.length, 32, 'Missing protected distributor key');
const distributor = Keypair.fromRawEd25519Seed(seed);
seed.fill(0);
if (mode === 'secret') {
  // The Windows launcher captures this stdout into a process variable.
  process.stdout.write(distributor.secret());
  process.exit(0);
}

const manifest = JSON.parse(readFileSync(new URL('../../../docs/valantyr/12-validation/runs/p1.json', import.meta.url)));
assert.equal(manifest.network, 'testnet');
assert.equal(manifest.contract,'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT');
const asset = new Asset('VUSD', manifest.accounts.issuer);
assert.equal(asset.contractId(Networks.TESTNET), manifest.token);
assert(!Object.values(manifest.accounts).includes(distributor.publicKey()));
const horizon = new Horizon.Server('https://horizon-testnet.stellar.org');
const address = distributor.publicKey();
const dataPath = name => folder + name + '.json';
const save = (name, data) => writeFileSync(dataPath(name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx', flush: true });
const load = name => JSON.parse(readFileSync(dataPath(name)));
const readAccount = async id => {
  try { return await horizon.loadAccount(id); }
  catch (error) { if (error.response?.status === 404) return null; throw error; }
};
const line = account => account?.balances.find(b => b.asset_code === 'VUSD' && b.asset_issuer === manifest.accounts.issuer);

async function verifyExisting(name) {
  if (!existsSync(dataPath('intent-' + name))) return false;
  const intent = load('intent-' + name);
  assert.equal(intent.distributor, address, 'Distributor does not match previous intent');
  let tx;
  try { tx = await horizon.transactions().transaction(intent.hash).call(); }
  catch { throw new Error('Prior transaction is unresolved: ' + intent.hash + '. Reconcile before retrying.'); }
  assert.equal(tx.successful, true, 'Prior transaction failed. Review before retrying.');
  if (!existsSync(dataPath('receipt-' + name))) save('receipt-' + name, { hash: intent.hash, ledger: tx.ledger });
  return true;
}

async function submit(name, key, operation) {
  assert(!existsSync(dataPath('intent-' + name)), 'Existing transaction intent');
  const account = await readAccount(key.publicKey());
  assert(account, 'Signer account unavailable');
  const tx = new TransactionBuilder(account, { fee: '1000', networkPassphrase: Networks.TESTNET })
    .addOperation(operation).setTimeout(120).build();
  assert(BigInt(tx.fee) <= 1000n);
  const hash = tx.hash().toString('hex');
  save('intent-' + name, { distributor: address, hash, expires: tx.timeBounds.maxTime });
  tx.sign(key);
  const receipt = await horizon.submitTransaction(tx);
  assert.equal(receipt.hash, hash);
  save('receipt-' + name, { hash, ledger: receipt.ledger });
  console.log(name + ' confirmed: ' + hash);
}

async function main() {
  if (mode === 'check') {
    const account = await readAccount(address);
    console.log(JSON.stringify({ address, balance: line(account)?.balance ?? null, exists: !!account }));
    return;
  }
  assert.equal(mode, 'provision');
  const issuerSeed = Buffer.from(process.env.VALANTYR_TEST_RUN || '', 'base64');
  delete process.env.VALANTYR_TEST_RUN;
  assert.equal(issuerSeed.length, 32, 'Missing protected test issuer');
  const issuer = Keypair.fromRawEd25519Seed(createHmac('sha256', issuerSeed).update('valantyr-test:p1:issuer').digest());
  issuerSeed.fill(0);
  assert.equal(issuer.publicKey(), manifest.accounts.issuer);
  mkdirSync(folder, { recursive: true });
  let account = await readAccount(address);
  if (!account) {
    const response = await fetch('https://friendbot.stellar.org/?addr=' + address, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
      account = await readAccount(address);
      assert(account, 'Friendbot could not create the testnet account');
    } else {
      account = await readAccount(address);
      assert(account, 'Friendbot account not visible yet');
    }
  }
  if (!await verifyExisting('trustline') && !line(account)) {
    await submit('trustline', distributor, Operation.changeTrust({ asset, limit: '500.0000000' }));
  }
  account = await readAccount(address);
  assert(line(account), 'VUSD trustline is unavailable');
  if (!await verifyExisting('fund')) {
    assert.equal(line(account).balance, '0.0000000', 'Unexpected pre-existing distributor funds');
    await submit('fund', issuer, Operation.payment({ destination: address, asset, amount: '500' }));
  }
  account = await readAccount(address);
  assert(line(account), 'No VUSD balance after funding');
  console.log(JSON.stringify({ address, balance: line(account).balance, asset: manifest.token, funding: load('receipt-fund').hash }));
}

main().catch(error => {
  // Do not print request bodies or signed envelopes that may accompany SDK errors.
  console.error('Faucet setup stopped: ' + (error instanceof Error ? error.message : 'unknown error'));
  process.exitCode = 1;
});
