import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFileCheckpoint } from '../events.js';
import { calculatePositionMarkValue, calculateClaimablePosition } from '../portfolio.js';
import { saveBytes, recordProposal } from '../evidence-files.js';
import { formatCriteriaLink } from '../timeline.js';
import { digest } from '../settlement.js';

test('restarting an indexer resumes only the right network and contract', async () => {
  const root = await mkdtemp(join(tmpdir(),'valantyr-checkpoint-'));
  const file = join(root,'offset.json');
  const original = createFileCheckpoint(file,'testnet:contract-A');
  assert.equal(original.get(),null);
  original.set('420-9');
  assert.equal(createFileCheckpoint(file,'testnet:contract-A').get(),'420-9');
  assert.equal(createFileCheckpoint(file,'testnet:contract-B').get(),null);
  assert.equal(createFileCheckpoint(file,'mainnet:contract-A').get(),null);
  await writeFile(file,'{');
  assert.equal(original.get(),null);
});

test('evidence storage preserves LF, can retry, rejects corrupt bytes and missing files',async()=>{
  const root=await mkdtemp(join(tmpdir(),'valantyr-evidence-'));
  const bytes=Buffer.from('{"version":1}\n');
  const hash=digest(bytes);
  await assert.rejects(readFile(join(root,'evidence',hash+'.json')), {code:'ENOENT'});
  const file=await saveBytes('evidence',bytes,root);
  assert.equal(await saveBytes('evidence',bytes,root),file);
  assert.deepEqual(await readFile(file),bytes);
  await writeFile(file,Buffer.from('{}'));
  await assert.rejects(saveBytes('evidence',bytes,root));
  await assert.rejects(recordProposal({tx:'not confirmed'},root));
  assert.equal(formatCriteriaLink('sha256:'+hash),'/api/criteria/'+hash);
  assert.equal(formatCriteriaLink('ipfs://abc'),'https://gateway.pinata.cloud/ipfs/abc');
});

test('mark-to-market and actual claims agree after legacy and v1 settlement',()=>{
  for(const [outcome,expected] of [[0,7n],[1,2n],[2,4n]]) {
    assert.equal(calculatePositionMarkValue(7n,2n,4999,outcome),expected);
    assert.equal(calculateClaimablePosition(7n,2n,outcome),expected);
  }
});
