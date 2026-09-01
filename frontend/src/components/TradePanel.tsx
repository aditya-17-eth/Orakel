"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import {
  buildBuyTx,
  buildSellTx,
  submitSignedTx,
  getUsdcBalance,
  displayYesFraction,
  getFeeBps,
  NoQuoteError,
} from "@/lib/contract";
import {
  config,
  USDC_TO_stroop,
  DEFAULT_SLIPPAGE_BPS,
  NETWORK,
} from "@/lib/stellar";
import { ParsedMarket, ParsedPosition, MarketState } from "@/lib/types";
import { cents, usd } from "@/lib/format";
import { cn } from "@/lib/utils";

type TradeError =
  | { kind: "wrong-network" }
  | { kind: "wallet-locked" }
  | { kind: "insufficient-balance"; balance: number | null }
  | { kind: "simulation"; detail: string }
  | { kind: "slippage" }
  | { kind: "timeout"; hash?: string }
  | { kind: "generic"; detail: string };

const ERROR_COPY: Record<TradeError["kind"], { title: string }> = {
  "wrong-network": { title: "Wrong network" },
  "wallet-locked": { title: "Wallet locked" },
  "insufficient-balance": { title: "Insufficient balance" },
  simulation: { title: "Trade can’t be completed" },
  slippage: { title: "Price moved" },
  timeout: { title: "Confirmation timed out" },
  generic: { title: "Something went wrong" },
};

// Test USDC on testnet, the real asset on mainnet.
const USDC_LABEL = NETWORK === "mainnet" ? "USDC" : "test USDC";
const SLIPPAGE_LABEL = `${(DEFAULT_SLIPPAGE_BPS / 100).toFixed(
  DEFAULT_SLIPPAGE_BPS % 100 === 0 ? 0 : 2
)}%`;

/**
 * The contract's `SlippageExceeded = 20` revert, which Soroban surfaces as
 * `Error(Contract, #20)` inside the simulation error string.
 */
const SLIPPAGE_EXCEEDED_CODE = 20;
function isSlippageRevert(message: string): boolean {
  const m = /Error\(Contract,\s*#(\d+)\)/.exec(message);
  return m ? Number(m[1]) === SLIPPAGE_EXCEEDED_CODE : false;
}

function errorMessage(e: TradeError): string {
  switch (e.kind) {
    case "wrong-network":
      return "Your wallet is on the wrong network. Switch networks in your wallet and try again.";
    case "wallet-locked":
      return "Your wallet is locked. Unlock it, then submit the order again.";
    case "insufficient-balance":
      return e.balance != null
        ? `You have ${usd(e.balance)} ${USDC_LABEL} — not enough for this order.`
        : `You don’t have enough ${USDC_LABEL} for this order.`;
    case "simulation":
      return `The network rejected the trade: ${e.detail}`;
    case "slippage":
      return `The price moved by more than ${SLIPPAGE_LABEL} while the order was being prepared, so it was not filled. Try again to get a fresh quote.`;
    case "timeout":
      return "The network didn’t confirm in time. Check your wallet history before retrying.";
    case "generic":
      return e.detail;
  }
}

export function TradePanel({
  market,
  position,
  onTraded,
}: {
  market: ParsedMarket;
  position?: ParsedPosition | null;
  onTraded?: () => void;
}) {
  const { connected, connecting, connect, signTransaction, getWalletNetwork, address } =
    useWallet();
  const [mode, setMode] = useState<"buy" | "sell">("buy");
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

  // Sell side: `amount` is a share count. Proceeds ≈ shares × price, less fees
  // (an estimate — the pool's closed-form + slippage set the exact amount).
  const sideShares = side === "yes" ? position?.yes ?? 0 : position?.no ?? 0;
  const grossProceeds = amountNum * effPrice;
  const estProceeds = Math.max(0, grossProceeds - (feeBps != null ? (grossProceeds * feeBps) / 10000 : 0));

  // Read the clock in an effect (not during render) to keep render pure.
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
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
    (now === 0 || now < market.lockTime.getTime());
  const busy = phase !== "idle";

  const buttonLabel =
    phase === "checking"
      ? "Checking…"
      : phase === "signing"
        ? "Awaiting signature…"
        : phase === "submitting"
          ? "Submitting…"
          : `${mode === "buy" ? "Buy" : "Sell"} ${side === "yes" ? "Yes" : "No"} · ${cents(price)}`;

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
        // min_shares_out is derived inside from the simulated quote and
        // DEFAULT_SLIPPAGE_BPS — never zero.
        xdr = await buildBuyTx(
          address,
          market.id,
          USDC_TO_stroop(amountNum),
          side === "yes"
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (e instanceof NoQuoteError || isSlippageRevert(msg)) {
          setError({ kind: "slippage" });
        } else if (/simulation/i.test(msg)) {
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

  async function handleSell() {
    if (!connected || !address) return;
    if (amountNum <= 0 || amountNum > sideShares) return;
    setError(null);
    try {
      setPhase("checking");
      const net = await getWalletNetwork();
      if (net !== config.networkPassphrase) {
        setError({ kind: "wrong-network" });
        return;
      }

      let xdr: string;
      try {
        // min_amount_out is derived inside from the simulated quote and
        // DEFAULT_SLIPPAGE_BPS — never zero.
        xdr = await buildSellTx(
          address,
          market.id,
          USDC_TO_stroop(amountNum), // shares_in (7-decimal scale, same as USDC)
          side === "yes"
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (e instanceof NoQuoteError || isSlippageRevert(msg)) {
          setError({ kind: "slippage" });
        } else if (/simulation/i.test(msg)) {
          setError({ kind: "simulation", detail: cleanSimError(msg) });
        } else {
          setError({ kind: "generic", detail: msg });
        }
        return;
      }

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

      setPhase("submitting");
      try {
        const { hash } = await submitSignedTx(signedXdr);
        toast.success(`Sold · ${hash.slice(0, 8)}…`);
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

  const overSell = mode === "sell" && amountNum > sideShares;
  const submitDisabled = busy || amountNum <= 0 || overSell;

  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-4 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
        Order
      </div>

      {/* Buy / Sell mode */}
      <div className="mb-4 flex rounded-lg border border-border bg-background p-1">
        {(["buy", "sell"] as const).map((m) => (
          <button
            key={m}
            onClick={() => {
              setMode(m);
              setAmount("");
              setError(null);
            }}
            className={cn(
              "flex-1 rounded-md py-1.5 text-center font-mono text-[12px] uppercase tracking-wide transition-colors",
              mode === m
                ? "bg-surface-raised text-foreground"
                : "text-muted-fg hover:text-secondary-fg"
            )}
          >
            {m}
          </button>
        ))}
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
                {mode} {s}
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
      <div className="mb-1.5 flex items-center justify-between">
        <label className="font-mono text-[11px] uppercase tracking-wide text-dim">
          {mode === "buy" ? "Amount (USDC)" : "Shares to sell"}
        </label>
        {mode === "sell" && (
          <button
            onClick={() => {
              setAmount(sideShares > 0 ? String(sideShares) : "");
              setError(null);
            }}
            className="font-mono text-[11px] text-primary hover:text-primary-hover"
          >
            Max {sideShares.toFixed(2)}
          </button>
        )}
      </div>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex flex-1 items-center rounded-lg border border-border-strong bg-background px-3">
          {mode === "buy" && <span className="font-mono text-sm text-dim">$</span>}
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
          {mode === "buy"
            ? estShares > 0
              ? `${estShares.toFixed(0)} sh`
              : "— sh"
            : amountNum > 0
              ? usd(estProceeds)
              : "$—"}
        </div>
      </div>

      {/* Breakdown */}
      <div className="mb-4 space-y-2 font-mono text-[12px]">
        <Line label="Avg. price" value={cents(price)} />
        {mode === "buy" ? (
          <>
            <Line label="Est. shares" value={estShares > 0 ? estShares.toFixed(1) : "—"} />
            {feeBps != null && (
              <Line
                label={`Fee (${(feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2)}%)`}
                value={amountNum > 0 ? usd(feeAmount) : "—"}
              />
            )}
            <Line label="Max slippage" value={SLIPPAGE_LABEL} />
            <div className="h-px bg-border" />
            <div className="flex justify-between">
              <span className="text-secondary-fg">Potential payout</span>
              <span className="font-semibold text-yes">
                {potentialPayout > 0 ? usd(potentialPayout) : "—"}
              </span>
            </div>
          </>
        ) : (
          <>
            <Line label="You hold" value={`${sideShares.toFixed(2)} sh`} />
            {feeBps != null && (
              <Line
                label={`Fee (${(feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2)}%)`}
                value="from proceeds"
              />
            )}
            <Line label="Max slippage" value={SLIPPAGE_LABEL} />
            <div className="h-px bg-border" />
            <div className="flex justify-between">
              <span className="text-secondary-fg">Est. proceeds</span>
              <span className="font-semibold text-foreground">
                {amountNum > 0 ? `≈ ${usd(estProceeds)}` : "—"}
              </span>
            </div>
          </>
        )}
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
        <>
          <button
            onClick={() => void (mode === "buy" ? handleBuy() : handleSell())}
            disabled={submitDisabled}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {buttonLabel}
          </button>
          {overSell && (
            <p className="mt-2 text-center font-mono text-[11px] text-no">
              You only hold {sideShares.toFixed(2)} {side} shares.
            </p>
          )}
        </>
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
