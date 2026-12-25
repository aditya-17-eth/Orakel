// Replays saved records only. This command cannot deploy or sign.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { plan, timing, verifyFreeze, optimized } from '../bots/shared/full-orbit.js';
const root = fileURLToPath(new URL('../',import.meta.url));
const sourceOnly = process.argv.includes('--source-only');
const hash = verifyFreeze(sourceOnly ? undefined : readFileSync(optimized));
console.log(sourceOnly ? 'Frozen sources match P1' : 'Frozen sources and optimized WASM match P1',hash);
const p1 = JSON.parse(readFileSync(new URL('../docs/valantyr/12-validation/runs/p1.json',import.meta.url)));
const m = timing(plan.observation,p1.feed.retention,p1.feed.resolution);
const stamp = n=>new Date(n*1000).toISOString();
for (const [key,ts] of Object.entries(plan)) console.log(key,key==='window'?ts+' seconds':stamp(ts));
console.log('Projection from the P1 feed. Recheck live retention and proposal time.');
console.log('Earliest challenge cutoff',stamp(m.disputeUntil),'history horizon',stamp(m.historyUntil));
console.log('Hours left at planned challenge',m.challengeMargin/3600,'and archive',m.historyMargin/3600);
console.log('Submission margin in minutes',m.submissionMargin/60);
execFileSync(process.execPath,['bots/shared/scripts/replay.js','p1'],{cwd:root,stdio:'inherit'});
