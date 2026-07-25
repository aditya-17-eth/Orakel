"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import {
  buildBuyTx,
  submitSignedTx,
  getUsdcBalance,
  displayYesFraction,
  getFeeBps,
  quoteBuy,
} from "@/lib/contract";
import { config, NETWORK_LABEL, USDC_TO_stroop } from "@/lib/stellar";
import { ParsedMarket, MarketState } from "@/lib/types";
import { cents, usd } from "@/lib/format";
import { cn } from "@/lib/utils";

type TradeError =
  | { kind: "wrong-network" }
  | { kind: "wallet-locked" }
  | { kind: "insufficient-balance"; balance: number | null }
  | { kind: "simulation"; detail: string }
  | { kind: "timeout"; hash?: string }
  | { kind: "generic"; detail: string };

const ERROR_COPY: Record<TradeError["kind"], { title: string }> = {
  "wrong-network": { title: "Wrong network" },
  "wallet-locked": { title: "Wallet locked" },
  "insufficient-balance": { title: "Insufficient balance" },
  simulation: { title: "Trade can’t be completed" },
  timeout: { title: "Confirmation timed out" },
  generic: { title: "Something went wrong" },
};

function errorMessage(e: TradeError): string {
  switch (e.kind) {
    case "wrong-network":
      return `Your wallet isn’t on Stellar ${NETWORK_LABEL}. Switch networks in your wallet and try again.`;
    case "wallet-locked":
      return "Your wallet is locked. Unlock it, then submit the order again.";
    case "insufficient-balance":
      return e.balance != null
        ? `You have ${usd(e.balance)} USDC — not enough for this order.`
        : "You don’t have enough USDC for this order.";
    case "simulation":
      return `The network rejected the trade: ${e.detail}`;
    case "timeout":
      return "The network didn’t confirm in time. Check your wallet history before retrying.";
    case "generic":
      return e.detail;
  }
}

export function TradePanel({
  market,
  onTraded,
}: {
  market: ParsedMarket;
  onTraded?: () => void;
}) {
  const { connected, connecting, connect, signTransaction, getWalletNetwork, address } =
    useWallet();
  const [side, setSide] = useState<"yes" | "no">("yes");
  const [amount, setAmount] = useState("");
  const [phase, setPhase] = useState<"idle" | "checking" | "signing" | "submitting">(
    "idle"
  );
  const [error, setError] = useState<TradeError | null>(null);
  const [feeBps, setFeeBps] = useState<number | null>(null);

  const yes = displayYesFraction(market);
  const price = side === "yes" ? yes : 1 - yes;
  const effPrice = Math.min(Math.max(price, 0.0001), 0.9999);
  const amountNum = Number(amount) || 0;
  // Fees are taken from the input (protocol + LP); the rest is invested.
  const feeAmount = feeBps != null ? (amountNum * feeBps) / 10000 : 0;
  const invest = Math.max(0, amountNum - feeAmount);
  const estShares = invest / effPrice;
  const potentialPayout = estShares; // each winning share redeems for 1 USDC

  // Read the clock in an effect (not during render) to keep render pure.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    getFeeBps()
      .then((f) => setFeeBps(f ? f.totalBps : null))
      .catch(() => setFeeBps(null));
  }, []);
  const tradeable =
    market.state === MarketState.Open &&
    now < market.lockTime.getTime();
  const busy = phase !== "idle";

  const buttonLabel =
    phase === "checking"
      ? "Checking…"
      : phase === "signing"
        ? "Awaiting signature…"
        : phase === "submitting"
          ? "Submitting…"
          : `Buy ${side === "yes" ? "Yes" : "No"} · ${cents(price)}`;

  async function handleBuy() {
    if (!connected || !address) return;
    if (amountNum <= 0) return;
    setError(null);

    try {
      // 1) network
      setPhase("checking");
      const net = await getWalletNetwork();
      if (net !== config.networkPassphrase) {
        setError({ kind: "wrong-network" });
        return;
      }

      // 2) balance
      const balance = await getUsdcBalance(address);
      if (balance != null && balance < amountNum) {
        setError({ kind: "insufficient-balance", balance });
        return;
      }

      // 3) build + simulate
      let xdr: string;
      try {
        const collateralIn = USDC_TO_stroop(amount);
        const quotedShares = await quoteBuy(
          address,
          market.id,
          collateralIn,
          side === "yes"
        );
        // Require at least 98.5% of the simulated quote.
        const minSharesOut = (quotedShares * 9_850n) / 10_000n;
        xdr = await buildBuyTx(
          address,
          market.id,
          collateralIn,
          minSharesOut,
          side === "yes"
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/simulation/i.test(msg)) {
          setError({ kind: "simulation", detail: cleanSimError(msg) });
        } else {
          setError({ kind: "generic", detail: msg });
        }
        return;
      }

      // 4) sign
      setPhase("signing");
      let signedXdr: string;
      try {
        signedXdr = await signTransaction(xdr);
      } catch (e) {
        const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
        if (/reject|denied|declin|cancel/.test(msg)) {
          toast.message("Order cancelled");
          return;
        }
        setError({ kind: "wallet-locked" });
        return;
      }

      // 5) submit + confirm
      setPhase("submitting");
      try {
        const { hash } = await submitSignedTx(signedXdr);
        toast.success(`Order filled · ${hash.slice(0, 8)}…`);
        setAmount("");
        onTraded?.();
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/timed out|timeout/i.test(msg)) {
          const hash = msg.match(/hash:\s*([0-9a-f]+)/i)?.[1];
          setError({ kind: "timeout", hash });
        } else {
          setError({ kind: "generic", detail: msg });
        }
      }
    } finally {
      setPhase("idle");
    }
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
        Order
      </div>

      {/* YES / NO toggle */}
      <div className="mb-4 grid grid-cols-2 gap-2">
        {(["yes", "no"] as const).map((s) => {
          const active = side === s;
          const p = s === "yes" ? yes : 1 - yes;
          return (
            <button
              key={s}
              onClick={() => setSide(s)}
              className={cn(
                "rounded-lg border py-3 text-center transition-colors",
                active
                  ? s === "yes"
                    ? "border-[color:var(--yes)]/50 bg-[color:var(--yes)]/12"
                    : "border-[color:var(--no)]/50 bg-[color:var(--no)]/12"
                  : "border-border-strong hover:border-muted-fg"
              )}
            >
              <div className="font-mono text-[11px] uppercase tracking-wide text-muted-fg">
                Buy {s}
              </div>
              <div
                className={cn(
                  "font-mono text-lg font-semibold",
                  s === "yes" ? "text-yes" : "text-no"
                )}
              >
                {cents(p)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Amount */}
      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wide text-dim">
        Amount (USDC)
      </label>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex flex-1 items-center rounded-lg border border-border-strong bg-background px-3">
          <span className="font-mono text-sm text-dim">$</span>
          <input
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^0-9.]/g, ""));
              setError(null);
            }}
            disabled={!tradeable}
            className="w-full bg-transparent px-2 py-2.5 font-mono text-sm text-foreground placeholder:text-dim focus:outline-none disabled:opacity-50"
          />
        </div>
        <div className="w-[92px] rounded-lg border border-border-strong bg-background px-2 py-2.5 text-center font-mono text-xs text-muted-fg">
          {estShares > 0 ? `${estShares.toFixed(0)} sh` : "— sh"}
        </div>
      </div>

      {/* Breakdown */}
      <div className="mb-4 space-y-2 font-mono text-[12px]">
        <Line label="Avg. price" value={cents(price)} />
        <Line label="Est. shares" value={estShares > 0 ? estShares.toFixed(1) : "—"} />
        {feeBps != null && (
          <Line
            label={`Fee (${(feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2)}%)`}
            value={amountNum > 0 ? usd(feeAmount) : "—"}
          />
        )}
        <div className="h-px bg-border" />
        <div className="flex justify-between">
          <span className="text-secondary-fg">Potential payout</span>
          <span className="font-semibold text-yes">
            {potentialPayout > 0 ? usd(potentialPayout) : "—"}
          </span>
        </div>
      </div>

      {error && <ErrorBox error={error} />}

      {!tradeable ? (
        <div className="rounded-lg border border-border-strong bg-surface-raised/40 py-3 text-center font-mono text-[12px] text-muted-fg">
          Trading closed for this market
        </div>
      ) : !connected ? (
        <button
          onClick={() => void connect().catch(() => {})}
          disabled={connecting}
          className="w-full rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {connecting ? "Connecting…" : "Connect wallet to trade"}
        </button>
      ) : (
        <button
          onClick={() => void handleBuy()}
          disabled={busy || amountNum <= 0}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {buttonLabel}
        </button>
      )}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-fg">{label}</span>
      <span className="text-foreground">{value}</span>
    </div>
  );
}

function ErrorBox({ error }: { error: TradeError }) {
  return (
    <div className="mb-4 rounded-lg border border-[color:var(--no)]/40 bg-[color:var(--no)]/8 p-3">
      <div className="flex items-center gap-2 text-no">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="text-[13px] font-semibold">{ERROR_COPY[error.kind].title}</span>
      </div>
      <p className="mt-1 text-[12px] leading-relaxed text-secondary-fg">
        {errorMessage(error)}
      </p>
    </div>
  );
}

function cleanSimError(msg: string): string {
  return msg.replace(/^.*simulation failed:\s*/i, "").slice(0, 160) || "unknown reason";
}
