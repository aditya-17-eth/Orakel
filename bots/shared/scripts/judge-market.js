// List an objective price market on the frozen P1 testnet deployment.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Contract, Keypair, rpc, scValToNative } from '@stellar/stellar-sdk';
import { setTimeout as delay } from 'node:timers/promises';
import { verifyFreeze, optimized } from '../full-orbit.js';
import { read, preview, server, passphrase, checkNetwork, call } from './testnet-rpc.js';
import { addr, str, sym, u64, i128 } from '../scval.js';
import { criteriaRef, digest, evaluatePrice, labels, rulesFor, serialize } from '../settlement.js';
import { publicRoot, saveBytes } from '../evidence-files.js';
import { stockFeed, stockPriceAt } from '../kraken-stock.js';

const run = JSON.parse(readFileSync(join(publicRoot, 'runs/p1.json')));
const { contract, token, accounts: roles } = run;
const origin = 'https://soroban-testnet.stellar.org';
const site = 'https://orakel-one.vercel.app';
const seed = Buffer.from(process.env.VALANTYR_TEST_RUN || '', 'base64');
delete process.env.VALANTYR_TEST_RUN;
Object.assign(process.env, { NETWORK: 'testnet', NETWORK_PASSPHRASE: passphrase,
  MARKET_ABI: 'v1', CONTRACT_ID: contract, RPC_URL: origin, SUBMIT_RPC_URL: origin,
  REFLECTOR_CONTRACT: run.feed.oracle, LIE_MODE: 'false', KEEPER_SECRET: '' });
const { feedFor, otherAsset, priceAt } = await import('../reflector.js');
const { oracleForCategory } = await import('../oracle.js');
const now = () => Math.floor(Date.now() / 1000);
const listings = join(publicRoot, 'listings');
const hub = fileURLToPath(new URL('../../../target/valantyr-listings/', import.meta.url));
const store = (path, value) => writeFileSync(path, serialize(value), { flag: 'wx', flush: true });
const cash = address => read(token, 'balance', [addr(address)]);
const feeLimit = 150000000n;

async function preflight() {
  assert.equal(run.network, 'testnet');
  assert.equal(contract, 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT');
  assert.equal(verifyFreeze(readFileSync(optimized)), run.wasmHash);
  await checkNetwork();
  const entry = (await server.getLedgerEntries(new Contract(contract).getFootprint())).entries[0];
  const instance = entry.val.contractData().val().instance();
  assert.equal(instance.executable().wasmHash().toString('hex'), run.wasmHash);
  const settings = new Map(instance.storage().map(p => [scValToNative(p.key())[0], scValToNative(p.val())]));
  assert.equal(settings.get('Admin'), roles.admin);
  assert.equal(settings.get('Token'), token);
  assert(!settings.get('Paused'));
}

async function listingFeed(category) {
  if (category === 'tokenized_stock') return stockFeed('testnet', contract);
  assert(['crypto_price', 'forex'].includes(category), 'Unsupported price category');
  const oracle = oracleForCategory(category);
  assert(oracle, 'No oracle is configured for this category');
  assert.deepEqual(await read(oracle, 'base'), ['Other', 'USD'], 'Expected a USD-quoted feed');
  return feedFor(oracle);
}

function operation(plan) {
  return call(contract, 'create_market', [addr(roles.admin), str(plan.question), sym(plan.category),
    str(plan.criteria_ref), u64(plan.lock_time), u64(plan.resolve_time), u64(plan.dispute_window),
    i128(BigInt(plan.position_cap)), i128(BigInt(plan.bond)), i128(BigInt(plan.liquidity))]);
}

async function previewPlan(plan, key = Keypair.fromPublicKey(roles.admin)) {
  assert(plan.lock_time > now(), 'Trading lock must be in the future');
  assert(await cash(roles.admin) >= BigInt(plan.liquidity), 'Insufficient admin test VUSD');
  const quote = await preview(operation(plan), key);
  assert.equal(Number(quote.value), plan.market_id, 'Market ID changed; prepare a fresh plan');
  const tx = rpc.assembleTransaction(quote.tx, quote.sim).build();
  assert(BigInt(tx.fee) <= feeLimit, 'Fee bid exceeds 15 test XLM');
  return tx;
}

async function planMarket(args) {
  const [date, symbol = 'BTC', threshold = 'auto', liquidity = '100', bond = '100', cap = '50', window = '900', category = 'crypto_price'] = args;
  const feed = await listingFeed(category);
  assert(/^[A-Z0-9]{2,6}$/.test(symbol));
  const resolve = Date.parse(date) / 1000;
  assert(Number.isSafeInteger(resolve) && resolve > now() + 600 && resolve % feed.resolution === 0, 'Use a future ISO UTC timestamp on the oracle grid');
  assert(/^\d+$/.test(liquidity) && /^\d+$/.test(bond) && /^\d+$/.test(cap) && /^\d+$/.test(window));
  const stock = category === 'tokenized_stock';
  const lock = stock ? resolve - feed.resolution - 60 : resolve - 60;
  let level = threshold;
  if (stock) {
    const lastClosed = Math.floor(now() / feed.resolution) * feed.resolution;
    assert(await stockPriceAt(symbol, lastClosed), 'No traded NVDAx/USD candle in the most recently closed hour');
  } else {
    const last = await read(feed.oracle, 'lastprice', [otherAsset(symbol)]);
    assert(now() - Number(last.timestamp) < 900 && Number(last.timestamp) <= now(), 'Oracle observation is stale');
    assert((await priceAt(symbol, Number(last.timestamp), feed.oracle, feed.resolution))?.price === last.price);
    if (threshold === 'auto' && category === 'crypto_price') {
      const scale = 10n ** BigInt(feed.decimals);
      level = String(symbol === 'BTC' ? ((last.price + 250n * scale) / (500n * scale)) * 500n : last.price / scale);
    }
  }
  assert(/^[0-9]+(?:\.[0-9]+)?$/.test(level) && Number(level) > 0, 'Supply a positive threshold');
  const market = { network: 'testnet', contract, market_id: Number(await read(contract, 'market_count')),
    category, question: `Will ${symbol}/USD be at or above $${level} at ${new Date(resolve * 1000).toISOString().slice(0,19).replace('T',' ')} UTC?`,
    resolve_time: resolve, lock_time: lock, dispute_window: Number(window),
    position_cap: String(BigInt(cap) * 10000000n), bond: String(BigInt(bond) * 10000000n), liquidity: String(BigInt(liquidity) * 10000000n) };
  const rules = rulesFor(market, feed);
  market.criteria_ref = criteriaRef(rules);
  const tx = await previewPlan(market);
  await saveBytes('criteria', serialize(rules));
  mkdirSync(listings, { recursive: true });
  const hash = market.criteria_ref.slice(7);
  const file = join(listings, hash + '.json');
  if (existsSync(file)) assert.deepEqual(JSON.parse(readFileSync(file)), market);
  else store(file, market);
  console.log(JSON.stringify({ ...market, manifest: file, feeBidXLM: Number(tx.fee) / 1e7, adminBalance: String(await cash(roles.admin)) }, null, 2));
}

async function getPlan(hash) {
  assert(/^[a-f0-9]{64}$/.test(hash), 'Supply the listing digest');
  const plan = JSON.parse(readFileSync(join(listings, hash + '.json')));
  assert.equal(plan.network, 'testnet');
  assert.equal(plan.contract, contract);
  assert.equal(plan.criteria_ref, 'sha256:' + hash);
  const feed = await listingFeed(plan.category);
  const rules = rulesFor(plan, feed);
  assert.equal(criteriaRef(rules), plan.criteria_ref);
  const response = await fetch(`${site}/api/criteria/${hash}`, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, 'Publish the criteria on the production site first');
  assert.equal(digest(Buffer.from(await response.arrayBuffer())), hash, 'Published rule does not match');
  return { plan, feed, rules };
}

async function status(plan) {
  const m = await read(contract, 'get_market', [u64(plan.market_id)]);
  for (const field of ['question', 'category', 'criteria_ref', 'lock_time', 'resolve_time', 'dispute_window', 'position_cap', 'bond']) {
    assert.equal(String(m[field]), String(plan[field]), `Market ${field} differs from signed plan`);
  }
  console.log(JSON.stringify(m, (_, v) => typeof v === 'bigint' ? String(v) : v, 2));
}

async function create(plan, hash) {
  const intent = join(hub, hash + '.intent.json');
  const receipt = join(hub, hash + '.receipt.json');
  mkdirSync(hub, { recursive: true });
  if (existsSync(receipt)) return status(plan);
  let txHash;
  if (existsSync(intent)) txHash = JSON.parse(readFileSync(intent)).hash;
  else {
    assert.equal(Number(await read(contract, 'market_count')), plan.market_id, 'Market ID changed');
    assert.equal(seed.length, 32, 'Missing P1 admin credential');
    const key = Keypair.fromRawEd25519Seed(createHmac('sha256', seed).update('valantyr-test:p1:admin').digest());
    assert.equal(key.publicKey(), roles.admin);
    const tx = await previewPlan(plan, key);
    txHash = tx.hash().toString('hex');
    store(intent, { hash: txHash, market_id: plan.market_id, expires: tx.timeBounds.maxTime });
    tx.sign(key);
    const result = await server.sendTransaction(tx);
    assert(['PENDING', 'DUPLICATE'].includes(result.status) && result.hash === txHash, 'Check saved intent before retrying');
  }
  for (let attempt = 0; attempt < 35; attempt++) {
    await delay(1800);
    const response = await fetch(origin, { method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({jsonrpc:'2.0', id:1, method:'getTransaction', params:{hash:txHash}}), signal: AbortSignal.timeout(15000) });
    assert(response.ok);
    const { result } = await response.json();
    if (result?.status === 'NOT_FOUND') continue;
    assert.equal(result?.status, 'SUCCESS', 'Transaction did not succeed; inspect saved intent');
    await status(plan);
    const proof = { hash: txHash, market_id: plan.market_id, ledger: result.ledger, closed_at: result.createdAt };
    store(receipt, proof);
    console.log('Confirmed market creation', JSON.stringify(proof));
    return;
  }
  throw Error('Confirmation pending; rerun create with the same digest to reconcile the saved intent');
}

const [mode, ...args] = process.argv.slice(2);
await preflight();
if (mode === 'plan') await planMarket(args);
else if (mode === 'create' || mode === 'status' || mode === 'observe') {
  const { plan, feed, rules } = await getPlan(args[0]);
  if (mode === 'create') await create(plan, args[0]);
  else if (mode === 'status') await status(plan);
  else {
    assert(now() >= plan.resolve_time, 'Observation time has not arrived');
    const tick = plan.category === 'tokenized_stock'
      ? await stockPriceAt(rules.asset, plan.resolve_time)
      : await priceAt(rules.asset, plan.resolve_time, feed.oracle, feed.resolution);
    assert(tick, 'Committed observation unavailable. Follow the published missing-data policy.');
    console.log(JSON.stringify({
      oracle: feed.oracle, asset: rules.asset, timestamp: tick.sampledTimestamp,
      raw_price: String(tick.price), decimals: tick.decimals,
      threshold: rules.threshold_usd, expected: labels[evaluatePrice(plan, feed, tick)], candle: tick.candle,
    }));
  }
} else throw Error('Use plan, create, status or observe');
