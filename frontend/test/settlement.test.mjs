import assert from "node:assert/strict";
import test from "node:test";
import { formatUnits, parseUnits, minimumOutput } from "../src/lib/trade-quote.ts";
import { readEventHistory } from "../src/lib/event-history.ts";
import { matchesReceipt } from "../src/lib/evidence.ts";
import { downloadRecord } from "../src/lib/download-record.ts";
import { challengeStep } from "../src/lib/challenge-step.ts";

test("market 3 closes the window at ledger proposal time plus 900 seconds", () => {
  const proposed = Date.parse("2026-12-25T13:15:29Z");
  const deadline = Date.parse("2026-12-25T13:30:29Z");
  assert.deepEqual(challengeStep(false, true, proposed, 900), {
    label: "Dispute window closed", reached: true, dominant: false, ts: deadline,
  });
  assert.deepEqual(challengeStep(false, false, proposed, 900), {
    label: "Dispute window", reached: false, dominant: false, ts: null,
  });
  assert.deepEqual(challengeStep(true, true, proposed, 900, proposed + 8000), {
    label: "Disputed", reached: true, dominant: true, ts: proposed + 8000,
  });
  assert.equal(challengeStep(false, true, null, 900).ts, null);
});

test("receipt compares original terms and pre-claim pool without losing raw units", () => {
  const hash = new Uint8Array(32).fill(53);
  const market = { id:0n, proposal_time:100n, proposer:"keeper", proposed_outcome:1,
    outcome:0, disputer:"watcher", evidence_hash:hash, bond:10n, pool_payout_total:4n, dispute_window:900n };
  const receipt = { market_id:0n, proposal_time:100n, proposer:"keeper", proposed_outcome:1,
    final_outcome:0, disputer:"watcher", arbiter:"arbiter", evidence_hash:hash, bond:10n,
    initial_pool_payout:9007199254740993n, resolved_at:101n, resolution_ledger:888 };
  assert.ok(matchesReceipt(market, receipt));
  for (const change of [{market_id:1n}, {arbiter:null}, {final_outcome:1}, {evidence_hash:hash.slice(1)},
      {initial_pool_payout:3n}, {resolved_at:99n}]) {
    assert.equal(matchesReceipt(market,{...receipt,...change}),false);
  }
  const ordinary = {...market, disputer:null, outcome:1};
  const closed = {...receipt, disputer:null, arbiter:null, final_outcome:1};
  assert.equal(matchesReceipt(ordinary,closed),false);
  assert.ok(matchesReceipt(ordinary,{...closed,resolved_at:1000n}));
});

test("preview keeps raw units above Number precision and floors the limit", () => {
  assert.equal(formatUnits(parseUnits("9007199254740993.0000001")), "9007199254740993.0000001");
  for (const value of ["-1", "0", "0.00000001", "1.2.3", "2e1"]) assert.equal(parseUnits(value), null);
  assert.equal(minimumOutput(388232247n, 100), 384349924n);
  assert.equal(minimumOutput(1n, 50), 1n);
  assert.throws(() => minimumOutput(10n, 10000));
});
test("records reject path traversal and absent commitments", async () => {
  assert.equal((await downloadRecord("criteria", "../.env")).status, 400);
  assert.equal((await downloadRecord("evidence", "0".repeat(64))).status, 404);
});

// Emulate a server cap lower than the client limit and a busy ledger.
function database(fail = false) {
  const events = Array.from({length:5006}, (_, i) => ({
    contract_id:"C", name:"buy", topics:["buy", i < 5001 ? "100" : "1", i < 5001 ? "other" : "G"],
    ledger:Math.floor(i/4), event_id:String(i).padStart(5,"0"),
  }));
  return {from() {
    let data = events, count, dir, page = false;
    return {
      select(){ return this; },
      eq(k,v) {
        data = data.filter(r => (k.startsWith("topics") ? r.topics[Number(k.slice(-1))] : r[k]) === v);
        return this;
      },
      in(k,values){ data = data.filter(r => values.includes(r[k])); return this; },
      order(k,{ascending}) {dir = ascending ? 1 : -1; return this;},
      limit(n){assert.equal(n,500); return this;},
      or(expr) {
        page = true;
        const [,op,ledger,id] = /^ledger\.(gt|lt)\.(\d+),and\(ledger\.eq\.\2,event_id\.\1\."(\d+)"\)$/.exec(expr);
        assert.equal(op,dir===1?"gt":"lt");
        data = data.filter(r => ((r.ledger-Number(ledger)) || r.event_id.localeCompare(id))*dir > 0);
        return this;
      },
      then(resolve) {
        count = data.length;
        resolve(page && fail ? {error:"network"} : {data:(dir===1?data:data.slice().reverse()).slice(0,2),count});
      }
    };
  }};
}
test("filter first, keep ledger ties and fail closed on interrupted pagination", async () => {
  const expected = ["05001","05002","05003","05004","05005"];
  const load = (scope, fail) => readEventHistory(database(fail),"C",["buy"],scope);
  assert.deepEqual((await load({marketId:"1"})).map(r=>r.event_id),expected);
  assert.deepEqual((await load({wallet:"G"})).map(r=>r.event_id),expected.reverse());
  assert.equal(await load({marketId:"1"}, true), null);
});
