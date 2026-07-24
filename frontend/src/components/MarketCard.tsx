"use client";

import Link from "next/link";
import { ParsedMarket, MarketState } from "@/lib/types";
import { yesPriceBps } from "@/lib/contract";
import { cents, shortDate } from "@/lib/format";
import { CategoryChip, StatusBadge, SplitBar } from "@/components/market/primitives";

export function MarketCard({ market }: { market: ParsedMarket }) {
  const yes = yesPriceBps(market) / 10000;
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
