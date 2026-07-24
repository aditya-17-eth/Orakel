"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { ExternalLink, Trophy } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import {
  getMarketCount,
  getMarket,
  getUserPosition,
  getUsdcBalance,
  displayYesFraction,
  claimablePayout,
} from "@/lib/contract";
import { fetchActivity } from "@/lib/api";
import type { ActivityItem } from "@/app/api/portfolio/[address]/activity/route";
import { ParsedMarket } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { OutcomePill } from "@/components/market/primitives";
import { LogoMark } from "@/components/Logo";
import {
  usd,
  cents,
  signedPct,
  compactUsd,
  relativeTime,
  truncateAddr,
  STELLAR_EXPERT_TX,
} from "@/lib/format";
import { cn } from "@/lib/utils";

interface Holding {
  market: ParsedMarket;
  side: "yes" | "no";
  shares: number;
  spent: number;
  entry: number; // fraction
  current: number; // fraction
  markValue: number;
  pnl: number;
  pnlPct: number;
  claimable: number; // USDC redeemable now (resolved winning side)
}

export default function PortfolioPage() {
  const { address, connected, connecting, connect } = useWallet();

  const [loading, setLoading] = useState(false);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [markets, setMarkets] = useState<Map<string, ParsedMarket>>(new Map());
  const [activityConfigured, setActivityConfigured] = useState(true);

  useEffect(() => {
    if (!connected || !address) {
      queueMicrotask(() => {
        setHoldings([]);
        setActivity([]);
      });
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const count = await getMarketCount();
        const marketMap = new Map<string, ParsedMarket>();
        const hs: Holding[] = [];
        for (let i = 0; i < count; i++) {
          const m = await getMarket(i);
          if (!m) continue;
          marketMap.set(String(m.id), m);
          const pos = await getUserPosition(i, address);
          if (!pos || (pos.yes <= 0 && pos.no <= 0)) continue;
          // Resolved markets settle to the outcome price, not the (zeroed) AMM.
          const yesP = displayYesFraction(m);
          const isYes = pos.yes >= pos.no;
          const shares = isYes ? pos.yes : pos.no;
          const current = isYes ? yesP : 1 - yesP;
          const totalShares = pos.yes + pos.no;
          const entry = totalShares > 0 ? pos.spent / totalShares : 0;
          const markValue = pos.yes * yesP + pos.no * (1 - yesP);
          const pnl = markValue - pos.spent;
          hs.push({
            market: m,
            side: isYes ? "yes" : "no",
            shares,
            spent: pos.spent,
            entry,
            current,
            markValue,
            pnl,
            pnlPct: pos.spent > 0 ? pnl / pos.spent : 0,
            claimable: claimablePayout(m, pos),
          });
        }
        if (cancelled) return;
        setMarkets(marketMap);
        setHoldings(hs);

        const [bal, act] = await Promise.all([
          getUsdcBalance(address),
          fetchActivity(address).catch(() => ({
            activity: [] as ActivityItem[],
            configured: false,
          })),
        ]);
        if (cancelled) return;
        setBalance(bal);
        setActivity(act.activity);
        setActivityConfigured(act.configured);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [address, connected]);

  const totals = useMemo(() => {
    const marketValue = holdings.reduce((s, h) => s + h.markValue, 0);
    const cost = holdings.reduce((s, h) => s + h.spent, 0);
    return { marketValue, cost, unrealized: marketValue - cost };
  }, [holdings]);

  const totalClaimable = useMemo(
    () => holdings.reduce((s, h) => s + h.claimable, 0),
    [holdings]
  );

  const flowSeries = useMemo(() => buildFlowSeries(activity), [activity]);

  if (!connected) {
    return (
      <div className="mx-auto max-w-[1320px] px-5 py-8 sm:px-10">
        <h1 className="mb-6 text-2xl font-semibold tracking-[-0.02em]">Portfolio</h1>
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong py-20 text-center">
          <LogoMark size={40} className="mb-4 text-dim" />
          <div className="text-base font-semibold">Connect your wallet</div>
          <p className="mt-1.5 max-w-sm text-sm text-muted-fg">
            Connect a Stellar wallet to see your positions, P&amp;L, and activity.
          </p>
          <button
            onClick={() => void connect().catch(() => {})}
            disabled={connecting}
            className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {connecting ? "Connecting…" : "Connect wallet"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] px-5 py-8 sm:px-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Portfolio</h1>
        {address && (
          <span className="rounded-full border border-border-strong px-3 py-1 font-mono text-[11px] text-dim">
            {truncateAddr(address)}
          </span>
        )}
      </div>

      {/* Summary */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryStat label="Market value" value={loading ? null : usd(totals.marketValue)} />
        <SummaryStat
          label="Unrealized P&L"
          value={loading ? null : usd(totals.unrealized)}
          tone={totals.unrealized >= 0 ? "yes" : "no"}
        />
        <SummaryStat label="Cost basis" value={loading ? null : usd(totals.cost)} />
        <SummaryStat
          label="USDC balance"
          value={loading ? null : balance != null ? usd(balance) : "—"}
        />
      </div>

      {/* Claimable winnings */}
      {!loading && totalClaimable > 0 && (
        <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-[color:var(--yes)]/40 bg-[color:var(--yes)]/8 px-5 py-4">
          <Trophy className="h-4 w-4 shrink-0 text-yes" />
          <div>
            <div className="text-sm font-semibold text-yes">
              {usd(totalClaimable)} ready to claim
            </div>
            <div className="text-xs text-muted-fg">
              Open a resolved market below to collect your winnings.
            </div>
          </div>
        </div>
      )}

      {/* Net settled flow over time */}
      <div className="mb-6 rounded-xl border border-border bg-surface p-5">
        <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
          Net settled flow
        </div>
        {loading ? (
          <Skeleton className="h-[160px] w-full" />
        ) : flowSeries.length < 2 ? (
          <div className="flex h-[160px] items-center justify-center text-sm text-muted-fg">
            {activityConfigured
              ? "Not enough settled activity to chart yet."
              : "Activity history unavailable — indexer not configured."}
          </div>
        ) : (
          <div className="h-[160px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={flowSeries} margin={{ top: 6, right: 6, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(t) =>
                    new Date(t).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
                  }
                  tick={{ fill: "var(--dim)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                  stroke="var(--border-strong)"
                  minTickGap={40}
                />
                <YAxis
                  tickFormatter={(v) => compactUsd(v)}
                  tick={{ fill: "var(--dim)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                  stroke="var(--border-strong)"
                  width={52}
                />
                <Tooltip
                  cursor={{ stroke: "var(--border-stronger)" }}
                  contentStyle={{
                    background: "var(--background)",
                    border: "1px solid var(--border-strong)",
                    borderRadius: 8,
                    fontFamily: "var(--font-mono)",
                    fontSize: 11,
                  }}
                  formatter={(value) => [usd(Number(value)), "Cumulative"]}
                  labelFormatter={(t) => new Date(t as number).toLocaleString()}
                />
                <ReferenceLine y={0} stroke="var(--border-strong)" />
                <Line
                  type="monotone"
                  dataKey="cum"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        {/* Positions */}
        <div>
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
            Positions ({holdings.length})
          </div>
          {loading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : holdings.length === 0 ? (
            <EmptyBox text="No open positions. Buy YES or NO on a market to get started." />
          ) : (
            <div className="flex flex-col gap-3">
              {holdings.map((h) => (
                <PositionRow key={h.market.id} h={h} />
              ))}
            </div>
          )}
        </div>

        {/* Activity */}
        <div>
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
            Activity
          </div>
          {loading ? (
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : activity.length === 0 ? (
            <EmptyBox
              text={
                activityConfigured
                  ? "No activity yet."
                  : "Activity history unavailable — indexer not configured."
              }
            />
          ) : (
            <div className="flex flex-col gap-1.5">
              {activity.slice(0, 20).map((a, i) => (
                <ActivityRow key={`${a.txHash}-${i}`} a={a} markets={markets} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | null;
  tone?: "yes" | "no";
}) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-dim">
        {label}
      </div>
      {value == null ? (
        <Skeleton className="mt-2 h-6 w-24" />
      ) : (
        <div
          className={cn(
            "mt-1 font-mono text-lg font-semibold",
            tone === "yes" ? "text-yes" : tone === "no" ? "text-no" : "text-foreground"
          )}
        >
          {value}
        </div>
      )}
    </div>
  );
}

function PositionRow({ h }: { h: Holding }) {
  const up = h.pnl >= 0;
  return (
    <Link
      href={`/market/${h.market.id}`}
      className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40"
    >
      <div className="flex items-center gap-2">
        <OutcomePill outcome={h.side} />
        <span className="line-clamp-1 text-[13px] font-semibold">{h.market.question}</span>
      </div>
      <div className="flex items-center justify-between font-mono text-[11px] text-muted-fg">
        <span>
          {h.shares.toFixed(0)} sh @ {cents(h.entry)} → {cents(h.current)}
        </span>
        {h.claimable > 0 ? (
          <span className="text-yes">Claim {usd(h.claimable)} →</span>
        ) : (
          <span className={up ? "text-yes" : "text-no"}>{signedPct(h.pnlPct)}</span>
        )}
      </div>
    </Link>
  );
}

const ACTION_LABEL: Record<string, string> = {
  buy: "Bought",
  sell: "Sold",
  claim: "Claimed",
  claim_lp: "Claimed LP",
  liq_add: "Added liquidity",
  liq_rem: "Removed liquidity",
};

function ActivityRow({
  a,
  markets,
}: {
  a: ActivityItem;
  markets: Map<string, ParsedMarket>;
}) {
  const q = markets.get(a.marketId)?.question ?? `Market #${a.marketId}`;
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2.5">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] font-medium">
            {ACTION_LABEL[a.name] ?? a.name}
          </span>
          {a.side && <OutcomePill outcome={a.side} />}
        </div>
        <div className="line-clamp-1 font-mono text-[10px] text-dim">{q}</div>
      </div>
      <div className="shrink-0 text-right">
        {a.amount != null && (
          <div className="font-mono text-[12px] text-secondary-fg">{usd(a.amount)}</div>
        )}
        <div className="flex items-center justify-end gap-1 font-mono text-[10px] text-dim">
          {a.ts && <span>{relativeTime(a.ts)}</span>}
          {a.txHash && (
            <a
              href={STELLAR_EXPERT_TX(a.txHash)}
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:text-primary-hover"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyBox({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border-strong px-4 py-10 text-center text-sm text-muted-fg">
      {text}
    </div>
  );
}

function buildFlowSeries(activity: ActivityItem[]): { t: number; cum: number }[] {
  const sorted = [...activity]
    .filter((a) => a.ts != null && a.amount != null)
    .sort((x, y) => x.ts! - y.ts!);
  let cum = 0;
  const out: { t: number; cum: number }[] = [];
  for (const a of sorted) {
    const sign = a.name === "buy" || a.name === "liq_add" ? -1 : 1;
    cum += sign * (a.amount ?? 0);
    out.push({ t: a.ts!, cum });
  }
  return out;
}
