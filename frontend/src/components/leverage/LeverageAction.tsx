"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import {
  buildOpenLeverageTx,
  leverageEnabled,
  quoteLeverageOpen,
  type LeverageOpenQuote,
} from "@/lib/leverage-contract";
import {
  getUsdcBalance,
  isRestoreFootprintRequired,
  submitSignedTx,
} from "@/lib/contract";
import {
  config,
  NETWORK_LABEL,
  stroopToUSDC,
  USDC_TO_stroop,
} from "@/lib/stellar";
import { MarketState, type ParsedMarket } from "@/lib/types";
import { usd } from "@/lib/format";

export function LeverageAction({
  market,
  side,
  collateral,
  leverage,
}: {
  market: ParsedMarket;
  side: "yes" | "no";
  collateral: string;
  leverage: number;
}) {
  const {
    address,
    connected,
    connecting,
    connect,
    getWalletNetwork,
    signTransaction,
  } = useWallet();
  const [phase, setPhase] = useState<
    "idle" | "quoting" | "restoring" | "signing" | "submitting"
  >("idle");
  const [quote, setQuote] = useState<LeverageOpenQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const enabled = leverageEnabled();
  const amount = Number(collateral) || 0;
  const busy = phase !== "idle";

  useEffect(() => {
    if (!enabled || amount <= 0 || leverage <= 1) {
      queueMicrotask(() => {
        setQuote(null);
        setQuoteError("");
      });
      return;
    }
    let cancelled = false;
    const timeout = setTimeout(() => {
      quoteLeverageOpen(
        USDC_TO_stroop(collateral),
        Math.round(leverage * 10_000)
      )
        .then((next) => {
          if (cancelled) return;
          setQuote(next);
          setQuoteError("");
        })
        .catch((error) => {
          if (cancelled) return;
          setQuote(null);
          setQuoteError(
            error instanceof Error ? error.message : "Quote unavailable."
          );
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [amount, collateral, enabled, leverage]);

  async function openPosition() {
    if (!enabled) return;
    if (!connected || !address) {
      await connect();
      return;
    }
    if (amount <= 0 || leverage <= 1) return;
    if (
      market.state !== MarketState.Open ||
      Date.now() >= market.lockTime.getTime()
    ) {
      setQuoteError("This market is no longer open for leverage.");
      return;
    }

    try {
      setQuoteError("");
      setPhase("quoting");
      const walletNetwork = await getWalletNetwork();
      if (walletNetwork !== config.networkPassphrase) {
        throw new Error(`Switch your wallet to Stellar ${NETWORK_LABEL} and try again.`);
      }
      const balance = await getUsdcBalance(address);
      if (balance != null && balance < amount) {
        throw new Error(
          `You need ${usd(amount)} collateral but have ${usd(balance)}.`
        );
      }

      const build = () =>
        buildOpenLeverageTx(
          address,
          market.id,
          side === "yes",
          USDC_TO_stroop(collateral),
          Math.round(leverage * 10_000)
        );
      let built;
      try {
        built = await build();
      } catch (error) {
        if (!isRestoreFootprintRequired(error)) throw error;
        setPhase("restoring");
        toast.loading("Restoring archived leverage storage…", {
          id: "leverage-open-restore",
        });
        const signedRestore = await signTransaction(error.restoreXdr);
        await submitSignedTx(signedRestore);
        toast.success("Leverage storage restored.", {
          id: "leverage-open-restore",
        });
        built = await build();
      }
      const { xdr, quotedShares } = built;
      setPhase("signing");
      const signed = await signTransaction(xdr);
      setPhase("submitting");
      const { hash } = await submitSignedTx(signed);
      toast.success(
        `Leveraged position opened · ${stroopToUSDC(quotedShares).toFixed(2)} shares · ${hash.slice(0, 8)}…`
      );
      window.dispatchEvent(new Event("orakel:leverage-updated"));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to open position.";
      if (/reject|denied|declin|cancel/i.test(message)) {
        toast.message("Leverage order cancelled");
      } else {
        setQuoteError(cleanLeverageError(message));
      }
    } finally {
      setPhase("idle");
    }
  }

  const label = !enabled
    ? "Leverage contract not configured"
    : !connected
      ? connecting
        ? "Connecting…"
        : "Connect wallet"
      : leverage <= 1
        ? "Choose leverage above 1×"
        : phase === "quoting"
          ? "Simulating position…"
          : phase === "restoring"
            ? "Restoring position storage…"
          : phase === "signing"
            ? "Awaiting signature…"
            : phase === "submitting"
              ? `Confirming on ${NETWORK_LABEL}…`
              : `Open ${leverage}× ${side.toUpperCase()}`;

  return (
    <div className="flex flex-col gap-3">
      {quote && (
        <div className="rounded-lg border border-border bg-background px-3 py-3 font-mono text-[11px]">
          <div className="flex justify-between text-muted-fg">
            <span>On-chain position size</span>
            <span className="text-foreground">{usd(quote.positionSize)}</span>
          </div>
          <div className="mt-2 flex justify-between text-muted-fg">
            <span>Pool debt</span>
            <span className="text-foreground">{usd(quote.debt)}</span>
          </div>
          <div className="mt-2 flex justify-between text-muted-fg">
            <span>Origination fee</span>
            <span className="text-foreground">{usd(quote.fee)}</span>
          </div>
        </div>
      )}

      {quoteError && (
        <div className="flex items-start gap-2 rounded-lg border border-[color:var(--no)]/35 bg-[color:var(--no)]/8 px-3 py-2.5 text-xs text-no">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{quoteError}</span>
        </div>
      )}

      <button
        type="button"
        disabled={busy || connecting || !enabled}
        onClick={openPosition}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {label}
      </button>

      <div className="font-mono text-[10px] leading-relaxed text-dim">
        3× maximum · 5% hard fee ceiling · 1.5% share slippage guard.
        Borrowed USDC stays in the contract and cannot be withdrawn by the
        borrower.
      </div>
    </div>
  );
}

function cleanLeverageError(message: string): string {
  if (/too close|#14/.test(message.toLowerCase())) {
    return "This market is too close to its lock time.";
  }
  if (/exposure|#16/.test(message.toLowerCase())) {
    return "This market has reached its leverage exposure limit.";
  }
  if (/utilization|#15/.test(message.toLowerCase())) {
    return "The lending pool has reached its utilization limit.";
  }
  if (/liquidity|#9/.test(message.toLowerCase())) {
    return "The leverage pool does not have enough available USDC.";
  }
  return message.replace(/^Leverage simulation failed:\s*/i, "");
}
