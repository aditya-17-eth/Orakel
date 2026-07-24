import { cn } from "@/lib/utils";

/**
 * Visible marker for an adversarial-run field the user hasn't filled in yet.
 * Shown in place of the value so an unfilled section reads as unfilled — never
 * hidden, never guessed. Used by both the whitepaper and the landing proof beat.
 */
export function Pending({
  label = "TODO",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      title="Awaiting on-chain value"
      className={cn(
        "inline-flex items-center rounded border border-dashed border-border-strong px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-wide text-dim",
        className
      )}
    >
      {label}
    </span>
  );
}
