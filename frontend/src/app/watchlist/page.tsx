"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, Settings2 } from "lucide-react";
import { getMarket, getUserPosition } from "@/lib/contract";
import {
  MarketState,
  Outcome,
  type ParsedMarket,
  type ParsedPosition,
} from "@/lib/types";
import { useWatchlist, type AlertPreferences } from "@/lib/watchlist";
import { useWallet } from "@/components/WalletProvider";
import { MarketCard } from "@/components/MarketCard";
import { Skeleton } from "@/components/ui/skeleton";
import { dateTime } from "@/lib/format";

export default function WatchlistPage() {
  const { ids, ready, preferences, setPreferences } = useWatchlist();
  const { address, connected } = useWallet();
  const [markets, setMarkets] = useState<ParsedMarket[]>([]);
  const [positions, setPositions] = useState<Map<number, ParsedPosition>>(
    new Map()
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    Promise.all(ids.map((id) => getMarket(id)))
      .then((loaded) => {
        if (!cancelled) {
          setMarkets(
            loaded.filter((market): market is ParsedMarket => market != null)
          );
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [ids, ready]);

  useEffect(() => {
    if (!connected || !address || markets.length === 0) return;
    let cancelled = false;
    Promise.all(
      markets.map(async (market) => [
        market.id,
        await getUserPosition(market.id, address),
      ] as const)
    ).then((loaded) => {
      if (cancelled) return;
      setPositions(
        new Map(
          loaded.filter(
            (entry): entry is readonly [number, ParsedPosition] =>
              entry[1] != null
          )
        )
      );
    });
    return () => {
      cancelled = true;
    };
  }, [address, connected, markets]);

  const alerts = useMemo(
    () =>
      buildAlerts(
        markets,
        connected ? positions : new Map(),
        preferences
      ),
    [connected, markets, positions, preferences]
  );

  return (
    <main className="mx-auto max-w-[1320px] px-4 py-10 sm:px-10">
      <div className="grid gap-6 border-b border-border pb-8 lg:grid-cols-[1fr_360px]">
        <div>
          <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
            Personal market radar
          </div>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em]">
            Watchlist
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-fg">
            Follow public markets without creating an account. Your list and
            alert preferences stay in this browser.
          </p>
        </div>
        <AlertSettings
          preferences={preferences}
          onChange={setPreferences}
        />
      </div>

      {alerts.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
            <BellRing className="h-4 w-4 text-primary" />
            In-app alerts
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {alerts.map((alert) => (
              <a
                key={alert.key}
                href={`/market/${alert.marketId}`}
                className="rounded-xl border border-primary/20 bg-primary/5 p-4 transition-colors hover:border-primary/40"
              >
                <div className="font-mono text-[10px] uppercase tracking-wide text-primary">
                  {alert.label}
                </div>
                <div className="mt-1 line-clamp-2 text-sm font-semibold">
                  {alert.question}
                </div>
                <div className="mt-2 text-xs text-muted-fg">{alert.detail}</div>
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-56 rounded-xl" />
            ))}
          </div>
        ) : markets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-strong px-6 py-16 text-center">
            <div className="font-semibold">Your watchlist is empty</div>
            <p className="mt-1 text-sm text-muted-fg">
              Use the bell on any market to follow it here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {markets.map((market) => (
              <MarketCard key={market.id} market={market} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function AlertSettings({
  preferences,
  onChange,
}: {
  preferences: AlertPreferences;
  onChange: (next: AlertPreferences) => void;
}) {
  const labels: Array<[keyof AlertPreferences, string]> = [
    ["marketLocks", "Trading closes"],
    ["outcomeProposed", "Outcome proposed"],
    ["disputeDeadline", "Dispute deadline"],
    ["marketResolved", "Market resolved"],
    ["claimablePayout", "Claimable payout"],
  ];
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <Settings2 className="h-4 w-4 text-dim" />
        Alert preferences
      </div>
      <div className="grid grid-cols-2 gap-2">
        {labels.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-xs text-muted-fg">
            <input
              type="checkbox"
              checked={preferences[key]}
              onChange={(event) =>
                onChange({ ...preferences, [key]: event.target.checked })
              }
              className="accent-[color:var(--primary)]"
            />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-dim">
        In-app only. Valantyr never requests browser notification permission
        without a separate explicit opt-in.
      </p>
    </div>
  );
}

interface WatchAlert {
  key: string;
  marketId: number;
  label: string;
  question: string;
  detail: string;
}

function buildAlerts(
  markets: ParsedMarket[],
  positions: Map<number, ParsedPosition>,
  preferences: AlertPreferences
): WatchAlert[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const alerts: WatchAlert[] = [];

  for (const market of markets) {
    if (
      preferences.marketLocks &&
      market.state === MarketState.Open &&
      market.lockTime.getTime() >= now &&
      market.lockTime.getTime() <= now + day
    ) {
      alerts.push({
        key: `${market.id}:lock`,
        marketId: market.id,
        label: "Closing soon",
        question: market.question,
        detail: `Trading closes ${dateTime(market.lockTime)}.`,
      });
    }
    if (
      preferences.outcomeProposed &&
      market.state === MarketState.Proposed
    ) {
      alerts.push({
        key: `${market.id}:proposed`,
        marketId: market.id,
        label: "Outcome proposed",
        question: market.question,
        detail: "Review the evidence before the challenge window ends.",
      });
    }
    if (
      preferences.disputeDeadline &&
      (market.state === MarketState.Proposed ||
        market.state === MarketState.Disputed) &&
      market.proposalTime.getTime() > 0
    ) {
      const deadline = new Date(
        market.proposalTime.getTime() + market.disputeWindow * 1000
      );
      if (deadline.getTime() >= now) {
        alerts.push({
          key: `${market.id}:dispute`,
          marketId: market.id,
          label: "Dispute deadline",
          question: market.question,
          detail: `Challenge window ends ${dateTime(deadline)}.`,
        });
      }
    }
    if (preferences.marketResolved && market.state === MarketState.Resolved) {
      alerts.push({
        key: `${market.id}:resolved`,
        marketId: market.id,
        label: "Resolved",
        question: market.question,
        detail: "The final outcome and settlement trail are available.",
      });
    }
    const position = positions.get(market.id);
    const winning =
      position &&
      ((market.outcome === Outcome.Yes && position.yes > 0) ||
        (market.outcome === Outcome.No && position.no > 0) ||
        (market.outcome === Outcome.Void &&
          (position.yes > 0 || position.no > 0)));
    if (
      preferences.claimablePayout &&
      market.state === MarketState.Resolved &&
      winning
    ) {
      alerts.push({
        key: `${market.id}:claim`,
        marketId: market.id,
        label: "Claim available",
        question: market.question,
        detail: "Your connected wallet holds claimable shares.",
      });
    }
  }
  return alerts;
}
