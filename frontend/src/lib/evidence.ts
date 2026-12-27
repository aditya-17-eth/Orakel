import type { Market, ResolutionReceipt } from "./types";

/** undefined denotes a legacy market. A v1 market has null until proposed. */
export function evidenceDigest(bytes?: Uint8Array | null): string | null | undefined {
  if (bytes == null) return bytes;
  if (bytes.length !== 32 || !bytes.some((byte) => byte !== 0)) return null;
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Compare raw units and the original proposal before rendering a historical receipt. */
export function matchesReceipt(m: Market, r: ResolutionReceipt): boolean {
  const hash = evidenceDigest(m.evidence_hash);
  return !!hash && hash === evidenceDigest(r.evidence_hash)
    && m.id === r.market_id && m.proposer === r.proposer
    && (m.disputer ?? null) === (r.disputer ?? null)
    && !!m.disputer === !!r.arbiter
    && m.proposed_outcome === r.proposed_outcome && m.outcome === r.final_outcome
    && m.proposal_time === r.proposal_time && m.bond === r.bond
    && r.resolved_at >= r.proposal_time + (m.disputer ? 0n : m.dispute_window)
    && r.initial_pool_payout >= m.pool_payout_total && r.resolution_ledger > 0;
}
