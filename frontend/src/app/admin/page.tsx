"use client";

import { useState } from "react";
import { toast } from "sonner";
import { TriangleAlert } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import { buildCreateMarketTx, submitSignedTx } from "@/lib/contract";
import { listingProblem } from "@/lib/listing";
import { parseUnits } from "@/lib/trade-quote";
import { IS_P1 } from "@/lib/networks";
import { dateTime } from "@/lib/format";
import { ADMIN_ADDRESS, ASSET_LABEL, NETWORK_LABEL } from "@/lib/stellar";
import { STELLAR_EXPERT_TX, truncateAddr } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function AdminPage() {
  const { connected, address, connect, connecting, signTransaction } = useWallet();
  const [loading, setLoading] = useState(false);

  const [question, setQuestion] = useState("");
  const [category, setCategory] = useState(IS_P1 ? "crypto_price" : "football");
  const [criteriaRef, setCriteriaRef] = useState("");
  const [lockTime, setLockTime] = useState("");
  const [resolveTime, setResolveTime] = useState("");
  const [disputeWindow, setDisputeWindow] = useState("7200");
  const [positionCap, setPositionCap] = useState("5000");
  const [bond, setBond] = useState("1000");
  const [initialLiquidity, setInitialLiquidity] = useState("1000");

  const deposit = parseUnits(initialLiquidity);
  const stake = parseUnits(bond);
  const cap = /^0(?:\.0{0,7})?$/.test(positionCap) ? 0n : parseUnits(positionCap);
  const bondBelowLiquidity = stake != null && deposit != null && stake < deposit;
  const lock = Math.floor(Date.parse(lockTime) / 1000);
  const observation = Math.floor(Date.parse(resolveTime) / 1000);
  const seconds = /^\d+$/.test(disputeWindow) ? Number(disputeWindow) : NaN;
  const utc = Number.isFinite(observation) ? new Date(observation * 1000).toISOString().slice(0, 19).replace("T", " ") : "";
  const problem = listingProblem({ question, category, criteriaRef, lock, observation, seconds, stake, deposit, cap }, IS_P1);

  const notAdmin = !!ADMIN_ADDRESS && !!address && address !== ADMIN_ADDRESS;

  const resetForm = () => {
    setQuestion("");
    setCategory(IS_P1 ? "crypto_price" : "football");
    setCriteriaRef("");
    setLockTime("");
    setResolveTime("");
    setDisputeWindow("7200");
    setPositionCap("5000");
    setBond("1000");
    setInitialLiquidity("1000");
  };

  const handleCreateMarket = async () => {
    if (!address || notAdmin || loading || problem || cap == null || !stake || !deposit) return;
    if (lock * 1000 <= Date.now()) {
      toast.error("Choose a future lock time.");
      return;
    }

    setLoading(true);
    try {
      const xdr = await buildCreateMarketTx(address, {
        question,
        category,
        criteriaRef,
        lockTime: lock,
        resolveTime: observation,
        disputeWindow: seconds,
        positionCap: cap,
        bond: stake,
        initialLiquidity: deposit,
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
        Admin · {NETWORK_LABEL} · {ASSET_LABEL}
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
        Create market
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-fg">
        The contract requires admin and creator authorization. This form uses the same wallet for both.
        The suggested bond covers the initial liquidity.
      </p>

      {!connected ? (
        <div className="mt-8 rounded-xl border border-dashed border-border-strong bg-surface/40 px-6 py-12 text-center">
          <p className="text-sm text-muted-fg">
            Connect your wallet to access admin functions.
          </p>
          <Button className="mt-4" onClick={() => void connect().catch(() => toast.error("Wallet connection cancelled or unavailable."))} disabled={connecting}>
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
                account. Switch wallets to submit this form.
              </p>
            </div>
          )}

          <div className="mt-8 space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6">
            <div className="space-y-2">
              <Label htmlFor="question">Question</Label>
              <Input id="question"
                placeholder={IS_P1 ? "Will BTC/USD be at or above $45000 at … UTC?" : "Will Team A beat Team B?"}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category">Category (symbol)</Label>
                <Input id="category"
                  placeholder={IS_P1 ? "crypto_price" : "football"}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="criteriaRef">Criteria reference</Label>
                <Input id="criteriaRef"
                  placeholder={IS_P1 ? "sha256:…" : "ipfs://…"}
                  value={criteriaRef}
                  onChange={(e) => setCriteriaRef(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="lockTime">Lock time (local)</Label>
                <Input id="lockTime"
                  type="datetime-local"
                  value={lockTime}
                  onChange={(e) => setLockTime(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="resolveTime">Observation time (local)</Label>
                <Input id="resolveTime"
                  type="datetime-local"
                  value={resolveTime}
                  onChange={(e) => setResolveTime(e.target.value)}
                />
              </div>
            </div>

            {IS_P1 && (
              <div className="rounded-lg bg-background p-4 text-sm leading-relaxed text-secondary-fg">
                <h2 className="mb-2 font-semibold">Reflector criteria</h2>
                <p>Use crypto_price or forex with a five-minute UTC observation. For tokenized_stock, use NVDAX/USD at the close of a UTC hour and lock trading before or at the start of that hour.</p>
                <p className="my-2 font-mono text-xs">Will BTC/USD be at or above $45000 at {utc || "YYYY-MM-DD HH:MM:SS"} UTC?</p>
                {Number.isFinite(lock) && <p>Trading closes {dateTime(new Date(lock * 1000))}.</p>}
                <p className="mt-2">Check the exact JSON with the keeper before signing. This form checks the reference format only. It cannot publish or verify a new file.</p>
              </div>
            )}
            <div className="h-px bg-border" />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="disputeWindow">Dispute window (s)</Label>
                <Input id="disputeWindow"
                  type="number"
                  value={disputeWindow}
                  onChange={(e) => setDisputeWindow(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="positionCap">Position cap ({ASSET_LABEL})</Label>
                <Input id="positionCap"
                  type="number"
                  value={positionCap}
                  onChange={(e) => setPositionCap(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bond">Bond ({ASSET_LABEL})</Label>
                <Input id="bond"
                  type="number"
                  value={bond}
                  onChange={(e) => setBond(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="initialLiquidity">Initial liquidity ({ASSET_LABEL})</Label>
              <Input id="initialLiquidity"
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
                  Bond is below the suggested amount.
                </span>
              )}
            </div>

            {problem && <p role="status" className="text-sm text-warning">{problem}</p>}
            <Button
              className="w-full"
              onClick={handleCreateMarket}
              disabled={loading || notAdmin || !!problem}
            >
              {loading ? "Creating…" : "Create market"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
