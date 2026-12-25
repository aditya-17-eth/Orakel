import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createHash } from "node:crypto";
import { checkRecord, exactUnits } from "../src/lib/record.ts";

const bytes = file => new Uint8Array(readFileSync(new URL("../../docs/valantyr/12-validation/"+file,import.meta.url))).buffer;
const parse = data => JSON.parse(new TextDecoder().decode(data));
const encode = obj => new TextEncoder().encode(JSON.stringify(obj)).buffer;
const hash = bytes => createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
const run = parse(bytes("runs/p1.json"));
function example(market) {
  const rules = bytes("criteria/"+market.criteria_ref.slice(7)+".json");
  const evidence = bytes("evidence/"+market.evidence_hash+".json");
  const m = {id:market.id,contract:run.contract,oracle:run.feed.oracle,proposer:run.accounts.keeper,
    criteria:market.criteria_ref.slice(7),evidence:market.evidence_hash,proposed:market.review.proposed,
    settled:market.review.settled,price:parse(evidence).raw_price,observed:market.resolve_time,
    threshold:parse(rules).threshold_usd,decimals:run.feed.decimals};
  return {rules,evidence,m};
}

test("both P1 records preserve independent file and outcome checks", async()=>{
  for(const [name,market] of Object.entries(run.markets)) {
    const {rules,evidence,m}=example(market);
    assert.equal(exactUnits(m.price,m.decimals),"45285.43310216121470");
    assert.equal(exactUnits("991",7),"0.0000991");
    assert.deepEqual(await checkRecord(m,rules,evidence), {
      expected:"YES",proposalMatches:name==="honest",settlementMatches:true
    });
    await assert.rejects(checkRecord({...m,id:2},rules,evidence));
    await assert.rejects(checkRecord({...m,contract:"other"},rules,evidence));
    await assert.rejects(checkRecord(m,rules.slice(0,-1),evidence));
    await assert.rejects(checkRecord(m,rules,evidence.slice(0,-1)));
  }
});

test("equality and one integer unit below it are distinct even above safe Number range",async()=>{
  const {rules,evidence,m}=example(run.markets.challenge);
  for (const delta of [0n,-1n]){
    const price=String(BigInt(m.threshold)*10n**BigInt(m.decimals)+delta);
    const e=encode({...parse(evidence),raw_price:price});
    const result=await checkRecord({...m,price,evidence:hash(e)},rules,e);
    assert.equal(result.expected,delta===0n?"YES":"NO");
  }
  const stale=encode({...parse(evidence),observed_at:m.observed-300});
  await assert.rejects(checkRecord({...m,evidence:hash(stale)},rules,stale));
});
