"use client";

import { useState } from "react";
import { toast } from "sonner";
import { TriangleAlert } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import { buildCreateMarketTx, submitSignedTx } from "@/lib/contract";
import { USDC_TO_stroop, ADMIN_ADDRESS } from "@/lib/stellar";
import { STELLAR_EXPERT_TX, truncateAddr } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function AdminPage() {
  const { connected, address, connect, connecting, signTransaction } = useWallet();
  const [loading, setLoading] = useState(false);

  const [question, setQuestion] = useState("");
  const [category, setCategory] = useState("football");
  const [criteriaRef, setCriteriaRef] = useState("");
  const [lockTime, setLockTime] = useState("");
  const [resolveTime, setResolveTime] = useState("");
  const [disputeWindow, setDisputeWindow] = useState("7200");
  const [positionCap, setPositionCap] = useState("5000");
  const [bond, setBond] = useState("1000");
  const [initialLiquidity, setInitialLiquidity] = useState("1000");

  const bondBelowLiquidity =
    Number(bond) > 0 &&
    Number(initialLiquidity) > 0 &&
    Number(bond) < Number(initialLiquidity);

  const notAdmin = !!ADMIN_ADDRESS && !!address && address !== ADMIN_ADDRESS;

  const resetForm = () => {
    setQuestion("");
    setCategory("football");
    setCriteriaRef("");
    setLockTime("");
    setResolveTime("");
    setDisputeWindow("7200");
    setPositionCap("5000");
    setBond("1000");
    setInitialLiquidity("1000");
  };

  const handleCreateMarket = async () => {
    if (!address || !question || !lockTime || !resolveTime) return;

    setLoading(true);
    try {
      const xdr = await buildCreateMarketTx(address, {
        question,
        category,
        criteriaRef,
        lockTime: Math.floor(new Date(lockTime).getTime() / 1000),
        resolveTime: Math.floor(new Date(resolveTime).getTime() / 1000),
        disputeWindow: parseInt(disputeWindow, 10),
        positionCap: USDC_TO_stroop(parseFloat(positionCap)),
        bond: USDC_TO_stroop(parseFloat(bond)),
        initialLiquidity: USDC_TO_stroop(parseFloat(initialLiquidity)),
      });

      toast.loading("Waiting for signature…", { id: "create-market" });
      const signedXdr = await signTransaction(xdr);

      toast.loading("Creating market…", { id: "create-market" });
      const { hash } = await submitSignedTx(signedXdr);

      toast.success(`Market created — ${truncateAddr(hash, 6, 6)}`, {
        id: "create-market",
        action: {
          label: "View",
          onClick: () => window.open(STELLAR_EXPERT_TX(hash), "_blank"),
        },
      });
      resetForm();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to create market", {
        id: "create-market",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-10 sm:py-14">
      <div className="font-mono text-xs uppercase tracking-[0.22em] text-primary">
        Admin
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
        Create market
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-fg">
        Admin-only. The connected wallet must be the contract admin — the network
        enforces it. House rule: bond ≥ initial liquidity (M-1).
      </p>

      {!connected ? (
        <div className="mt-8 rounded-xl border border-dashed border-border-strong bg-surface/40 px-6 py-12 text-center">
          <p className="text-sm text-muted-fg">
            Connect your wallet to access admin functions.
          </p>
          <Button className="mt-4" onClick={connect} disabled={connecting}>
            {connecting ? "Connecting…" : "Connect wallet"}
          </Button>
        </div>
      ) : (
        <>
          {notAdmin && (
            <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/5 px-4 py-3">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <p className="text-sm text-secondary-fg">
                This wallet ({truncateAddr(address ?? "")}) isn&apos;t the admin
                account. You can fill the form, but the transaction will fail on
                simulation.
              </p>
            </div>
          )}

          <div className="mt-8 space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6">
            <div className="space-y-2">
              <Label>Question</Label>
              <Input
                placeholder="Will Team A beat Team B?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Category (symbol)</Label>
                <Input
                  placeholder="football"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Criteria reference (IPFS CID)</Label>
                <Input
                  placeholder="ipfs://…"
                  value={criteriaRef}
                  onChange={(e) => setCriteriaRef(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Lock time</Label>
                <Input
                  type="datetime-local"
                  value={lockTime}
                  onChange={(e) => setLockTime(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Resolve time</Label>
                <Input
                  type="datetime-local"
                  value={resolveTime}
                  onChange={(e) => setResolveTime(e.target.value)}
                />
              </div>
            </div>

            <div className="h-px bg-border" />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Dispute window (s)</Label>
                <Input
                  type="number"
                  value={disputeWindow}
                  onChange={(e) => setDisputeWindow(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Position cap (USDC)</Label>
                <Input
                  type="number"
                  value={positionCap}
                  onChange={(e) => setPositionCap(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Bond (USDC)</Label>
                <Input
                  type="number"
                  value={bond}
                  onChange={(e) => setBond(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Initial liquidity (USDC)</Label>
              <Input
                type="number"
                value={initialLiquidity}
                onChange={(e) => setInitialLiquidity(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-fg">
              <span className="rounded-full border border-border-strong px-2 py-0.5 font-mono text-xs">
                Bond {bond || "0"}
              </span>
              <span className={bondBelowLiquidity ? "text-warning" : ""}>≥</span>
              <span className="rounded-full border border-border-strong px-2 py-0.5 font-mono text-xs">
                Liquidity {initialLiquidity || "0"}
              </span>
              {bondBelowLiquidity && (
                <span className="text-xs text-warning">
                  Bond is below liquidity — violates M-1.
                </span>
              )}
            </div>

            <Button
              className="w-full"
              onClick={handleCreateMarket}
              disabled={loading || !question || !lockTime || !resolveTime}
            >
              {loading ? "Creating…" : "Create market"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
