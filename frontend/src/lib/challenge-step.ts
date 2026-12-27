// Timeline timestamps are milliseconds. The market stores its window in seconds.
export function challengeStep(
  disputed: boolean,
  resolved: boolean,
  proposalMs: number | null,
  windowSeconds: number,
  disputeMs?: number | null,
) {
  if (disputed) {
    return { label: "Disputed", reached: true, dominant: true, ts: disputeMs ?? null };
  }
  const end = proposalMs && proposalMs > 0 ? proposalMs + windowSeconds * 1000 : null;
  return {
    label: resolved ? "Dispute window closed" : "Dispute window",
    reached: resolved,
    dominant: false,
    ts: resolved && end && Number.isSafeInteger(end) ? end : null,
  };
}
