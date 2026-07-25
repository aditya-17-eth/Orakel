"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownUp, Search, Sparkles } from "lucide-react";
import { getMarketCount, getMarket } from "@/lib/contract";
import { fetchMarketMetrics } from "@/lib/api";
import { MarketCard } from "@/components/MarketCard";
import { MarketState, ParsedMarket } from "@/lib/types";
import type { MarketMetric } from "@/lib/market-metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { LogoMark } from "@/components/Logo";

export default function MarketsPage() {
  const reduce = useReducedMotion();
  const [markets, setMarkets] = useState<ParsedMarket[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [stateFilter, setStateFilter] = useState<"All" | keyof typeof MarketState>(
    "All"
  );
  const [sort, setSort] = useState<
    "newest" | "trending" | "closing" | "resolving" | "liquidity"
  >("newest");
  const [metrics, setMetrics] = useState<Map<number, MarketMetric>>(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const count = await getMarketCount();
        const ids = Array.from(
          { length: Math.min(count, 40) },
          (_, index) => count - index - 1
        );
        const loaded = (await Promise.all(ids.map((id) => getMarket(id)))).filter(
          (market): market is ParsedMarket => market != null
        );
        if (!cancelled) setMarkets(loaded);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMarketMetrics()
      .then((result) => {
        if (!cancelled) {
          setMetrics(
            new Map(result.metrics.map((metric) => [metric.marketId, metric]))
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(markets.map((m) => m.category).filter(Boolean)))],
    [markets]
  );

  const filtered = useMemo(() => {
    const stateValue =
      stateFilter === "All"
        ? null
        : MarketState[stateFilter as keyof typeof MarketState];
    const visible = markets.filter((market) => {
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        market.question.toLowerCase().includes(query) ||
        market.category.toLowerCase().includes(query);
      const matchesCategory =
        category === "All" || market.category === category;
      const matchesState = stateValue == null || market.state === stateValue;
      return matchesSearch && matchesCategory && matchesState;
    });

    return visible.sort((a, b) => {
      if (sort === "trending") {
        const aMetric = metrics.get(a.id);
        const bMetric = metrics.get(b.id);
        return (
          (bMetric?.volume24h ?? 0) - (aMetric?.volume24h ?? 0) ||
          (bMetric?.trades ?? 0) - (aMetric?.trades ?? 0) ||
          b.id - a.id
        );
      }
      if (sort === "closing") {
        const aTime =
          a.state === MarketState.Open ? a.lockTime.getTime() : Infinity;
        const bTime =
          b.state === MarketState.Open ? b.lockTime.getTime() : Infinity;
        return aTime - bTime;
      }
      if (sort === "resolving") {
        const aTime =
          a.state !== MarketState.Resolved ? a.resolveTime.getTime() : Infinity;
        const bTime =
          b.state !== MarketState.Resolved ? b.resolveTime.getTime() : Infinity;
        return aTime - bTime;
      }
      if (sort === "liquidity") {
        return b.collateralLocked - a.collateralLocked || b.id - a.id;
      }
      return b.id - a.id;
    });
  }, [category, markets, metrics, search, sort, stateFilter]);

  return (
    <div className="relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="signal-grid pointer-events-none absolute inset-x-0 top-0 h-80 opacity-25"
      />
      <section className="relative mx-auto max-w-[1320px] px-4 py-7 sm:px-10 sm:py-10">
        <div className="mb-7 grid gap-5 border-b border-border pb-7 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Live order flow
            </div>
            <h1 className="text-4xl font-semibold tracking-[-0.045em] text-balance sm:text-5xl">
              Find your edge.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-fg sm:text-base">
              Trade live probabilities and follow every market through to
              evidence-backed settlement.
            </p>
          </div>
          <div className="flex gap-5 font-mono text-[10px] uppercase tracking-[0.12em] text-dim">
            <span>
              <strong className="block text-xl font-semibold text-foreground">
                {loading ? "—" : markets.length}
              </strong>
              Markets
            </span>
            <span>
              <strong className="block text-xl font-semibold text-yes">
                Stellar
              </strong>
              Network
            </span>
          </div>
        </div>

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-thin sm:mx-0 sm:flex-wrap sm:px-0">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                type="button"
                className={cn(
                  "min-h-10 shrink-0 rounded-full border px-4 py-2 text-xs font-medium transition-[border-color,background-color,color]",
                  category === cat
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border-strong bg-background/60 text-secondary-fg hover:border-muted-fg hover:text-foreground"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
          <label className="group flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-border-strong bg-surface px-3.5 transition-colors focus-within:border-primary sm:w-72">
            <span className="sr-only">Search markets</span>
            <Search className="h-4 w-4 shrink-0 text-dim group-focus-within:text-primary" aria-hidden="true" />
            <input
              name="market-search"
              type="search"
              autoComplete="off"
              placeholder="Search markets…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-foreground placeholder:text-dim focus:outline-none"
            />
          </label>
        </div>

        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-surface/70 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2 overflow-x-auto">
            {(["All", "Open", "Proposed", "Disputed", "Resolved"] as const).map(
              (state) => (
                <button
                  key={state}
                  type="button"
                  onClick={() => setStateFilter(state)}
                  className={cn(
                    "min-h-9 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors",
                    stateFilter === state
                      ? "bg-surface-raised text-foreground"
                      : "text-muted-fg hover:text-foreground"
                  )}
                >
                  {state}
                </button>
              )
            )}
          </div>
          <label className="flex min-h-10 items-center gap-2 rounded-lg border border-border-strong bg-background px-3">
            <ArrowDownUp className="h-3.5 w-3.5 text-dim" aria-hidden="true" />
            <span className="sr-only">Sort markets</span>
            <select
              value={sort}
              onChange={(event) =>
                setSort(
                  event.target.value as
                    | "newest"
                    | "trending"
                    | "closing"
                    | "resolving"
                    | "liquidity"
                )
              }
              className="bg-transparent py-2 text-xs font-medium text-secondary-fg outline-none"
            >
              <option value="newest">New markets</option>
              <option value="trending">Trending now</option>
              <option value="closing">Closing soon</option>
              <option value="resolving">Resolving soon</option>
              <option value="liquidity">Most liquidity</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-[184px] rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState hasMarkets={markets.length > 0} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((m, index) => (
              <motion.div
                key={m.id}
                initial={reduce ? false : { opacity: 0, y: 18 }}
                whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.5,
                  delay: Math.min(index * 0.045, 0.24),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="min-w-0"
              >
                <MarketCard market={m} metric={metrics.get(m.id)} />
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function EmptyState({ hasMarkets }: { hasMarkets: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong py-20 text-center">
      <LogoMark size={40} className="mb-4 text-dim" />
      <div className="text-base font-semibold">
        {hasMarkets ? "No markets match your search" : "No markets yet"}
      </div>
      <p className="mt-1.5 max-w-sm text-sm text-muted-fg">
        {hasMarkets
          ? "Try a different category or search term."
          : "Once markets are created on-chain, they will appear here."}
      </p>
    </div>
  );
}
