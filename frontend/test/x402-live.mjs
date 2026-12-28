// Perform one bounded Stellar testnet payment against Valantyr's real x402 API.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Address, Asset, Horizon, Keypair, Networks, scValToNative, TransactionBuilder } from '@stellar/stellar-sdk';
import { x402Client, x402HTTPClient } from '@x402/fetch';
import { createEd25519Signer } from '@x402/stellar';
import { ExactStellarScheme } from '@x402/stellar/exact/client';

const network = 'stellar:testnet';
const price = '10000';
const asset = Asset.native().contractId(Networks.TESTNET);
const receiver = 'GAFPZDWFHQMBZNNEJWJ54RO76KUQ6EMQS5GXMNRCN74XF2FTAI6U3XMD';
const target = new URL(process.argv[2] || 'http://127.0.0.1:3689/api/x402/market-report?market=6');
assert((target.protocol === 'http:' && ['127.0.0.1','localhost'].includes(target.hostname)) ||
  ['https://valantyr.xyz', 'https://orakel-one.vercel.app'].includes(target.origin));
assert.equal(target.pathname, '/api/x402/market-report');
assert.equal(target.searchParams.get('market'), '6');
const seed = Buffer.from(process.env.VALANTYR_X402_BUYER || '', 'base64');
delete process.env.VALANTYR_X402_BUYER;
assert.equal(seed.length, 32, 'Use the isolated protected test buyer');
const buyer = Keypair.fromRawEd25519Seed(seed);
seed.fill(0);
const address = buyer.publicKey();
assert.notEqual(address, receiver);
const horizon = new Horizon.Server('https://horizon-testnet.stellar.org');
const directory = fileURLToPath(new URL(target.protocol === 'https:'
  ? '../../target/valantyr-x402-xlm-production/' : '../../target/valantyr-x402-xlm/', import.meta.url));
mkdirSync(directory, {recursive:true});
const path = label => join(directory, `${label}.json`);
const save = (label, value) => writeFileSync(path(label), JSON.stringify(value, null, 2)+'\n', {flag:'wx',flush:true});
const load = label => JSON.parse(readFileSync(path(label)));
const loadAccount = async a => {
  try { return await horizon.loadAccount(a); }
  catch (error) { if (error.response?.status === 404) return null; throw error; }
};
const nativeBalance = account => account?.balances.find(b => b.asset_type === 'native')?.balance;
const stroops = amount => {
  assert.match(amount, /^\d+\.\d{7}$/);
  return BigInt(amount.replace('.', ''));
};

async function fundedBuyer() {
  let account = await loadAccount(address);
  if (!account) {
    const friendbot = await fetch('https://friendbot.stellar.org/?addr='+address, {signal:AbortSignal.timeout(45000)});
    assert(friendbot.ok, 'Friendbot funding failed');
    account = await loadAccount(address);
  }
  const balance = nativeBalance(account);
  assert(balance && stroops(balance) > BigInt(price), 'The test buyer needs funded test XLM');
  return balance;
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
    .setSpendControls({ allowedAssets:[{network,asset,maxAmountPerPayment:price}] });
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
  assert.equal(terms.asset,asset);
  assert.equal(terms.payTo,receiver);
  assert.equal(terms.extra.areFeesSponsored,true);
  const resource = new URL(required.resource.url);
  assert.equal(resource.pathname,target.pathname);
  assert.equal(resource.search,target.search);
  assert(resource.origin===target.origin || (resource.port===target.port && ['localhost','127.0.0.1'].includes(resource.hostname) && target.protocol==='http:'));
  assert.equal((await fetch(target,{headers:{'PAYMENT-SIGNATURE':'invalid'},signal:AbortSignal.timeout(15000)})).status,402);
  console.log('Verified HTTP 402 challenge and exact 0.001 test XLM terms.');
  if (existsSync(path('payment'))) {
    console.log('Existing confirmed payment',load('payment'));
    return;
  }
  assert(!existsSync(path('payment-intent')), 'Payment attempt already journaled; reconcile before retrying');
  assert(nativeBalance(await loadAccount(receiver)), 'Testnet payment receiver must exist');
  const initial = await fundedBuyer();
  const payload = await client.createPaymentPayload(required);
  const paymentHeaders = http.encodePaymentSignatureHeader(payload);
  save('payment-intent',{address,target:target.href,initial,asset,amount:price,at:new Date().toISOString()});
  const paid = await fetch(target,{headers:paymentHeaders,signal:AbortSignal.timeout(90000),redirect:'error'});
  const result = await paid.json();
  if (paid.status !== 200) {
    const paymentRequired = paid.headers.get('PAYMENT-REQUIRED');
    const reason = paymentRequired ? JSON.parse(Buffer.from(paymentRequired,'base64').toString('utf8')).error : result.error;
    throw Error(`Paid request returned HTTP ${paid.status}: ${reason || 'payment unavailable'}`);
  }
  const receipt = http.getPaymentSettleResponse(name=>paid.headers.get(name));
  assert(receipt.success && receipt.network===network && /^[a-f0-9]{64}$/.test(receipt.transaction), 'Expected a real settlement transaction');
  save('payment-response', {hash:receipt.transaction,httpStatus:paid.status});
  assert.equal(result.schema,'valantyr.market-report.v1');
  assert.equal(result.marketId,6);
  assert.equal(result.criteriaHash,'dd650ab4343bbde4ba98767e38c6a6656eb6c0481fc1a10ee4b41f62abc51fae');
  const confirmed = await transaction(receipt.transaction);
  assert(confirmed.successful && Number.isSafeInteger(confirmed.ledger));
  const envelope = TransactionBuilder.fromXDR(confirmed.envelope_xdr, Networks.TESTNET);
  const { operations } = envelope.innerTransaction ?? envelope;
  assert.equal(operations.length, 1);
  assert.equal(operations[0].type, 'invokeHostFunction');
  const transfer = operations[0].func.invokeContract();
  assert.equal(Address.fromScAddress(transfer.contractAddress()).toString(), asset);
  assert.equal(transfer.functionName().toString(), 'transfer');
  assert.deepEqual(transfer.args().map(arg => scValToNative(arg)), [address, receiver, BigInt(price)]);
  const remaining = nativeBalance(await loadAccount(address));
  assert.equal(stroops(initial) - stroops(remaining), BigInt(price), 'Buyer should pay only the report price');
  const proof = {network,asset,amount:'0.001',payer:address,payTo:receiver,hash:receipt.transaction,
    ledger:confirmed.ledger,settledAt:confirmed.created_at,httpStatus:paid.status,marketId:result.marketId,criteriaHash:result.criteriaHash};
  save('payment',proof);
  console.log('Confirmed paid request:',proof);
}

run().catch(error=>{console.error('x402 validation stopped:',error.message);process.exitCode=1;});
