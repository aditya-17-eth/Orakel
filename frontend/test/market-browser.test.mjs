import { listingProblem } from "../src/lib/listing.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { marketIllustration, marketPhase, matchesArchive, matchesSearch, marketNumber } from "../src/lib/market-browser.ts";
import { formatUnits, poolShare, positionPayout } from "../src/lib/trade-quote.ts";

const p1 = JSON.parse(readFileSync(new URL("../../docs/valantyr/12-validation/runs/p1.json", import.meta.url)));
const legacy = "CCSSW2PLSWIF67GPHUUK64LBSPAPVL3PZH2OEZWCCQIGUUN475ZH55UY";

test("plain testnet starts on P1, explicit legacy and mainnet selections survive", async () => {
  const before = { ...process.env };
  try {
    delete process.env.NEXT_PUBLIC_ORAKEL_CONTRACT_ID;
    delete process.env.NEXT_PUBLIC_STELLAR_NETWORK;
    const fresh = await import("../src/lib/networks.ts?fresh");
    assert.equal(fresh.CONTRACT_ID, p1.contract);
    assert.equal(fresh.P1.token, p1.token);
    assert.equal(fresh.P1.admin, p1.accounts.admin);
    process.env.NEXT_PUBLIC_ORAKEL_CONTRACT_ID = legacy;
    const old = await import("../src/lib/networks.ts?legacy");
    assert.equal(old.IS_P1, false);
    assert.equal(old.CONTRACT_ID, legacy);
    delete process.env.NEXT_PUBLIC_ORAKEL_CONTRACT_ID;
    process.env.NEXT_PUBLIC_STELLAR_NETWORK = "mainnet";
    const main = await import("../src/lib/networks.ts?main");
    assert.equal(main.IS_P1, false);
    assert.equal(main.CONTRACT_ID, main.NETWORKS.mainnet.contractId);
  } finally {
    for (const name of ["NEXT_PUBLIC_ORAKEL_CONTRACT_ID", "NEXT_PUBLIC_STELLAR_NETWORK"]) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
  }
});

test("market IDs reject aliases, unsafe integers and negative IDs", () => {
  assert.equal(marketNumber("0"), 0);
  for (const bad of [" ", "-1", "01", "0x1", "1e3", "1.1", "9007199254740992"]) assert.equal(marketNumber(bad), null);
});

test("discovery separates an exact ID from text and hides locked markets from open", () => {
  const m = { ...p1.markets.honest, state: 0, lockTime: new Date(1000) };
  assert.equal(matchesSearch(m, "#1"), true);
  assert.equal(matchesSearch({...m, id: 10}, "#1"), false);
  assert.equal(matchesSearch(m, " btc/USD "), true);
  assert.equal(matchesSearch(m, "crypto price"), true);
  assert.equal(marketPhase(m, 999), "Open");
  assert.equal(marketPhase(m, 1000), "In review");
  assert.equal(marketPhase({...m, state: 2}, 999), "In review");
  assert.equal(marketPhase({...m, state: 3}, 999), "Resolved");
});

for (const [name, m] of Object.entries(p1.markets)) {
  test(name + " requires a matched receipt before showing archive actions", () => {
    const receipt = m.receiptAfterClaims;
    const live = {id:m.id, receipt, evidenceHash:m.evidence_hash, criteriaRef:m.criteria_ref,
      resolveTime:new Date(m.resolve_time*1000), outcome:receipt.final_outcome, proposedOutcome:receipt.proposed_outcome};
    const record = {id:m.id, contract:p1.contract, ledger:receipt.resolution_ledger,
      evidence:m.evidence_hash, criteria:m.criteria_ref.slice(7), observed:m.resolve_time,
      settled:m.review.settled, proposed:m.review.proposed};
    assert.ok(matchesArchive(live, record, p1.contract));
    assert.equal(matchesArchive(live, record, legacy), false);
    for (const patch of [{id:9}, {receipt:undefined}, {receiptMismatch:true}, {evidenceHash:"0".repeat(64)},
      {receipt:{resolution_ledger:0}}, {criteriaRef:"old"}, {resolveTime:new Date(0)}, {outcome:2}, {proposedOutcome:2}]) {
      assert.equal(matchesArchive({...live, ...patch}, record, p1.contract), false);
    }
  });
}

test("payout previews preserve raw units and always floor VOID and LP division", () => {
  const big = 100000000000000003n;
  assert.equal(positionPayout(big, 2n, 0), big);
  assert.equal(positionPayout(big, 2n, 1), 2n);
  assert.equal(positionPayout(3n, 2n, 2), 2n);
  assert.equal(formatUnits(positionPayout(1n, 0n, 2)), "0");
  assert.equal(poolShare(big, 1n, 2n), 50000000000000001n);
  assert.equal(poolShare(big, 0n, 0n), null);
  assert.equal(poolShare(big, 3n, 2n), null);
});


test("P1 listing checks match archived questions and reject malformed timing and criteria", () => {
  for (const m of Object.values(p1.markets)) {
    const form = {question:m.question, category:m.category, criteriaRef:m.criteria_ref,
      lock:m.lock_time, observation:m.resolve_time, seconds:m.dispute_window,
      stake:1n, deposit:1n, cap:0n};
    assert.equal(listingProblem(form, true), "");
    for (const patch of [{criteriaRef:"ipfs://legacy"}, {observation:form.observation+1},
      {observation:form.observation+300}, {seconds:899}, {lock:form.observation+1},
      {cap:null}, {deposit:null}, {question:form.question.replace("BTC","B")}]) {
      assert.ok(listingProblem({...form,...patch}, true));
    }
    assert.equal(listingProblem({...form, category:"football", question:"Legacy?", criteriaRef:"ipfs://legacy"}, false), "");
  }
});

test("market artwork covers known categories and falls back for arbitrary ones", () => {
  const cases = [
    ["crypto_price", 0, "crypto-chain"],
    ["CRYPTO-PRICE", 1, "crypto-network"],
    ["forex", 2, "economy"],
    ["football", 3, "sports"],
    ["space & technology", 4, "technology"],
    ["weather", 5, "world"],
    ["unlisted category", 6, "general"],
    ["", 7, "general-alt"],
  ];
  for (const [category, id, name] of cases) {
    const path = marketIllustration(category, id);
    assert.equal(path, "/market-art/" + name + ".webp");
    assert.ok(readFileSync(new URL("../public" + path, import.meta.url)).length > 0);
  }
});
