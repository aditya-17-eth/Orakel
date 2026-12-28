// Verify public record bytes and references without a wallet, RPC or database.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../docs/valantyr/12-validation/", import.meta.url);
const digestName = /^[a-f0-9]{64}\.json$/;
const criteria = new Map();
let evidenceCount = 0;
let listingCount = 0;

function files(kind) {
  return readdirSync(new URL(kind + "/", root)).filter(name => name.endsWith(".json"));
}

function read(kind, name) {
  assert.match(name, digestName, "Invalid " + kind + " filename");
  return readFileSync(new URL(kind + "/" + name, root));
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

for (const name of files("criteria")) {
  const bytes = read("criteria", name);
  const hash = name.slice(0, -5);
  assert.equal(digest(bytes), hash, "Criteria digest mismatch: " + name);
  criteria.set("sha256:" + hash, JSON.parse(bytes));
}

for (const name of files("evidence")) {
  const bytes = read("evidence", name);
  assert.equal(digest(bytes), name.slice(0, -5), "Evidence digest mismatch: " + name);
  const evidence = JSON.parse(bytes);
  const rule = criteria.get(evidence.criteria_ref);
  assert.ok(rule, "Missing evidence criteria: " + name);
  assert.deepEqual(evidence.rules, rule, "Evidence rules differ: " + name);
  evidenceCount++;
}

for (const name of files("listings")) {
  const listing = JSON.parse(read("listings", name));
  assert.equal(listing.criteria_ref, "sha256:" + name.slice(0, -5));
  const rule = criteria.get(listing.criteria_ref);
  assert.ok(rule, "Missing listing criteria: " + name);
  for (const field of ["network", "contract", "question", "category", "lock_time", "resolve_time", "dispute_window"]) {
    assert.equal(listing[field], rule[field], "Listing differs on " + field + ": " + name);
  }
  listingCount++;
}

assert.ok(criteria.size && evidenceCount && listingCount, "Public settlement archive is incomplete");
console.log("Verified", criteria.size, "criteria,", evidenceCount, "evidence records and", listingCount, "listings");
