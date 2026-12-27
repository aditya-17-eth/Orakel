// Isolated testnet deployment and rehearsal. No .env, production wallets or messaging clients.
import assert from 'node:assert/strict';
import { plan, recordingWindow, timing, verifyFreeze } from '../full-orbit.js';
import { receiptRecord, verifyResolution } from '../resolution.js';
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Asset, Keypair, Operation, xdr, Contract, scValToNative } from '@stellar/stellar-sdk';
import { addr, str, sym, u32, u64, i128, vec } from '../scval.js';
import { NETWORKS } from '../networks.js';
import { publicRoot, saveBytes, recordProposal } from '../evidence-files.js';
import { digest, serialize, criteriaRef, rulesFor, proposal, replay, evaluatePrice, shouldChallenge, finalizable } from '../settlement.js';
import { checkNetwork, deploy, send, read, preview, fund, passphrase, call, server } from './testnet-rpc.js';

const [, , run, command, mode] = process.argv;
if (!/^[a-z0-9-]{1,40}$/.test(run) || !['overnight','rehearsal'].includes(mode)) throw new Error('Check run ID and mode');
const seed = Buffer.from(process.env.VALANTYR_TEST_RUN ?? '', 'base64');
if (seed.length !== 32) throw new Error('Provide the isolated testnet seed via the testnet wrapper');
const key = role => Keypair.fromRawEd25519Seed(createHmac('sha256', seed).update('valantyr-test:' + run + ':' + role).digest());
const roles = ['issuer', 'admin', 'trader', 'keeper', 'watcher', 'arbiter', 'second', 'third'];
const accounts = Object.fromEntries(roles.map(role => [role, key(role).publicKey()]));
const { admin, arbiter, issuer, trader, keeper, watcher } = accounts;
const folder = join(publicRoot, 'runs');
await mkdir(folder, {recursive:true});
const file = join(folder, run + '.json');
const overnight = mode === 'overnight';
const state = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {
  network: 'testnet', run, mode, accounts, settlementVersion: 'p1', asset: 'VUSD', tx: {}, markets: {}
};
if (state.mode !== mode || state.network !== 'testnet' || JSON.stringify(state.accounts) !== JSON.stringify(accounts)) {
  throw new Error('Run identity or mode mismatch. Never reuse an old run name with a different key.');
}
const save = () => writeFile(file, JSON.stringify(state, null, 2) + '\n');
const record = async (step, receipt) => { state.tx[step] = receipt; await save(); };
async function submit(step, role, operation, extra = []) {
  if (state.tx[step]) return;
  return send(step, [key(role), ...extra.map(key)], operation, record);
}
const now = () => Math.floor(Date.now()/1000);
const unit = 10000000n;
const amount = x => i128(BigInt(x) * unit);
const bool = x => xdr.ScVal.scvBool(x);
const invoke = (name, ...args) => call(state.contract, name, args);
const market = id => read(state.contract, 'get_market', [u64(id)]);
const oracle = NETWORKS.testnet.reflectorContract;
const btc = vec([sym('Other'), sym('BTC')]);
async function feed() {
  const [resolution, decimals, retention] = await Promise.all(
    ['resolution','decimals','history_retention_period'].map(method => read(oracle, method)));
  return {network:'testnet', contract:state.contract, oracle,
    resolution:Number(resolution), decimals:Number(decimals), retention:Number(retention)};
}
async function observation(time, decimals) {
  const data = await read(oracle, 'price', [btc, u64(time)]);
  if (!data) throw new Error('Historical quote unavailable. Retry within feed retention.');
  return {price: data.price, sampledTimestamp:Number(data.timestamp), queriedTimestamp:time, decimals};
}

async function setup() {
  const wasm = await readFile(new URL('../../../contracts/orakel-contracts/contracts/prediction-market/target/wasm32v1-none/release/orakel_prediction_market.optimized.wasm', import.meta.url));
  if (overnight) verifyFreeze(wasm);
  if (state.wasmHash && state.wasmHash !== digest(wasm)) throw new Error('Use a new run for a different WASM');
  state.wasmHash = digest(wasm);
  await save();
  for (const pub of [issuer, admin]) {
    try { await server.getAccount(pub); } catch (err) {
      if (!/not found|not exist/i.test(err.message)) throw err;
      await fund(pub);
    }
  }
  // A deployment's refundable rent can exceed a single Friendbot grant.
  await submit('provision', 'admin', [
    ...[trader, keeper, watcher, arbiter].map(destination => Operation.createAccount({destination, startingBalance:'500'})),
    Operation.payment({destination:issuer, asset:Asset.native(), amount:'5500'})
  ]);
  const asset = new Asset('VUSD', issuer);
  state.token = asset.contractId(passphrase);
  await submit('trustlines', 'admin', [admin, trader, keeper, watcher].map(source =>
    Operation.changeTrust({asset, source})), ['trader','keeper','watcher']);
  await submit('issue', 'issuer', [admin, trader, keeper, watcher].map(destination =>
    Operation.payment({destination, asset, amount:'5000'})));
  await submit('multisig', 'arbiter', [
    Operation.setOptions({signer:{ed25519PublicKey:accounts.second,weight:1}}),
    Operation.setOptions({signer:{ed25519PublicKey:accounts.third,weight:1}, masterWeight:1,lowThreshold:2,medThreshold:2,highThreshold:2})
  ]);
  const entry = (await server.getLedgerEntries(xdr.LedgerKey.account(new xdr.LedgerKeyAccount({
    accountId: key('arbiter').xdrAccountId() })))).entries[0].val.account();
  const weights = entry.thresholds();
  if (weights[0] !== 1 || weights[2] !== 2 || entry.signers().length !== 2 ||
    !entry.signers().every(s => s.weight() === 1 && ['second','third'].some(k =>
      key(k).rawPublicKey().equals(s.key().ed25519())))) throw new Error('Unexpected arbiter quorum');
  state.arbiterThresholds = [...weights];
  await submit('token', 'issuer', Operation.createStellarAssetContract({asset}));
  if (!state.contract) {
    if (state.tx.deploy) throw new Error('Inspect deploy transaction before continuing');
    state.contract = await deploy(wasm, key('issuer'), record);
    await save();
  }
  // Network minimum TTL sits exactly at the legacy seven-day threshold.
  // Extend the code and instance explicitly so initialization does not need
  // a full thirty-day rent payment for the code on this crowded testnet.
  await submit('storage', 'issuer', {
    ttlKeys: [new Contract(state.contract).getFootprint(),
      xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash:Buffer.from(state.wasmHash,'hex')}))],
    extendTo: 150000,
  });
  await submit('initialize', 'admin', invoke('initialize',addr(admin),addr(arbiter),addr(state.token),u32(100),u32(100),amount(10)));
  await verifyInstance();
  state.feed = await feed();
  await save();
  console.log('Testnet ready', state.contract, state.feed);
}

async function verifyInstance() {
  const instance = (await server.getLedgerEntries(new Contract(state.contract).getFootprint())).entries[0].val.contractData().val().instance();
  const settings = new Map(instance.storage().map(pair => [scValToNative(pair.key())[0],scValToNative(pair.val())]));
  if (settings.get('Admin') !== admin || settings.get('Arbiter') !== arbiter ||
      settings.get('Token') !== state.token || instance.executable().wasmHash().toString('hex') !== state.wasmHash) {
    throw new Error('Unverified initialization or WASM. Do not fund this market.');
  }
}

if (overnight && state.wasmHash && command !== 'status') {
  assert.equal(state.wasmHash, verifyFreeze(), 'The overnight instance must use the frozen contract');
}
state.protocol = await checkNetwork();
if (command === 'setup') await setup();
else if (command === 'status') {
  await verifyInstance();
  console.log(state.contract, state.feed);
  for (const item of Object.values(state.markets)) {
    const active = await market(item.id);
    console.log(active);
    if (overnight && active.proposal_time) {
      const f = await feed();
      const {disputeUntil,historyUntil} = timing(Number(active.proposal_time), f.retention, f.resolution);
      assert.equal(Number(active.dispute_window),plan.window);
      assert.equal(Number(active.resolve_time),plan.observation);
      console.log('Challenge deadline UTC',new Date(disputeUntil*1000).toISOString(),
        'projected feed expiry UTC',new Date(historyUntil*1000).toISOString());
      const bytes = await readFile(join(publicRoot,'evidence',item.evidence_hash+'.json'));
      console.log('Local replay',replay(bytes,active,f));
    }
  }
} else {
  await verifyInstance();
  await runMarkets();
}

async function runMarkets() {
  const current = await feed();
  const tick = current.resolution;
  if (tick !== 300 || current.retention < 18 * 3600) throw new Error('Review oracle grid or retention');
  const names = overnight ? ['challenge'] : ['challenge','honest'];
  if (command === 'open') {
    if (overnight) recordingWindow(current,now());
    const resolve = overnight ? plan.observation : Math.ceil((now()+260)/tick)*tick;
    for (const name of names) {
      if (!state.markets[name]) {
        if (now() >= resolve-(overnight ? 300 : 20)) throw new Error('Creation window closed');
        const id = Number(await read(state.contract, 'market_count'));
        const time = new Date(resolve*1000).toISOString().slice(0,19).replace('T',' ');
        const draft = {
          question: 'Will BTC/USD be at or above $' + (name === 'honest' ? '45200' : '45000') + ' at ' + time + ' UTC?',
          category:'crypto_price', lock_time:overnight ? plan.lock : resolve-20, resolve_time:resolve,
          dispute_window:overnight ? plan.window : 900,
        };
        const rules = rulesFor(draft, current);
        await saveBytes('criteria',serialize(rules));
        state.markets[name] = {id, ...draft, criteria_ref:criteriaRef(rules)};
        await save();
      }
      const m = state.markets[name];
      if (now() >= m.lock_time && !state.tx[name+'-buy-no']) throw new Error('Trading locked. Use a new run.');
      await submit(name+'-create','admin',invoke('create_market',addr(admin),str(m.question),sym(m.category),
        str(m.criteria_ref),u64(m.lock_time),u64(m.resolve_time),u64(m.dispute_window),
        amount(250),amount(10),amount(1000)));
      const active = await market(m.id);
      if (active.criteria_ref !== m.criteria_ref) throw new Error('Market ID mismatch');
      // One trader holds both sides, so either result demonstrates a payout.
      for (const yes of [true,false]) {
        const step = name+'-buy-'+(yes?'yes':'no');
        if (state.tx[step]) continue;
        const buy = min => invoke('buy',u64(m.id),addr(trader),bool(yes),amount(yes?20:10),i128(min));
        const {value} = await preview(buy(0n),key('trader'));
        const min = value * 99n / 100n;
        if (min <= 0n) throw new Error('No safe quote');
        m[yes?'yesQuote':'noQuote'] = {quoted:value.toString(),minOut:min.toString()};
        await submit(step,'trader',buy(min));
      }
      console.log(name,'resolution',new Date(m.resolve_time*1000).toISOString());
    }
    return;
  }
  for (const name of names) {
    if (command === 'finalize' && name !== 'honest') continue;
    if (['challenge','resolve'].includes(command) && name !== 'challenge') continue;
    const info = state.markets[name];
    if (!info) throw new Error('Open the markets first');
    const id = info.id;
    let m = await market(id);
    if (m.criteria_ref !== info.criteria_ref) throw new Error('On-chain rule mismatch');
    if (command === 'propose') {
      if (m.state !== 0) {
        if (!state.tx[name+'-propose'] || !info.review) throw new Error('Check existing proposal before continuing');
        continue;
      }
      if (now() < info.resolve_time) throw new Error('Wait until the published tick');
      const obs = await observation(info.resolve_time, current.decimals);
      const evidence = proposal(m,current,obs,keeper,{
        abi:'v1', network:'testnet', passphrase, contract:state.contract, invert:name==='challenge',
        demoContract:state.contract, demoMarket:String(state.markets.challenge.id)
      });
      await saveBytes('evidence',evidence.bytes);
      info.evidence_hash = evidence.hash;
      await submit(name+'-propose','keeper',invoke('propose',u64(id),addr(keeper),u32(evidence.outcome),
        xdr.ScVal.scvBytes(Buffer.from(evidence.hash,'hex'))));
      await recordProposal({network:'testnet',contract:state.contract,marketId:id,hash:evidence.hash,
        tx:state.tx[name+'-propose'].hash});
      m = await market(id);
      info.proposal_time = Number(m.proposal_time);
      info.review = replay(evidence.bytes,m,current);
      await save();
      console.log(name,info.review);
      continue;
    }
    if (overnight && ['challenge','resolve'].includes(command) && m.state !== 3) {
      assert.equal(Number(m.dispute_window),plan.window);
      assert.equal(Number(m.resolve_time),plan.observation);
      const saved = await readFile(join(publicRoot,'evidence',info.evidence_hash+'.json'));
      const comparison = replay(saved,m,current);
      assert.ok(comparison.integrity && !comparison.agrees,'Expected the isolated incorrect proposal');
    }
    if (command === 'challenge') {
      if (state.tx[name+'-dispute'] && [2,3].includes(m.state)) continue;
      if (m.state !== 1) throw new Error('No active proposal to challenge');
      const expected = evaluatePrice(m,current,await observation(info.resolve_time,current.decimals));
      if (!shouldChallenge(m,expected,watcher,now())) throw new Error('No valid challenge');
      await submit(name+'-dispute','watcher',invoke('dispute',u64(id),addr(watcher)));
      continue;
    }
    if (m.state !== 3 && command === 'resolve') {
      if (m.state !== 2) throw new Error('A dispute is required');
      const expected = evaluatePrice(m,current,await observation(info.resolve_time,current.decimals));
      await submit(name+'-arbitrate','arbiter',invoke('arbiter_resolve',u64(id),u32(expected)),['second']);
    }
    if (m.state !== 3 && command === 'finalize') {
      if (!finalizable(m,now())) throw new Error('Window open until ' + new Date((Number(m.proposal_time)+Number(m.dispute_window))*1000).toISOString());
      await submit(name+'-finalize','admin',invoke('finalize',u64(id)));
    }
    m = await market(id);
    if (m.state !== 3) throw new Error('Settlement unconfirmed');
    const receipt = async () => receiptRecord(await read(state.contract,'get_resolution_receipt',[u64(id)]));
    if (state.settlementVersion === 'p1' && !info.receiptBeforeClaims) {
      if (state.tx[name+'-claim'] || state.tx[name+'-lp']) throw new Error('Missing pre-claim observation');
      const before = await receipt();
      assert.equal(before.initial_pool_payout,String(m.pool_payout_total));
      assert.equal(before.evidence_hash,info.evidence_hash);
      info.receiptBeforeClaims = before;
      await save();
    }
    for (const [step,role,fn] of [['claim','trader','claim'],['lp','admin','claim_lp']]) {
      if (state.tx[name+'-'+step]) continue;
      const account = accounts[role];
      const balance = () => read(state.token,'balance',[addr(account)]);
      const before = await balance();
      await submit(name+'-'+step,role,invoke(fn,u64(id),addr(account)));
      const received = (await balance()) - before;
      if (received <= 0n) throw new Error('No redemption confirmed');
      info[step+'Raw'] = received.toString();
      await save();
    }
    m = await market(id);
    const bytes = await readFile(join(publicRoot,'evidence',info.evidence_hash+'.json'));
    info.review = replay(bytes,m,current);
    if (info.review.settled !== info.review.expected || m.collateral_locked < 0n) {
      throw new Error('Settlement reconciliation failed');
    }
    if (state.settlementVersion === 'p1') {
      info.receiptAfterClaims = await receipt();
      verifyResolution(state,name,m,info.receiptAfterClaims);
      console.log(name,'receipt unchanged after claims',info.receiptAfterClaims);
    }
    info.remainingRaw = m.collateral_locked.toString();
    await save();
    console.log(name,info.review);
  }
}
