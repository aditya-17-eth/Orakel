"use client";

import type { Settlement } from "@/lib/record";
import { ASSET_LABEL } from "@/lib/stellar";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ExternalLink } from "lucide-react";
import { ParsedMarket, MarketState, Outcome } from "@/lib/types";
import { fetchTimeline } from "@/lib/api";
import type { TimelineEvent } from "@/app/api/markets/[id]/timeline/route";
import { Skeleton } from "@/components/ui/skeleton";
import {
  dateTime,
  usd,
  truncateAddr,
  STELLAR_EXPERT_TX,
  STELLAR_EXPERT_ACCOUNT,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatUnits } from "@/lib/trade-quote";
import { challengeStep } from "@/lib/challenge-step";

type StepKey =
  | "open"
  | "locked"
  | "proposed"
  | "disputed"
  | "resolved"
  | "claims";

interface Step {
  key: StepKey;
  label: string;
  reached: boolean;
  actorLabel?: string;
  actor?: string;
  bond?: number;
  ts?: number | null;
  txHash?: string | null;
  outcome?: string;
  note?: string;
  dominant?: boolean; // Disputed → the product's core moment
}

function outcomeName(o: number | null | undefined): string {
  if (o === Outcome.Yes) return "YES";
  if (o === Outcome.No) return "NO";
  if (o === Outcome.Void) return "VOID";
  return "—";
}

export function ResolutionTimeline({ market, record }: { market: ParsedMarket; record?: Settlement }) {
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => fetchTimeline(market.id)
      .then((res) => {
        if (cancelled) return;
        setEvents(res.events);
        setConfigured(res.configured);
      })
      .catch(() => { if (!cancelled) setConfigured(false); })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        if (market.state !== MarketState.Resolved || !record) timer = setTimeout(poll, 15000);
      });
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [market.id, market.state, record]);

  const steps = buildSteps(market, events ?? []);
  if (record) {
    const labels: Partial<Record<StepKey, string>> = { open: "Create market", proposed: "Propose", disputed: "Challenge",
      resolved: record.challenged ? "Arbitrate" : "Finalize" };
    for (const step of steps) {
      const action = record.actions.find(a => a.label === labels[step.key]);
      if (!action) continue;
      step.txHash = action.hash;
      step.ts = Date.parse(action.time);
      if (step.key === "disputed") {
        step.note = "Challenged " + Math.round((step.ts - market.proposalTime.getTime()) / 1000) + "s after the proposal.";
      }
    }
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="mb-5 text-xl font-semibold tracking-tight">Resolution timeline</h2>
      {market.criteriaRef && (
        <a
          href={
            /^sha256:[0-9a-f]{64}$/.test(market.criteriaRef)
              ? `/api/criteria/${market.criteriaRef.slice(7)}`
              : /^https?:\/\//i.test(market.criteriaRef)
              ? market.criteriaRef
              : `https://gateway.pinata.cloud/ipfs/${market.criteriaRef.replace(/^ipfs:\/\//, "")}`
          }
          target="_blank"
          rel="noreferrer"
          className="mb-5 inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary-hover"
        >
          Review the public resolution criteria
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : (
        <ol className="relative flex flex-col gap-3">
          {steps.map((step, i) => (
            <StepRow key={step.key} step={step} index={i} isLast={i === steps.length - 1} />
          ))}
        </ol>
      )}

      {market.receiptMismatch && (
        <p role="alert" className="mt-4 text-xs text-no">
          The receipt conflicts with the market record. Verify the settlement transaction.
        </p>
      )}
      {market.receipt && (
        <dl className="mt-4 border-t border-border pt-3 font-mono text-xs">
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted-fg">Resolution ledger</dt>
            <dd>{market.receipt.resolution_ledger}</dd>
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2">
            <dt className="text-muted-fg">Initial LP payout</dt>
            <dd>{formatUnits(market.receipt.initial_pool_payout)} {ASSET_LABEL}</dd>
          </div>
        </dl>
      )}
      {!configured && (
        <p className="mt-4 font-mono text-[11px] text-dim">
          {record ? "Transaction links come from the saved testnet run. Its evidence and resolution ledger match this market." : "Showing contract data. Indexed transaction links are unavailable."}
        </p>
      )}
    </div>
  );
}

function StepRow({
  step,
  index,
  isLast,
}: {
  step: Step;
  index: number;
  isLast: boolean;
}) {
  const reached = step.reached;
  const dominant = step.dominant && reached;

  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.35, ease: "easeOut" }}
      className="relative flex gap-2 sm:gap-4"
    >
      {/* rail */}
      <div className="flex flex-col items-center">
        <motion.span
          initial={false}
          animate={
            dominant
              ? { scale: [1, 1.15, 1], transition: { duration: 1.6, repeat: Infinity } }
              : { scale: 1 }
          }
          className={cn(
            "mt-1 h-3 w-3 shrink-0 rounded-full ring-4",
            dominant
              ? "bg-[color:var(--dispute)] ring-amber-100"
              : reached
                ? "bg-primary ring-[color:var(--primary)]/15"
                : "bg-surface-raised ring-transparent"
          )}
        />
        {!isLast && (
          <span
            className={cn(
              "mt-1 w-px flex-1",
              reached ? "bg-border-stronger" : "bg-border"
            )}
          />
        )}
      </div>

      {/* card */}
      <div
        className={cn(
          "mb-1 min-w-0 flex-1 rounded-lg border px-3 sm:px-4 py-3 transition-colors",
          dominant
            ? "border-amber-300 bg-amber-50"
            : reached
              ? "border-border-strong bg-surface-raised/40"
              : "border-dashed border-border bg-transparent"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={cn(
              "font-semibold",
              dominant ? "text-warning text-[15px]" : reached ? "text-foreground text-sm" : "text-dim text-sm"
            )}
          >
            {step.label}
          </span>
          {step.ts ? (
            <span className="font-mono text-[11px] text-dim">
              {dateTime(new Date(step.ts))}
            </span>
          ) : (
            !reached && (
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-dim">
                Pending
              </span>
            )
          )}
        </div>

        {step.outcome && (
          <div className="mt-1 font-mono text-[12px] text-secondary-fg">
            Outcome:{" "}
            <span className={cn(step.outcome === "YES" ? "text-yes" : step.outcome === "NO" ? "text-no" : "text-muted-fg")}>
              {step.outcome}
            </span>
          </div>
        )}

        {step.note && (
          <div
            className={cn(
              "mt-1 text-[12px]",
              dominant ? "font-medium text-warning" : "text-muted-fg"
            )}
          >
            {step.note}
          </div>
        )}

        {(step.actor || step.bond != null || step.txHash) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted-fg">
            {step.actor && (
              <a
                href={STELLAR_EXPERT_ACCOUNT(step.actor)}
                target="_blank"
                rel="noreferrer"
                className="hover:text-secondary-fg"
              >
                {step.actorLabel ?? "By"} {truncateAddr(step.actor)}
              </a>
            )}
            {step.bond != null && (
              <span>
                Bond <span className="text-secondary-fg">{ASSET_LABEL === "test VUSD" ? step.bond + " VUSD" : usd(step.bond)}</span>
              </span>
            )}
            {step.txHash && (
              <a
                href={STELLAR_EXPERT_TX(step.txHash)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:text-primary-hover"
              >
                Transaction <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
      </div>
    </motion.li>
  );
}

function buildSteps(market: ParsedMarket, events: TimelineEvent[]): Step[] {
  const first = (name: string) => events.find((e) => e.name === name);
  const mktNew = first("mkt_new");
  const propose = first("propose");
  const dispute = first("dispute");
  const final = first("final");
  const arb = first("arb_res");
  const resolved = arb ?? final;
  const now = Date.now();
  const proposalTime = market.proposalTime.getTime();
  const hasProposalTime = Number.isFinite(proposalTime) && proposalTime > 0;

  const disputed = !!dispute || !!arb || !!market.disputer || market.state === MarketState.Disputed;
  const proposedOutcome = market.receipt?.proposed_outcome ?? propose?.outcome ?? market.proposedOutcome;
  const finalOutcome = market.receipt?.final_outcome ?? resolved?.outcome ?? market.outcome;
  const overturned = disputed && finalOutcome != null && proposedOutcome != null && finalOutcome !== proposedOutcome;
  const evidence = first("evidence");
  const paired = !!evidence?.txHash && evidence.txHash === propose?.txHash
    && evidence.ledger === propose.ledger && evidence.evidenceHash === market.evidenceHash
    && !!market.evidenceHash;

  // dispute delay ("disputed in 8s")
  let disputeNote: string | undefined;
  if (dispute?.ts && propose?.ts) {
    const secs = Math.max(0, Math.round((dispute.ts - propose.ts) / 1000));
    disputeNote = `Challenged ${secs}s after the proposal.`;
  }

  // resolution note (bond forfeiture)
  let resolvedNote: string | undefined;
  if (disputed && finalOutcome != null && proposedOutcome != null) {
    resolvedNote = overturned
      ? "The arbiter overturned the proposal. The challenger recovered the bond and earned a reward."
      : "The arbiter upheld the proposal. The proposer recovered the bond and earned a reward.";
  }

  const open: Step = {
    key: "open",
    label: "Market created",
    reached: true,
    ts: mktNew?.ts ?? null,
    txHash: mktNew?.txHash,
    note: "Market opened for trading.",
  };

  const lockedStep: Step = {
    key: "locked",
    label: "Trading closed",
    reached:
      now >= market.lockTime.getTime() || market.state !== MarketState.Open,
    ts: market.lockTime.getTime(),
    note: "New trades stop; resolution evidence can now be assessed.",
  };

  const proposedStep: Step = {
    key: "proposed",
    label: "Proposed",
    reached:
      !!propose ||
      market.state === MarketState.Proposed ||
      market.state === MarketState.Disputed ||
      market.state === MarketState.Resolved,
    actorLabel: "Proposer",
    actor: propose?.actor ?? (market.proposer || undefined),
    bond: market.bond || undefined,
    ts: market.receipt ? Number(market.receipt.proposal_time) * 1000 : propose?.ts ?? (hasProposalTime ? proposalTime : null),
    txHash: propose?.txHash,
    outcome: outcomeName(proposedOutcome),
    note: evidence ? (paired ? "Indexed evidence matches the on-chain digest." :
      "Check the evidence event against the proposal transaction.") : undefined,
  };

  const disputedStep: Step = {
    key: "disputed",
    ...challengeStep(disputed, market.state === MarketState.Resolved || !!final,
      proposedStep.ts ?? null, market.disputeWindow, dispute?.ts),
    actorLabel: "Disputer",
    actor: dispute?.actor ?? (market.disputer || undefined),
    bond: disputed ? market.bond || undefined : undefined,
    txHash: dispute?.txHash,
    note: disputed
      ? disputeNote
      : market.state === MarketState.Resolved ? "The challenge window closed without a dispute."
      : proposedStep.ts ? `Challenge deadline: ${dateTime(new Date(proposedStep.ts + market.disputeWindow * 1000))}.` : undefined,
  };

  const resolvedStep: Step = {
    key: "resolved",
    label: overturned ? "Resolved · Overturned" : "Resolved",
    reached: market.state === MarketState.Resolved || !!resolved,
    ts: market.receipt ? Number(market.receipt.resolved_at) * 1000 : resolved?.ts ?? null,
    actorLabel: "Arbiter",
    actor: market.receipt?.arbiter ?? undefined,
    txHash: resolved?.txHash,
    outcome: outcomeName(finalOutcome),
    note: resolvedNote,
  };

  const claimsStep: Step = {
    key: "claims",
    label: "Claims available",
    reached: market.state === MarketState.Resolved || !!resolved,
    ts: resolvedStep.ts,
    note:
      finalOutcome === Outcome.Void
        ? "Both sides may claim the contract-defined void payout."
        : "Winning shares and eligible LP balances can now be claimed.",
  };

  return [open, lockedStep, proposedStep, disputedStep, resolvedStep, claimsStep];
}
