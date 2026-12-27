"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RefreshCw, Search, ArrowRight, SlidersHorizontal } from "lucide-react";
import { getMarketCount, getMarket } from "@/lib/contract";
import { ASSET_LABEL, NETWORK_LABEL } from "@/lib/stellar";
import { marketPhase, matchesSearch, phases } from "@/lib/market-browser";
import { fetchMarketMetrics } from "@/lib/api";
import type { MarketMetric } from "@/lib/market-metrics";
import { MarketState, type ParsedMarket } from "@/lib/types";
import { MarketCard } from "./MarketCard";
import type { Settlement } from "@/lib/record";
import { Skeleton } from "./ui/skeleton";
import { cn } from "@/lib/utils";

const PAGE = 40;

export function MarketBrowser({ records }: { records: Settlement[] }) {
  const [rows, setRows] = useState<ParsedMarket[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "partial" | "failed">("loading");
  const [count, setCount] = useState(0);
  const [now, setNow] = useState(0);
  const [revision, setRevision] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [phase, setPhase] = useState<typeof phases[number] | "Proposed" | "Disputed">("All");
  const [sort, setSort] = useState("Newest");
  const [metrics, setMetrics] = useState<Map<number, MarketMetric>>(new Map());

  useEffect(() => {
    let active = true;
    fetchMarketMetrics()
      .then(({ metrics }) => {
        if (active) setMetrics(new Map(metrics.map(metric => [metric.marketId, metric])));
      })
      .catch(() => { if (active) setMetrics(new Map()); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    let active = true;
    async function read() {
      try {
        const total = await getMarketCount(true);
        const size = Math.min(limit, total);
        const loaded: ParsedMarket[] = [];
        for (let offset = 0; active && offset < size; offset += 4) {
          const batch = await Promise.all(Array.from({length: Math.min(4, size - offset)},
            (_, i) => getMarket(total - 1 - offset - i)));
          for (const row of batch) if (row) loaded.push(row);
        }
        if (!active) return;
        if (size && !loaded.length) throw new Error("No market responses");
        setRows(loaded);
        setCount(total);
        setNow(Date.now());
        setStatus(size === loaded.length ? "ready" : "partial");
      } catch {
        if (active) setStatus("failed");
      }
    }
    void read();
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => { active = false; clearInterval(timer); };
  }, [revision, limit]);

  const categories = [...new Set(rows.map(m => m.category).filter(Boolean))];
  const filtered = rows.filter(m => {
    if (!matchesSearch(m, search) || (category && m.category !== category)) return false;
    if (phase === "Proposed" || phase === "Disputed") return m.state === MarketState[phase];
    return phase === "All" || marketPhase(m, now) === phase;
  });
  if (sort === "Trending now") filtered.sort((a, b) => {
    const first = metrics.get(a.id);
    const second = metrics.get(b.id);
    return (second?.volume24h ?? 0) - (first?.volume24h ?? 0) ||
      (second?.trades ?? 0) - (first?.trades ?? 0) || b.id - a.id;
  });
  if (sort === "Closing soon") {
    const close = (m: ParsedMarket) => marketPhase(m, now) === "Open" ? m.lockTime.getTime() : Infinity;
    filtered.sort((a, b) => close(a) - close(b));
  }
  if (sort === "Resolving soon") {
    const resolve = (m: ParsedMarket) => m.state === MarketState.Resolved ? Infinity : m.resolveTime.getTime();
    filtered.sort((a, b) => resolve(a) - resolve(b));
  }
  if (sort === "Most liquidity") filtered.sort((a, b) => b.collateralLocked - a.collateralLocked || b.id - a.id);
  if (sort === "Oldest") filtered.reverse();
  if (sort === "Lock time") filtered.sort((a, b) => a.lockTime.getTime() - b.lockTime.getTime());
  const reset = () => { setCategory(""); setPhase("All"); setSearch(""); setSort("Newest"); };
  const loading = status === "loading";
  const failed = status === "failed";
  const reload = () => { setStatus("loading"); setRevision(n => n + 1); };

  return (
    <section className="mx-auto max-w-[1320px] px-4 py-8 sm:px-10 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-7">
        <div>
          <p className="mb-2 font-mono text-xs text-primary">Stellar {NETWORK_LABEL} · {ASSET_LABEL}</p>
          <h1 className="text-4xl font-semibold tracking-[-.045em] sm:text-5xl">Markets</h1>
          <p className="mt-3 text-muted-fg">Trade open markets or follow a settlement from proposal to payout.</p>
        </div>
        <button type="button" onClick={reload} disabled={loading}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium hover:border-primary hover:text-primary disabled:opacity-60">
          <RefreshCw size={15} className={loading ? "motion-safe:animate-spin" : ""}/>Refresh
        </button>
      </div>
      <div className="my-6 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Market status" className="flex max-w-full flex-wrap gap-1">
          {([...phases, "Proposed", "Disputed"] as const).map(value => <button key={value} type="button" aria-pressed={phase === value}
            onClick={() => setPhase(value)}
            className="min-h-11 rounded-lg px-2 text-xs min-[360px]:px-2.5 min-[360px]:text-sm font-medium text-muted-fg hover:bg-surface aria-pressed:bg-foreground aria-pressed:text-white sm:px-4">{value}</button>)}
        </div>
        <div className="flex min-w-0 w-full flex-wrap items-center gap-2 lg:w-auto">
          <label className="flex min-h-11 min-w-0 flex-auto items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 focus-within:border-primary">
            <Search size={16} className="text-muted-fg"/>
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search markets"
              className="w-28 min-w-0 flex-1 bg-transparent text-base outline-none sm:w-52 sm:text-sm" placeholder="Search or #ID"/>
          </label>
          {categories.length > 1 && <select aria-label="Category" className="min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map(c => <option key={c} value={c}>{c.replaceAll("_", " ")}</option>)}
          </select>}
          <select aria-label="Sort markets" value={sort} onChange={e => setSort(e.target.value)}
            className="min-h-11 rounded-lg border border-border-strong bg-surface px-2 text-sm">
            {["Newest", "Oldest", "Lock time", "Trending now", "Closing soon", "Resolving soon", "Most liquidity"].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      {loading ? <div className="grid gap-5 md:grid-cols-2" role="status" aria-label="Loading markets">
        <Skeleton className="h-60 rounded-xl"/><Skeleton className="h-60 rounded-xl"/>
      </div> : failed ? (
        <div className="rounded-xl border bg-surface p-6 sm:p-9" role="alert">
          <h2 className="text-xl font-semibold">Live markets unavailable</h2>
          <p className="mt-2 text-muted-fg">We couldn’t read the {NETWORK_LABEL} contract. Check your connection and retry.</p>
          <button type="button" onClick={reload} className="mt-4 min-h-11 rounded-lg bg-primary px-5 font-semibold text-white">Try again</button>
          {!!records.length && <div className="mt-7 border-t pt-5">
            <h3 className="mb-2 font-semibold">Saved testnet records</h3>
            {records.map(r => <Link key={r.id} className="flex min-h-12 flex-wrap items-center justify-between gap-2 text-primary hover:underline" href={"/market/"+r.id}>
              #{r.id} · BTC/USD ≥ ${Number(r.threshold).toLocaleString("en-US")} · {r.challenged ? "Overturned" : "Uncontested"}<ArrowRight size={16}/>
            </Link>)}
          </div>}
        </div>
      ) : <>
        {status === "partial" && <p className="mb-4 text-sm text-warning" role="alert">Some markets didn’t load. Refresh to retry missing records.</p>}
        <p role="status" className="mb-3 text-sm text-muted-fg">{filtered.length} of {count} markets{count > limit ? " · Searching the newest " + limit : ""}</p>
        {filtered.length ? <div className={cn("grid gap-5 md:grid-cols-2", filtered.length > 2 && "xl:grid-cols-3")}>
          {filtered.map(m => <MarketCard key={m.id} market={m} metric={metrics.get(m.id)} locked={m.lockTime.getTime() <= now}/>)}
        </div> : <div className="rounded-xl border bg-surface px-5 py-14 text-center">
          <SlidersHorizontal className="mx-auto mb-4 text-primary" size={22}/>
          <h2 className="text-xl font-semibold">{count ? "No matching markets" : "No markets yet"}</h2>
          <p className="mt-2 text-muted-fg">{!count ? "The first market will appear here when the admin creates it." :
            phase === "Open" ? "No markets are open for trading with these filters." : "Try a different search term or market status."}</p>
          {!!count && <button className="mt-4 min-h-11 font-semibold text-primary hover:underline" onClick={reset}>Clear filters</button>}
        </div>}
        {count > limit && <button className="mt-5 min-h-11 font-medium text-primary" onClick={() => { setStatus("loading"); setLimit(n => n + PAGE); }}>Load older markets</button>}
      </>}
      <Link className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline" href="/#records">
        Explore the two testnet settlements <ArrowRight size={16}/>
      </Link>
    </section>
  );
}
