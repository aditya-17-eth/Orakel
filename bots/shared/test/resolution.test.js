import test from 'node:test';
import assert from 'node:assert/strict';
import { Contract, Keypair, xdr } from '@stellar/stellar-sdk';
import { archiveEvent, receiptRecord, verifyProposalEvents, verifyResolution } from '../resolution.js';
import { decodeEvent } from '../events.js';
import { challengeDeadline, finalizable, shouldChallenge } from '../settlement.js';
import { addr, sym, u64, u32 } from '../scval.js';

test('u64 deadline arithmetic preserves the last second without Number rounding', () => {
  const max = (1n<<64n)-1n;
  assert.equal(challengeDeadline(max-900n,900n),max);
  assert.equal(challengeDeadline('1797951392',86400),1798037792n);
  for (const start of [max-899n,Number.MAX_SAFE_INTEGER+1,-1,NaN,1.5,null]) {
    assert.throws(()=>challengeDeadline(start,900));
  }
  const m={state:1,proposal_time:max-900n,dispute_window:900n,proposed_outcome:1,proposer:'other'};
  assert.equal(finalizable(m,max-1n),false);
  assert.equal(shouldChallenge(m,0,'watcher',max-1n),true);
  assert.equal(shouldChallenge(m,0,'watcher',max),false);
  assert.equal(finalizable(m,max),true);
});

test('the legacy numeric event and separate evidence event share one invocation', () => {
  const contract = 'CARA5PS75JBCNKQREP752JZ74X6KNELGCXJMSDT5PJ2YJMGB7K6NTMOT';
  const keeper = Keypair.fromRawEd25519Seed(Buffer.alloc(32,1)).publicKey();
  const hash='ab'.repeat(32);
  const bytes = b => xdr.ScVal.scvBytes(Buffer.from(b,'hex'));
  const base = {ledger:123,txHash:'cd'.repeat(32),contractId:new Contract(contract)};
  const offer = {...base,id:'x',topic:[sym('propose'),u64(7),addr(keeper)],value:u32(1)};
  const proof = {...base,id:'y',topic:[sym('evidence'),u64(7)],value:bytes(hash)};
  assert.equal(decodeEvent(offer).data,1);
  assert.equal(decodeEvent(proof).data,hash);
  const validate = events => verifyProposalEvents(events.map(archiveEvent),contract,
    {hash:base.txHash,ledger:123},{id:7,evidence_hash:hash},keeper,1);
  validate([offer,proof]);
  for (const bad of [{txHash:'unrelated'},{id:'x'},{ledger:124},{value:bytes('00'.repeat(32))},
    {value:bytes('ff'.repeat(31))},{value:bytes('fe'.repeat(32))},
    {topic:[xdr.ScVal.scvString('evidence'),u64(7)]},
    {topic:[sym('evidence'),u64(8)]}]) {
    assert.throws(()=>validate([offer,{...proof,...bad}]));
  }
  assert.throws(()=>validate([offer]));
  assert.throws(()=>validate([{...offer,value:xdr.ScVal.scvVec([u32(1),bytes(hash)])},proof]));
});

test('receipt checks bind both outcomes, addresses, settlement time, ledger and pre-claim LP payout', () => {
  const state={
    accounts:{keeper:'K',watcher:'W',arbiter:'A'},
    tx:{'challenge-propose':{ledger:201,closedAt:'2026-12-22T14:56:32Z'},
      'challenge-dispute':{ledger:202,closedAt:'2026-12-22T14:56:37Z'},
      'challenge-arbitrate':{ledger:203,closedAt:'2026-12-22T14:56:42Z'}},
    markets:{challenge:{id:0,proposal_time:1797951392,dispute_window:900,evidence_hash:'ab'.repeat(32),
      lpRaw:'999999999999999999'}}
  };
  const record={proposed_outcome:1,outcome:0,bond:'100000000',pool_payout_total:'1'};
  const receipt=receiptRecord({market_id:0n,proposed_outcome:1,final_outcome:0,
    evidence_hash:Buffer.alloc(32,0xab),proposer:'K',disputer:'W',arbiter:'A',
    proposal_time:1797951392n,resolved_at:1797951402n,resolution_ledger:203,
    initial_pool_payout:1000000000000000000n,bond:100000000n});
  const m=state.markets.challenge;
  m.receiptBeforeClaims=receipt;
  m.receiptAfterClaims=receipt;
  const verify = value => verifyResolution(state,'challenge',record,value);
  verify(receipt);
  for(const bad of [{market_id:'1'},{arbiter:'rotated'},{disputer:null},{resolved_at:'1797951403'},
    {initial_pool_payout:'1'},{proposed_outcome:0},{final_outcome:1},{resolution_ledger:204},{evidence_hash:'wrong'}]) {
    assert.throws(()=>verify({...receipt,...bad}));
  }
  m.receiptAfterClaims={...receipt,bond:'0'};
  assert.throws(()=>verify(receipt));
});

test('an uncontested receipt needs a full window and no challenger or arbiter', () => {
  const proposal = {ledger:310,closedAt:'2026-12-22T19:41:12Z'};
  const close = {ledger:490,closedAt:'2026-12-22T19:56:12Z'};
  const receipt = {
    market_id:'1', proposed_outcome:0, final_outcome:0, evidence_hash:'ab'.repeat(32),
    proposer:'K', disputer:null, arbiter:null, proposal_time:'1797968472',
    resolved_at:'1797969372', resolution_ledger:490, initial_pool_payout:'12', bond:'100000000',
  };
  const state = {
    accounts:{keeper:'K'}, tx:{'honest-propose':proposal,'honest-finalize':close},
    markets:{honest:{id:1,proposal_time:1797968472,dispute_window:900,evidence_hash:receipt.evidence_hash,
      lpRaw:'11',receiptBeforeClaims:receipt,receiptAfterClaims:receipt}},
  };
  const record = {proposed_outcome:0,outcome:0,bond:'100000000',pool_payout_total:'1'};
  const verify = r => verifyResolution(state,'honest',record,r);
  verify(receipt);
  assert.throws(()=>verify({...receipt,arbiter:'A'}));
  assert.throws(()=>verify({...receipt,disputer:'W'}));
  close.closedAt='2026-12-22T19:56:11Z';
  receipt.resolved_at='1797969371';
  assert.throws(()=>verify(receipt));
});
