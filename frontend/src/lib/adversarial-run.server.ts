import { CONTRACT_ID, NETWORK, NETWORKS } from "./networks";
import fs from "node:fs";
import path from "node:path";
import type { AdversarialRun } from "./adversarial-run";

// Reads the canonical run file at repo-root `docs/adversarial-run.json`. Next
// runs with cwd = the `frontend/` dir, so the file sits one level up. Read fresh
// each call so editing the file is reflected without a rebuild in dev.
export function loadAdversarialRun(): AdversarialRun | null {
  if (NETWORK !== "testnet" || CONTRACT_ID !== NETWORKS.testnet.contractId) return null;
  const file = path.join(process.cwd(), "..", "docs", "adversarial-run.json");
  try {
    const run = JSON.parse(fs.readFileSync(file, "utf8")) as AdversarialRun;
    return [run.propose, run.dispute, run.resolve].every(
      event => /^[a-f0-9]{64}$/.test(event?.txHash ?? "")
    ) ? run : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
