"use client";

import { Fragment } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface Step {
  key: string;
  label: string;
  note: string;
  dominant?: boolean;
}

const STEPS: Step[] = [
  { key: "open", label: "Open", note: "Trading" },
  { key: "proposed", label: "Proposed", note: "Outcome claimed + bond" },
  { key: "disputed", label: "Disputed", note: "Challenged + bond", dominant: true },
  { key: "resolved", label: "Resolved", note: "Arbiters rule" },
];

/**
 * Illustrative lifecycle (not real data) for the mechanism beat. The Disputed
 * node is the emphasised moment — the product's whole point.
 */
export function LifecycleDiagram() {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
      {STEPS.map((step, i) => (
        <Fragment key={step.key}>
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: i * 0.12, ease: "easeOut" }}
            className={cn(
              "relative flex flex-1 flex-col gap-1 rounded-xl border px-4 py-3.5",
              step.dominant
                ? "border-[color:var(--no)]/45 bg-[color:var(--no)]/8"
                : "border-border-strong bg-surface"
            )}
          >
            {step.dominant && !reduce && (
              <motion.span
                aria-hidden
                className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-no"
                animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
            <span
              className={cn(
                "font-mono text-[11px] uppercase tracking-[0.1em]",
                step.dominant ? "text-no" : "text-dim"
              )}
            >
              {String(i + 1).padStart(2, "0")}
            </span>
            <span
              className={cn(
                "font-semibold",
                step.dominant ? "text-no" : "text-foreground"
              )}
            >
              {step.label}
            </span>
            <span className="text-[12px] text-muted-fg">{step.note}</span>
          </motion.div>
          {i < STEPS.length - 1 && (
            <span className="hidden items-center px-1 text-dim sm:flex">→</span>
          )}
        </Fragment>
      ))}
    </div>
  );
}
