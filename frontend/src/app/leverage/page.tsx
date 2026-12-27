"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  ReferenceArea,
} from "recharts";
import { Info } from "lucide-react";
import { getMarketCount, getMarket, yesPriceBps } from "@/lib/contract";
import { fetchTrades } from "@/lib/api";
import { MarketState, ParsedMarket } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryChip } from "@/components/market/primitives";
import { cents, usd, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LeverageAction } from "@/components/leverage/LeverageAction";
import { LeverageAccount } from "@/components/leverage/LeverageAccount";
import { leverageEnabled } from "@/lib/leverage-contract";
import { NETWORK_LABEL } from "@/lib/stellar";

const STOPS = [1.5, 2, 2.5, 3];

export default function LeveragePage() {
  const [markets, setMarkets] = useState<ParsedMarket[]>([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [side, setSide] = useState<"yes" | "no">("yes");
  const [collateral, setCollateral] = useState("500");
  const [leverage, setLeverage] = useState(2);
  const [series, setSeries] = useState<{ t: number; yes: number }[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const count = await getMarketCount(true);
      const loaded: ParsedMarket[] = [];
      for (let i = count - 1; i >= Math.max(0, count - 40) && !cancelled; i--) {
        const m = await getMarket(i);
        if (!m) { if (!cancelled) setFailed(true); continue; }
        if (m.state === MarketState.Open && m.lockTime.getTime() > Date.now()) loaded.push(m);
      }
      if (cancelled) return;
      setMarkets(loaded);
      setSelectedId(loaded[0]?.id ?? null);
      setLoading(false);
    })().catch(() => { if (!cancelled) { setFailed(true); setLoading(false); } });
    return () => {
      cancelled = true;
    };
  }, []);

  const market = markets.find((m) => m.id === selectedId) ?? null;
  const yes = market ? yesPriceBps(market) / 10000 : 0.5;

  useEffect(() => {
    if (selectedId == null) return;
    let active = true;
    fetchTrades(selectedId, "ALL")
      .then(r => { if (active) setSeries(r.points.map(p => ({ t: p.t, yes: p.yes * 100 }))); })
      .catch(() => { if (active) setSeries([]); });
    return () => { active = false; };
  }, [selectedId]);

  const p = side === "yes" ? yes : 1 - yes; // entry probability of the chosen side
  const C = Number(collateral) || 0;
  const preview = useMemo(() => {
    const L = leverage;
    const borrow = (L - 1) * C;
    const size = L * C;
    const effP = Math.min(Math.max(p, 0.0001), 0.9999);
    const shares = size / effP;
    const payout = shares; // each winning share redeems for $1
    const liqSelf = p * (L - 1) / L; // liquidation probability in the side's terms
    const buffer = 1 / L; // fractional distance from entry to liquidation
    return { L, borrow, size, shares, payout, maxLoss: C, liqSelf, buffer };
  }, [leverage, C, p]);

  // liquidation line, expressed in YES probability for the chart
  const liqYes = side === "yes" ? preview.liqSelf : 1 - preview.liqSelf;

  const health =
    preview.buffer >= 0.5
      ? { label: "Wider buffer", color: "var(--yes)" }
      : preview.buffer >= 0.25
        ? { label: "Moderate", color: "var(--warning)" }
        : { label: "High risk", color: "var(--no)" };
  const riskMarkerPct = Math.min(97, (1 - preview.buffer) * 100);

  const chartData = series;

  return (
    <div className="mx-auto max-w-[1360px] px-5 py-8 sm:px-10">
      {/* Intro */}
      <div className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-primary">
        Research preview
      </div>
      <h1 className="max-w-3xl text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-4xl">
        Leverage simulator
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-secondary-fg">
        Size a leveraged position and inspect its estimated liquidation threshold
        in plain cents. The contract makes the final decision from actual
        executable sale proceeds, not this chart estimate.
      </p>

      {/* Preview banner */}
      <div className="mt-5 flex items-start gap-2 rounded-lg border border-[color:var(--warning)]/35 bg-[color:var(--warning)]/8 px-4 py-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p className="text-[13px] leading-relaxed text-secondary-fg">
          <span className="font-semibold text-warning">
            Isolated {NETWORK_LABEL} lending.
          </span>{" "}
          {leverageEnabled()
            ? "Leveraged positions are executed and custodied by a separate pool contract. LPs can lose principal when binary positions settle below their debt."
            : "The contract and transaction integration are ready, but no leveraged order can be submitted until NEXT_PUBLIC_LEVERAGE_CONTRACT_ID is configured."}
        </p>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
          <Skeleton className="h-[420px] rounded-xl" />
          <Skeleton className="h-[520px] rounded-xl" />
        </div>
      ) : !market ? (
        <div className="mt-8 rounded-xl border border-dashed border-border-strong py-20 text-center text-sm text-muted-fg">
          {failed ? "Couldn’t load the latest markets. Refresh to retry." : "No open markets among the latest 40. The simulator needs a market that is still trading."}
        </div>
      ) : (
        <>
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
          {/* LEFT */}
          <div className="flex flex-col gap-5">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <CategoryChip category={market.category} />
                <span className="font-mono text-[11px] text-dim">
                  Closes {shortDate(market.lockTime)}
                </span>
                <select
                  value={selectedId ?? undefined}
                  onChange={(e) => { setSeries([]); setSelectedId(Number(e.target.value)); }}
                  className="ml-auto rounded-md border border-border-strong bg-surface px-2 py-1 text-xs text-secondary-fg focus:outline-none"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      #{m.id} · {m.question.slice(0, 40)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-2xl font-semibold leading-tight tracking-[-0.02em]">
                {market.question}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-6">
              <div className="mb-4 flex items-baseline justify-between">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-[13px] uppercase tracking-[0.08em] text-dim">
                    {side}
                  </span>
                  <span className="font-mono text-3xl font-semibold">{cents(p)}</span>
                </div>
                <div className="flex items-center gap-4 font-mono text-[11px] text-secondary-fg">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-primary" /> Now · {cents(p)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-no" /> Liq · {cents(preview.liqSelf)}
                  </span>
                </div>
              </div>

              <div className="h-[240px] w-full">
                {chartData.length ? <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                    <defs>
                      <linearGradient id="levFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="t"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={(t) =>
                        new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                      }
                      tick={{ fill: "var(--dim)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                      stroke="var(--border-strong)"
                      minTickGap={40}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fill: "var(--dim)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                      stroke="var(--border-strong)"
                      width={44}
                    />
                    {/* Liquidation band toward 0 (YES) or 100 (NO) */}
                    <ReferenceArea
                      y1={side === "yes" ? 0 : liqYes * 100}
                      y2={side === "yes" ? liqYes * 100 : 100}
                      fill="var(--no)"
                      fillOpacity={0.1}
                    />
                    <ReferenceLine
                      y={liqYes * 100}
                      stroke="var(--no)"
                      strokeDasharray="4 4"
                      label={{
                        value: `Est. liquidation · ${cents(preview.liqSelf)}`,
                        position: "insideBottomLeft",
                        fill: "var(--no)",
                        fontSize: 10,
                        fontFamily: "var(--font-mono)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="yes"
                      stroke="var(--primary)"
                      strokeWidth={2.5}
                      fill="url(#levFill)"
                      dot={false}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer> : <p className="py-12 text-center text-sm text-muted-fg">No indexed trades to chart.</p>}
              </div>
            </div>
          </div>

          {/* RIGHT — trade panel */}
          <div className="flex flex-col gap-[18px] rounded-xl border border-border bg-surface p-[22px] lg:sticky lg:top-24 lg:self-start">
            {/* side */}
            <div className="flex gap-2 rounded-[11px] border border-border bg-background p-1">
              {(["yes", "no"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setSide(s)}
                  className={cn(
                    "flex-1 rounded-lg py-2.5 font-mono text-[13px] font-semibold capitalize transition-colors",
                    side === s
                      ? s === "yes"
                        ? "bg-[color:var(--yes)]/14 text-yes"
                        : "bg-[color:var(--no)]/14 text-no"
                      : "text-muted-fg hover:text-secondary-fg"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>

            {/* collateral */}
            <div>
              <div className="mb-2 flex justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-dim">
                <span>Collateral</span>
              </div>
              <div className="flex items-center rounded-lg border border-border-strong bg-background px-3.5 py-3">
                <span className="mr-1.5 font-mono text-base text-dim">$</span>
                <input
                  inputMode="decimal"
                  value={collateral}
                  onChange={(e) => setCollateral(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="w-full bg-transparent font-mono text-base text-foreground focus:outline-none"
                />
              </div>
            </div>

            {/* leverage */}
            <div>
              <div className="mb-3 flex items-baseline justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-dim">
                  Leverage
                </span>
                <span className="font-mono text-xl font-semibold text-primary">
                  {leverage}×
                </span>
              </div>
              <div className="relative mx-1 mb-5 h-1.5 rounded-full bg-surface-raised">
                <div
                  className="absolute left-0 top-0 h-full rounded-full bg-primary"
                  style={{ width: `${sliderPct(leverage)}%` }}
                />
                {STOPS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setLeverage(s)}
                    aria-label={`${s}x leverage`}
                    className={cn(
                      "absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary transition-colors",
                      leverage >= s ? "bg-primary" : "bg-background"
                    )}
                    style={{ left: `${sliderPct(s)}%` }}
                  />
                ))}
              </div>
              <div className="relative mx-1 h-3.5">
                {STOPS.map((s) => (
                  <span
                    key={s}
                    className="absolute -translate-x-1/2 font-mono text-[10px] text-dim"
                    style={{ left: `${sliderPct(s)}%` }}
                  >
                    {s}×
                  </span>
                ))}
              </div>
            </div>

            <div className="h-px bg-border" />

            {/* preview */}
            {C > 0 ? (
              <div className="flex flex-col gap-3 font-mono text-[13px]">
                <Row label="Entry probability" value={cents(p)} />
                <div className="flex items-center justify-between rounded-lg border border-[color:var(--no)]/28 bg-[color:var(--no)]/8 px-3 py-2.5">
                  <span className="text-[12px] text-secondary-fg">Est. liquidation threshold</span>
                  <span className="text-[17px] font-semibold text-no">{cents(preview.liqSelf)}</span>
                </div>
                <Row label="Shares" value={preview.shares.toFixed(1)} />
                <Row label="Gross payout before repayment" value={usd(preview.payout)} valueClass="text-yes" />
                <Row label="Max loss" value={usd(preview.maxLoss)} />
                <Row label="Borrowing" value={usd(preview.borrow)} />
              </div>
            ) : (
              <div className="py-4 text-center font-mono text-[12px] text-dim">
                Enter a collateral amount to preview this position.
              </div>
            )}

            {/* health */}
            <div>
              <div className="mb-2 flex justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-dim">
                  <span>Illustrative risk</span>
                <span className="font-semibold" style={{ color: health.color }}>
                  {health.label}
                </span>
              </div>
              <div className="relative flex h-2 overflow-visible rounded-full">
                <div className="h-full w-[55%] rounded-l-full bg-yes" />
                <div className="h-full w-[20%] bg-warning" />
                <div className="h-full w-[25%] rounded-r-full bg-no" />
                <div
                  className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-foreground bg-background"
                  style={{ left: `${riskMarkerPct}%` }}
                />
              </div>
            </div>

            <LeverageAction
              market={market}
              side={side}
              collateral={collateral}
              leverage={leverage}
            />
          </div>
        </div>
        <LeverageAccount markets={markets} />
        </>
      )}
    </div>
  );
}

function sliderPct(lev: number): number {
  // Position stops evenly across the track (index-based, matching the design).
  const i = STOPS.indexOf(lev);
  if (i >= 0) return (i / (STOPS.length - 1)) * 100;
  // interpolate for non-stop values
  const below = [...STOPS].reverse().find((s) => s <= lev) ?? STOPS[0];
  return (STOPS.indexOf(below) / (STOPS.length - 1)) * 100;
}

function Row({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="flex justify-between text-muted-fg">
      <span>{label}</span>
      <span className={valueClass ?? "text-foreground"}>{value}</span>
    </div>
  );
}
