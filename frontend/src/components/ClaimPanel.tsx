"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Trophy } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import {
  buildClaimTx,
  claimablePayout,
  isRestoreFootprintRequired,
  submitSignedTx,
} from "@/lib/contract";
import { ASSET_LABEL, config, NETWORK_LABEL } from "@/lib/stellar";
import { ParsedMarket, ParsedPosition, Outcome } from "@/lib/types";
import { formatUnits, positionPayout } from "@/lib/trade-quote";

const OUTCOME_LABEL: Record<Outcome, string> = {
  [Outcome.Yes]: "YES",
  [Outcome.No]: "NO",
  [Outcome.Void]: "VOID",
};

export function ClaimPanel({
  market,
  position,
  onClaimed,
}: {
  market: ParsedMarket;
  position: ParsedPosition;
  onClaimed?: () => void;
}) {
  const { connected, connecting, connect, signTransaction, getWalletNetwork, address } =
    useWallet();
  const [phase, setPhase] = useState<"idle" | "checking" | "restoring" | "signing" | "submitting">("idle");

  const claimable = claimablePayout(market, position);
  if (claimable <= 0) return null; // unresolved, already claimed, or losing side

  const amount = formatUnits(positionPayout(position.raw.yes, position.raw.no, market.outcome!)) + " " + ASSET_LABEL;
  const busy = phase !== "idle";
  const outcomeLabel = market.outcome != null ? OUTCOME_LABEL[market.outcome] : "—";

  async function handleClaim() {
    if (!address || busy) return;
    setPhase("checking");
    try {
      const net = await getWalletNetwork();
      if (net !== config.networkPassphrase) {
        toast.error(`Switch your wallet to Stellar ${NETWORK_LABEL}, then claim again.`);
        return;
      }
      let xdr: string;
      try {
        xdr = await buildClaimTx(address, market.id);
      } catch (error) {
        if (!isRestoreFootprintRequired(error)) throw error;
        setPhase("restoring");
        toast.loading("Restoring your position…", { id: "claim-restore" });
        const signedRestore = await signTransaction(error.restoreXdr);
        await submitSignedTx(signedRestore);
        toast.success("Position restored. Preparing claim…", {
          id: "claim-restore",
        });
        xdr = await buildClaimTx(address, market.id);
      }

      setPhase("signing");
      let signedXdr: string;
      try {
        signedXdr = await signTransaction(xdr);
      } catch (e) {
        const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
        if (/reject|denied|declin|cancel/.test(msg)) {
          toast.message("Claim cancelled");
          return;
        }
        toast.error("Couldn't sign the claim. Unlock your wallet and retry.");
        return;
      }

      setPhase("submitting");
      const { hash } = await submitSignedTx(signedXdr);
      toast.success(`Claimed ${amount} · ${hash.slice(0, 8)}…`);
      onClaimed?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Claim failed");
    } finally {
      setPhase("idle");
    }
  }

  return (
    <div className="rounded-xl border border-[color:var(--yes)]/40 bg-[color:var(--yes)]/8 p-5">
      <div className="mb-1 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-yes">
        <Trophy className="h-3.5 w-3.5" /> Payout ready
      </div>
      <p className="mb-4 text-sm leading-relaxed text-secondary-fg">
        This market resolved{" "}
        <span className="font-semibold text-yes">{outcomeLabel}</span>. Your shares redeem for{" "}
        <span className="font-mono font-semibold text-foreground">{amount}</span>.
      </p>
      {position.archived && (
        <p className="mb-4 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
          This position is archived. Claiming will first ask your wallet to sign
          a Soroban restore transaction.
        </p>
      )}
      {!connected ? (
        <button
          onClick={() => void connect().catch(() => {})}
          disabled={connecting}
          className="w-full rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {connecting ? "Connecting…" : "Connect wallet to claim"}
        </button>
      ) : (
        <button
          onClick={() => void handleClaim()}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {phase === "checking" ? "Checking…" : phase === "signing"
            ? "Awaiting signature…"
            : phase === "restoring"
              ? "Restoring your position…"
            : phase === "submitting"
              ? "Claiming…"
              : `Claim ${amount}`}
        </button>
      )}
    </div>
  );
}
