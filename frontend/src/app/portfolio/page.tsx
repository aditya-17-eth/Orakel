"use client";

import { estimateBasis, indexedFlow } from "@/lib/events";
import { formatUnits, poolShare } from "@/lib/trade-quote";
import { WalletConnect } from "@/components/WalletConnect";
import { ASSET_LABEL, NETWORK_LABEL } from "@/lib/stellar";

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
  getUserLpShares,
  getUsdcBalance,
  displayYesFraction,
  claimablePayout,
} from "@/lib/contract";
import { fetchActivity } from "@/lib/api";
import type { ActivityItem } from "@/app/api/portfolio/[address]/activity/route";
import { MarketState, ParsedMarket } from "@/lib/types";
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

function valueLabel(n: number) {
  return ASSET_LABEL === "test VUSD"
    ? n.toLocaleString("en-US", { maximumFractionDigits: 7 }) + " VUSD" : usd(n);
}

interface LiquidityHolding {
  market: ParsedMarket;
  shares: bigint;
  payout: bigint | null;
}

interface Holding {
  market: ParsedMarket;
  side: "yes" | "no";
  yes: bigint;
  no: bigint;
  spent: number;
  current: number; // fraction
  markValue: number;
  claimable: number; // USDC redeemable now (resolved winning side)
}

export default function PortfolioPage() {
  const { address, ready } = useWallet();
  const [revision, setRevision] = useState(0);
  if (!ready) return <section role="status" aria-label="Loading portfolio" className="mx-auto max-w-[1320px] px-4 py-8 sm:px-8"><Skeleton className="mb-6 h-8 w-40"/><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-20 rounded-lg"/>)}</div><Skeleton className="mt-6 h-64 rounded-lg"/></section>;
  if (!address) return (
    <section className="mx-auto max-w-[1320px] px-4 py-8 sm:px-10 sm:py-12">
      <p className="mb-2 font-mono text-xs text-primary">Stellar {NETWORK_LABEL} · {ASSET_LABEL}</p>
      <h1 className="text-[28px] font-bold leading-[34px]">Portfolio</h1>
      <div className="mt-7 grid items-center gap-8 rounded-2xl border bg-surface px-6 py-10 sm:p-12 md:grid-cols-2">
        <div>
          <LogoMark size={44}/>
          <h2 className="mt-6 text-2xl font-semibold tracking-tight">Check your positions</h2>
          <p className="mb-6 mt-2 max-w-sm leading-relaxed text-muted-fg">Connect a Stellar wallet to view your balance, open positions and available payouts.</p>
          <WalletConnect/>
        </div>
        <div className="rounded-xl bg-background px-5 py-7 sm:p-8">
          <h2 className="text-lg font-semibold">Exploring without a wallet?</h2>
          <p className="my-3 text-sm leading-relaxed text-muted-fg">Follow a trader’s testnet claim or compare the evidence behind two outcomes.</p>
          <Link className="inline-flex min-h-11 items-center font-medium text-primary hover:underline" href="/#records">Inspect the testnet records →</Link>
        </div>
      </div>
    </section>
  );
  return <Portfolio key={address + revision} address={address} retry={() => setRevision(n => n + 1)}/>;
}

function Portfolio({address, retry}: {address: string; retry: () => void}) {
  const [failed, setFailed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [liquidity, setLiquidity] = useState<LiquidityHolding[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [markets, setMarkets] = useState<Map<string, ParsedMarket>>(new Map());
  const [activityConfigured, setActivityConfigured] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const count = await getMarketCount(true);
        const marketMap = new Map<string, ParsedMarket>();
        const hs: Holding[] = [];
        const pools: LiquidityHolding[] = [];
        for (let i = 0; i < count && !cancelled; i++) {
          const [m, pos, lp] = await Promise.all([
            getMarket(i), getUserPosition(i, address, true), getUserLpShares(i, address),
          ]);
          if (!m) throw new Error("Could not read a market");
          marketMap.set(String(m.id), m);
          if (lp == null) throw new Error("Could not read LP balance");
          if (lp > 0n) pools.push({
            market: m, shares: lp,
            payout: m.state === MarketState.Resolved ? poolShare(m.poolRaw, lp, m.lpRaw) : null
          });
          if (!pos || (pos.yes <= 0 && pos.no <= 0)) continue;
          // Resolved markets settle to the outcome price, not the (zeroed) AMM.
          const yesP = displayYesFraction(m);
          const isYes = pos.yes >= pos.no;
          const current = isYes ? yesP : 1 - yesP;
          const markValue = m.state === MarketState.Resolved ? claimablePayout(m, pos) : pos.yes * yesP + pos.no * (1 - yesP);
          hs.push({
            market: m,
            side: isYes ? "yes" : "no",
            yes: pos.raw.yes,
            no: pos.raw.no,
            spent: pos.spent,
            current,
            markValue,
            claimable: claimablePayout(m, pos),
          });
        }
        if (cancelled) return;

        const [bal, act] = await Promise.all([
          getUsdcBalance(address),
          fetchActivity(address).catch(() => ({
            activity: [] as ActivityItem[],
            configured: false,
          })),
        ]);
        if (cancelled) return;
        setFailed(false);
        setMarkets(marketMap);
        setHoldings(hs);
        setLiquidity(pools);
        setBalance(bal);
        setActivity(act.activity);
        setActivityConfigured(act.configured);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
          timer = setTimeout(poll, 20000);
        }
      }
    }
    function poll() {
      if (!document.hidden) void refresh();
      else timer = setTimeout(poll, 20000);
    }
    void refresh();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [address]);

  const positions = useMemo(() => {
    const byMarket = new Map<string, ActivityItem[]>();
    for (const item of activity) {
      const items = byMarket.get(item.marketId) ?? [];
      items.push(item);
      byMarket.set(item.marketId, items);
    }
    return holdings.map(h => ({
      ...h,
      cost: estimateBasis(h, byMarket.get(String(h.market.id)) ?? []),
    }));
  }, [holdings, activity]);

  const marketValue = positions.reduce((sum, h) => sum + h.markValue, 0);
  const cost = positions.some(h => h.cost == null)
    ? null : positions.reduce((sum, h) => sum + (h.cost ?? 0), 0);
  const unrealized = cost == null ? null : marketValue - cost;

  const totalClaimable = useMemo(
    () => holdings.reduce((s, h) => s + h.claimable, 0),
    [holdings]
  );

  const flowSeries = useMemo(() => indexedFlow(activity), [activity]);
  const intraday = flowSeries.length > 1 && flowSeries[flowSeries.length - 1].t - flowSeries[0].t < 86_400_000;

  if (failed) return <section className="mx-auto max-w-xl px-5 py-24 text-center">
    <h1 className="text-2xl font-semibold">Portfolio unavailable</h1>
    <p className="my-4 text-muted-fg">Some market or position data couldn’t be read. Retry to calculate the full balance.</p>
    <button className="min-h-11 font-semibold text-primary hover:underline" onClick={retry}>Retry</button>
  </section>;

  return (
    <div className="mx-auto max-w-[1320px] px-5 py-8 sm:px-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="mr-auto text-[28px] font-bold leading-[34px]">Portfolio</h1>
        <button className="min-h-11 rounded-lg border bg-surface px-4 text-sm font-medium text-primary disabled:opacity-50" onClick={retry} disabled={loading}>Refresh</button>
        {address && (
          <span className="rounded-full border border-border-strong px-3 py-1 font-mono text-[11px] text-dim">
            {truncateAddr(address)}
          </span>
        )}
      </div>

      {/* Summary */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryStat label="Outcome share value" value={loading ? null : valueLabel(marketValue)} />
        <SummaryStat
          label="Est. unrealized P&L"
          value={loading ? null : unrealized == null ? "—" : valueLabel(unrealized)}
          tone={unrealized == null ? undefined : unrealized >= 0 ? "yes" : "no"}
        />
        <SummaryStat label="Est. cost basis" value={loading ? null : cost == null ? "—" : valueLabel(cost)} />
        <SummaryStat
          label={`${ASSET_LABEL} balance`}
          value={loading ? null : balance != null ? valueLabel(balance) : "—"}
        />
      </div>

      {!loading && positions.length > 0 && (
        <p className="-mt-3 mb-6 text-xs leading-relaxed text-muted-fg">
          {cost == null
            ? "Cost and P&L are unavailable when LP activity or incomplete trade history prevents matching your shares."
            : "Estimates use the average purchase cost of remaining shares on each side. LP holdings are valued separately."}
        </p>
      )}

      {!loading && liquidity.length > 0 && (
        <section className="mb-6 rounded-xl border bg-surface p-5">
          <h2 className="text-xl font-semibold tracking-tight">Liquidity positions</h2>
          <p className="mt-1 text-sm text-muted-fg">LP shares are separate from outcome shares. Select a market to manage liquidity or claim.</p>
          <div className="mt-4 divide-y border-y">
            {liquidity.map(({market, shares, payout}) => (
              <Link key={market.id} href={"/market/" + market.id} className="flex flex-wrap items-center justify-between gap-2 py-4 text-sm hover:text-primary">
                <span className="min-w-0 flex-auto font-medium">#{market.id} · {market.question}</span>
                <span className="font-mono">{formatUnits(shares)} LP</span>
                {payout != null && <span className="font-medium text-primary">Claim estimate · {formatUnits(payout)} {ASSET_LABEL} →</span>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Claimable winnings */}
      {!loading && totalClaimable > 0 && (
        <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-[color:var(--yes)]/40 bg-[color:var(--yes)]/8 px-5 py-4">
          <Trophy className="h-4 w-4 shrink-0 text-yes" />
          <div>
            <div className="text-sm font-semibold text-yes">
              {totalClaimable.toFixed(7)} {ASSET_LABEL} ready to claim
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
          Indexed collateral flow · {ASSET_LABEL}
        </div>
        <p className="mb-3 text-xs leading-relaxed text-muted-fg">Trades, deposits and claims only. Opening liquidity and fees paid on LP withdrawal are absent from this wallet event stream.</p>
        {loading ? (
          <Skeleton className="h-[160px] w-full" />
        ) : flowSeries.length < 2 ? (
          <div className="flex h-[160px] items-center justify-center text-sm text-muted-fg">
            {activityConfigured
              ? "Not enough settled activity to chart yet."
              : "Indexed activity is unavailable for this deployment."}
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
                    intraday
                      ? new Date(t).toLocaleTimeString("en-GB", {hour: "2-digit", minute: "2-digit", second: "2-digit"})
                      : new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                  }
                  tick={{ fill: "var(--dim)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                  stroke="var(--border-strong)"
                  minTickGap={40}
                />
                <YAxis
                  tickFormatter={(v) => ASSET_LABEL === "test VUSD"
                    ? v.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 })
                    : compactUsd(v)}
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
                  formatter={(value) => [valueLabel(Number(value)), "Cumulative"]}
                  labelFormatter={(t) => new Date(t as number).toLocaleString()}
                />
                <ReferenceLine y={0} stroke="var(--border-strong)" />
                <Line
                  type="monotone"
                  dataKey="cum"
                  stroke="var(--brand-link)"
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
            Outcome positions ({holdings.length})
          </div>
          {loading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : holdings.length === 0 ? (
            <div className="space-y-3"><EmptyBox text={liquidity.length > 0
              ? "No outcome shares remain. Your LP shares are listed under Liquidity positions."
              : "No outcome shares or LP positions in this wallet."} />
              <Link href="/markets" className="inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-bold text-brand-link hover:underline">Explore markets</Link></div>
          ) : (
            <div className="flex flex-col gap-3">
              {positions.map((h) => (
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
                  : "Indexed activity is unavailable for this deployment."
              }
            />
          ) : (
            <div className="flex max-h-[420px] flex-col gap-1.5 overflow-y-auto pr-1">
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

function PositionRow({ h }: { h: Holding & {cost: number | null} }) {
  const pnlPct = h.cost ? (h.markValue - h.cost) / h.cost : null;
  const entry = h.cost == null ? null : h.cost * 1e7 / Number(h.yes + h.no);
  const both = h.yes > 0n && h.no > 0n;
  return (
    <Link
      href={`/market/${h.market.id}`}
      className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40"
    >
      <div className="flex items-center gap-2">
        {both ? <><OutcomePill outcome="yes"/><OutcomePill outcome="no"/></> : <OutcomePill outcome={h.side} />}
        <span className="line-clamp-1 text-[13px] font-semibold">{h.market.question}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted-fg">
        <span>
          {both ? formatUnits(h.yes) + " YES · " + formatUnits(h.no) + " NO" :
            formatUnits(h[h.side]) + " sh" + (entry == null ? " · " : " @ " + cents(entry) + " → ") + cents(h.current)}
        </span>
        {h.claimable > 0 ? (
          <span className="text-yes">Claim {h.claimable.toFixed(7)} {ASSET_LABEL} →</span>
        ) : pnlPct == null ? (
          <span>{valueLabel(h.markValue)}</span>
        ) : (
          <span className={pnlPct >= 0 ? "text-yes" : "text-no"}>{signedPct(pnlPct)}</span>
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
        {a.name === "liq_rem" && a.shares != null && (
          <div className="font-mono text-xs text-secondary-fg">{a.shares.toLocaleString("en-US", { maximumFractionDigits: 7 })} LP burned</div>
        )}
        {a.amount != null && (
          <div className="font-mono text-[12px] text-secondary-fg">{valueLabel(a.amount)}</div>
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
