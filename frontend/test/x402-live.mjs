// Perform one bounded Stellar testnet payment against Valantyr's real x402 API.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Asset, Horizon, Keypair, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { x402Client, x402HTTPClient } from '@x402/fetch';
import { createEd25519Signer } from '@x402/stellar';
import { ExactStellarScheme } from '@x402/stellar/exact/client';
import { buildFaucetChallenge, VUSD_ISSUER, VUSD_SAC } from '../src/lib/faucet-proof.ts';

const network = 'stellar:testnet';
const price = '100000';
const receiver = 'GAFPZDWFHQMBZNNEJWJ54RO76KUQ6EMQS5GXMNRCN74XF2FTAI6U3XMD';
const target = new URL(process.argv[2] || 'http://127.0.0.1:3689/api/x402/market-report?market=6');
assert((target.protocol === 'http:' && ['127.0.0.1','localhost'].includes(target.hostname)) ||
  target.origin === 'https://orakel-one.vercel.app');
assert.equal(target.pathname, '/api/x402/market-report');
assert.equal(target.searchParams.get('market'), '6');
const seed = Buffer.from(process.env.VALANTYR_X402_BUYER || '', 'base64');
delete process.env.VALANTYR_X402_BUYER;
assert.equal(seed.length, 32, 'Use the isolated protected test buyer');
const buyer = Keypair.fromRawEd25519Seed(seed);
seed.fill(0);
const address = buyer.publicKey();
assert.notEqual(address, receiver);
const asset = new Asset('VUSD', VUSD_ISSUER);
const horizon = new Horizon.Server('https://horizon-testnet.stellar.org');
const directory = fileURLToPath(new URL(target.protocol === 'https:'
  ? '../../target/valantyr-x402-production/' : '../../target/valantyr-x402/', import.meta.url));
mkdirSync(directory, {recursive:true});
const path = label => join(directory, `${label}.json`);
const save = (label, value) => writeFileSync(path(label), JSON.stringify(value, null, 2)+'\n', {flag:'wx',flush:true});
const load = label => JSON.parse(readFileSync(path(label)));
const findLine = a => a?.balances.find(b => b.asset_code === 'VUSD' && b.asset_issuer === VUSD_ISSUER);
const loadAccount = async a => {
  try { return await horizon.loadAccount(a); }
  catch (error) { if (error.response?.status === 404) return null; throw error; }
};
const balance = async a => findLine(await loadAccount(a))?.balance ?? '0.0000000';

async function send(label, operation) {
  if (existsSync(path(label))) return load(label).hash;
  const tx = new TransactionBuilder(await loadAccount(address), {fee:'1000',networkPassphrase:Networks.TESTNET})
    .addOperation(operation).setTimeout(60).build();
  const hash = tx.hash().toString('hex');
  save(label + '-intent', {hash,address});
  tx.sign(buyer);
  const result = await horizon.submitTransaction(tx);
  assert.equal(result.hash, hash);
  save(label, {hash,ledger:result.ledger});
  return hash;
}

async function fundedBuyer() {
  let account = await loadAccount(address);
  if (!account) {
    const friendbot = await fetch('https://friendbot.stellar.org/?addr='+address, {signal:AbortSignal.timeout(45000)});
    assert(friendbot.ok, 'Friendbot funding failed');
    account = await loadAccount(address);
  }
  assert(account);
  if (!findLine(account)) await send('trustline', Operation.changeTrust({asset,limit:'25'}));
  if (await balance(address) === '25.0000000') return;
  assert.equal(await balance(address), '0.0000000', 'Reconcile existing payment before funding again');
  assert(!existsSync(path('claim-intent')), 'Previous claim attempted; reconcile wallet history');
  const issuedAt = Date.now();
  const challenge = TransactionBuilder.fromXDR(buildFaucetChallenge(address, issuedAt), Networks.TESTNET);
  challenge.sign(buyer);
  save('claim-intent',{address,issuedAt});
  const response = await fetch('https://orakel-one.vercel.app/api/faucet', {
    method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(45000),
    body:JSON.stringify({address,issuedAt,signedXdr:challenge.toXDR()}),
  });
  const claim = await response.json();
  assert(response.ok && claim.ok && claim.amount === '25', claim.error || 'Faucet claim failed');
  save('claim',{hash:claim.hash});
  assert.equal(await balance(address),'25.0000000');
}

async function transaction(hash) {
  for (let attempt=0; attempt<15; attempt++) {
    const response = await fetch(`https://horizon-testnet.stellar.org/transactions/${hash}`, {signal:AbortSignal.timeout(15000)});
    if (response.ok) return response.json();
    assert.equal(response.status,404);
    await delay(1500);
  }
  throw Error('Settlement receipt exists but Horizon confirmation is pending');
}

async function run() {
  const client = new x402Client().register(network, new ExactStellarScheme(createEd25519Signer(buyer.secret(),network),
    { url:'https://soroban-testnet.stellar.org' }))
    .setSpendControls({ allowedAssets:[{network,asset:VUSD_SAC,maxAmountPerPayment:price}] });
  const http = new x402HTTPClient(client);
  const challenge = await fetch(target,{signal:AbortSignal.timeout(45000),redirect:'error'});
  assert.equal(challenge.status,402,'Expected real x402 challenge');
  const required = http.getPaymentRequiredResponse(name=>challenge.headers.get(name));
  assert.equal(required.x402Version,2);
  assert.equal(required.accepts.length,1);
  const terms = required.accepts[0];
  assert.equal(terms.network,network);
  assert.equal(terms.scheme,'exact');
  assert.equal(terms.amount,price);
  assert.equal(terms.asset,VUSD_SAC);
  assert.equal(terms.payTo,receiver);
  assert.equal(terms.extra.areFeesSponsored,true);
  const resource = new URL(required.resource.url);
  assert.equal(resource.pathname,target.pathname);
  assert.equal(resource.search,target.search);
  assert(resource.origin===target.origin || (resource.port===target.port && ['localhost','127.0.0.1'].includes(resource.hostname) && target.protocol==='http:'));
  assert.equal((await fetch(target,{headers:{'PAYMENT-SIGNATURE':'invalid'},signal:AbortSignal.timeout(15000)})).status,402);
  console.log('Verified HTTP 402 challenge and exact 0.01 VUSD testnet terms.');
  if (existsSync(path('payment'))) {
    console.log('Existing confirmed payment',load('payment'));
    if (await balance(address)==='24.9900000') {
      const returned=await send('return',Operation.payment({destination:receiver,asset,amount:'24.99'}));
      console.log('Returned remaining test tokens:',returned);
    }
    return;
  }
  assert(!existsSync(path('payment-intent')), 'Payment attempt already journaled; reconcile before retrying');
  assert(findLine(await loadAccount(receiver)), 'Payment receiver needs the VUSD trustline');
  await fundedBuyer();
  const initial = await balance(address);
  const payload = await client.createPaymentPayload(required);
  const paymentHeaders = http.encodePaymentSignatureHeader(payload);
  save('payment-intent',{address,target:target.href,initial,amount:price,at:new Date().toISOString()});
  const paid = await fetch(target,{headers:paymentHeaders,signal:AbortSignal.timeout(90000),redirect:'error'});
  const result = await paid.json();
  if (paid.status !== 200) {
    const paymentRequired = paid.headers.get('PAYMENT-REQUIRED');
    const reason = paymentRequired ? JSON.parse(Buffer.from(paymentRequired,'base64').toString('utf8')).error : result.error;
    throw Error(`Paid request returned HTTP ${paid.status}: ${reason || 'payment unavailable'}`);
  }
  const receipt = http.getPaymentSettleResponse(name=>paid.headers.get(name));
  assert(receipt.success && receipt.network===network && /^[a-f0-9]{64}$/.test(receipt.transaction), 'Expected a real settlement transaction');
  assert.equal(result.schema,'valantyr.market-report.v1');
  assert.equal(result.marketId,6);
  assert.equal(result.criteriaHash,'dd650ab4343bbde4ba98767e38c6a6656eb6c0481fc1a10ee4b41f62abc51fae');
  const confirmed = await transaction(receipt.transaction);
  assert(confirmed.successful && Number.isSafeInteger(confirmed.ledger));
  assert.equal(await balance(address),'24.9900000');
  const proof = {network,asset:VUSD_SAC,amount:'0.01',payer:address,payTo:receiver,hash:receipt.transaction,
    ledger:confirmed.ledger,httpStatus:paid.status,marketId:result.marketId,criteriaHash:result.criteriaHash};
  save('payment',proof);
  console.log('Confirmed paid request:',proof);
  // Return all remaining faucet collateral to the same public distributor.
  const returned = await send('return',Operation.payment({destination:receiver,asset,amount:'24.99'}));
  assert.equal(await balance(address),'0.0000000');
  console.log('Returned remaining test tokens:',returned);
}

run().catch(error=>{console.error('x402 validation stopped:',error.message);process.exitCode=1;});
