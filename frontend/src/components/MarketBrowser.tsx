"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RefreshCw, Search, ArrowRight } from "lucide-react";
import { getMarketCount, getMarket } from "@/lib/contract";
import { NETWORK_LABEL } from "@/lib/stellar";
import { marketPhase, matchesSearch, phases } from "@/lib/market-browser";
import { MarketCard, MarketCardSkeleton } from "./MarketCard";
import type { ParsedMarket } from "@/lib/types";
import type { Settlement } from "@/lib/record";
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
  const [phase, setPhase] = useState<typeof phases[number]>("All");
  const [sort, setSort] = useState("Newest");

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
  const filtered = rows.filter(m => matchesSearch(m, search) &&
    (!category || m.category === category) && (phase === "All" || marketPhase(m, now) === phase));
  if (sort === "Oldest") filtered.reverse();
  if (sort === "Lock time") filtered.sort((a, b) => a.lockTime.getTime() - b.lockTime.getTime());
  const reset = () => { setCategory(""); setPhase("All"); setSearch(""); setSort("Newest"); };
  const loading = status === "loading" && !rows.length;
  const refreshing = status === "loading" && !!rows.length;
  const failed = status === "failed" && !rows.length;
  const reload = () => { setStatus("loading"); setRevision(n => n + 1); };

  return (
    <section className="mx-auto max-w-[1320px] px-4 py-8 sm:px-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold leading-[34px]">Explore markets</h1>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search size={16} className="text-muted-foreground" aria-hidden="true"/>
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search markets"
              className="w-full min-w-0 bg-transparent text-base placeholder:text-muted-foreground focus-visible:outline-none sm:w-56 sm:text-sm"
              placeholder="Search markets or #ID"/>
          </label>
          <button type="button" onClick={reload} disabled={loading || refreshing} aria-label="Refresh markets" title="Refresh markets"
            className="grid size-11 shrink-0 place-items-center rounded-md border bg-background text-muted-foreground hover:text-primary disabled:opacity-60">
            <RefreshCw size={16} aria-hidden="true" className={loading || refreshing ? "motion-safe:animate-spin" : ""}/>
          </button>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b">
        <div role="group" aria-label="Market category" className="flex flex-wrap items-center gap-x-4">
          {["", ...categories].map(value => (
            <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)}
              className="min-h-11 border-b-2 border-transparent px-1 text-sm text-muted-foreground hover:text-primary aria-pressed:border-primary aria-pressed:font-bold aria-pressed:text-primary">
              {value ? value.replaceAll("_", " ").replace(/^./, c => c.toUpperCase()) : "All markets"}
            </button>
          ))}
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <select aria-label="Market status" value={phase}
            onChange={e => setPhase(e.target.value as typeof phase)}
            className="min-h-10 rounded-md border bg-background px-3 text-sm">
            {phases.map(value => <option key={value} value={value}>{value === "All" ? "All statuses" : value}</option>)}
          </select>
          <select aria-label="Sort markets" value={sort} onChange={e => setSort(e.target.value)}
            className="min-h-10 rounded-md border bg-background px-3 text-sm">
            {["Newest", "Oldest", "Lock time"].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      {loading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading markets">
        {[0, 1, 2, 3, 4, 5].map(key => <MarketCardSkeleton key={key}/>)}
      </div> : failed ? (
        <div className="rounded-lg border bg-card p-6 sm:p-8" role="alert">
          <h2 className="text-xl font-semibold">Live markets unavailable</h2>
          <p className="mt-2 text-muted-fg">We couldn’t read the {NETWORK_LABEL} contract. Check your connection and retry.</p>
          <button type="button" onClick={reload} className="mt-4 min-h-11 rounded-md bg-primary px-5 font-semibold text-white">Try again</button>
          {!!records.length && <div className="mt-7 border-t pt-5">
            <h3 className="mb-2 font-semibold">Saved testnet records</h3>
            {records.map(r => <Link key={r.id} className="flex min-h-12 flex-wrap items-center justify-between gap-2 text-primary hover:underline" href={"/market/"+r.id}>
              #{r.id} · BTC/USD ≥ ${Number(r.threshold).toLocaleString("en-US")} · {r.challenged ? "Overturned" : "Uncontested"}<ArrowRight size={16}/>
            </Link>)}
          </div>}
        </div>
      ) : <>
        {status === "failed" && rows.length > 0 && <p className="mb-4 text-sm text-warning" role="alert">Refresh failed. Showing previously loaded markets.</p>}
        {status === "partial" && <p className="mb-4 text-sm text-warning" role="alert">Some markets didn’t load. Refresh to retry missing records.</p>}
        <p role="status" className="mb-3 text-sm text-muted-fg">{filtered.length} of {count} markets{count > limit ? " · Searching the newest " + limit : ""}</p>
        {filtered.length ? (
          <div className="grid gap-x-4 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(market => <MarketCard key={market.id} market={market} now={now}/>)}
          </div>
        ) : <div className="rounded-lg border bg-card px-6 py-12 text-center">
          <h2 className="text-xl font-semibold">{count ? "No matching markets" : "No markets yet"}</h2>
          <p className="mt-2 text-muted-fg">{!count ? "The first market will appear here when the admin creates it." :
            phase === "Open" ? "No markets are open for trading with these filters." : "Try a different search term or market status."}</p>
          {!!count && <button className="mt-4 min-h-11 font-semibold text-primary hover:underline" onClick={reset}>Clear filters</button>}
        </div>}
        {count > limit && <button disabled={refreshing} className="mt-5 min-h-11 font-medium text-primary disabled:opacity-50" onClick={() => { setStatus("loading"); setLimit(n => n + PAGE); }}>{refreshing ? "Loading markets…" : "Load older markets"}</button>}
      </>}
      <Link className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline" href="/#records">
        Explore the two testnet settlements <ArrowRight size={16}/>
      </Link>
    </section>
  );
}
