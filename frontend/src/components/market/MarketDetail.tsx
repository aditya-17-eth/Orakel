"use client";

import { useEffect, useState } from "react";
import { Proof, Transactions } from "@/components/landing/RecordExplorer";
import { matchesArchive } from "@/lib/market-browser";
import type { Settlement } from "@/lib/record";
import { CONTRACT_ID } from "@/lib/networks";
import { formatUnits } from "@/lib/trade-quote";
import { WalletConnect } from "@/components/WalletConnect";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getFeeBps, getMarket, getUserPosition, displayYesFraction } from "@/lib/contract";
import { MarketActions } from "./MarketActions";
import { fetchMarketMetrics, fetchTrades } from "@/lib/api";
import { ParsedMarket, ParsedPosition, MarketState } from "@/lib/types";
import { NETWORK_LABEL, ASSET_LABEL } from "@/lib/stellar";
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
import { cents, compactUsd, dateTime } from "@/lib/format";

function collateral(amount: number, compact = false) {
  if (compact && ASSET_LABEL !== "test VUSD") return compactUsd(amount);
  return amount.toLocaleString("en-US", { maximumFractionDigits: 7 }) +
    (ASSET_LABEL === "test VUSD" ? " VUSD" : " USDC");
}

export function MarketDetail({ id, record }: { id: number; record?: Settlement }) {
  const { address, connected } = useWallet();

  const [market, setMarket] = useState<ParsedMarket | null>(null);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof fetchTrades>>>();
  const volume = history?.configured ? history.totalVolume : null;
  const [tradeCount, setTradeCount] = useState<number | null>(null);
  const [feeBps, setFeeBps] = useState<number | null>(null);
  const [holdingError, setHoldingError] = useState<string | null>(null);
  const [holding, setHolding] = useState<{ owner: string; value: ParsedPosition | null } | null>(null);
  const [stale, setStale] = useState(false);
  const [locked, setLocked] = useState(false);
  const lock = market?.lockTime.getTime();
  useEffect(() => {
    if (!lock || locked) return;
    const delay = lock - Date.now();
    if (delay > 2147483647) return; // The polling loop rechecks the lock.
    const timer = setTimeout(() => setLocked(true), Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [lock, locked]);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(n => n + 1);
  const position = holding && holding.owner === address ? holding.value : null;

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (!document.hidden || !timer) {
        const m = await getMarket(id, true);
        if (!active) return;
        if (m) {
          setMarket(m);
          setLocked(Date.now() >= m.lockTime.getTime());
        }
        setStale(!m);
        setLoading(false);
      }
      timer = setTimeout(poll, 15000);
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [id, revision]);

  useEffect(() => {
    let active = true;
    getFeeBps().then(fee => { if (active) setFeeBps(fee?.totalBps ?? null); });
    fetchMarketMetrics()
      .then(({ metrics }) => {
        if (active) setTradeCount(metrics.find(metric => metric.marketId === id)?.trades ?? null);
      })
      .catch(() => { if (active) setTradeCount(null); });
    return () => { active = false; };
  }, [id, revision]);

  // Submission can confirm before the indexer catches up. Refresh chart
  // and volume from the same response, even when the spot price is flat.
  const resolved = market?.state === MarketState.Resolved;
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function pollTrades() {
      if (timer && document.hidden) {
        timer = setTimeout(pollTrades, 15000);
        return;
      }
      const result = await fetchTrades(id, "ALL").catch(() => ({
        points: [], totalVolume: 0, configured: false,
      }));
      if (!active) return;
      setHistory(result);
      if (!resolved || !result.configured) timer = setTimeout(pollTrades, 15000);
    }
    void pollTrades();
    return () => { active = false; clearTimeout(timer); };
  }, [id, revision, resolved]);

  useEffect(() => {
    let active = true;
    if (address) getUserPosition(id, address, true).then(value => {
      if (!active) return;
      setHoldingError(null);
      setHolding({ owner: address, value });
    }).catch(() => {
      if (active) { setHolding(null); setHoldingError(address); }
    });
    return () => { active = false; };
  }, [id, address, revision, market?.state]);

  if (loading) return <DetailSkeleton />;

  if (!market) {
    return (
      <div className="mx-auto max-w-[1140px] px-5 py-10 sm:px-10">
        <Link href="/markets" className="text-sm font-medium text-primary hover:underline">← Markets</Link>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Market #{id} · {record ? "Testnet archive" : "Market unavailable"}</h1>
        <p className="mt-3 text-muted-fg">We couldn’t read this market on {NETWORK_LABEL}. {record ? "Showing the saved settlement. Live balances and wallet actions are unavailable." : "Check the ID and your connection."}</p>
        <button className="mt-3 min-h-11 font-semibold text-primary hover:underline" onClick={() => { setLoading(true); refresh(); }}>Retry live data</button>
        {record && <div className="mt-5 grid gap-8 rounded-xl border bg-surface p-5 md:grid-cols-2 sm:p-8"><Proof m={record}/><div className="min-w-0"><Transactions m={record}/></div></div>}
      </div>
    );
  }

  const yes = displayYesFraction(market);
  const review = market.state !== MarketState.Open || locked;
  const settled = market.state === MarketState.Resolved;
  const saved = record && matchesArchive(market, record, CONTRACT_ID) ? record : undefined;
  const changed = settled && market.proposedOutcome != null && market.outcome !== market.proposedOutcome;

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
          {locked && market.state === MarketState.Open ? <span className="text-sm text-warning">Locked</span> : <StatusBadge state={market.state} />}
          {saved && <span className="text-xs font-medium text-primary">Receipt matched</span>}
        </div>
        <p className="text-sm text-muted-fg">Market #{market.id} · {NETWORK_LABEL} · {ASSET_LABEL}</p>
        <h1 className="max-w-4xl text-2xl font-semibold leading-[1.12] tracking-[-0.035em] text-balance sm:text-4xl">
          {market.question.split(/(\d{4}-\d{2}-\d{2})/g).map((part, i) =>
            i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part)}
        </h1>
        {settled ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm sm:text-base">
            {market.proposedOutcome != null && <>Proposed <OutcomePill outcome={market.proposedOutcome}/><span aria-hidden="true">→</span></>}
            Final {market.outcome != null && <OutcomePill outcome={market.outcome}/>}
            <span className={changed ? "font-medium text-warning" : "text-muted-fg"}>
              {changed ? "Proposal overturned" : market.disputer ? "Proposal upheld" : "Finalized without dispute"}
            </span>
          </div>
        ) : <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-5xl font-semibold tracking-[-0.07em] text-yes sm:text-6xl">
            {cents(yes)}
          </span>
          <span className="font-mono text-xs uppercase tracking-[0.1em] text-muted-fg sm:text-sm">
            YES · {cents(1 - yes)} NO
          </span>
        </div>}
        <MarketActions marketId={market.id} question={market.question} />
        {stale && <p role="alert" className="text-warning">The last refresh failed. Showing earlier data. <button onClick={refresh} className="underline">Retry</button></p>}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(330px,36%)]">
        {/* Left column */}
        <div className="flex min-w-0 flex-col gap-6">
          {review && <ResolutionTimeline market={market} record={saved} />}
          {saved && <div className="rounded-xl border bg-surface p-5"><Transactions m={saved}/></div>}
          {(!review || (volume != null && volume > 0)) && <div className={review ? "order-last" : ""}>
          <MarketCharts
            marketId={market.id}
            allTrades={history}
            liveYes={yes}
            resolveTime={market.resolveTime}
          />
          </div>}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Indexed volume" value={volume != null ? collateral(volume, true) : "Unavailable"} small />
            <Stat label={market.state === MarketState.Resolved ? "Remaining collateral" : "Liquidity"} value={collateral(market.collateralLocked, !settled)} />
            <Stat label="Trades" value={tradeCount == null ? "Unavailable" : String(tradeCount)} small />
            <Stat label="Trading fee" value={feeBps == null ? "Unavailable" : `${feeBps / 100}%`} small />
            <div className="col-span-2">
              <Stat label="Observation" value={dateTime(market.resolveTime)} small />
            </div>
          </div>

          {!review && <><ResolutionTimeline market={market} /><CriteriaPanel market={market} /></>}
        </div>

        {/* Right column */}
        <div className="flex min-w-0 flex-col gap-6 lg:self-start">
          {saved && <div className="rounded-xl border bg-surface p-5"><Proof m={saved}/></div>}
          {!stale && <div key={address ?? "guest"} className="flex min-w-0 flex-col gap-5 empty:hidden">
          {address && holdingError === address && <p role="alert" className="text-sm text-warning">Position unavailable. <button onClick={refresh} className="underline">Retry</button></p>}
          {settled && address && holding?.owner === address && (!position || (position.raw.yes === 0n && position.raw.no === 0n)) && <p className="text-sm text-muted-fg">No outstanding trader position for this wallet.</p>}
          {review && !connected && <div className="rounded-xl border bg-surface p-5"><h2 className="text-lg font-semibold">Your position</h2><p className="my-3 text-sm text-muted-fg">Connect the account you traded with to check your shares and liquidity.</p><WalletConnect/></div>}
          {market.state === MarketState.Resolved && position && (
            <ClaimPanel market={market} position={position} onClaimed={refresh} />
          )}
          {!review && <TradePanel market={market} position={position} onTraded={refresh} />}
          {position && (position.yes > 0 || position.no > 0) && (
            <PositionCard position={position} />
          )}
          {(!review || connected) && <LiquidityPanel locked={locked} market={market} onChanged={refresh} />}
          </div>}
          {review && <CriteriaPanel market={market} />}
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
    <div className="h-full [overflow-wrap:anywhere] rounded-xl border border-border bg-surface px-4 py-3">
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
            <span>{formatUnits(position.raw.yes)}</span>
          </div>
        )}
        {position.no > 0 && (
          <div className="flex justify-between">
            <span className="text-no">NO shares</span>
            <span>{formatUnits(position.raw.no)}</span>
          </div>
        )}
        <div className="h-px bg-border" />
        <div className="flex justify-between text-muted-fg">
          <span title="All buys on this market, including shares later sold.">Total spent on buys</span>
          <span className="text-foreground">{collateral(position.spent)}</span>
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
