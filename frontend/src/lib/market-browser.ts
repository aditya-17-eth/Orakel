import type { ParsedMarket } from "./types";
import type { Settlement } from "./record";

export const phases = ["All", "Open", "In review", "Resolved"] as const;

export function marketPhase(m: Pick<ParsedMarket, "state" | "lockTime">, now: number) {
  if (m.state === 3) return "Resolved";
  return m.state === 0 && m.lockTime.getTime() > now ? "Open" : "In review";
}

export function matchesSearch(m: Pick<ParsedMarket, "id" | "category" | "question">, term: string) {
  const query = term.trim().toLowerCase();
  if (/^#\d+$/.test(query)) return m.id === Number(query.slice(1));
  return [m.question, m.category.replaceAll("_", " "), String(m.id)]
    .some(value => value.toLowerCase().includes(query));
}

export function marketNumber(value: string) {
  const n = Number(value);
  return /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(n) ? n : null;
}

export function matchesArchive(m: ParsedMarket, a: Settlement, contract: string) {
  return a.contract === contract && a.id === m.id && !!m.receipt && !m.receiptMismatch &&
    m.receipt.resolution_ledger === a.ledger && m.evidenceHash === a.evidence &&
    m.criteriaRef === "sha256:" + a.criteria && m.resolveTime.getTime() === a.observed * 1000 &&
    m.outcome === (a.settled === "YES" ? 0 : 1) &&
    m.proposedOutcome === (a.proposed === "YES" ? 0 : 1);
}
