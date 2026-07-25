"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import {
  buildAddLiquidityTx,
  buildRemoveLiquidityTx,
  buildClaimLpTx,
  getUserLpShares,
  isRestoreFootprintRequired,
  submitSignedTx,
} from "@/lib/contract";
import {
  config,
  NETWORK_LABEL,
  USDC_TO_stroop,
  USDC_DECIMALS,
} from "@/lib/stellar";
import { ParsedMarket, MarketState } from "@/lib/types";
import { usd } from "@/lib/format";
import { cn } from "@/lib/utils";

const SCALE = 10 ** USDC_DECIMALS;

export function LiquidityPanel({
  market,
  onChanged,
}: {
  market: ParsedMarket;
  onChanged?: () => void;
}) {
  const { connected, connecting, connect, signTransaction, getWalletNetwork, address } =
    useWallet();
  const [tab, setTab] = useState<"add" | "remove">("add");
  const [amount, setAmount] = useState("");
  const [lpShares, setLpShares] = useState(0); // base units
  const [phase, setPhase] = useState<
    "idle" | "restoring" | "signing" | "submitting"
  >("idle");
  const [error, setError] = useState<string | null>(null);

  const loadLp = useCallback(async () => {
    if (connected && address) {
      setLpShares(await getUserLpShares(market.id, address).catch(() => 0));
    } else {
      setLpShares(0);
    }
  }, [connected, address, market.id]);

  useEffect(() => {
    queueMicrotask(() => void loadLp());
  }, [loadLp]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const resolved = market.state === MarketState.Resolved;
  const canAdd =
    market.state === MarketState.Open && now < market.lockTime.getTime();
  const lpDisplay = lpShares / SCALE;
  const busy = phase !== "idle";
  const amountNum = Number(amount) || 0;

  const lpClaimPayout =
    market.totalLpShares > 0
      ? (market.poolPayoutTotal * lpShares) / market.totalLpShares
      : 0;

  async function ensureNetwork(): Promise<boolean> {
    const net = await getWalletNetwork();
    if (net !== config.networkPassphrase) {
      setError(`Switch your wallet to Stellar ${NETWORK_LABEL} and try again.`);
      return false;
    }
    return true;
  }

  async function run(build: () => Promise<string>, success: string, resetAmount = true) {
    if (!address) return;
    setError(null);
    try {
      if (!(await ensureNetwork())) return;
      let xdr: string;
      try {
        xdr = await build();
      } catch (error) {
        if (!isRestoreFootprintRequired(error)) throw error;
        setPhase("restoring");
        toast.loading("Restoring your LP position…", { id: "lp-restore" });
        const signedRestore = await signTransaction(error.restoreXdr);
        await submitSignedTx(signedRestore);
        toast.success("LP position restored. Preparing claim…", {
          id: "lp-restore",
        });
        xdr = await build();
      }
      setPhase("signing");
      let signedXdr: string;
      try {
        signedXdr = await signTransaction(xdr);
      } catch (e) {
        const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
        if (/reject|denied|declin|cancel/.test(msg)) {
          toast.message("Cancelled");
          return;
        }
        setError("Couldn't sign. Unlock your wallet and retry.");
        return;
      }
      setPhase("submitting");
      const { hash } = await submitSignedTx(signedXdr);
      toast.success(`${success} · ${hash.slice(0, 8)}…`);
      if (resetAmount) setAmount("");
      await loadLp();
      onChanged?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/simulation failed:/i.test(msg) ? msg.replace(/^.*simulation failed:\s*/i, "").slice(0, 160) : msg);
    } finally {
      setPhase("idle");
    }
  }

  const handleAdd = () =>
    amountNum > 0 &&
    run(() => buildAddLiquidityTx(address!, market.id, USDC_TO_stroop(amount)), "Liquidity added");

  const handleRemove = () => {
    if (amountNum <= 0) return;
    const requested = USDC_TO_stroop(amount);
    const balance = BigInt(Math.trunc(lpShares));
    const lpBase = requested > balance ? balance : requested;
    if (lpBase <= 0n) return;
    return run(() => buildRemoveLiquidityTx(address!, market.id, lpBase), "Liquidity removed");
  };

  const handleClaimLp = () =>
    run(() => buildClaimLpTx(address!, market.id), "LP payout claimed", false);

  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
          Liquidity
        </div>
        <div className="font-mono text-[11px] text-muted-fg">
          Yours: <span className="text-secondary-fg">{lpDisplay.toFixed(2)}</span> LP
        </div>
      </div>

      {resolved ? (
        // After resolution LP shares redeem via claim_lp (pro-rata pool payout).
        lpShares > 0 ? (
          <>
            <p className="mb-4 text-sm leading-relaxed text-secondary-fg">
              This market resolved. Claim your LP share of the pool —{" "}
              <span className="font-mono font-semibold text-foreground">
                {usd(lpClaimPayout)}
              </span>
              .
            </p>
            <ActionButton
              connected={connected}
              connecting={connecting}
              connect={connect}
              busy={busy}
              phase={phase}
              onClick={handleClaimLp}
              idleLabel={`Claim LP · ${usd(lpClaimPayout)}`}
            />
          </>
        ) : (
          <p className="text-sm text-muted-fg">
            Market resolved — no liquidity position to settle.
          </p>
        )
      ) : (
        <>
          {/* Add / Remove toggle */}
          <div className="mb-4 grid grid-cols-2 gap-2">
            {(["add", "remove"] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t);
                  setAmount("");
                  setError(null);
                }}
                className={cn(
                  "rounded-lg border py-2.5 text-center font-mono text-[12px] uppercase tracking-wide transition-colors",
                  tab === t
                    ? "border-primary/50 bg-primary/10 text-foreground"
                    : "border-border-strong text-muted-fg hover:border-muted-fg"
                )}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="mb-3 flex items-center justify-between">
            <label className="font-mono text-[11px] uppercase tracking-wide text-dim">
              {tab === "add" ? "Amount (USDC)" : "LP shares"}
            </label>
            {tab === "remove" && lpDisplay > 0 && (
              <button
                onClick={() => setAmount(String(lpDisplay))}
                className="font-mono text-[11px] text-primary hover:text-primary-hover"
              >
                Max
              </button>
            )}
          </div>
          <div className="mb-4 flex items-center rounded-lg border border-border-strong bg-background px-3">
            {tab === "add" && <span className="font-mono text-sm text-dim">$</span>}
            <input
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^0-9.]/g, ""));
                setError(null);
              }}
              disabled={tab === "add" ? !canAdd : lpShares <= 0}
              className="w-full bg-transparent px-2 py-2.5 font-mono text-sm text-foreground placeholder:text-dim focus:outline-none disabled:opacity-50"
            />
          </div>

          <p className="mb-4 text-[12px] leading-relaxed text-muted-fg">
            {tab === "add"
              ? "Deposit USDC to receive LP shares and earn a share of the 1% LP fee. Any surplus outcome shares are credited to your position."
              : "Burn LP shares to receive YES + NO shares back (not USDC) plus your accrued fees. After resolution, claim the pool instead."}
          </p>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-no/40 bg-no/8 p-3 text-[12px] text-secondary-fg">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-no" />
              {error}
            </div>
          )}

          {tab === "add" && !canAdd ? (
            <div className="rounded-lg border border-border-strong bg-surface-raised/40 py-3 text-center font-mono text-[12px] text-muted-fg">
              Adding liquidity is closed (market locked)
            </div>
          ) : (
            <ActionButton
              connected={connected}
              connecting={connecting}
              connect={connect}
              busy={busy}
              phase={phase}
              onClick={tab === "add" ? handleAdd : handleRemove}
              disabled={amountNum <= 0 || (tab === "remove" && lpShares <= 0)}
              idleLabel={tab === "add" ? "Add liquidity" : "Remove liquidity"}
            />
          )}
        </>
      )}
    </div>
  );
}

function ActionButton({
  connected,
  connecting,
  connect,
  busy,
  phase,
  onClick,
  idleLabel,
  disabled,
}: {
  connected: boolean;
  connecting: boolean;
  connect: () => Promise<void>;
  busy: boolean;
  phase: "idle" | "restoring" | "signing" | "submitting";
  onClick: () => void;
  idleLabel: string;
  disabled?: boolean;
}) {
  if (!connected) {
    return (
      <button
        onClick={() => void connect().catch(() => {})}
        disabled={connecting}
        className="w-full rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      disabled={busy || disabled}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {phase === "signing"
        ? "Awaiting signature…"
        : phase === "restoring"
          ? "Restoring your position…"
        : phase === "submitting"
          ? "Submitting…"
          : idleLabel}
    </button>
  );
}
