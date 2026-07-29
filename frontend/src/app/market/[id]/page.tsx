"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getMarket, getUserPosition, displayYesFraction } from "@/lib/contract";
import { fetchMarketMetrics, fetchTrades } from "@/lib/api";
import { ParsedMarket, ParsedPosition, MarketState } from "@/lib/types";
import type { MarketMetric } from "@/lib/market-metrics";
import { useWallet } from "@/components/WalletProvider";
import { MarketCharts } from "@/components/market/MarketCharts";
import { ResolutionTimeline } from "@/components/market/ResolutionTimeline";
import { CriteriaPanel } from "@/components/market/CriteriaPanel";
import { MarketActions } from "@/components/market/MarketActions";
import { TradePanel } from "@/components/TradePanel";
import { ClaimPanel } from "@/components/ClaimPanel";
import { LiquidityPanel } from "@/components/LiquidityPanel";
import {
  CategoryChip,
  StatusBadge,
  OutcomePill,
} from "@/components/market/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { cents, compactUsd, dateTime, usd } from "@/lib/format";

export default function MarketDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { address, connected } = useWallet();

  const [market, setMarket] = useState<ParsedMarket | null>(null);
  const [loading, setLoading] = useState(true);
  const [volume, setVolume] = useState<number | null>(null);
  const [metric, setMetric] = useState<MarketMetric | null>(null);
  const [position, setPosition] = useState<ParsedPosition | null>(null);

  const load = useCallback(async () => {
    const m = await getMarket(id);
    setMarket(m);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    Promise.all([fetchTrades(id, "ALL"), fetchMarketMetrics()])
      .then(([trades, allMetrics]) => {
        setVolume(trades.configured ? trades.totalVolume : null);
        setMetric(
          allMetrics.metrics.find((candidate) => candidate.marketId === id) ??
            null
        );
      })
      .catch(() => {
        setVolume(null);
        setMetric(null);
      });
  }, [id]);

  const loadPosition = useCallback(async () => {
    if (connected && address) {
      const p = await getUserPosition(id, address).catch(() => null);
      setPosition(p);
    } else {
      setPosition(null);
    }
  }, [id, address, connected]);

  useEffect(() => {
    void loadPosition();
  }, [loadPosition]);

  const refresh = useCallback(() => {
    void load();
    void loadPosition();
  }, [load, loadPosition]);

  if (loading) return <DetailSkeleton />;

  if (!market) {
    return (
      <div className="mx-auto max-w-[1320px] px-4 py-20 text-center sm:px-10">
        <div className="text-lg font-semibold">Market not found</div>
        <p className="mt-1 text-sm text-muted-fg">
          Market #{params.id} doesn’t exist on-chain.
        </p>
        <Link
          href="/markets"
          className="mt-4 inline-block text-sm text-primary hover:text-primary-hover"
        >
          ← Back to markets
        </Link>
      </div>
    );
  }

  const yes = displayYesFraction(market);

  return (
    <div className="relative mx-auto max-w-[1320px] px-4 py-6 sm:px-10 sm:py-8">
      <div
        aria-hidden="true"
        className="signal-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 opacity-20"
      />
      <Link
        href="/markets"
        className="mb-5 inline-flex min-h-10 items-center gap-1.5 rounded-lg pr-3 text-sm text-muted-fg transition-colors hover:text-secondary-fg sm:mb-6"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Markets
      </Link>

      {/* Header */}
      <div className="mb-7 flex flex-col gap-3 border-b border-border pb-7">
        <div className="flex flex-wrap items-center gap-2">
          <CategoryChip category={market.category} />
          <StatusBadge state={market.state} />
          {market.outcome != null && <OutcomePill outcome={market.outcome} />}
        </div>
        <h1 className="max-w-4xl text-2xl font-semibold leading-[1.12] tracking-[-0.035em] text-balance sm:text-4xl">
          {market.question}
        </h1>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-5xl font-semibold tracking-[-0.07em] text-yes sm:text-6xl">
            {cents(yes)}
          </span>
          <span className="font-mono text-xs uppercase tracking-[0.1em] text-muted-fg sm:text-sm">
            YES · {cents(1 - yes)} NO
          </span>
        </div>
        <div className="mt-2">
          <MarketActions marketId={market.id} question={market.question} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left column */}
        <div className="flex flex-col gap-6">
          <MarketCharts
            marketId={market.id}
            liveYes={yes}
            resolveTime={market.resolveTime}
          />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Stat label="Volume" value={volume != null ? compactUsd(volume) : "—"} />
            <Stat label="Liquidity" value={compactUsd(market.collateralLocked)} />
            <Stat label="Trades" value={metric ? String(metric.trades) : "—"} />
            <Stat label="Trading fee" value="2%" />
            <div className="col-span-2 sm:col-span-1">
              <Stat label="Resolves" value={dateTime(market.resolveTime)} small />
            </div>
          </div>

          <ResolutionTimeline market={market} />
          <CriteriaPanel market={market} />
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          {market.state === MarketState.Resolved && position && (
            <ClaimPanel market={market} position={position} onClaimed={refresh} />
          )}
          <TradePanel market={market} position={position} onTraded={refresh} />
          {position && (position.yes > 0 || position.no > 0) && (
            <PositionCard position={position} />
          )}
          <LiquidityPanel market={market} onChanged={refresh} />
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  small,
}: {
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <div className="h-full rounded-xl border border-border bg-surface px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-dim">
        {label}
      </div>
      <div
        className={
          small
            ? "mt-1 font-mono text-sm text-foreground"
            : "mt-1 font-mono text-lg font-semibold text-foreground"
        }
      >
        {value}
      </div>
    </div>
  );
}

function PositionCard({ position }: { position: ParsedPosition }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
        Your position
      </div>
      <div className="space-y-2 font-mono text-[12px]">
        {position.yes > 0 && (
          <div className="flex justify-between">
            <span className="text-yes">YES shares</span>
            <span>{position.yes.toFixed(2)}</span>
          </div>
        )}
        {position.no > 0 && (
          <div className="flex justify-between">
            <span className="text-no">NO shares</span>
            <span>{position.no.toFixed(2)}</span>
          </div>
        )}
        <div className="h-px bg-border" />
        <div className="flex justify-between text-muted-fg">
          <span>Cost basis</span>
          <span className="text-foreground">{usd(position.spent)}</span>
        </div>
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-10 sm:py-8">
      <Skeleton className="mb-6 h-5 w-24" />
      <div className="mb-6 flex flex-col gap-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-10 w-48" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-[300px] w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="col-span-2 h-16 sm:col-span-1" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    </div>
  );
}
