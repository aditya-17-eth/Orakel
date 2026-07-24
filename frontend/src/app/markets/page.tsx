"use client";

import { useEffect, useMemo, useState } from "react";
import { getMarketCount, getMarket } from "@/lib/contract";
import { MarketCard } from "@/components/MarketCard";
import { ParsedMarket } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { LogoMark } from "@/components/Logo";

export default function MarketsPage() {
  const [markets, setMarkets] = useState<ParsedMarket[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const count = await getMarketCount();
        const loaded: ParsedMarket[] = [];
        for (let i = count - 1; i >= 0 && loaded.length < 40; i--) {
          const m = await getMarket(i);
          if (m) loaded.push(m);
        }
        if (!cancelled) setMarkets(loaded);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(markets.map((m) => m.category).filter(Boolean)))],
    [markets]
  );

  const filtered = markets.filter((m) => {
    const matchesSearch = m.question.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === "All" || m.category === category;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="mx-auto max-w-[1320px] px-5 sm:px-10">
      <section className="py-8 sm:py-10">
        <div className="mb-6 flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Markets</h1>
          <p className="text-sm text-muted-fg">
            Live prediction markets, settled in USDC on Stellar.
          </p>
        </div>

        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                  category === cat
                    ? "border-primary text-primary"
                    : "border-border-strong text-secondary-fg hover:border-muted-fg"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
          <input
            placeholder="Search markets…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2 text-sm text-foreground placeholder:text-dim focus:border-primary focus:outline-none sm:w-64"
          />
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
            {filtered.map((m) => (
              <MarketCard key={m.id} market={m} />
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
