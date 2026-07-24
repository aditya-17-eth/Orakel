import fs from "node:fs";
import path from "node:path";
import type { AdversarialRun } from "./adversarial-run";

// Reads the canonical run file at repo-root `docs/adversarial-run.json`. Next
// runs with cwd = the `frontend/` dir, so the file sits one level up. Read fresh
// each call so editing the file is reflected without a rebuild in dev.
export function loadAdversarialRun(): AdversarialRun {
  const file = path.join(process.cwd(), "..", "docs", "adversarial-run.json");
  return JSON.parse(fs.readFileSync(file, "utf8")) as AdversarialRun;
}
