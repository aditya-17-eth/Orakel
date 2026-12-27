// Read-only replay of market 3 or the separate seed-only settlement of market 4.
// Keep this separate from the full LP scenario in native-varial.js.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Address, Keypair, StrKey, TransactionBuilder, scValToNative, xdr } from '@stellar/stellar-sdk';
import { verifyFreeze, optimized } from '../full-orbit.js';
import { receiptRecord } from '../resolution.js';
import { digest, replay, serialize, rulesFor } from '../settlement.js';
import { checkNetwork, read, passphrase } from './testnet-rpc.js';
import { addr, u64 } from '../scval.js';
import { checkHosted } from './verify-hosted.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const records = join(root,'docs/valantyr/12-validation');
const seedOnly = process.argv[2] === '--seed-history';
const folder = join(root,'target/valantyr-native-'+(seedOnly ? 4 : 3));
const local = name => JSON.parse(readFileSync(join(folder,name+'.json')));
const p1 = JSON.parse(readFileSync(join(records,'runs/p1.json')));
const {contract,token,accounts} = p1;
const {spec,feed,before} = local('draft');
const evidence = local('evidence');
const units = v => typeof v === 'bigint' ? String(v) : Buffer.isBuffer(v) ? v.toString('hex') :
  Array.isArray(v) ? v.map(units) : v;
const decode = v => units(scValToNative(v));
const fromHash = (type,hash) => {
  assert.match(hash,/^[a-f0-9]{64}$/);
  const data = readFileSync(join(records,type,hash+'.json'));
  assert.equal(digest(data),hash);
  return data;
};
async function hostedRows() {
  const host = 'https://wjgrcwrzolutluwdinwn.supabase.co';
  assert(process.env.SUPABASE_URL === host && process.env.VALANTYR_HOSTED_PROJECT === 'wjgrcwrzolutluwdinwn');
  const original = await checkHosted();
  const url = new URL('/rest/v1/contract_events',host);
  url.searchParams.set('select','contract_id,event_id,tx_hash,ledger,ledger_closed_at,name,topics,data');
  url.searchParams.set('contract_id','eq.'+contract);
  url.searchParams.set('topics->>1',seedOnly ? 'eq.4' : 'eq.3');
  url.searchParams.set('order','ledger.asc,event_id.asc');
  const res = await fetch(url,{redirect:'error',headers:{apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,
    Prefer:'count=exact'},signal:AbortSignal.timeout(15000)});
  assert(res.ok,'Hosted history HTTP '+res.status);
  const rows = await res.json();
  assert.equal(Number(res.headers.get('content-range')?.split('/')[1]),rows.length);
  assert.equal(new Set(rows.map(x=>x.event_id)).size,rows.length);
  return {rows,original};
}
async function transaction(hash) {
  assert.match(hash,/^[a-f0-9]{64}$/);
  const r = await fetch('https://soroban-testnet.stellar.org',{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTransaction',params:{hash}})});
  assert(r.ok);
  const {result}=await r.json();
  assert.equal(result?.status,'SUCCESS','Confirm successful RPC history for '+hash);
  const tx=TransactionBuilder.fromXDR(result.envelopeXdr,passphrase);
  assert.equal(tx.hash().toString('hex'),hash);
  assert.equal(tx.operations.length,1);
  assert.equal(tx.operations[0].source ?? tx.source,tx.source);
  assert(tx.signatures.some(sig=>Keypair.fromPublicKey(tx.source).verify(tx.hash(),sig.signature())));
  const events=(result.events?.contractEventsXdr?.flat() || []).map(encoded=>{
    const raw=xdr.ContractEvent.fromXDR(encoded,'base64');
    const body=raw.body().v0();
    return {contract:StrKey.encodeContract(raw.contractId()),topics:body.topics().map(decode),
      data:decode(body.data()),type:body.data().switch().name};
  });
  return {source:tx.source,op:tx.operations[0],events,
    receipt:{hash,ledger:result.ledger,utc:new Date(Number(result.createdAt)*1000).toISOString(),
      feeStroops:String(xdr.TransactionResult.fromXDR(result.resultXdr,'base64').feeCharged())}};
}

async function verifySeedHistory() {
  assert.equal(spec.id,4);
  assert.equal(spec.resolve_time,1798226100);
  assert.equal(spec.dispute_window,900);
  assert.equal(evidence.hash,'c243ad57dc55f6769cd9e3d5eb45241fd95d8638609e253b6f06fd4221973438');
  assert.deepEqual(fromHash('criteria',spec.criteria_ref.slice(7)),serialize(rulesFor(spec,feed)));
  await checkNetwork();
  const {rows}=await hostedRows();
  const names=['mkt_new','propose','evidence','final','claim_lp'];
  assert(rows.length>=3 && rows.length<=names.length);
  assert.deepEqual(rows.map(r=>r.name),names.slice(0,rows.length));
  assert.equal(rows[1].tx_hash,rows[2].tx_hash);
  const hashes=[...new Set(rows.map(r=>r.tx_hash))];
  assert.equal(hashes.length,rows.length-1);
  const transactions=[];
  for(const [i,hash] of hashes.entries()){
    const step=['create','propose','finalize','claim-seed'][i];
    assert.equal(hash,local('tx-'+step).hash);
    const {source,events,op,receipt}=await transaction(hash);
    const role=i===1?'keeper':'admin';
    assert.equal(source,accounts[role]);
    const call=op.func.invokeContract();
    assert.equal(Address.fromScAddress(call.contractAddress()).toString(),contract);
    assert.equal(call.functionName().toString(),['create_market','propose','finalize','claim_lp'][i]);
    const records=rows.filter(r=>r.tx_hash===hash);
    const emitted=events.filter(e=>e.contract===contract);
    assert.equal(records.length,emitted.length);
    for(const [n,row] of records.entries()){
      assert.equal(row.contract_id,contract);
      assert.equal(row.ledger,receipt.ledger);
      assert.equal(new Date(row.ledger_closed_at).toISOString(),receipt.utc);
      assert.equal(row.name,emitted[n].topics[0]);
      assert.deepEqual(row.topics,emitted[n].topics);
      assert.deepEqual(row.data,emitted[n].data);
    }
    const transfers=events.filter(e=>e.contract===token);
    assert.equal(transfers.length,1);
    const actor=i===2?accounts.keeper:source;
    assert.deepEqual(transfers[0].topics.slice(0,3),['transfer',...(i<2?[actor,contract]:[contract,actor])]);
    const amount=[1000000000n,100000000n,100000000n,999999000n][i];
    assert.equal(BigInt(transfers[0].data),amount);
    transactions.push({step,...receipt,transferRaw:String(amount)});
  }
  const id=u64(4);
  const wallet=(await transaction('d877af4ef709623692cacda9e458c2c695bd14c4fb82271aa8b97d8ff44b269c')).source;
  const m=await read(contract,'get_market',[id]);
  const review=replay(fromHash('evidence',evidence.hash),m,feed);
  assert(review.integrity && review.agrees && review.proposed==='NO');
  assert.equal(m.disputer,null);
  const resolved=rows.length>=4, paid=rows.length===5;
  assert.equal(m.state,resolved?3:1);
  assert.equal(await read(contract,'get_user_lp',[id,addr(wallet)]),0n);
  const held=paid?1000n:1000000000n;
  assert.equal(m.total_lp_shares,held);
  assert.equal(m.collateral_locked,held);
  const bond=resolved?0n:100000000n;
  for(const [role,address,delta] of [['wallet',wallet,0n],['admin',accounts.admin,-held],
    ['keeper',accounts.keeper,-bond],['contract',contract,held+bond]]){
    assert.equal(await read(token,'balance',[addr(address)]),BigInt(before[role])+delta);
  }
  const receipt=resolved?receiptRecord(await read(contract,'get_resolution_receipt',[id])):null;
  if(receipt){
    assert.equal(receipt.final_outcome,1);
    assert.equal(receipt.resolution_ledger,rows[3].ledger);
    assert.equal(receipt.evidence_hash,evidence.hash);
    assert(BigInt(receipt.resolved_at)>=BigInt(receipt.proposal_time)+900n);
    assert.equal(m.pool_payout_total,held);
  }
  const result={contract,market:4,network:'testnet',review,receipt,transactions,hostedEvents:rows.length,
    nativeWalletLiquidity:'No deposit before lock. No native wallet LP test completed.',
    walletRaw:before.wallet,seedPaid:paid,remainingCollateralRaw:String(held)};
  const path=join(folder,'verified-'+rows.length+'.json');
  if(existsSync(path))assert.deepEqual(JSON.parse(readFileSync(path)),result);
  else writeFileSync(path,JSON.stringify(result,null,2)+'\n',{flag:'wx',flush:true});
  console.log({hostedEvents:rows.length,signatures:hashes.length,resolved,paid,walletRaw:before.wallet});
}

async function verify() {
  assert.equal(p1.network,'testnet');
  assert.equal(verifyFreeze(readFileSync(optimized)),p1.wasmHash);
  assert.equal(contract,feed.contract);
  if(seedOnly)return verifySeedHistory();
  assert.equal(spec.id,3);
  assert.equal(spec.dispute_window,900);
  assert.equal(spec.resolve_time,1798154400);
  assert.equal(spec.criteria_ref,'sha256:1bf8ed46741ea776283cf7fa7df8097c37f34786b1b58b9e49c683f4fbf1de90');
  assert.equal(evidence.hash,'3d297512082b48bd6f2bd87065548cb5b3d6ec63ad2bc6c66be277e994731b71');
  assert.deepEqual(fromHash('criteria',spec.criteria_ref.slice(7)),serialize(rulesFor(spec,feed)));
  await checkNetwork();
  const {rows,original}=await hostedRows();
  const names=['mkt_new','buy','buy','sell','propose','evidence','final','claim','claim_lp'];
  assert(rows.length>=6 && rows.length<=names.length);
  assert.deepEqual(rows.map(e=>e.name),names.slice(0,rows.length));
  assert.equal(rows[4].tx_hash,rows[5].tx_hash);
  const hashes=[...new Set(rows.map(x=>x.tx_hash))];
  assert.equal(hashes.length,rows.length-1);
  assert.equal(hashes[0],local('tx-create').hash);
  assert.equal(hashes[4],local('tx-propose').hash);
  const trust=await transaction(local('trust').hash);
  const wallet=trust.source;
  assert(!Object.values(accounts).includes(wallet));
  assert.equal(trust.op.type,'changeTrust');
  assert.equal(trust.op.line.getIssuer(),accounts.issuer);
  assert.equal(trust.op.line.getCode(),'VUSD');
  assert.equal(trust.op.limit,'250.0000000');
  const funding=await transaction(local('tx-fund').hash);
  assert(funding.source===accounts.issuer && funding.op.destination===wallet);
  assert.equal(funding.op.type,'payment');
  assert.equal(funding.op.asset.contractId(passphrase),token);
  assert.equal(funding.op.amount,'50.0000000');
  const methods=['create_market','buy','buy','sell','propose','finalize','claim','claim_lp'];
  const roles=['admin','wallet','wallet','wallet','keeper','admin','wallet','admin'];
  const participants={admin:accounts.admin,wallet,keeper:accounts.keeper,contract};
  const args=[
    [accounts.admin,spec.question,spec.category,spec.criteria_ref,String(spec.lock_time),String(spec.resolve_time),'900','2500000000','100000000','1000000000'],
    ['3',wallet,true,'200000000','356280802'],['3',wallet,false,'100000000','221239447'],
    ['3',wallet,true,'20000000','10313964'],['3',accounts.keeper,0,evidence.hash],
    ['3'],['3',wallet],['3',accounts.admin],
  ];
  const amounts=[1000000000n,200000000n,100000000n,10418146n,100000000n,100000000n,339879598n,946595002n];
  const balances=Object.fromEntries(Object.entries(before).map(([k,v])=>[k,BigInt(v)]));
  const txs=[];
  for(const [i,hash] of hashes.entries()) {
    const {source,op,events,receipt}=await transaction(hash);
    assert(source===participants[roles[i]],'Unexpected transaction signer');
    const call=op.func.invokeContract();
    assert.equal(Address.fromScAddress(call.contractAddress()).toString(),contract);
    assert.equal(call.functionName().toString(),methods[i]);
    assert.deepEqual(call.args().map(decode),args[i]);
    const records=rows.filter(r=>r.tx_hash===hash);
    const updates=events.filter(e=>e.contract===contract);
    assert.equal(updates.length,records.length);
    for(const [n,row] of records.entries()) {
      assert.equal(row.contract_id,contract);
      assert.equal(row.ledger,receipt.ledger);
      assert.equal(new Date(row.ledger_closed_at).toISOString(),receipt.utc);
      assert.equal(row.name,updates[n].topics[0]);
      assert.deepEqual(row.topics,updates[n].topics);
      assert.deepEqual(row.data,updates[n].data);
      if(row.name==='propose')assert.equal(updates[n].type,'scvU32');
      if(row.name==='evidence')assert.equal(updates[n].type,'scvBytes');
    }
    const tokenEvents=events.filter(e=>e.contract===token);
    assert.equal(tokenEvents.length,1);
    const flow=tokenEvents[0];
    const role=i===5?'keeper':roles[i];
    const deposit=[0,1,2,4].includes(i);
    const endpoints=[participants[role],contract];
    assert.deepEqual(flow.topics.slice(0,3),['transfer',...(deposit?endpoints:endpoints.reverse())]);
    assert.equal(BigInt(flow.data),amounts[i]);
    const delta=(deposit?-1n:1n)*amounts[i];
    balances[role]+=delta;
    balances.contract-=delta;
    txs.push({method:methods[i],sourceRole:roles[i],...receipt,transferRaw:String(amounts[i])});
  }
  for(const [role,address] of Object.entries(participants)){
    assert.equal(await read(token,'balance',[addr(address)]),balances[role],'Unreconciled '+role+' cash');
  }
  assert.deepEqual(rows.slice(1,4).map(e=>e.data),[
    [true,'200000000','359879598'],[false,'100000000','223474189'],[true,'20000000','10418146']]);
  assert.equal(rows[4].data,0);
  assert.equal(rows[5].data,evidence.hash);
  const id=u64(3);
  const [m,pos,lp,seed]=await Promise.all([read(contract,'get_market',[id]),read(contract,'get_user_position',[id,addr(wallet)]),
    read(contract,'get_user_lp',[id,addr(wallet)]),read(contract,'get_user_lp',[id,addr(accounts.admin)])]);
  assert.equal(lp,0n);
  assert.equal(seed,rows.length===9 ? 0n : 999999000n);
  assert.equal(m.total_lp_shares,seed+1000n);
  assert.equal(m.proposer,accounts.keeper);
  assert.equal(m.disputer,null);
  assert.equal(m.state,rows.length===6?1:3);
  assert.equal(m.criteria_ref,spec.criteria_ref);
  const file=fromHash('evidence',evidence.hash);
  const review=replay(file,m,feed);
  assert(review.integrity && review.agrees && review.proposed==='YES');
  const paid=rows.length>=8;
  assert.equal(pos.yes,paid?0n:339879598n);
  assert.equal(pos.no,paid?0n:223474189n);
  const fees=3106307n;
  const pool=946595949n;
  let receipt=null;
  if(m.state===3){
    receipt=receiptRecord(await read(contract,'get_resolution_receipt',[id]));
    assert.equal(receipt.final_outcome,0);
    assert.equal(receipt.evidence_hash,evidence.hash);
    assert.equal(receipt.resolution_ledger,rows[6].ledger);
    assert(BigInt(receipt.resolved_at)>=BigInt(receipt.proposal_time)+900n);
    assert.equal(BigInt(receipt.initial_pool_payout),pool);
    assert.equal(m.pool_payout_total,rows.length===9?pool-amounts[7]:pool);
    assert.equal(m.collateral_locked,m.pool_payout_total+pos.yes);
    assert.equal(balances.keeper,BigInt(before.keeper));
    assert.equal(m.lp_fees_accrued,0n);
    assert.equal(rows[6].data,0);
  }else{
    assert.equal(m.yes_reserve+m.lp_fees_accrued,pool);
    assert.equal(m.collateral_locked,m.yes_reserve+pos.yes);
  }
  assert.equal(balances.contract-BigInt(before.contract),m.collateral_locked+fees+
    m.lp_fees_accrued+(m.state===1?m.bond:0n));
  const report={contract,market:3,network:'testnet',hostedEvents:rows.length,marketTransactions:txs.length,
    originalEvents:original.verifiedEvents,originalTransactions:original.transactions,
    nativeWalletLiquidity:'No deposit before lock. No wallet LP tokens or LP payout.',
    seedLpRaw:String(seed),walletRaw:String(balances.wallet),yesRaw:String(pos.yes),noRaw:String(pos.no),
    protocolFeeRaw:String(fees),remainingCollateralRaw:String(m.collateral_locked),review,receipt,
    trust:trust.receipt,funding:funding.receipt,transactions:txs};
  const out=join(folder,'verified-'+rows.length+'.json');
  if(existsSync(out))assert.deepEqual(JSON.parse(readFileSync(out)),report);
  else writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx',flush:true});
  console.log({hostedEvents:rows.length,marketTransactions:txs.length,walletRaw:report.walletRaw,
    reviewed:review,verifiedSignatures:txs.length+2,settled:!!receipt,walletPaid:paid,seedPaid:seed===0n});
}
verify().catch(e=>{
  console.error('[native history]',String(e.message).replace(/\b[GS][A-Z2-7]{55}\b/g,'[account]').slice(0,260),
    e.stack?.split('\n').find(x=>x.includes('verify-native-history.js:'))?.trim() || '');
  process.exitCode=1;
});
