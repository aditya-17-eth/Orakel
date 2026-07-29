"use client";

import Link from "next/link";
import { ArrowUpRight, Bell, BellRing } from "lucide-react";
import { ParsedMarket, MarketState, Outcome } from "@/lib/types";
import { yesPriceBps } from "@/lib/contract";
import { cents, compactUsd, shortDate } from "@/lib/format";
import { CategoryChip, StatusBadge, SplitBar } from "@/components/market/primitives";
import { useWatchlist } from "@/lib/watchlist";
import type { MarketMetric } from "@/lib/market-metrics";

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

export function MarketCard({
  market,
  metric,
}: {
  market: ParsedMarket;
  metric?: MarketMetric;
}) {
  const yes = previewYesFraction(market);
  const showStatus = market.state !== MarketState.Open;
  const { isWatched, toggle } = useWatchlist();
  const watched = isWatched(market.id);

  return (
    <article className="group relative flex h-full min-h-[232px] flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-[border-color,transform,box-shadow] hover:-translate-y-1 hover:border-primary/45 hover:shadow-[0_18px_55px_rgba(0,0,0,0.24)]">
      <button
        type="button"
        aria-label={watched ? "Remove from watchlist" : "Add to watchlist"}
        aria-pressed={watched}
        onClick={() => toggle(market.id)}
        className="absolute right-3.5 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-border-strong bg-background/90 text-dim backdrop-blur transition-colors hover:border-primary/50 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
      >
        {watched ? (
          <BellRing className="h-4 w-4 text-primary" aria-hidden="true" />
        ) : (
          <Bell className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <Link
        href={`/market/${market.id}`}
        className="relative flex h-full flex-1 flex-col p-4 pr-14 focus-visible:ring-2 focus-visible:ring-primary sm:p-5 sm:pr-14"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-36 w-36 rounded-full bg-primary/0 blur-3xl transition-colors duration-300 group-hover:bg-primary/10"
        />
        <div className="relative mb-3 flex items-center gap-2">
          <CategoryChip category={market.category} />
          {showStatus ? (
            <StatusBadge state={market.state} />
          ) : (
            <span className="font-mono text-[10px] text-dim">
              Closes {shortDate(market.lockTime)}
            </span>
          )}
          <ArrowUpRight
            className="ml-auto h-4 w-4 text-dim transition-[color,transform] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
            aria-hidden="true"
          />
        </div>

        <div className="relative mb-4 line-clamp-3 min-h-[3.9em] text-base font-semibold leading-snug tracking-[-0.015em] text-pretty">
          {market.question}
        </div>

        <SplitBar yes={yes} className="relative mb-3" />

        <div className="relative mt-auto flex gap-2">
          <div className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-yes/10 bg-[color:var(--yes)]/10 py-2.5 text-center font-mono text-xs font-semibold text-yes transition-colors group-hover:border-yes/20">
            Yes · {cents(yes)}
          </div>
          <div className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-no/10 bg-[color:var(--no)]/10 py-2.5 text-center font-mono text-xs font-semibold text-no transition-colors group-hover:border-no/20">
            No · {cents(1 - yes)}
          </div>
        </div>
        {metric && (
          <div className="relative mt-3 flex gap-3 font-mono text-[10px] uppercase tracking-wide text-dim">
            <span>{compactUsd(metric.volume)} volume</span>
            <span>{metric.trades} trades</span>
            <span>{metric.traders} traders</span>
          </div>
        )}
      </Link>
    </article>
  );
}
