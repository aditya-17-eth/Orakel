import type { ParsedMarket } from "./types";
import type { Settlement } from "./record";

export const phases = ["All", "Open", "In review", "Resolved"] as const;

export function marketCategoryLabel(category: string) {
  const labels: Record<string, string> = {
    crypto_price: "Crypto price",
    forex: "Forex & metals",
    tokenized_stock: "Tokenized stocks",
  };
  return labels[category] ?? (category.replaceAll("_", " ").replace(/^./, c => c.toUpperCase()) || "General");
}

export function marketPhase(m: Pick<ParsedMarket, "state" | "lockTime">, now: number) {
  if (m.state === 3) return "Resolved";
  return m.state === 0 && m.lockTime.getTime() > now ? "Open" : "In review";
}

export function matchesSearch(m: Pick<ParsedMarket, "id" | "category" | "question">, term: string) {
  const query = term.trim().toLowerCase();
  if (/^#\d+$/.test(query)) return m.id === Number(query.slice(1));
  const asset = /^Will XAU\/USD\b/.test(m.question) ? "Gold" : /^Will NVDAX\/USD\b/.test(m.question) ? "Nvidia NVDAx" : "";
  return [m.question, marketCategoryLabel(m.category), m.category.replaceAll("_", " "), asset, String(m.id)]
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

// Artwork represents categories, never a specific event or predicted outcome.
// Unknown categories get the same neutral design treatment automatically.
export function marketIllustration(category: string, id: number): string {
  const normalized = category.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  let illustration: string;

  if (/\b(crypto|cryptocurrency|blockchain|bitcoin|ethereum|defi|web3)\b/.test(normalized)) {
    illustration = id % 2 === 0 ? "crypto-chain" : "crypto-network";
  } else if (/\b(economy|economics|finance|forex|commodity|commodities|stocks?|business|markets)\b/.test(normalized)) {
    illustration = "economy";
  } else if (/\b(sports?|football|soccer|basketball|tennis|cricket|esports|baseball)\b/.test(normalized)) {
    illustration = "sports";
  } else if (/\b(science|technology|tech|space|computing|engineering|ai)\b/.test(normalized)) {
    illustration = "technology";
  } else if (/\b(world|politics|elections?|weather|climate|environment|geography)\b/.test(normalized)) {
    illustration = "world";
  } else {
    illustration = id % 2 === 0 ? "general" : "general-alt";
  }

  return "/market-art/" + illustration + ".webp";
}
