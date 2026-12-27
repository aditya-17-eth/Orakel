import { ExternalLink } from "lucide-react";
import {
  disputeDelaySeconds,
  isPending,
  type AdversarialRun as AdversarialRunData,
  type RunLeg,
} from "@/lib/adversarial-run";
import { STELLAR_EXPERT_TX, truncateAddr } from "@/lib/format";
import { Pending } from "@/components/Pending";
import { cn } from "@/lib/utils";

function outcomeClass(outcome: string): string {
  if (outcome === "YES") return "text-yes";
  if (outcome === "NO") return "text-no";
  return "text-warning";
}

function closedAtLabel(closedAt: string): string {
  const ms = Date.parse(closedAt);
  if (!Number.isFinite(ms)) return closedAt;
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

function LegRow({ label, leg }: { label: string; leg: RunLeg }) {
  return (
    <div className="grid grid-cols-1 gap-2 border-t border-border px-4 py-3 sm:grid-cols-[112px_1fr_auto] sm:items-center sm:gap-4">
      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
        {label}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
        <span className={cn("font-semibold", outcomeClass(String(leg.outcome)))}>
          {leg.outcome}
        </span>
        <span className="text-muted-fg">·</span>
        <span className="text-secondary-fg">{leg.actor}</span>
        <span className="text-muted-fg">·</span>
        {isPending(leg.closedAt) ? (
          <Pending />
        ) : (
          <span className="font-mono text-xs text-muted-fg">
            {closedAtLabel(leg.closedAt)}
          </span>
        )}
      </div>
      <div className="justify-self-start sm:justify-self-end">
        {isPending(leg.txHash) ? (
          <Pending label="tx TODO" />
        ) : (
          <a
            href={STELLAR_EXPERT_TX(leg.txHash)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-primary transition-colors hover:text-primary-hover"
          >
            {truncateAddr(leg.txHash, 6, 6)}
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-background px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-dim">
        {label}
      </div>
      <div className="mt-1 font-mono text-lg font-semibold text-foreground">
        {value}
      </div>
    </div>
  );
}

export function AdversarialRun({ run }: { run: AdversarialRunData }) {
  const delay = disputeDelaySeconds(run);

  return (
    <figure className="not-prose my-8 overflow-hidden rounded-xl border border-border-strong bg-surface">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary">
          Market {run.marketId} — adversarial run
        </span>
        <span className="font-mono text-xs text-dim">
          {isPending(run.date) ? <Pending /> : run.date} · testnet
        </span>
      </figcaption>

      <LegRow label="Proposed" leg={run.propose} />
      <LegRow label="Disputed" leg={run.dispute} />
      <LegRow label="Resolved" leg={run.resolve} />

      <div className="grid grid-cols-1 gap-3 border-t border-border p-4 sm:grid-cols-3">
        <Stat
          label="Dispute delay"
          value={delay == null ? <Pending /> : `${delay}s`}
        />
        <Stat
          label="Keeper bond forfeited"
          value={
            isPending(run.keeperBondForfeited) ? (
              <Pending />
            ) : (
              `${run.keeperBondForfeited} USDC`
            )
          }
        />
        <Stat
          label="Watcher payout"
          value={
            isPending(run.watcherPayout) ? (
              <Pending />
            ) : (
              `${run.watcherPayout} USDC`
            )
          }
        />
      </div>
    </figure>
  );
}
