"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Droplets } from "lucide-react";
import { getMarket, getMarketCount } from "@/lib/contract";
import { marketPhase } from "@/lib/market-browser";
import { IS_P1 } from "@/lib/networks";
import type { ParsedMarket } from "@/lib/types";
import { MarketCard, MarketCardSkeleton } from "@/components/MarketCard";

export function HomeHero({ onReplay }: { onReplay: () => void }) {
  const [markets, setMarkets] = useState<ParsedMarket[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const count = await getMarketCount(true);
        const rows: ParsedMarket[] = [];
        for (let offset = 0; offset < Math.min(count, 12); offset += 4) {
          const batch = await Promise.all(Array.from({ length: Math.min(4, count - offset, 12 - offset) },
            (_, index) => getMarket(count - offset - index - 1)));
          if (!active) return;
          for (const market of batch) if (market) rows.push(market);
        }
        if (count && !rows.length) throw new Error("No market data");
        const time = Date.now();
        const open = rows.filter(market => marketPhase(market, time) === "Open");
        const other = rows.filter(market => marketPhase(market, time) !== "Open");
        setNow(time);
        setMarkets([...open, ...other].slice(0, 2));
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    const timer = setInterval(() => { if (active) setNow(Date.now()); }, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [attempt]);

  return (
    <section className="mx-auto grid max-w-[1320px] items-start gap-8 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-12">
      <div className="min-w-0">
        <span className="text-sm font-bold text-brand-link">Binary prediction markets on Stellar</span>
        <h1 className="brand-display mt-4 text-[clamp(2.75rem,5.1vw,4.5rem)] leading-[1.04] text-balance">See what settled the market.</h1>
        <p className="mt-4 max-w-[46ch] text-base leading-6 text-muted-foreground">
          Trade on Stellar or trace a disputed Bitcoin payout from the original price to the final claim. No wallet needed to verify it.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href="#records" onClick={onReplay} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover">
            Verify a disputed payout <ArrowRight size={16}/>
          </a>
          <Link href="/markets" className="inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-bold hover:border-primary">
            Explore markets
          </Link>
          {IS_P1 && <Link href="/faucet" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand-link hover:underline">
            <Droplets size={16}/> Get test VUSD
          </Link>}
        </div>
        <div className="relative mt-6 aspect-[2.5/1] overflow-hidden rounded-lg bg-primary">
          <Image src="/market-art/hero.webp" alt="" fill priority sizes="(min-width: 1024px) 520px, 100vw" className="object-cover"/>
        </div>
      </div>
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold leading-[34px] sm:text-[28px]">{!!markets?.length && markets.every(m => marketPhase(m, now) !== "Open") ? "Recent markets" : "Featured markets"}</h2>
          <Link href="/markets" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand-link hover:underline">View markets <ArrowRight size={16}/></Link>
        </div>
        {failed ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center rounded-lg border bg-card px-5 text-center">
            <h3 className="font-bold">Markets are temporarily unavailable</h3>
            <p className="mt-2 text-sm text-muted-foreground">You can still explore the saved settlement records below.</p>
            <button className="mt-4 min-h-11 rounded-md border px-4 text-sm font-bold text-brand-link" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Try again</button>
          </div>
        ) : markets === null ? (
          <div className="grid gap-4 sm:grid-cols-2" role="status" aria-label="Loading featured markets"><MarketCardSkeleton compact/><MarketCardSkeleton compact/></div>
        ) : markets.length ? (
          <div className="grid gap-4 sm:grid-cols-2">{markets.map(market => <MarketCard key={market.id} market={market} now={now} compact/>)}</div>
        ) : (
          <div className="grid min-h-[300px] place-content-center rounded-lg border bg-card p-6 text-center">
            <h3 className="font-bold">No markets yet</h3><p className="mt-2 text-sm text-muted-foreground">New listings will appear here.</p>
          </div>
        )}
      </div>
    </section>
  );
}
