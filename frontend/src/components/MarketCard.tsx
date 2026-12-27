"use client";

import Link from "next/link";
import Image from "next/image";
import { displayYesFraction } from "@/lib/contract";
import { cents, dateTime } from "@/lib/format";
import { marketIllustration, marketPhase } from "@/lib/market-browser";
import { ASSET_LABEL } from "@/lib/stellar";
import { MarketState, Outcome, type ParsedMarket } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";

const outcomeLabels = {
  [Outcome.Yes]: "Yes",
  [Outcome.No]: "No",
  [Outcome.Void]: "Void",
};

export function MarketCard({ market, now, compact = false }: { market: ParsedMarket; now: number; compact?: boolean }) {
  const { id, question, category, state, lockTime, proposedOutcome, outcome } = market;
  const phase = marketPhase(market, now);
  const open = phase === "Open";
  const resolved = phase === "Resolved";
  const yesFraction = open ? displayYesFraction(market) : 0;
  const yes = Math.round(yesFraction * 10000) / 100;
  const no = Math.round((1 - yesFraction) * 10000) / 100;
  const href = "/market/" + id;
  const status = state === MarketState.Disputed ? "Disputed"
    : state === MarketState.Proposed ? "Proposed"
    : phase === "In review" ? "Closed" : phase;
  const settlement = proposedOutcome != null && outcome != null && proposedOutcome !== outcome
    ? "Proposal overturned"
    : market.disputer ? "Proposal upheld" : "Finalized without dispute";

  return (
    <article className="flex min-w-0 flex-col gap-3">
      <div className={"flex flex-1 flex-col rounded-lg border bg-card " + (compact ? "min-h-[220px] gap-3 p-4" : "min-h-[280px] gap-4 p-4 sm:p-6")}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="capitalize">
            {category.replaceAll("_", " ") || "General"} / #{id}
          </span>
          <span className="rounded-md border bg-background px-2 py-1 font-bold text-foreground">
            {status}
          </span>
        </div>
        <div className="flex min-w-0 items-start gap-3">
          <Image src={marketIllustration(category, id)} alt="" width={80} height={80}
            className={"size-16 shrink-0 rounded-md object-cover" + (compact ? "" : " sm:size-20")} />
          <h2 className="min-w-0 text-lg font-bold leading-snug">
            <Link href={href} className="hover:underline">{question}</Link>
          </h2>
        </div>

        {open ? (
          <div className="mt-auto space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 font-bold tabular-nums">
              <div className="flex items-baseline gap-2">
                <span className="text-[36px] leading-none tracking-tight">{yes}%</span>
                <span className="text-sm text-brand-link">Yes</span>
              </div>
              <span className="text-sm">No {no}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
              <div className="h-full rounded-full bg-probability" style={{ width: yes + "%" }} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-center text-sm font-bold tabular-nums">
              <Link href={href + "?side=yes"} aria-label={"View Yes for " + question}
                className="flex min-h-11 items-center justify-center rounded-md bg-primary px-2 py-2 text-primary-foreground hover:bg-primary-hover">
                View Yes {cents(yesFraction)}
              </Link>
              <Link href={href + "?side=no"} aria-label={"View No for " + question}
                className="flex min-h-11 items-center justify-center rounded-md border bg-background px-2 py-2 text-foreground hover:border-primary">
                View No {cents(1 - yesFraction)}
              </Link>
            </div>
            <p className="flex flex-wrap justify-between gap-2 text-xs leading-5 text-muted-foreground tabular-nums">
              <span>{market.collateralLocked.toLocaleString("en-US", { maximumFractionDigits: 2 })} {ASSET_LABEL} liquidity</span>
              <span>Closes {dateTime(lockTime)}</span>
            </p>
          </div>
        ) : (
          <div className="mt-auto space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {proposedOutcome != null && (
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  Proposed <span className="rounded-md border bg-background px-2 py-1 font-bold text-foreground">
                    {outcomeLabels[proposedOutcome]}
                  </span>
                </div>
              )}
              {resolved && outcome != null && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  Final <strong className="rounded-md border bg-background px-3 py-1 text-lg">{outcomeLabels[outcome]}</strong>
                </div>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {resolved ? outcome == null ? "Outcome unavailable" : settlement : "Trading closed"}
            </p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-1 text-sm leading-5 text-primary">
        <Link href={href} className="py-2 hover:underline" aria-label={"Market details for " + question}>Market details</Link>
        <span aria-hidden="true" className="text-muted-foreground">/</span>
        <Link href={href + "#resolution-rules"} className="py-2 hover:underline" aria-label={"Resolution rules for " + question}>Resolution rules</Link>
      </div>
    </article>
  );
}

export function MarketCardSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <div className={"flex flex-col rounded-lg border bg-card " + (compact ? "min-h-[220px] gap-3 p-4" : "min-h-[280px] gap-4 p-4 sm:p-6")}>
        <div className="flex justify-between gap-3"><Skeleton className="h-4 w-24"/><Skeleton className="h-6 w-16"/></div>
        <div className="flex gap-3"><Skeleton className="size-16 shrink-0 sm:size-20"/><div className="flex-1 space-y-2"><Skeleton className="h-5 w-full"/><Skeleton className="h-5 w-4/5"/><Skeleton className="h-5 w-3/5"/></div></div>
        <div className="mt-auto space-y-3"><Skeleton className="h-9 w-3/5"/><Skeleton className="h-5 w-4/5"/></div>
      </div>
      <Skeleton className="my-2 h-5 w-48"/>
    </div>
  );
}
