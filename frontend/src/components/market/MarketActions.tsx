"use client";

import { useState } from "react";
import { Bell, BellRing, Flag, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildWalletActionChallengeXdr } from "@/lib/wallet-action-client";
import { useWatchlist } from "@/lib/watchlist";
import { config } from "@/lib/stellar";

const REPORT_REASONS = [
  ["duplicate", "Duplicate market"],
  ["invalid_criteria", "Invalid resolution criteria"],
  ["misleading", "Misleading description"],
  ["unsafe_content", "Unsafe content"],
  ["other", "Other"],
] as const;

export function MarketActions({
  marketId,
  question,
}: {
  marketId: number;
  question: string;
}) {
  const { isWatched, toggle } = useWatchlist();
  const watched = isWatched(marketId);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: question, text: question, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Market link copied");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Could not share this market");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => void share()}>
        <Share2 aria-hidden="true" />
        Share
      </Button>
      <Button
        variant={watched ? "secondary" : "outline"}
        size="sm"
        aria-pressed={watched}
        onClick={() => {
          toggle(marketId);
          toast.success(watched ? "Removed from watchlist" : "Added to watchlist");
        }}
      >
        {watched ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}
        {watched ? "Watching" : "Watch"}
      </Button>
      <ReportDialog marketId={marketId} />
    </div>
  );
}

function ReportDialog({ marketId }: { marketId: number }) {
  const {
    address,
    connected,
    connecting,
    connect,
    signTransaction,
    getWalletNetwork,
  } = useWallet();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number][0]>(
    "invalid_criteria"
  );
  const [evidenceRef, setEvidenceRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!connected || !address) {
      await connect();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if ((await getWalletNetwork()) !== config.networkPassphrase) {
        throw new Error("Switch your wallet to the app network and try again.");
      }
      const payload = { evidenceRef: evidenceRef.trim(), marketId, reason };
      const issuedAt = Date.now();
      const challenge = await buildWalletActionChallengeXdr(
        "report_market",
        address,
        payload,
        issuedAt
      );
      const signedXdr = await signTransaction(challenge);
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, issuedAt, signedXdr, ...payload }),
      });
      const result = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !result.ok) {
        throw new Error(result.error ?? "Could not submit report.");
      }
      toast.success("Report submitted for transparent review");
      setEvidenceRef("");
      setOpen(false);
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "Could not submit report.";
      if (/reject|denied|cancel/i.test(message)) {
        toast.message("Signing cancelled");
      } else {
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-[0.8rem] font-medium text-muted-fg transition-colors hover:bg-muted hover:text-foreground"
      >
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        Report
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report market #{marketId}</DialogTitle>
          <DialogDescription>
            Reports are wallet-signed and logged for review. A report never
            changes the market outcome or silently hides on-chain data.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="report-reason">Reason</Label>
            <select
              id="report-reason"
              value={reason}
              onChange={(event) =>
                setReason(
                  event.target.value as (typeof REPORT_REASONS)[number][0]
                )
              }
              className="h-10 w-full rounded-lg border border-border-strong bg-background px-3 text-sm"
            >
              {REPORT_REASONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="report-evidence">Evidence reference (optional)</Label>
            <Input
              id="report-evidence"
              value={evidenceRef}
              maxLength={500}
              onChange={(event) => setEvidenceRef(event.target.value)}
              placeholder="IPFS CID or https://…"
            />
          </div>
          {error && (
            <p className="rounded-lg border border-no/30 bg-no/5 px-3 py-2 text-sm text-no">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            onClick={() => void submit()}
            disabled={submitting || connecting}
          >
            {submitting && <Loader2 className="animate-spin" aria-hidden="true" />}
            {!connected
              ? connecting
                ? "Connecting…"
                : "Connect wallet"
              : submitting
                ? "Signing…"
                : "Sign and submit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
