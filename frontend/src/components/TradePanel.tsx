"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import {
  prepareTrade,
  submitSignedTx,
  getUsdcBalance,
  displayYesFraction,
  getFeeBps,
  NoQuoteError,
} from "@/lib/contract";
import {
  config,
  NETWORK_LABEL,
  DEFAULT_SLIPPAGE_BPS,
  ASSET_LABEL as USDC_LABEL,
} from "@/lib/stellar";
import { ParsedMarket, ParsedPosition, MarketState } from "@/lib/types";
import { cents, usd } from "@/lib/format";
import { formatUnits, parseUnits } from "@/lib/trade-quote";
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

// The asset label follows the selected deployment.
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
      return `Your wallet isn’t on Stellar ${NETWORK_LABEL}. Switch networks in your wallet and try again.`;
    case "wallet-locked":
      return "Your wallet is locked. Unlock it, then submit the order again.";
    case "insufficient-balance":
      return e.balance != null
        ? `You have ${e.balance.toFixed(7)} ${USDC_LABEL}. This order exceeds the available balance.`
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
  const input = parseUnits(amount);
  const quoteKey = [address, market.id, mode, side, input, market.yesReserve, market.noReserve].join("/");
  type Preview = Awaited<ReturnType<typeof prepareTrade>>;
  const [result, setResult] = useState<{ key: string; preview?: Preview; problem?: string } | null>(null);
  const current = result?.key === quoteKey ? result : null;
  const [now, setNow] = useState(0);
  const preview = current?.preview && now < current.preview.validUntil ? current.preview : undefined;
  const amountNum = Number(amount) || 0;
  // Fees are taken from the input (protocol + LP); the rest is invested.
  const feeAmount = feeBps != null ? (amountNum * feeBps) / 10000 : 0;
  const held = position?.raw[side] ?? 0n;
  const overSell = mode === "sell" && input != null && input > held;

  // Read the clock in an effect (not during render) to keep render pure.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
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

  // Sign exactly the simulated envelope displayed to the trader. Ignore
  // late results if the wallet, amount, side or market changed during RPC.
  useEffect(() => {
    if (!address || !connected || !input || !tradeable || overSell || busy) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const fresh = await prepareTrade(mode, address!, market.id, input!, side === "yes");
        if (!cancelled) setResult({ key: quoteKey, preview: fresh });
      } catch (e) {
        if (!cancelled) setResult({ key: quoteKey, problem: cleanSimError(String(e)) });
      }
      if (!cancelled) timer = setTimeout(refresh, 30000);
    }
    timer = setTimeout(refresh, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [address, connected, input, mode, side, market.id, quoteKey, tradeable, overSell, busy]);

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
        if (!preview || Date.now() >= preview.validUntil) throw new NoQuoteError();
        xdr = preview.xdr;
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
      setResult(null);
      setPhase("idle");
    }
  }

  async function handleSell() {
    if (!connected || !address) return;
    if (!input || overSell) return;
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
        if (!preview || Date.now() >= preview.validUntil) throw new NoQuoteError();
        xdr = preview.xdr;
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
      setResult(null);
      setPhase("idle");
    }
  }

  const submitDisabled = busy || !input || !preview || now >= preview.validUntil || overSell;
  const unit = mode === "buy" ? "shares" : USDC_LABEL;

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
            aria-pressed={mode === m}
            disabled={busy}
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
              aria-pressed={active}
              disabled={busy}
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
        <label htmlFor="order-quantity" className="font-mono text-[11px] uppercase tracking-wide text-dim">
          {mode === "buy" ? `Amount (${USDC_LABEL})` : "Shares to sell"}
        </label>
        {mode === "sell" && (
          <button
            disabled={busy}
            onClick={() => {
              setAmount(held > 0n ? formatUnits(held) : "");
              setError(null);
            }}
            className="font-mono text-[11px] text-primary hover:text-primary-hover"
          >
            Max {formatUnits(held)}
          </button>
        )}
      </div>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center rounded-lg border border-border-strong bg-background px-3">
          {mode === "buy" && USDC_LABEL !== "test VUSD" && <span className="font-mono text-sm text-dim">$</span>}
          <input
            id="order-quantity"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(null);
            }}
            disabled={!tradeable || busy}
            className="min-w-0 w-full bg-transparent px-2 py-2.5 font-mono text-sm text-foreground placeholder:text-dim focus:outline-none disabled:opacity-50"
          />
        </div>
        <div className="w-[92px] rounded-lg border border-border-strong bg-background px-2 py-2.5 text-center font-mono text-xs text-muted-fg">
          {mode === "buy" ? USDC_LABEL : "shares"}
        </div>
      </div>

      {/* Breakdown */}
      <div className="mb-4 space-y-2 font-mono text-[12px]">
        <Line label="Spot price" value={cents(price)} />
        <div role="status">
          <Line label="Simulated output" value={preview ? formatUnits(preview.quoted) + " " + unit : "—"} />
          <Line label="Minimum received" value={preview ? formatUnits(preview.minOut) + " " + unit : "—"} />
          {amount && !input && <p className="mt-2 text-warning">Enter a positive amount with up to seven decimal places.</p>}
          {connected && tradeable && input && !overSell && !preview && (
            <p className="break-words text-muted-fg">{current?.problem ?? "Requesting a quote…"}</p>
          )}
        </div>
        {preview && now > 0 && !busy && <p className="text-xs text-primary">Quote valid for {Math.ceil((preview.validUntil - now) / 1000)}s · Refreshes automatically</p>}
        {mode === "buy" ? (
          <>
            {feeBps != null && (
              <Line
                label={`Est. fee (${(feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2)}%)`}
                value={input ? (USDC_LABEL === "test VUSD" ? feeAmount.toFixed(7) + " VUSD" : usd(feeAmount)) : "—"}
              />
            )}
            <Line label="Max slippage" value={SLIPPAGE_LABEL} />
            <div className="h-px bg-border" />
            <div className="flex flex-wrap justify-between gap-2 [overflow-wrap:anywhere]">
              <span className="text-secondary-fg">Potential payout</span>
              <span className="font-semibold text-yes">
                {preview ? formatUnits(preview.quoted) + " " + USDC_LABEL : "—"}
              </span>
            </div>
          </>
        ) : (
          <>
            <Line label="You hold" value={`${formatUnits(held)} sh`} />
            {feeBps != null && (
              <Line
                label={`Est. fee (${(feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2)}%)`}
                value="from proceeds"
              />
            )}
            <Line label="Max slippage" value={SLIPPAGE_LABEL} />
            <div className="h-px bg-border" />
            <div className="flex flex-wrap justify-between gap-2 [overflow-wrap:anywhere]">
              <span className="text-secondary-fg">Simulated proceeds</span>
              <span className="font-semibold text-foreground">
                {preview ? formatUnits(preview.quoted) + " " + USDC_LABEL : "—"}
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
          onClick={() => void connect().catch(() => toast.error("Wallet connection cancelled or unavailable."))}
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
              You only hold {formatUnits(held)} {side} shares.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-2 [overflow-wrap:anywhere]">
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
