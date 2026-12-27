"use client";

import { useEffect, useState } from "react";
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
import { config, ASSET_LABEL, NETWORK_LABEL } from "@/lib/stellar";
import { ParsedMarket, MarketState } from "@/lib/types";
import { parseUnits, formatUnits, poolShare } from "@/lib/trade-quote";
import { cn } from "@/lib/utils";


export function LiquidityPanel({
  market,
  locked,
  onChanged,
}: {
  market: ParsedMarket;
  locked: boolean;
  onChanged?: () => void;
}) {
  const { connected, connecting, connect, signTransaction, getWalletNetwork, address } =
    useWallet();
  const [tab, setTab] = useState<"add" | "remove">("add");
  const [amount, setAmount] = useState("");
  const [shares, setLpShares] = useState<bigint | null>();
  const [revision, setRevision] = useState(0);
  const lpShares = shares ?? 0n;
  const [phase, setPhase] = useState<"idle" | "checking" | "restoring" | "signing" | "submitting">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (address) getUserLpShares(market.id, address)
      .then(n => { if (active) setLpShares(n); });
    return () => { active = false; };
  }, [address, market.id, revision, market.state]);

  const resolved = market.state === MarketState.Resolved;
  const canAdd = market.state === MarketState.Open && !locked;
  const busy = phase !== "idle";
  const input = parseUnits(amount);
  const exceeds = tab === "remove" && input != null && input > lpShares;
  const payout = poolShare(market.poolRaw, lpShares, market.lpRaw);
  const lpClaimPayout = payout == null ? "Unavailable" : formatUnits(payout) + " " + ASSET_LABEL;

  async function ensureNetwork(): Promise<boolean> {
    const net = await getWalletNetwork();
    if (net !== config.networkPassphrase) {
      setError(`Switch your wallet to Stellar ${NETWORK_LABEL} and try again.`);
      return false;
    }
    return true;
  }

  async function run(build: () => Promise<string>, success: string, resetAmount = true) {
    if (!address || busy) return;
    setPhase("checking");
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
      setRevision(n => n + 1);
      onChanged?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/simulation failed:/i.test(msg) ? msg.replace(/^.*simulation failed:\s*/i, "").slice(0, 160) : msg);
    } finally {
      setPhase("idle");
    }
  }

  const handleAdd = () => input && canAdd &&
    run(() => buildAddLiquidityTx(address!, market.id, input), "Liquidity added");
  const handleRemove = () => input && !exceeds &&
    run(() => buildRemoveLiquidityTx(address!, market.id, input), "Liquidity removed");

  const handleClaimLp = () =>
    run(() => buildClaimLpTx(address!, market.id), "LP payout claimed", false);

  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
          Liquidity
        </div>
        <div className="font-mono text-[11px] text-muted-fg">
          {connected && <span className="text-secondary-fg">{shares == null ? "—" : formatUnits(shares)} LP</span>}
        </div>
      </div>

      {connected && shares === null && <p className="mb-3 text-sm text-warning">LP balance unavailable. <button type="button" className="underline" onClick={() => setRevision(n => n + 1)}>Retry</button></p>}
      {connected && shares === undefined && <p className="text-sm text-muted-fg">Checking LP balance…</p>}
      {error && <p role="alert" className="mb-3 flex gap-2 break-words text-sm text-no"><AlertTriangle className="size-4 shrink-0"/>{error}</p>}
      {resolved ? shares == null ? null : (
        // After resolution LP shares redeem via claim_lp (pro-rata pool payout).
        lpShares > 0 ? (
          <>
            <p className="mb-4 text-sm leading-relaxed text-secondary-fg">
              Your estimated share of the pool is{" "}
              <span className="font-mono font-semibold text-foreground">
                {lpClaimPayout}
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
              disabled={payout == null}
              idleLabel={`Claim LP · ${lpClaimPayout}`}
            />
          </>
        ) : (
          <p className="text-sm text-muted-fg">
            No remaining LP shares for this wallet.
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
            <label htmlFor="lp-quantity" className="font-mono text-[11px] uppercase tracking-wide text-dim">
              {tab === "add" ? `Amount (${ASSET_LABEL})` : "LP shares"}
            </label>
            {tab === "remove" && lpShares > 0n && (
              <button
                onClick={() => setAmount(formatUnits(lpShares))}
                className="font-mono text-[11px] text-primary hover:text-primary-hover"
              >
                Max
              </button>
            )}
          </div>
          <div className="mb-4 flex items-center rounded-lg border border-border-strong bg-background px-3">
            {tab === "add" && <span className="font-mono text-sm text-dim">{ASSET_LABEL === "test VUSD" ? "VUSD" : "$"}</span>}
            <input
              id="lp-quantity"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError(null);
              }}
              disabled={tab === "add" ? !canAdd : lpShares <= 0}
              className="min-w-0 w-full bg-transparent px-2 py-2.5 font-mono text-sm text-foreground placeholder:text-dim focus:outline-none disabled:opacity-50"
            />
          </div>

          <p className="mb-4 text-[12px] leading-relaxed text-muted-fg">
            {tab === "add"
              ? "Deposit collateral to receive LP shares and earn a share of trading fees. Any excess outcome shares are credited to your position."
              : "Burn LP shares to receive YES + NO shares back as positions plus your accrued fees. After resolution, claim the pool instead."}
          </p>

          {amount && !input && <p className="mb-3 text-sm text-warning">Enter a positive amount with up to seven decimals.</p>}
          {exceeds && <p className="mb-3 text-sm text-warning">This exceeds your LP balance.</p>}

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
              disabled={!input || exceeds}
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
  phase: "idle" | "checking" | "restoring" | "signing" | "submitting";
  onClick: () => void;
  idleLabel: string;
  disabled?: boolean;
}) {
  if (!connected) {
    return (
      <button
        onClick={() => void connect().catch(() => toast.error("Wallet connection cancelled or unavailable."))}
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
      {phase === "checking" ? "Checking…" : phase === "signing"
        ? "Awaiting signature…"
        : phase === "restoring"
          ? "Restoring your position…"
        : phase === "submitting"
          ? "Submitting…"
          : idleLabel}
    </button>
  );
}
