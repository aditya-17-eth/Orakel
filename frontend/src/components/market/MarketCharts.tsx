"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import { fetchTrades, type ChartRange } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_LABEL } from "@/lib/stellar";
import { cn } from "@/lib/utils";

const RANGES: ChartRange[] = ["1H", "24H", "ALL"];

interface Row {
  t: number;
  yes: number; // percent 0..100
  volume: number;
}

export function MarketCharts({
  marketId,
  allTrades,
  liveYes,
  resolveTime,
}: {
  marketId: number;
  allTrades?: Awaited<ReturnType<typeof fetchTrades>>;
  liveYes: number; // fraction 0..1
  resolveTime: Date;
}) {
  const [range, setRange] = useState<ChartRange>("ALL");
  const [rows, setRows] = useState<Row[]>([]);
  const [domain, setDomain] = useState<[number, number]>([0, 0]);
  const [hasTrades, setHasTrades] = useState(false);
  const [tradeCount, setTradeCount] = useState(0);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);

  const resolveMs = resolveTime.getTime();

  // Fetch trades and derive the display series here (in the effect) so no
  // impure `Date.now()` is called during render.
  useEffect(() => {
    let cancelled = false;
    const request = range === "ALL" && allTrades
      ? Promise.resolve(allTrades) : fetchTrades(marketId, range);
    request.then((res) => {
        if (cancelled) return;
        setConfigured(res.configured);
        setHasTrades(res.points.length > 0);
        setTradeCount(res.points.length);
        const now = Date.now();
        const base: Row[] = res.points.map((p) => ({
          t: p.t,
          yes: p.yes * 100,
          volume: p.volume,
        }));
        // Anchor the series to the live on-chain price as the final point.
        if (base.length === 0 || now - base[base.length - 1].t > 1000) {
          base.push({ t: now, yes: liveYes * 100, volume: 0 });
        }
        setRows(base);
        // Fit the x-axis to the actual trade span (with small padding) so the
        // probability line fills the width. Previously the domain was stretched
        // to the resolve date, which squashed same-day trades into the left edge
        // and made the line look empty. The resolve marker is kept only when it
        // is close enough to the data to remain meaningful.
        const times = base.map((r) => r.t);
        const lo = Math.min(...times);
        const hi = Math.max(...times);
        const pad = Math.max((hi - lo) * 0.05, 30_000);
        const min = lo - pad;
        let max = hi + pad;
        if (resolveMs > max && resolveMs - hi <= hi - lo) {
          max = resolveMs;
        }
        setDomain([min, max]);
      })
      .catch(() => {
        if (!cancelled) {
          setConfigured(false);
          setRows([]);
          setHasTrades(false);
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [marketId, range, liveYes, resolveMs, allTrades]);

  const fmtTime = (t: number) => {
    const d = new Date(t);
    if (range === "ALL")
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
          YES probability
        </div>
        <div className="flex gap-1 rounded-md border border-border-strong p-0.5">
          {RANGES.map((r) => (
            <button
              key={r}
              aria-pressed={range === r}
              onClick={() => { if (r !== range) { setLoading(true); setRange(r); } }}
              className={cn(
                "min-h-9 rounded px-2.5 py-1 font-mono text-[11px] transition-colors",
                range === r
                  ? "bg-surface-raised text-foreground"
                  : "text-muted-fg hover:text-secondary-fg"
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-[220px] w-full" />
      ) : !configured ? (
        <ChartEmpty
          title="Chart data unavailable"
          hint="Indexed trade history is unavailable. Current quotes still come from the contract."
        />
      ) : !hasTrades ? (
        <ChartEmpty
          title="No trades yet"
          hint="The probability line will appear after the first trade."
        />
      ) : (
        <>
          {/* Probability */}
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rows} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id="probFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  scale="time"
                  domain={domain}
                  tickFormatter={fmtTime}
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
                <Tooltip
                  content={<PriceTooltip fmtTime={fmtTime} />}
                  cursor={{ stroke: "var(--border-stronger)" }}
                />
                {resolveMs <= domain[1] && (
                  <ReferenceLine
                    x={resolveMs}
                    stroke="var(--muted-fg)"
                    strokeDasharray="4 4"
                    label={{
                      value: "Resolves",
                      position: "insideTopRight",
                      fill: "var(--muted-fg)",
                      fontSize: 10,
                      fontFamily: "var(--font-mono)",
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="yes"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  fill="url(#probFill)"
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Volume (shared x domain) */}
          <div className="mt-1 h-[70px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 0, right: 6, bottom: 0, left: -18 }}>
                <XAxis
                  dataKey="t"
                  type="number"
                  scale="time"
                  domain={domain}
                  hide
                />
                <YAxis hide domain={[0, "dataMax"]} width={44} />
                <Tooltip
                  content={<VolumeTooltip fmtTime={fmtTime} />}
                  cursor={{ fill: "var(--surface-raised)" }}
                />
                <Bar
                  dataKey="volume"
                  fill="var(--border-stronger)"
                  barSize={8}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-dim">
            Volume
            {tradeCount > 0 && (
              <span className="text-muted-fg">
                {" · "}
                {tradeCount} {tradeCount === 1 ? "trade" : "trades"}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ChartEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex h-[220px] flex-col items-center justify-center rounded-lg border border-dashed border-border-strong text-center">
      <div className="text-sm font-semibold text-secondary-fg">{title}</div>
      <div className="mt-1 max-w-xs px-4 text-xs text-muted-fg">{hint}</div>
    </div>
  );
}

interface TipProps {
  active?: boolean;
  payload?: Array<{ payload: Row }>;
  fmtTime: (t: number) => string;
}

function PriceTooltip({ active, payload, fmtTime }: TipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-md border border-border-strong bg-background px-2.5 py-1.5 font-mono text-[11px] shadow-lg">
      <div className="text-primary">{row.yes.toFixed(1)}% YES</div>
      <div className="text-dim">{fmtTime(row.t)}</div>
    </div>
  );
}

function VolumeTooltip({ active, payload, fmtTime }: TipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  if (!row.volume) return null;
  return (
    <div className="rounded-md border border-border-strong bg-background px-2.5 py-1.5 font-mono text-[11px] shadow-lg">
      <div className="text-secondary-fg">{row.volume.toLocaleString("en-US", {maximumFractionDigits: 7})} {ASSET_LABEL} vol</div>
      <div className="text-dim">{fmtTime(row.t)}</div>
    </div>
  );
}
