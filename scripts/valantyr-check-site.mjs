// Read-only smoke test for the frozen P1 demo. No environment variables or credentials.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const [origin, mode] = process.argv.slice(2);
assert.ok(mode === undefined || mode === "--settled-market-5" || mode === "--judge-market-6", "Unexpected check mode");
const judgeMarket = mode === "--judge-market-6";
const market5 = mode === "--settled-market-5" || judgeMarket;
const site = new URL(origin || "http://127.0.0.1:3681");
assert.ok(site.protocol === "https:" || ["localhost", "127.0.0.1"].includes(site.hostname));
const root = new URL("../docs/valantyr/12-validation/", import.meta.url);
const run = JSON.parse(readFileSync(new URL("runs/p1.json", root)));
const get = async path => {
  const res = await fetch(new URL(path, site), { redirect: "error", signal: AbortSignal.timeout(20000) });
  assert.equal(res.status, 200, path + " returned HTTP " + res.status);
  if (market5 && /^(application\/json|text\/html)/.test(res.headers.get("content-type") ?? "")) {
    const body = await res.clone().text();
    assert.ok(!/\b(?:S[A-Z2-7]{55}|sb_secret_[A-Za-z0-9_-]{20,})\b/.test(body), "Credential pattern in " + path);
  }
  return res;
};
const json = async path => (await get(path)).json();
const counts = market5 ? [9, 8, 12, 9, 5, 12] : [9, 8, 12, 9, 5];
const hashes = new Set();
for (const [id, count] of counts.entries()) {
  const {configured, events} = await json("/api/markets/" + id + "/timeline");
  assert.ok(configured, "No working timeline for market " + id);
  assert.equal(events.length, count, "Event count for market " + id);
  const proposal = events.find(e => e.name === "propose");
  const evidence = events.find(e => e.name === "evidence");
  assert.ok(proposal && evidence && proposal.txHash === evidence.txHash && proposal.ledger === evidence.ledger);
  assert.match(evidence.evidenceHash, /^[a-f0-9]{64}$/);
  const archived = Object.values(run.markets).find(m => Number(m.id) === id);
  if (archived) {
    assert.equal(evidence.evidenceHash, archived.evidence_hash);
    assert.equal(proposal.outcome, archived.review.proposed === "YES" ? 0 : 1);
    const final = events.find(e => e.name === "arb_res" || e.name === "final");
    assert.equal(final?.outcome, archived.review.settled === "YES" ? 0 : 1);
    assert.equal(events.find(e => e.name === "claim")?.amount, Number(archived.claimRaw) / 1e7);
  }
  if (id === 5) {
    assert.equal(proposal.txHash, "010052f50d50252eb7e8e76a487834124eb62cc9774c2ddd995050860b99d6f7");
    assert.equal(evidence.evidenceHash, "2b08ddfc6e98522555afd80df8f829c59b2cc029064812d34462afc2ddc10304");
    assert.equal(proposal.outcome, 0);
    assert.equal(events.find(e => e.name === "final")?.outcome, 0);
    assert.equal(events.find(e => e.name === "claim")?.amount, 4.3852032);
    assert.equal(events.filter(e => e.name === "claim_lp" && e.amount > 0).length, 2);
    assert.equal(events.filter(e => ["liq_add", "liq_rem"].includes(e.name)).length, 2);
  }
  for (const event of events) {
    assert.match(event.txHash, /^[a-f0-9]{64}$/);
    hashes.add(event.txHash);
  }
  const trades = await json("/api/markets/" + id + "/trades?range=ALL");
  assert.ok(trades.configured);
  assert.equal(trades.points.length, events.filter(e => ["buy", "sell"].includes(e.name)).length);
  console.log("Market", id, events.length, "events,", trades.points.length, "trades");
}
assert.equal(hashes.size, market5 ? 49 : 38);
const board = await json("/api/leaderboard");
assert.equal(board.status, "ok");
if (judgeMarket) assert.ok(board.rows.length >= 2);
else assert.equal(board.rows.length, 2);
for (const row of board.rows) {
  const activity = await json("/api/portfolio/" + row.wallet + "/activity");
  assert.ok(activity.configured && activity.activity.length);
}
let files = 0;
for (const kind of ["criteria", "evidence"]) {
  for (const file of readdirSync(new URL(kind + "/", root)).filter(n => /^[a-f0-9]{64}\.json$/.test(n))) {
    const hash = file.slice(0, 64);
    const response = await get("/api/" + kind + "/" + hash);
    assert.equal(createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex"), hash);
    files++;
  }
}
assert.ok(files >= 14, "Missing local evidence or criteria files");
console.log(site.origin, hashes.size, "transactions,", board.rows.length, "ranked accounts with activity,", files, "verified files");
if (market5) {
  const faucet = await json("/api/faucet");
  assert.equal(faucet.configured, true, "The testnet faucet is unavailable");
  assert.equal(Number(faucet.amount), 25);
  for (const path of ["/", "/markets", "/market/5", "/portfolio", "/leaderboard", "/profile", "/faucet", "/market-art/hero.webp"]) {
    await get(path);
  }
  console.log("The testnet faucet and release pages are available");
}
if (judgeMarket) {
  const expectedCreation = {
    6: "5c0322e4afc5ed5ea71bdd4e667e1d2417263a2aad289919d6e7df35766e3e2c",
    7: "b9804d660535b9f4acdf1debf6e3d0f5d29ce779c80eafe0bd82ddaf4612d66a",
    8: "81aace8eb6bd55c469a976216aed33cd255041f317597455366485ddd1c86afd",
  };
  for (const file of readdirSync(new URL("listings/", root)).filter(name => /^[a-f0-9]{64}\.json$/.test(name))) {
    const listing = JSON.parse(readFileSync(new URL("listings/" + file, root)));
    const id = listing.market_id;
    assert.equal(listing.criteria_ref, "sha256:" + file.slice(0, -5));
    const { configured, events } = await json("/api/markets/" + id + "/timeline");
    assert.ok(configured, "No configured timeline for market " + id);
    const creation = events.find(event => event.name === "mkt_new");
    assert.ok(creation, "Missing creation event for market " + id);
    if (Object.hasOwn(expectedCreation, id)) assert.equal(creation.txHash, expectedCreation[id]);
    assert.equal(creation.amount, Number(listing.liquidity) / 1e7);
    const trades = await json("/api/markets/" + id + "/trades?range=ALL");
    assert.ok(trades.configured);
    assert.equal(trades.points.length, events.filter(event => ["buy", "sell"].includes(event.name)).length);
    await get("/market/" + id);
    console.log("Market", id, "creation, trading history and public rule verified");
  }
}
