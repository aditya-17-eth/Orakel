export type Decision = "YES" | "NO";
export type Settlement = {
  contract: string;
  id: number;
  evidence: string;
  criteria: string;
  oracle: string;
  proposer: string;
  proposed: Decision;
  settled: Decision;
  observed: number;
  decimals: number;
  threshold: string;
  price: string;
  ledger: number;
  claim: string;
  challenged: boolean;
  actions: { label: string; hash: string; time: string }[];
};

export function exactUnits(raw: string, scale: number) {
  const digits = raw.padStart(scale + 1, "0");
  return scale ? digits.slice(0, -scale) + "." + digits.slice(-scale) : digits;
}

// A local file check against the published testnet archive, independent of the wallet.
export async function checkRecord(m: Settlement, rules: ArrayBuffer, evidence: ArrayBuffer) {
  const hash = async (data: ArrayBuffer) =>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
      (n) => n.toString(16).padStart(2, "0")).join("");
  if (await hash(rules) !== m.criteria || await hash(evidence) !== m.evidence) {
    throw new Error("The files differ from the archived commitments.");
  }
  const decode = (bytes: ArrayBuffer) => JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(bytes));
  const r = decode(rules), e = decode(evidence);
  if (e.version !== 1 || r.version !== 1 || r.network !== "testnet" || r.contract !== m.contract ||
      e.market_id !== String(m.id) || e.proposer !== m.proposer ||
      e.criteria_ref !== "sha256:" + m.criteria || JSON.stringify(e.rules) !== JSON.stringify(r) ||
      r.asset !== "BTC" || r.comparator !== "gte" || r.sampling !== "exact" ||
      r.oracle !== m.oracle || r.decimals !== m.decimals || r.threshold_usd !== m.threshold ||
      e.observed_at !== m.observed || r.resolve_time !== m.observed ||
      r.resolution !== 300 || m.observed % 300 !== 0 || !Number.isInteger(r.decimals) ||
      r.decimals < 0 || r.decimals > 38 || !/^[1-9]\d*$/.test(r.threshold_usd) ||
      !/^[1-9]\d*$/.test(e.raw_price) || e.raw_price !== m.price ||
      e.proposed_outcome !== (m.proposed === "YES" ? 0 : 1)) {
    throw new Error("The rule, observation or proposal does not match this market.");
  }
  const expected: Decision = BigInt(e.raw_price) >= BigInt(r.threshold_usd) * 10n ** BigInt(r.decimals)
    ? "YES" : "NO";
  return { expected, proposalMatches: m.proposed === expected, settlementMatches: m.settled === expected };
}
