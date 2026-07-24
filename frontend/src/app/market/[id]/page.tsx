"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getMarket, getUserPosition, displayYesFraction } from "@/lib/contract";
import { fetchTrades } from "@/lib/api";
import { ParsedMarket, ParsedPosition, MarketState } from "@/lib/types";
import { useWallet } from "@/components/WalletProvider";
import { MarketCharts } from "@/components/market/MarketCharts";
import { ResolutionTimeline } from "@/components/market/ResolutionTimeline";
import { CriteriaPanel } from "@/components/market/CriteriaPanel";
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
  const validId = /^(?:0|[1-9]\d*)$/.test(params.id) && Number.isSafeInteger(id);
  const { address, connected } = useWallet();

  const [market, setMarket] = useState<ParsedMarket | null>(null);
  const [loading, setLoading] = useState(true);
  const [volume, setVolume] = useState<number | null>(null);
  const [position, setPosition] = useState<ParsedPosition | null>(null);

  const load = useCallback(async () => {
    if (!validId) {
      setMarket(null);
      setLoading(false);
      return;
    }
    const m = await getMarket(id);
    setMarket(m);
    setLoading(false);
  }, [id, validId]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  useEffect(() => {
    if (!validId) return;
    fetchTrades(id, "ALL")
      .then((r) => setVolume(r.configured ? r.totalVolume : null))
      .catch(() => setVolume(null));
  }, [id, validId]);

  const loadPosition = useCallback(async () => {
    if (validId && connected && address) {
      const p = await getUserPosition(id, address).catch(() => null);
      setPosition(p);
    } else {
      setPosition(null);
    }
  }, [id, address, connected, validId]);

  useEffect(() => {
    queueMicrotask(() => void loadPosition());
  }, [loadPosition]);

  const refresh = useCallback(() => {
    void load();
    void loadPosition();
  }, [load, loadPosition]);

  if (loading) return <DetailSkeleton />;

  if (!market) {
    return (
      <div className="mx-auto max-w-[1320px] px-5 py-20 text-center sm:px-10">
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
    <div className="mx-auto max-w-[1320px] px-5 py-8 sm:px-10">
      <Link
        href="/markets"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-fg transition-colors hover:text-secondary-fg"
      >
        <ArrowLeft className="h-4 w-4" /> Markets
      </Link>

      {/* Header */}
      <div className="mb-6 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <CategoryChip category={market.category} />
          <StatusBadge state={market.state} />
          {market.outcome != null && <OutcomePill outcome={market.outcome} />}
        </div>
        <h1 className="max-w-3xl text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-3xl">
          {market.question}
        </h1>
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-4xl font-semibold text-yes">
            {cents(yes)}
          </span>
          <span className="font-mono text-sm text-muted-fg">
            YES · {cents(1 - yes)} NO
          </span>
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

          <div className="grid grid-cols-3 gap-3">
            <Stat label="Volume" value={volume != null ? compactUsd(volume) : "—"} />
            <Stat label="Liquidity" value={compactUsd(market.collateralLocked)} />
            <Stat label="Resolves" value={dateTime(market.resolveTime)} small />
          </div>

          <ResolutionTimeline market={market} />
          <CriteriaPanel market={market} />
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          {market.state === MarketState.Resolved && position && (
            <ClaimPanel market={market} position={position} onClaimed={refresh} />
          )}
          <TradePanel market={market} onTraded={refresh} />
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
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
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
    <div className="mx-auto max-w-[1320px] px-5 py-8 sm:px-10">
      <Skeleton className="mb-6 h-5 w-24" />
      <div className="mb-6 flex flex-col gap-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-10 w-48" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-[300px] w-full rounded-xl" />
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    </div>
  );
}
