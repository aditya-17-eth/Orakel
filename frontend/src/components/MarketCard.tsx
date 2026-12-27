"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ParsedMarket, MarketState } from "@/lib/types";
import { displayYesFraction } from "@/lib/contract";
import { cents, shortDate } from "@/lib/format";
import { CategoryChip, StatusBadge, SplitBar, OutcomePill } from "@/components/market/primitives";

export function MarketCard({ market, locked }: { market: ParsedMarket; locked?: boolean }) {
  const yes = displayYesFraction(market);
  const corrected = market.state === MarketState.Resolved && market.proposedOutcome != null &&
    market.proposedOutcome !== market.outcome;
  const showStatus = market.state !== MarketState.Open;

  return (
    <Link
      href={`/market/${market.id}`}
      className="group relative flex h-full min-h-[222px] flex-col overflow-hidden rounded-2xl border border-border bg-surface p-4 transition-[border-color,transform,box-shadow] hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-[0_18px_55px_rgba(16,45,56,0.07)] focus-visible:ring-2 focus-visible:ring-primary sm:p-5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-36 w-36 rounded-full bg-primary/0 blur-3xl transition-colors duration-300 group-hover:bg-primary/10"
      />
      <div className="relative mb-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted-fg">#{market.id}</span>
        <CategoryChip category={market.category} />
        {showStatus ? (
          <StatusBadge state={market.state} />
        ) : locked ? <span className="text-xs text-warning">Locked</span> : (
          <span className="font-mono text-[10px] text-dim">
            Closes {shortDate(market.lockTime)}
          </span>
        )}
        <ArrowUpRight
          className="ml-auto h-4 w-4 text-dim transition-[color,transform] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
          aria-hidden="true"
        />
      </div>

      <div className="relative mb-4 line-clamp-3 text-xl [overflow-wrap:anywhere] font-semibold leading-snug tracking-[-0.015em] text-pretty">
        {market.question}
      </div>

      {market.state === MarketState.Resolved && market.outcome != null ? (
        <div className="mt-auto border-t pt-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-3 text-sm">
            {market.proposedOutcome != null && <>Proposed <OutcomePill outcome={market.proposedOutcome}/><span aria-hidden="true" className="text-muted-fg">→</span></>}
            Final <OutcomePill outcome={market.outcome}/>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
            <span className={corrected ? "text-warning" : "text-muted-fg"}>
              {corrected ? "Proposal overturned" : market.disputer ? "Proposal upheld" : "Uncontested"}
            </span>
            <span className="text-primary group-hover:underline">View settlement</span>
          </div>
        </div>
      ) : <>
      <SplitBar yes={yes} className="relative mb-3" />

      <div className="relative mt-auto flex gap-2">
        <div className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-yes/10 bg-[color:var(--yes)]/10 py-2.5 text-center font-mono text-sm font-semibold text-yes transition-colors group-hover:border-yes/20">
          Yes · {cents(yes)}
        </div>
        <div className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-no/10 bg-[color:var(--no)]/10 py-2.5 text-center font-mono text-sm font-semibold text-no transition-colors group-hover:border-no/20">
          No · {cents(1 - yes)}
        </div>
      </div>
      </>}
    </Link>
  );
}
