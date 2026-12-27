// One isolated local rehearsal on the frozen P1 contract. A native wallet must
// authorize its own trustline and all trades, liquidity changes and claims.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Address, Asset, Keypair, Contract, Operation, TransactionBuilder, scValToNative, xdr, rpc } from '@stellar/stellar-sdk';
import { verifyFreeze, optimized } from '../full-orbit.js';
import { read, preview, passphrase, server, checkNetwork, call } from './testnet-rpc.js';
import { addr, u64, u32, i128, str, sym } from '../scval.js';
import { rulesFor, criteriaRef, digest, serialize, proposal, finalizable, validateRules } from '../settlement.js';
import { publicRoot, saveBytes, inspectEvidence, recordProposal } from '../evidence-files.js';
import { setTimeout as delay } from 'node:timers/promises';

const [step, proof] = process.argv.slice(2);
const r = JSON.parse(readFileSync(join(publicRoot, 'runs/p1.json')));
const { accounts: roles, contract, token } = r;
const liquidityOnly = proof === '--lp4';
const repeatFull = proof === '--full5';
const existingWallet = liquidityOnly || repeatFull;
const id = repeatFull ? 5 : liquidityOnly ? 4 : 3;
const folder = fileURLToPath(new URL('../../../target/valantyr-native-'+id+'/', import.meta.url));
const origin = 'https://soroban-testnet.stellar.org';
const marketId = u64(id);
const asset = new Asset('VUSD', roles.issuer);
// Limit the maximum envelope fee for the isolated P1 accounts only.
// Protocol 30 resource bids can exceed the final charge by several test XLM.
const maxRoleFee = 150000000n;
const now = () => Math.floor(Date.now() / 1000);
const seed = Buffer.from(process.env.VALANTYR_TEST_RUN || '', 'base64');
delete process.env.VALANTYR_TEST_RUN;
Object.assign(process.env, {
  NETWORK:'testnet', NETWORK_PASSPHRASE:passphrase, CONTRACT_ID:contract, MARKET_ABI:'v1',
  VALANTYR_HOSTED_PROJECT:'wjgrcwrzolutluwdinwn', RPC_URL:origin, SUBMIT_RPC_URL:origin,
  KEEPER_SECRET:'', SUPABASE_URL:'', SUPABASE_SERVICE_ROLE_KEY:'', LIE_MODE:'false',
  REFLECTOR_CONTRACT:r.feed.oracle, PINATA_JWT:'', TELEGRAM_BOT_TOKEN:'', TELEGRAM_CHAT_ID:'',
});
const { feedFor, priceAt, otherAsset } = await import('../reflector.js');
const { deployment } = await import('../config.js');
const encode = x => JSON.stringify(x, (_,v) => typeof v === 'bigint' ? String(v) : v, 2);
const path = label => join(folder, label + '.json');
const load = label => JSON.parse(readFileSync(path(label)));
const save = (label, value) => {
  mkdirSync(folder, {recursive:true});
  writeFileSync(path(label), encode(value)+'\n', {flag:'wx',flush:true,mode:0o600});
};
const unchanged = (label, value) => {
  if (existsSync(path(label))) assert.equal(encode(load(label)), encode(value), 'Unexpected existing run state');
  else save(label, value);
};
const cash = address => read(token, 'balance', [addr(address)]);
const getMarket = () => read(contract, 'get_market', [marketId]);
const getLp = address => read(contract,'get_user_lp',[marketId,addr(address)]);
async function preflight() {
  assert.equal(contract,'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT');
  assert.equal(r.network,'testnet');
  assert.equal(r.run,'p1');
  assert.equal(asset.contractId(passphrase),token);
  assert.equal(token,'CBORQKUZVGXANCLIIY23H2GXGO6ZFEHAEGQ7M3MJLB52LJLNKUAM2OZX');
  assert.equal(verifyFreeze(readFileSync(optimized)),r.wasmHash);
  const protocol = await checkNetwork();
  const [state,count,admin,keeper,feed] = await Promise.all([
    server.getLedgerEntries(new Contract(contract).getFootprint()), read(contract,'market_count'),
    cash(roles.admin),cash(roles.keeper),feedFor(r.feed.oracle)
  ]);
  const instance = state.entries[0].val.contractData().val().instance();
  assert.equal(instance.executable().wasmHash().toString('hex'), r.wasmHash);
  const settings = new Map(instance.storage().map(p=>[scValToNative(p.key())[0],scValToNative(p.val())]));
  for (const [name,v] of [['Admin',roles.admin],['Arbiter',roles.arbiter],['Token',token]]) assert.equal(settings.get(name),v);
  assert(!settings.get('Paused'));
  assert.equal(feed.decimals,14);
  assert.equal(feed.resolution,300);
  assert.equal(feed.oracle,'CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63');
  assert(admin>=1000000000n && keeper>=100000000n);
  return {protocol,count:Number(count),feed};
}
async function planned(feed) {
  const last = await read(feed.oracle, 'lastprice', [otherAsset('BTC')]);
  const stamp = Number(last.timestamp);
  assert(stamp<=now() && now()-stamp<900, 'No fresh Reflector observation');
  const tick = await priceAt('BTC',stamp,feed.oracle,feed.resolution);
  assert(tick && tick.price===last.price);
  const time = Math.ceil((now()+(repeatFull ? 1800 : liquidityOnly ? 900 : 1200))/300)*300;
  const level = ((tick.price + 250n*10n**14n)/(500n*10n**14n))*500n;
  const date = new Date(time*1000).toISOString().slice(0,19).replace('T',' ');
  const spec = {id,question:'Will BTC/USD be at or above $'+level+' at '+date+' UTC?',
    category:'crypto_price',lock_time:time-60,resolve_time:time,dispute_window:900};
  const rules = rulesFor(spec,feed);
  spec.criteria_ref = criteriaRef(rules);
  const op=call(contract,'create_market',[addr(roles.admin),str(spec.question),sym(spec.category),
    str(spec.criteria_ref),u64(spec.lock_time),u64(time),u64(900),i128(2500000000n),i128(100000000n),i128(1000000000n)]);
  const quote=await preview(op,Keypair.fromPublicKey(roles.admin));
  assert.equal(Number(quote.value),id);
  const fee = rpc.assembleTransaction(quote.tx,quote.sim).build().fee;
  assert(BigInt(fee)<=maxRoleFee,'Isolated admin fee bid exceeds 15 test XLM');
  return {op,spec,rules,stamp,stats:quote.stats,fee};
}
async function txInfo(hash) {
  assert(/^[a-f0-9]{64}$/.test(hash));
  const res=await fetch(origin,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTransaction',params:{hash}}),
    signal:AbortSignal.timeout(15000),redirect:'error'});
  assert(res.ok);
  const {result}=await res.json();
  if(result?.status==='NOT_FOUND') return null;
  assert.equal(result?.status,'SUCCESS','Unconfirmed or failed testnet transaction');
  const tx=TransactionBuilder.fromXDR(result.envelopeXdr,passphrase);
  assert.equal(tx.hash().toString('hex'),hash);
  assert.equal(tx.operations.length,1);
  assert(!tx.operations[0].source || tx.operations[0].source===tx.source);
  assert(tx.signatures.some(sig=>Keypair.fromPublicKey(tx.source).verify(tx.hash(),sig.signature())));
  return {tx,ledger:result.ledger,closedAt:Number(result.createdAt),hash};
}
async function trustline(hash) {
  const observed=await txInfo(hash);
  assert(observed,'Trustline is not confirmed');
  if(step==='trustline' || step==='fund') assert(now()-observed.closedAt<86400,'Use a recent testnet trustline receipt');
  const [op]=observed.tx.operations;
  assert(BigInt(observed.tx.fee)<=1000n);
  assert.equal(op.type,'changeTrust');
  assert.equal(op.line.getCode(),'VUSD');
  assert.equal(op.line.getIssuer(),roles.issuer);
  assert.equal(op.limit,'250.0000000');
  assert(!Object.values(roles).includes(observed.tx.source),'Use a separate Varial test account');
  return observed.tx.source;
}
async function submit(role,op) {
  assert.equal(({fund:'issuer',create:'admin',propose:'keeper',finalize:'admin','claim-seed':'admin'})[step],role);
  assert.equal(seed.length,32,'Missing authorized P1 role');
  assert(!existsSync(path('intent-'+step)),'A submission was already attempted. Reconcile by hash.');
  const key = Keypair.fromRawEd25519Seed(createHmac('sha256',seed).update('valantyr-test:p1:'+role).digest());
  assert.equal(key.publicKey(),roles[role]);
  let tx;
  if (step==='fund') {
    tx=new TransactionBuilder(await server.getAccount(key.publicKey()),{networkPassphrase:passphrase,fee:'1000'})
      .addOperation(op).setTimeout(100).build();
  } else {
    const p=await preview(op,key);
    tx=rpc.assembleTransaction(p.tx,p.sim).build();
  }
  assert(BigInt(tx.fee)<=(step==='fund'?1000n:maxRoleFee),'Isolated testnet fee exceeds limit');
  const hash=tx.hash().toString('hex');
  save('intent-'+step,{step,hash,role,expires:tx.timeBounds.maxTime});
  tx.sign(key);
  const reply=await server.sendTransaction(tx);
  assert(['PENDING','DUPLICATE'].includes(reply.status) && reply.hash===hash,'Inspect the saved transaction hash');
  for(let attempt=0;attempt<30;attempt++) {
    await delay(1800);
    const result=await txInfo(hash);
    if(!result)continue;
    const receipt={hash,ledger:result.ledger,closedAt:result.closedAt};
    save('tx-'+step,receipt);
    console.log(step,receipt);
    return;
  }
  throw Error('Confirmation pending. Reconcile the saved hash before continuing.');
}
async function balances(wallet) {
  const rolesToCheck = {admin:roles.admin,keeper:roles.keeper,wallet,contract};
  return Object.fromEntries(await Promise.all(Object.entries(rolesToCheck).map(async ([k,v])=>[k,String(await cash(v))])));
}
function total(b) { return Object.values(b).reduce((n,v)=>n+BigInt(v),0n); }
async function api(path) {
  const result=await fetch('http://127.0.0.1:3676/api/'+path,{redirect:'error',signal:AbortSignal.timeout(30000)});
  assert(result.ok,'Local hosted history API failed');
  const value=await result.json();
  assert(value.configured!==false,'Missing hosted index');
  return value;
}
async function observed(wallet,final) {
  const {events}=await api('markets/'+id+'/timeline');
  const {activity}=await api('portfolio/'+wallet+'/activity');
  const {points,totalVolume}=await api('markets/'+id+'/trades?range=ALL');
  const mine=activity.filter(e=>String(e.marketId)===String(id));
  const actions=events.filter(e=>e.actor===wallet);
  const history={events:events.length,portfolio:mine.length,trades:points.length,volumeRaw:Math.round(totalVolume*1e7)};
  assert.deepEqual(actions.map(e=>e.txHash).sort(),mine.map(e=>e.txHash).sort(),'Hosted portfolio has not caught up');
  assert.deepEqual(points.map(e=>e.txHash),events.filter(e=>['buy','sell'].includes(e.name)).map(e=>e.txHash));
  if(final && liquidityOnly){
    assert.equal(events.length,9);
    assert.deepEqual(events.slice(0,6).map(e=>e.name),['mkt_new','liq_add','liq_rem','propose','evidence','final']);
    assert.deepEqual(actions.slice(0,2).map(e=>e.name),['liq_add','liq_rem']);
    // Burning one LP unit returns a pair of outcome shares, redeemed separately.
    assert.deepEqual(actions.slice(2).map(e=>e.name).sort(),['claim','claim_lp']);
    assert.deepEqual(actions.map(e=>e.amount ?? e.lpSharesBurned),[5,1,...actions.slice(2).map(e=>e.name==='claim'?1:4)]);
    assert.equal(events[8].actor,roles.admin);
    assert.equal(events[8].name,'claim_lp');
    assert.equal(events[8].amount,99.9999);
    assert.equal(new Set(events.map(e=>e.txHash)).size,8);
    assert.equal(events[4].evidenceHash,load('evidence').hash);
    const methods=['add_liquidity','remove_liquidity',...actions.slice(2).map(e=>e.name)];
    for (const [i,event] of actions.entries()) {
      const result=await txInfo(event.txHash);
      assert(result && result.ledger===event.ledger && result.tx.source===wallet);
      const fn=result.tx.operations[0].func.invokeContract();
      assert.equal(Address.fromScAddress(fn.contractAddress()).toString(),contract);
      assert.equal(fn.functionName().toString(),methods[i]);
      const args=fn.args().map(v=>scValToNative(v));
      assert.deepEqual(args,i>=2?[4n,wallet]:[4n,wallet,i===0?50000000n:10000000n]);
    }
  } else if(final){
    const orders=[['buy',true,repeatFull?20000000n:200000000n],['buy',false,repeatFull?20000000n:100000000n],['sell',true,repeatFull?5000000n:20000000n],
      ['add_liquidity',50000000n],['remove_liquidity',10000000n]];
    assert.equal(actions.length,7);
    assert.deepEqual(actions.slice(5).map(a=>a.name).sort(),['claim','claim_lp']);
    for(const [i,event] of actions.entries()) {
      const result=await txInfo(event.txHash);
      assert(result && result.ledger===event.ledger && result.tx.source===wallet,'Transaction source mismatch');
      const fn=result.tx.operations[0].func.invokeContract();
      assert.equal(Address.fromScAddress(fn.contractAddress()).toString(),contract);
      const [method,...args]=orders[i] || [event.name];
      assert.equal(fn.functionName().toString(),method);
      const actual=fn.args().map(v=>scValToNative(v));
      assert(actual[0]===BigInt(id) && actual[1]===wallet);
      assert.deepEqual(actual.slice(2,2+args.length),args);
      if(i<3)assert(actual[4]>0n,'Slippage guard was missing');
    }
    const expected=['mkt_new','buy','buy','sell','liq_add','liq_rem','propose','evidence','final','claim','claim_lp','claim_lp'];
    assert.deepEqual(events.map(e=>e.name).sort(),expected.sort());
    assert.equal(new Set(events.map(e=>e.txHash)).size,11);
    assert.equal(events.find(e=>e.name==='evidence').evidenceHash,load('evidence').hash);
    const rows=await api('leaderboard');
    const rank=rows.rows?.find(row=>row.wallet===wallet);
    assert(rank && rank.trades>=3 && BigInt(rank.volume)>=BigInt(Math.round(totalVolume*1e7)));
    if (repeatFull) {
      const [traderClaim, walletLpClaim] = actions.slice(5);
      assert.equal(traderClaim.name, 'claim');
      assert.equal(walletLpClaim.name, 'claim_lp');
      const seedClaim = events.find(e=>e.name==='claim_lp' && e.actor===roles.admin);
      assert.equal(seedClaim?.txHash,load('tx-claim-seed').hash);
      const payoutRaw = event => BigInt(Math.round(event.amount * 1e7));
      const preclaim = load('preclaim');
      const receipt = load('receipt');
      assert.equal(payoutRaw(traderClaim), BigInt(receipt.final_outcome === 0 ? preclaim.yes : preclaim.no));
      const pool = BigInt(receipt.initial_pool_payout);
      const walletLp = BigInt(preclaim.lp);
      const adminLp = BigInt(preclaim.seedLp);
      const totalLp = BigInt(preclaim.totalLp);
      assert.equal(payoutRaw(walletLpClaim), pool * walletLp / totalLp);
      assert.equal(payoutRaw(seedClaim), (pool - payoutRaw(walletLpClaim)) * adminLp / (totalLp - walletLp));
      history.claims = {
        trader: { hash: traderClaim.txHash, ledger: traderClaim.ledger, raw: String(payoutRaw(traderClaim)) },
        lp: { hash: walletLpClaim.txHash, ledger: walletLpClaim.ledger, raw: String(payoutRaw(walletLpClaim)) },
        seed: { hash: seedClaim.txHash, ledger: seedClaim.ledger, raw: String(payoutRaw(seedClaim)) },
        residualRaw: String(pool - payoutRaw(walletLpClaim) - payoutRaw(seedClaim)),
      };
    }
  }
  return history;
}
async function run() {
  if(existingWallet)assert(!['trustline','fund','baseline'].includes(step));
  const {protocol,count,feed}=await preflight();
  const existing = existingWallet ? await trustline('d877af4ef709623692cacda9e458c2c695bd14c4fb82271aa8b97d8ff44b269c') : null;
  if(existingWallet && ['preflight','create'].includes(step)){
    assert.equal(count,id);
    assert.equal(await cash(existing),550297744n);
    assert.equal((await api('markets/'+(id-1)+'/timeline')).events.length,repeatFull?5:9);
    console.log('Verified prior Varial account',existing.slice(0,4)+'…'+existing.slice(-4),'55.0297744 VUSD');
  }
  if(step==='preflight') {
    assert.equal(count,id,'Unexpected next market ID. No new market will be created.');
    const plan=await planned(feed);
    const history=await api('markets/2/timeline');
    assert.equal(history.events.length,12);
    console.log('Read-only simulation',{protocol,marketId:id,question:plan.spec.question,observedAt:plan.stamp,adminEnvelopeFeeStroops:plan.fee,
      windowSeconds:plan.spec.dispute_window,seedVusd:100,keeperVusd:10,simulation:plan.stats});
    return;
  }
  if(step==='trustline') {
    assert.equal(count,id);
    const wallet=await trustline(proof);
    assert.equal(await cash(wallet),0n,'Unexpected pre-existing test balance');
    unchanged('trust',{hash:proof});
    console.log('Confirmed separate Varial trustline. No funding sent.');
    return;
  }
  const wallet=existing ?? await trustline(load('trust').hash);
  if(step==='baseline'){
    assert.equal(count,id,'Unexpected market count before wallet rehearsal');
    const [balance,position,lp,history]=await Promise.all([cash(wallet),
      read(contract,'get_user_position',[marketId,addr(wallet)]),getLp(wallet),observed(wallet,false)]);
    assert.equal(position.yes+position.no+position.spent+lp,0n,'Unexpected portfolio position');
    assert.deepEqual(history,{events:0,portfolio:0,trades:0,volumeRaw:0});
    const initial={market:id,history,position,lp,raw:balance};
    unchanged('baseline-'+balance,initial);
    console.log(encode(initial));
    return;
  }
  if(step==='fund'){
    assert.equal(count,id);
    assert.equal(await cash(wallet),0n);
    assert.equal(load('baseline-0').market,id);
    await submit('issuer',Operation.payment({destination:wallet,asset,amount:'50'}));
    assert.equal(await cash(wallet),500000000n);
    console.log('Funded 50 test VUSD');
    return;
  }
  if(step==='create') {
    assert.equal(count,id);
    if(!existingWallet){
      assert(existsSync(path('tx-fund')));
      assert.equal(load('baseline-500000000').market,id);
    }
    const before=await balances(wallet);
    assert.equal(before.wallet,existingWallet?'550297744':'500000000');
    const {spec,rules,op}=await planned(feed);
    const file=await saveBytes('criteria',serialize(rules));
    assert.equal('sha256:'+digest(readFileSync(file)),spec.criteria_ref);
    save('draft',{spec,feed,before});
    await submit('admin',op);
    const created=await getMarket();
    validateRules(created,feed);
    assert.equal(created.criteria_ref,spec.criteria_ref);
    assert.equal(await getLp(roles.admin),999999000n);
    console.log('Created market',spec);
    return;
  }
  assert.equal(count,id+1);
  const {spec,before}=load('draft');
  const m=await getMarket();
  validateRules(m,feed);
  assert.equal(m.criteria_ref,spec.criteria_ref);
  assert.equal(Number(m.dispute_window),900);
  assert.equal(m.disputer,null,'Stop for manual arbitration');
  if(step==='propose') {
    assert(m.state===0 && now()>=spec.resolve_time);
    const obs=await priceAt('BTC',spec.resolve_time,feed.oracle,feed.resolution);
    assert(obs,'Wait for the exact Reflector observation');
    const ev=proposal(m,feed,obs,roles.keeper,deployment);
    assert.equal(ev.outcome,ev.expected);
    const file=await saveBytes('evidence',ev.bytes);
    assert.equal(digest(readFileSync(file)),ev.hash);
    unchanged('evidence',{hash:ev.hash,outcome:ev.outcome});
    await submit('keeper',call(contract,'propose',[marketId,addr(roles.keeper),u32(ev.outcome),
      xdr.ScVal.scvBytes(Buffer.from(ev.hash,'hex'))]));
    await recordProposal({network:'testnet',contract,marketId:id,hash:ev.hash,tx:load('tx-propose').hash});
    const posted=await getMarket();
    const independent=await priceAt('BTC',spec.resolve_time,feed.oracle,feed.resolution);
    assert((await inspectEvidence(posted,feed,independent)).agrees);
    console.log('Evidence verified',{deadline:Number(posted.proposal_time)+900,digest:ev.hash});
    return;
  }
  if(step==='finalize') {
    assert(finalizable(m,now()) && m.proposer===roles.keeper);
    const obs=await priceAt('BTC',spec.resolve_time,feed.oracle,feed.resolution);
    assert((await inspectEvidence(m,feed,obs)).agrees);
    await submit('admin',call(contract,'finalize',[marketId]));
    const resolved=await getMarket();
    assert.equal(resolved.state,3);
    assert.equal(resolved.outcome,m.proposed_outcome);
    save('receipt',await read(contract,'get_resolution_receipt',[marketId]));
    if (repeatFull) {
      const [position, lp, seedLp, walletCash] = await Promise.all([
        read(contract,'get_user_position',[marketId,addr(wallet)]), getLp(wallet), getLp(roles.admin), cash(wallet),
      ]);
      save('preclaim',{...position,lp,seedLp,totalLp:resolved.total_lp_shares,walletCash});
    }
    return;
  }
  const [position,lp,seedLp,b]=await Promise.all([read(contract,'get_user_position',[marketId,addr(wallet)]),
    getLp(wallet),getLp(roles.admin),balances(wallet)]);
  assert.equal(total(b),total(before),'Unexpected aggregate VUSD movement');
  if(step==='claim-seed'){
    assert(m.state===3 && seedLp>0n && lp===0n && position.yes===0n && position.no===0n);
    const op=call(contract,'claim_lp',[marketId,addr(roles.admin)]);
    const quote=await preview(op,Keypair.fromPublicKey(roles.admin));
    assert.equal(quote.value,seedLp*m.pool_payout_total/m.total_lp_shares);
    await submit('admin',op);
    assert.equal((await cash(roles.admin))-BigInt(b.admin),quote.value);
    return;
  }
  assert(['status','audit'].includes(step));
  const hosted=await observed(wallet,step==='audit');
  if(step==='audit') {
    assert(m.state===3 && lp===0n && seedLp===0n && position.yes===0n && position.no===0n);
    assert.equal(b.keeper,before.keeper);
    assert.equal(encode(await read(contract,'get_resolution_receipt',[marketId])),encode(load('receipt')));
    assert.equal(m.outcome,load('evidence').outcome);
    assert.equal(m.total_lp_shares,1000n);
    if(repeatFull){
      const { trader, lp: walletLp, residualRaw } = hosted.claims;
      assert.equal(BigInt(b.wallet), BigInt(load('preclaim').walletCash) + BigInt(trader.raw) + BigInt(walletLp.raw));
      assert.equal(m.pool_payout_total, BigInt(residualRaw));
    }
    if(liquidityOnly){
      assert.equal(b.wallet,before.wallet);
      assert.equal(m.pool_payout_total,1000n);
      assert.equal(m.collateral_locked,1000n);
    }
  }
  const summary={market:id,state:m.state,position,lp,seedLp,walletRaw:b.wallet,hosted};
  unchanged('account-'+hosted.events+'-'+m.state+'-'+b.wallet,summary);
  console.log(encode(summary));
}
try { await run(); }
catch (e) {
  const clean=String(e.message).replace(/\b[GS][A-Z2-7]{55}\b/g,'[account]').slice(0,300);
  console.error('[native P1]',clean);
  process.exitCode=1;
}
