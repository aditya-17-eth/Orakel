"use client";

import Link from "next/link";
import { ParsedMarket, MarketState, Outcome } from "@/lib/types";
import { yesPriceBps } from "@/lib/contract";
import { cents, shortDate } from "@/lib/format";
import { CategoryChip, StatusBadge, SplitBar } from "@/components/market/primitives";

// Preview price for the card. Open markets show the live AMM price. Resolved
// markets can't (resolve_market zeroes both reserves → a misleading flat 50/50),
// so show the settled outcome as a near-certain 99/1 — the winning side visually
// dominant while keeping a 1% sliver of the losing color so the bar reads as a
// decided market, not an empty pool. Void stays an even 50/50 (pays both sides).
function previewYesFraction(market: ParsedMarket): number {
  if (market.state === MarketState.Resolved) {
    if (market.outcome === Outcome.Yes) return 0.99;
    if (market.outcome === Outcome.No) return 0.01;
    return 0.5; // Void
  }
  return yesPriceBps(market) / 10000;
}

export function MarketCard({ market }: { market: ParsedMarket }) {
  const yes = previewYesFraction(market);
  const showStatus = market.state !== MarketState.Open;

  return (
    <Link
      href={`/market/${market.id}`}
      className="group flex flex-col rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/50"
    >
      <div className="mb-2.5 flex items-center gap-2">
        <CategoryChip category={market.category} />
        {showStatus ? (
          <StatusBadge state={market.state} />
        ) : (
          <span className="font-mono text-[10px] text-dim">
            Closes {shortDate(market.lockTime)}
          </span>
        )}
      </div>

      <div className="mb-3.5 line-clamp-2 min-h-[2.6em] text-[15px] font-semibold leading-snug tracking-[-0.01em]">
        {market.question}
      </div>

      <SplitBar yes={yes} className="mb-3" />

      <div className="mt-auto flex gap-2">
        <div className="flex-1 rounded-md bg-[color:var(--yes)]/12 py-2.5 text-center font-mono text-xs font-semibold text-yes">
          Yes · {cents(yes)}
        </div>
        <div className="flex-1 rounded-md bg-[color:var(--no)]/12 py-2.5 text-center font-mono text-xs font-semibold text-no">
          No · {cents(1 - yes)}
        </div>
      </div>
    </Link>
  );
}
