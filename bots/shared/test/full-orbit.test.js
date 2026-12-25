import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, verifyFreeze, timing, recordingWindow } from '../full-orbit.js';

test('the frozen contract rejects a substitute WASM',()=>{
  assert.match(verifyFreeze(),/^[0-9a-f]{64}$/);
  assert.throws(()=>verifyFreeze(Buffer.from('another build')),/Optimized WASM/);
});

test('overnight margins use observation for history and proposal for challenges',()=>{
  const feed={resolution:300,retention:86400};
  const baseline=recordingWindow(feed,plan.open);
  const late=timing(plan.observation+900,86400,300);
  assert.equal(plan.lock-plan.open,55*60);
  assert.equal(plan.observation-plan.lock,300);
  assert.equal(baseline.challengeMargin,10*3600);
  assert.equal(baseline.historyMargin,7*3600);
  assert.equal(baseline.submissionMargin,1531*60);
  assert.equal(late.disputeUntil,baseline.disputeUntil+900);
  assert.equal(late.historyUntil,baseline.historyUntil);
  assert.throws(()=>timing(plan.observation-1,86400,300));
  assert.throws(()=>recordingWindow(feed,plan.open-1));
  assert.throws(()=>recordingWindow(feed,plan.lock));
  assert.throws(()=>recordingWindow({...feed,retention:17*3600},plan.open));
  assert.throws(()=>recordingWindow({...feed,resolution:60},plan.open));
});
