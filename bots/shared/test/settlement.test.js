import test from 'node:test';
import assert from 'node:assert/strict';
import { Networks } from '@stellar/stellar-sdk';
import { digest, serialize, validateDeployment, verifyAbi, rulesFor, criteriaRef, evaluatePrice,
  proposal, replay, finalizable, shouldChallenge } from '../settlement.js';

const feed = { network:'testnet', contract:'C'+'A'.repeat(55), oracle:'reflector', resolution:300, decimals:14 };
const deployment = { ...feed, passphrase:Networks.TESTNET, abi:'v1', invert:false };
const time = 1797947100;
const m = { id:0n, question:'Will BTC/USD be at or above $45159.00 at 2026-12-22 13:45:00 UTC?',
  category:'crypto_price', resolve_time:time, lock_time:time-600, dispute_window:86400, evidence_hash:null };
m.criteria_ref = criteriaRef(rulesFor(m,feed));
const obs = { price:4515900849492950288n, decimals:14, queriedTimestamp:time, sampledTimestamp:time };
const demo = { ...deployment, invert:true, demoContract:feed.contract, demoMarket:'0' };
const onChain = p => ({...m, proposer:'keeper', proposed_outcome:p.outcome, evidence_hash:Buffer.from(p.hash,'hex')});

test('settlement compares full precision including equality and the smallest price step', () => {
  assert.equal(evaluatePrice(m,feed,obs),0);
  assert.equal(evaluatePrice(m,feed,{...obs,price:4515900000000000000n}),0);
  assert.equal(evaluatePrice(m,feed,{...obs,price:4515899999999999999n}),1);
});
test('off-grid and changed rules, wrong times, stale and missing values stop automation', () => {
  assert.throws(()=>rulesFor({...m,resolve_time:time-1},feed));
  assert.throws(()=>rulesFor(m,{...feed,resolution:0}));
  for (const bad of [null,{...obs,price:0n},{...obs,sampledTimestamp:time-1},{...obs,queriedTimestamp:time+300},{...obs,decimals:7}]) {
    assert.throws(()=>evaluatePrice(m,feed,bad));
  }
  for (const bad of [{...feed,network:'mainnet'},{...feed,oracle:'other'},{...feed,contract:'other'}]) {
    assert.throws(()=>evaluatePrice(m,bad,obs));
  }
  assert.throws(()=>evaluatePrice({...m,question:m.question+' extra'},feed,obs));
});
test('a digest proves byte integrity separately from outcome correctness', () => {
  const p = proposal(m,feed,obs,'keeper',demo);
  const state = onChain(p);
  assert.equal(p.hash.length,64);
  assert.equal(replay(p.bytes,{...state,outcome:0},feed).agrees,false);
  assert.equal(replay(p.bytes,state,feed).expected,'YES');
  assert.equal(replay(p.bytes,state,feed).proposed,'NO');
  const honest = proposal(m,feed,obs,'keeper',deployment);
  assert.equal(replay(honest.bytes,onChain(honest),feed).agrees,true);
  assert.equal(proposal({...m,id:1n},feed,obs,'keeper',demo).outcome,0);
});
test('replay rejects reformatting, a different signer, market or rule, and altered claims', () => {
  const p = proposal(m,feed,obs,'keeper',deployment);
  const state = onChain(p);
  assert.throws(()=>replay(Buffer.concat([p.bytes,Buffer.from(' ')]),state,feed));
  for (const changed of [{id:1},{proposer:'other'},{criteria_ref:'different'},{proposed_outcome:1},{evidence_hash:null}]) {
    assert.throws(()=>replay(p.bytes,{...state,...changed},feed));
  }
  const bundle = JSON.parse(p.bytes);
  bundle.rules.oracle = 'untrusted';
  const bytes = serialize(bundle);
  assert.throws(()=>replay(bytes,{...state,evidence_hash:Buffer.from(digest(bytes),'hex')},feed));
});
test('only the exact configured v1 test deployment can invert a proposal', () => {
  for (const bad of [{demoContract:'somewhere'},{demoMarket:undefined},{network:'mainnet',passphrase:Networks.PUBLIC},
      {abi:'legacy'},{passphrase:Networks.PUBLIC},{demoMarket:'-1'}]) {
    assert.throws(()=>validateDeployment({...demo,...bad}));
  }
  verifyAbi({},'legacy');
  verifyAbi(m,'v1');
  assert.throws(()=>verifyAbi({},'v1'));
  assert.throws(()=>verifyAbi(m,'legacy'));
});
test('last permitted challenge and first finalization do not overlap', () => {
  const active = {...m,state:1,proposal_time:time,proposed_outcome:1,proposer:'keeper'};
  const end = time+m.dispute_window;
  assert.equal(shouldChallenge(active,0,'watcher',end-1),true);
  assert.equal(shouldChallenge(active,0,'keeper',end-1),false);
  assert.equal(shouldChallenge(active,0,'watcher',end),false);
  assert.equal(shouldChallenge(active,1,'watcher',end-1),false);
  assert.equal(finalizable(active,end-1),false);
  assert.equal(finalizable(active,end),true);
  assert.equal(finalizable({...active,state:2},end),false);
});

test('a watcher can report missing or false evidence without relying on its stated answer',async()=>{
  const {inspectEvidence,saveBytes} = await import('../evidence-files.js');
  const {mkdtemp} = await import('node:fs/promises');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const root = await mkdtemp(join(tmpdir(),'valantyr-review-'));
  const p = proposal(m,feed,obs,'keeper',demo);
  const market = onChain(p);
  await assert.rejects(inspectEvidence(market,feed,obs,root),{code:'ENOENT'});
  const expected = evaluatePrice(market,feed,obs);
  assert.equal(shouldChallenge({...market,state:1,proposal_time:time},expected,'watcher',time+1),true);
  await saveBytes('evidence',p.bytes,root);
  const result=await inspectEvidence(market,feed,obs,root);
  assert.equal(result.integrity,true);
  assert.equal(result.agrees,false);
  await assert.rejects(inspectEvidence(market,feed,{...obs,price:obs.price+1n},root),/differs/);
});
