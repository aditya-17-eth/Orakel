import { MarketState, Outcome } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Market state badge. Disputed is deliberately the loudest — it is the product. */
export function StatusBadge({
  state,
  className,
}: {
  state: MarketState;
  className?: string;
}) {
  const map: Record<MarketState, { label: string; cls: string }> = {
    [MarketState.Open]: {
      label: "Open",
      cls: "text-yes bg-[color:var(--yes)]/12 border-[color:var(--yes)]/25",
    },
    [MarketState.Proposed]: {
      label: "Proposed",
      cls: "text-warning bg-[color:var(--warning)]/12 border-[color:var(--warning)]/25",
    },
    [MarketState.Disputed]: {
      label: "Disputed",
      cls: "text-no bg-[color:var(--no)]/15 border-[color:var(--no)]/40 font-semibold",
    },
    [MarketState.Resolved]: {
      label: "Resolved",
      cls: "text-primary bg-[color:var(--primary)]/12 border-[color:var(--primary)]/25",
    },
  };
  const { label, cls } = map[state];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em]",
        cls,
        className
      )}
    >
      {label}
    </span>
  );
}

export function CategoryChip({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-surface-raised px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-fg",
        className
      )}
    >
      {category || "General"}
    </span>
  );
}

export function OutcomePill({
  outcome,
  className,
}: {
  outcome: Outcome | "yes" | "no";
  className?: string;
}) {
  const isYes = outcome === Outcome.Yes || outcome === "yes";
  const isVoid = outcome === Outcome.Void;
  const label = isVoid ? "VOID" : isYes ? "YES" : "NO";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em]",
        isVoid
          ? "bg-surface-raised text-muted-fg"
          : isYes
            ? "bg-[color:var(--yes)]/14 text-yes"
            : "bg-[color:var(--no)]/14 text-no",
        className
      )}
    >
      {label}
    </span>
  );
}

/** Horizontal YES/NO probability split. `yes` is a fraction in [0,1]. */
export function SplitBar({
  yes,
  className,
  height = 6,
}: {
  yes: number;
  className?: string;
  height?: number;
}) {
  const yesPct = Math.max(0, Math.min(100, yes * 100));
  return (
    <div
      className={cn("flex overflow-hidden rounded-full", className)}
      style={{ height }}
    >
      <div className="bg-yes" style={{ width: `${yesPct}%` }} />
      <div className="bg-no" style={{ width: `${100 - yesPct}%` }} />
    </div>
  );
}
