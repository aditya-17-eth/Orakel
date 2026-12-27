import { readFileSync } from "node:fs";
import path from "node:path";
import { CONTRACT_ID, NETWORK } from "@/lib/networks";
import type { Settlement } from "@/lib/record";

const actions = [
  ["create", "Create market"], ["buy-yes", "Buy YES"], ["buy-no", "Buy NO"],
  ["propose", "Propose"], ["dispute", "Challenge"], ["arbitrate", "Arbitrate"],
  ["finalize", "Finalize"], ["claim", "Trader claim"], ["lp", "LP claim"],
] as const;

// Read only named, replayed public runs at build time. Never expose account credentials.
function records(run: "p1" | "full-orbit"): Settlement[] {
  const root = path.join(process.cwd(), "..", "docs", "valantyr", "12-validation");
  const read = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8"));
  const r = read("runs/" + run + ".json");
  const audit = read("runs/" + run + ".audit.json");
  if (r.contract !== audit.contract || r.network !== "testnet" || r.settlementVersion !== "p1") {
    throw Error("Unexpected settlement archive");
  }
  return Object.keys(r.markets).map(key => {
    const m = r.markets[key], a = audit.markets[key];
    if (!m.receiptAfterClaims || a.resolution.evidence_hash !== m.evidence_hash ||
        !/^[a-f0-9]{64}$/.test(m.evidence_hash)) throw Error("Missing settlement receipt");
    const e = read("evidence/" + m.evidence_hash + ".json");
    return {
      contract:r.contract, id:m.id, evidence:m.evidence_hash, criteria:m.criteria_ref.slice(7),
      oracle:r.feed.oracle, proposer:r.accounts.keeper, proposed:m.review.proposed,
      settled:m.review.settled, observed:m.resolve_time, decimals:r.feed.decimals,
      threshold:e.rules.threshold_usd, price:a.observation.price,
      ledger:a.resolution.resolution_ledger, claim:m.claimRaw, challenged:!!a.resolution.disputer,
      actions:actions.flatMap(([step,label]) => {
        const tx = r.tx[key + "-" + step];
        return tx ? [{label,hash:tx.hash,time:tx.closedAt}] : [];
      }),
    };
  });
}

export function archive() {
  return records(process.env.VALANTYR_REPLAY_RUN === "full-orbit" ? "full-orbit" : "p1");
}

export function activeRecords() {
  return NETWORK === "testnet" ? archive().filter(m => m.contract === CONTRACT_ID) : [];
}
