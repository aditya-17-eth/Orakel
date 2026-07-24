// Single source of truth for the on-testnet adversarial run (market 2, LIE_MODE).
//
// The canonical file lives at repo-root `docs/adversarial-run.json` so it can be
// edited without touching the frontend. Both the whitepaper's Section 4 and the
// landing page's "proof" beat read from here — nothing about the run is written
// twice or hardcoded in prose.
//
// The user fills in the runtime values (tx hashes, close times, amounts). Until
// then they are the literal string "TODO"; callers must render a visible marker
// for any pending field rather than hiding it or inventing a value. The dispute
// delay is always computed from the two closedAt timestamps — never read from the
// stored `disputeDelaySeconds` field (which exists only to match the file shape).
//
// This module holds only types + pure helpers so it is safe on the client. The
// JSON itself lives outside `frontend/` (Turbopack can't bundle it), so it is
// read via fs in `adversarial-run.server.ts` and reaches the client landing page
// through the `/api/adversarial-run` route.

export type RunOutcome = "YES" | "NO" | "VOID";

export interface RunLeg {
  txHash: string;
  closedAt: string;
  outcome: RunOutcome | string;
  actor: string;
}

export interface AdversarialRun {
  marketId: number;
  date: string;
  propose: RunLeg;
  dispute: RunLeg;
  resolve: RunLeg;
  /** Present in the file for shape parity; never read for display — see disputeDelaySeconds(). */
  disputeDelaySeconds: number | string;
  keeperBondForfeited: number | string;
  watcherPayout: number | string;
}

/** A field the user hasn't filled in yet. Callers show a visible marker for these. */
export function isPending(value: unknown): boolean {
  return value == null || value === "" || value === "TODO";
}

/**
 * Dispute delay in seconds, computed from the propose and dispute close times.
 * Returns null when either timestamp is still pending (or unparseable) so the
 * caller can render the unfilled marker instead of a fabricated number.
 */
export function disputeDelaySeconds(run: AdversarialRun): number | null {
  const proposedAt = run.propose.closedAt;
  const disputedAt = run.dispute.closedAt;
  if (isPending(proposedAt) || isPending(disputedAt)) return null;

  const proposedMs = Date.parse(proposedAt);
  const disputedMs = Date.parse(disputedAt);
  if (!Number.isFinite(proposedMs) || !Number.isFinite(disputedMs)) return null;

  return Math.max(0, Math.round((disputedMs - proposedMs) / 1000));
}
