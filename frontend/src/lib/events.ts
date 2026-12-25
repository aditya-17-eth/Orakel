/**
 * Shared shapes and decoders for the Orakel event log.
 *
 * The indexer writes every contract event into a single Supabase table,
 * `public.contract_events`, with `topics` and `data` stored as JSONB arrays of
 * `scValToNative`-decoded values. i128/u64 values are serialised as strings.
 *
 * Event tuples (from contracts/.../src/lib.rs):
 *   buy   topics:[ "buy",  market_id, from ]  data:[ buy_yes,  amount_in, shares_out ]
 *   sell  topics:[ "sell", market_id, from ]  data:[ sell_yes, shares_in, payout    ]
 * Lifecycle events (propose/dispute/final/arb_res/…) carry their own tuples and
 * are surfaced verbatim to the resolution timeline.
 */

export const USDC_DECIMALS = 7;
export const USDC_SCALE = 10 ** USDC_DECIMALS;

export interface ContractEventRow {
  name: string;
  topics: unknown[];
  data: unknown;
  tx_hash: string | null;
  ledger: number;
  ledger_closed_at: string | null;
}

export const TRADE_NAMES = ["buy", "sell"] as const;
export const LIFECYCLE_NAMES = [
  "mkt_new",
  "buy",
  "sell",
  "liq_add",
  "liq_rem",
  "propose",
  "evidence",
  "dispute",
  "final",
  "arb_res",
  "claim",
  "claim_lp",
] as const;
export const ACTIVITY_NAMES = [
  "buy",
  "sell",
  "liq_add",
  "liq_rem",
  "claim",
  "claim_lp",
] as const;

// ── coercers (tolerant of string | number | bigint) ──────────────
export function asBig(v: unknown): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number") return BigInt(Math.trunc(v));
  if (typeof v === "string" && v.trim() !== "") {
    try {
      return BigInt(v);
    } catch {
      return 0n;
    }
  }
  return 0n;
}

export function asBool(v: unknown): boolean {
  return v === true || v === "true" || v === 1 || v === "1";
}

export function asText(v: unknown): string {
  return v == null ? "" : String(v);
}

export function usdc(base: bigint): number {
  return Number(base) / USDC_SCALE;
}

/** market_id of an event (topics[1]), as a string for robust comparison. */
export function eventMarketId(row: ContractEventRow): string {
  return asText(row.topics?.[1]);
}

/** wallet address of an event (topics[2]). */
export function eventWallet(row: ContractEventRow): string {
  return asText(row.topics?.[2]);
}

// ── derived trade / price points ─────────────────────────────────
export interface PricePoint {
  /** epoch milliseconds */
  t: number;
  /** derived YES probability in [0,1] */
  yes: number;
  /** trade notional in USDC */
  volume: number;
  side: "yes" | "no";
  action: "buy" | "sell";
  txHash: string | null;
}

/**
 * Derive an effective YES probability and USDC volume from a buy/sell row.
 * Price = collateral/shares (same 7-decimal scale, so the ratio is unitless
 * and already in ~[0,1]). NO-side prices are mirrored into YES probability.
 */
export function tradeToPoint(row: ContractEventRow): PricePoint | null {
  const data = row.data as unknown[];
  if (!Array.isArray(data) || data.length < 3) return null;
  const t = row.ledger_closed_at ? Date.parse(row.ledger_closed_at) : NaN;
  if (Number.isNaN(t)) return null;

  const isYesFlag = asBool(data[0]);

  if (row.name === "buy") {
    const amountIn = asBig(data[1]); // collateral in
    const sharesOut = asBig(data[2]); // shares received
    if (sharesOut === 0n) return null;
    const price = Number(amountIn) / Number(sharesOut); // per-share, ~[0,1]
    return {
      t,
      yes: clamp01(isYesFlag ? price : 1 - price),
      volume: usdc(amountIn),
      side: isYesFlag ? "yes" : "no",
      action: "buy",
      txHash: row.tx_hash,
    };
  }

  if (row.name === "sell") {
    const sharesIn = asBig(data[1]); // shares sold
    const payout = asBig(data[2]); // collateral out
    if (sharesIn === 0n) return null;
    const price = Number(payout) / Number(sharesIn);
    return {
      t,
      yes: clamp01(isYesFlag ? price : 1 - price),
      volume: usdc(payout),
      side: isYesFlag ? "yes" : "no",
      action: "sell",
      txHash: row.tx_hash,
    };
  }

  return null;
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0.5;
  return Math.max(0, Math.min(1, x));
}

// liq_rem reports LP units burned. Any fee actually paid is a separate
// token transfer, which a market-only event stream cannot reconstruct.
export function activityUnits(name: string, data: unknown) {
  const tuple = Array.isArray(data) ? data : [];
  if (name === "buy" || name === "sell") {
    const buying = name === "buy";
    return {
      side: asBool(tuple[0]) ? "yes" as const : "no" as const,
      amount: usdc(asBig(tuple[buying ? 1 : 2])),
      shares: usdc(asBig(tuple[buying ? 2 : 1])),
    };
  }
  if (name === "liq_rem") return {side: null, amount: null, shares: usdc(asBig(data))};
  const collateral = ["claim", "claim_lp", "liq_add"].includes(name);
  return {side: null, amount: collateral ? usdc(asBig(data)) : null, shares: null};
}

export function indexedFlow(rows: { ts: number | null; name: string; amount: number | null }[]) {
  let raw = 0n;
  const points: { t: number; cum: number }[] = [];
  for (const row of [...rows].reverse().sort((a,b) => (a.ts ?? 0) - (b.ts ?? 0))) {
    if (row.ts == null || row.amount == null || row.name === "liq_rem") continue;
    const sign = row.name === "buy" || row.name === "liq_add" ? -1n : 1n;
    raw += sign * BigInt(Math.round(row.amount * USDC_SCALE));
    points.push({t: row.ts, cum: usdc(raw)});
  }
  return points;
}

// The contract's spent counter enforces a cumulative buy cap. Sales never
// decrease it. Estimate the remaining weighted-average cost per outcome only
// when the index reconciles to both balances and lifetime spend.
type BasisRow = {
  name: string;
  side: "yes" | "no" | null;
  amount: number | null;
  shares: number | null;
};

function rawUnits(value: number | null) {
  if (value == null || value < 0) return null;
  const scaled = Math.round(value * USDC_SCALE);
  return Number.isSafeInteger(scaled) ? BigInt(scaled) : null;
}

export function estimateBasis(
  position: { yes: bigint; no: bigint; spent: number },
  newestFirst: BasisRow[],
): number | null {
  const book = { yes: {qty: 0n, cost: 0n}, no: {qty: 0n, cost: 0n} };
  let spent = 0n;
  for (const row of [...newestFirst].reverse()) {
    // LP operations can credit one or both outcomes without a trade price.
    if (row.name === "liq_add" || row.name === "liq_rem") return null;
    if (row.name !== "buy" && row.name !== "sell") continue;
    const qty = rawUnits(row.shares);
    const value = rawUnits(row.amount);
    if (!row.side || !qty || value == null) return null;
    const side = book[row.side];
    if (row.name === "buy") {
      side.qty += qty;
      side.cost += value;
      spent += value;
    } else {
      if (qty > side.qty) return null;
      const left = side.qty - qty;
      side.cost = (side.cost * left + side.qty / 2n) / side.qty;
      side.qty = left;
    }
  }
  if (spent !== rawUnits(position.spent) ||
      position.yes !== book.yes.qty || position.no !== book.no.qty) return null;
  return usdc(book.yes.cost + book.no.cost);
}
