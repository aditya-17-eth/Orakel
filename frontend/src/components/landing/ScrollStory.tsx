"use client";

import { useRef, useState } from "react";
import {
  motion,
  MotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useMotionValueEvent,
} from "framer-motion";
import { Check, Eye, Gavel, ShieldAlert } from "lucide-react";

const STORY = [
  {
    eyebrow: "01 · Price the belief",
    title: "Every opinion becomes a live probability.",
    copy: "Buy YES or NO and the market reprices immediately. The signal moves with capital, not engagement.",
    tag: "Open",
    icon: Eye,
  },
  {
    eyebrow: "02 · State the result",
    title: "An outcome is proposed with evidence.",
    copy: "The reporter attaches a resolution reference and posts a bond. Settlement starts as a claim, never as an unquestioned fact.",
    tag: "Proposed",
    icon: Check,
  },
  {
    eyebrow: "03 · Challenge the claim",
    title: "Disagreement has a real, visible path.",
    copy: "Any watcher can dispute during the window by bonding their objection. The market pauses while the evidence is reviewed.",
    tag: "Disputed",
    icon: ShieldAlert,
  },
  {
    eyebrow: "04 · Settle on-chain",
    title: "The ruling becomes the payout.",
    copy: "Arbiters resolve the dispute, winning shares redeem in USDC, and every transition remains linked to its transaction.",
    tag: "Resolved",
    icon: Gavel,
  },
] as const;

const PANEL_RANGES = [
  [0, 0.18, 0.27],
  [0.18, 0.3, 0.46, 0.55],
  [0.46, 0.58, 0.73, 0.82],
  [0.73, 0.84, 1],
] as const;

export function ScrollStory() {
  const sectionRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 24,
    mass: 0.3,
  });
  const dialRotation = useTransform(progress, [0, 1], [-62, 62]);
  const signalY = useTransform(progress, [0, 1], ["12%", "88%"]);
  const haloScale = useTransform(progress, [0, 0.5, 1], [0.84, 1.08, 0.9]);
  const [activeIndex, setActiveIndex] = useState(0);

  useMotionValueEvent(progress, "change", (value) => {
    const nextIndex = Math.min(STORY.length - 1, Math.floor(value * STORY.length));
    setActiveIndex((current) => (current === nextIndex ? current : nextIndex));
  });

  if (reduce) {
    return (
      <section className="border-b border-border bg-background-deep px-4 py-16 sm:px-10 sm:py-24">
        <div className="mx-auto max-w-[1320px]">
          <StoryIntro />
          <div className="mt-10 grid gap-3 md:grid-cols-2">
            {STORY.map((item) => (
              <StoryCard key={item.tag} item={item} />
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      className="relative h-[340svh] border-b border-border bg-background-deep"
    >
      <div className="sticky top-14 flex min-h-[calc(100svh-3.5rem)] items-center overflow-hidden md:top-16 md:min-h-[calc(100svh-4rem)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(circle at 18% 50%, rgba(123,116,255,0.14), transparent 31%), radial-gradient(circle at 84% 58%, rgba(53,217,138,0.08), transparent 25%)",
          }}
        />
        <div className="relative mx-auto grid w-full max-w-[1320px] grid-rows-[42svh_1fr] gap-4 px-4 py-5 sm:px-10 md:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)] md:grid-rows-1 md:gap-16 md:py-10">
          <SignalDial
            progress={progress}
            dialRotation={dialRotation}
            signalY={signalY}
            haloScale={haloScale}
          />

          <div className="relative min-h-[280px] md:min-h-[430px]">
            {STORY.map((item, index) => (
              <StoryPanel
                key={item.tag}
                item={item}
                index={index}
                active={activeIndex === index}
                progress={progress}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function StoryIntro() {
  return (
    <div>
      <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
        The resolution signal
      </div>
      <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.03em] text-balance sm:text-5xl">
        Follow a market from belief to truth.
      </h2>
    </div>
  );
}

function SignalDial({
  progress,
  dialRotation,
  signalY,
  haloScale,
}: {
  progress: MotionValue<number>;
  dialRotation: MotionValue<number>;
  signalY: MotionValue<string>;
  haloScale: MotionValue<number>;
}) {
  return (
    <div className="relative flex min-h-0 items-center justify-center md:min-h-[560px]">
      <div className="absolute left-0 top-0 hidden md:block">
        <StoryIntro />
      </div>

      <motion.div
        style={{ scale: haloScale }}
        className="absolute h-52 w-52 rounded-full bg-primary/10 blur-3xl sm:h-72 sm:w-72"
      />

      <div className="relative aspect-square w-[min(72vw,270px)] sm:w-[330px] md:mt-20 md:w-[410px]">
        <div className="absolute inset-0 rounded-full border border-border-strong bg-background/75 shadow-[0_0_90px_rgba(123,116,255,0.08)] backdrop-blur-xl" />
        <div className="absolute inset-[8%] rounded-full border border-dashed border-border-strong" />
        <div className="absolute left-1/2 top-[10%] h-[80%] w-px -translate-x-1/2 bg-border" />
        <div className="absolute left-[10%] top-1/2 h-px w-[80%] -translate-y-1/2 bg-border" />

        <svg
          viewBox="0 0 400 400"
          className="absolute inset-0 h-full w-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="200"
            cy="200"
            r="174"
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="2"
          />
          <motion.circle
            cx="200"
            cy="200"
            r="174"
            fill="none"
            stroke="var(--primary)"
            strokeLinecap="round"
            strokeWidth="5"
            style={{ pathLength: progress }}
          />
        </svg>

        <motion.div
          style={{ rotate: dialRotation }}
          className="absolute left-1/2 top-1/2 h-[44%] w-1 -translate-x-1/2 -translate-y-full origin-bottom rounded-full bg-gradient-to-t from-primary/20 to-primary shadow-[0_0_28px_rgba(123,116,255,0.6)]"
        >
          <span className="absolute -top-1 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-background bg-primary" />
        </motion.div>

        <div className="absolute inset-[29%] flex flex-col items-center justify-center rounded-full border border-border-strong bg-surface/90 shadow-2xl">
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-dim sm:text-[10px]">
            Market signal
          </span>
          <span className="mt-1 font-mono text-3xl font-semibold tracking-[-0.08em] sm:text-5xl">
            50<span className="text-base text-muted-fg sm:text-xl">¢</span>
          </span>
          <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.16em] text-yes sm:text-[10px]">
            Live on testnet
          </span>
        </div>

        <span className="absolute left-1/2 top-[3%] -translate-x-1/2 font-mono text-[9px] uppercase tracking-[0.18em] text-yes">
          Yes
        </span>
        <span className="absolute bottom-[3%] left-1/2 -translate-x-1/2 font-mono text-[9px] uppercase tracking-[0.18em] text-no">
          No
        </span>
      </div>

      <div className="absolute right-0 top-1/2 hidden h-64 w-px -translate-y-1/2 bg-border md:block">
        <motion.span
          style={{ top: signalY }}
          className="absolute left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary shadow-[0_0_18px_rgba(123,116,255,0.8)]"
        />
      </div>
    </div>
  );
}

function StoryPanel({
  item,
  index,
  active,
  progress,
}: {
  item: (typeof STORY)[number];
  index: number;
  active: boolean;
  progress: MotionValue<number>;
}) {
  const range: number[] = [...PANEL_RANGES[index]];
  const enteringAndLeaving = range.length === 4;
  const opacity = useTransform(
    progress,
    range,
    enteringAndLeaving ? [0, 1, 1, 0] : [index === 0 ? 1 : 0, 1, index === 0 ? 0 : 1]
  );
  const y = useTransform(
    progress,
    range,
    enteringAndLeaving
      ? [30, 0, 0, -30]
      : index === 0
        ? [0, 0, -30]
        : [30, 0, 0]
  );
  const scale = useTransform(
    progress,
    range,
    enteringAndLeaving
      ? [0.98, 1, 1, 0.98]
      : index === 0
        ? [1, 1, 0.98]
        : [0.98, 1, 1]
  );

  return (
    <motion.article
      aria-hidden={!active}
      style={{ opacity, y, scale }}
      className="absolute inset-0 flex flex-col justify-center rounded-2xl border border-border bg-surface/75 p-5 backdrop-blur-xl sm:p-8 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none"
    >
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
          <item.icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="rounded-full border border-border-strong px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-secondary-fg">
          {item.tag}
        </span>
      </div>
      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary sm:text-xs">
        {item.eyebrow}
      </div>
      <h3 className="mt-3 max-w-xl text-2xl font-semibold leading-[1.08] tracking-[-0.035em] text-balance sm:text-4xl md:text-5xl">
        {item.title}
      </h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-secondary-fg sm:text-base">
        {item.copy}
      </p>
    </motion.article>
  );
}

function StoryCard({ item }: { item: (typeof STORY)[number] }) {
  return (
    <article className="rounded-2xl border border-border bg-surface p-5">
      <item.icon className="h-5 w-5 text-primary" aria-hidden="true" />
      <div className="mt-6 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
        {item.eyebrow}
      </div>
      <h3 className="mt-2 text-xl font-semibold tracking-[-0.02em]">{item.title}</h3>
      <p className="mt-3 text-sm leading-relaxed text-muted-fg">{item.copy}</p>
    </article>
  );
}
