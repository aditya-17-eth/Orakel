"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { GithubIcon } from "@/components/icons";
import { getMarket } from "@/lib/contract";
import { fetchAdversarialRun } from "@/lib/api";
import { ParsedMarket } from "@/lib/types";
import { ResolutionTimeline } from "@/components/market/ResolutionTimeline";
import { FadeIn } from "@/components/landing/FadeIn";
import { ScrollStory } from "@/components/landing/ScrollStory";
import { LogoMark } from "@/components/Logo";
import { Skeleton } from "@/components/ui/skeleton";
import { Pending } from "@/components/Pending";
import { disputeDelaySeconds, type AdversarialRun } from "@/lib/adversarial-run";
import { cn } from "@/lib/utils";

const REPO = "https://github.com/aditya-17-eth/Orakel";

export default function LandingPage() {
  return (
    <div className="relative overflow-x-clip">
      <section className="relative flex min-h-[calc(100svh-3.5rem)] items-center overflow-hidden border-b border-border md:min-h-[calc(100svh-4rem)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 76% 36%, rgba(123,116,255,0.18), transparent 24%), radial-gradient(circle at 72% 66%, rgba(53,217,138,0.07), transparent 25%), linear-gradient(180deg, #0e0f13 0%, #0b0c10 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="signal-grid pointer-events-none absolute inset-0 opacity-35"
        />

        <div className="relative mx-auto grid w-full max-w-[1320px] items-center gap-12 px-4 py-16 sm:px-10 md:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] md:gap-16 md:py-20">
          <div>
            <FadeIn>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-yes shadow-[0_0_12px_rgba(53,217,138,0.8)]" />
                Stellar testnet · Live markets
              </div>
            </FadeIn>
            <FadeIn delay={0.06}>
              <h1 className="max-w-4xl text-[clamp(2.75rem,7vw,6.7rem)] font-semibold leading-[0.92] tracking-[-0.065em] text-balance">
                Price belief.
                <span className="block text-secondary-fg">Challenge the result.</span>
              </h1>
            </FadeIn>
            <FadeIn delay={0.12}>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-secondary-fg sm:text-lg">
                Prediction markets where proposed outcomes can be disputed before
                the money moves. Every trade, challenge, and ruling settles
                transparently on Stellar.
              </p>
            </FadeIn>
            <FadeIn delay={0.18}>
              <div className="mt-8 flex flex-col gap-3 min-[440px]:flex-row">
                <Link
                  href="/markets"
                  className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  Explore live markets
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <a
                  href={REPO}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border-strong bg-background/40 px-6 py-3 text-sm font-semibold text-secondary-fg backdrop-blur-sm transition-[border-color,color,transform] hover:-translate-y-0.5 hover:border-muted-fg hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <GithubIcon className="h-4 w-4" /> View the code
                </a>
              </div>
            </FadeIn>

            <FadeIn delay={0.22} className="mt-8">
              <div className="flex flex-wrap gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.12em] text-dim sm:text-[11px]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-yes" aria-hidden="true" />
                  Bonded disputes
                </span>
                <span>USDC settlement</span>
                <span>On-chain evidence</span>
              </div>
            </FadeIn>
          </div>

          <FadeIn direction="right" delay={0.1}>
            <SignalMarketPreview />
          </FadeIn>
        </div>

        <div className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-dim md:flex">
          <span className="h-8 w-px bg-gradient-to-b from-primary to-transparent" />
          Scroll to resolve
        </div>
      </section>

      <MarketTape />
      <ScrollStory />

      <Beat className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-28 top-10 h-80 w-80 rounded-full bg-no/5 blur-3xl"
        />
        <ProofBeat />
      </Beat>

      <section className="relative overflow-hidden border-b border-border bg-primary px-4 py-16 text-primary-foreground sm:px-10 sm:py-24">
        <div aria-hidden="true" className="signal-grid absolute inset-0 opacity-15" />
        <FadeIn className="relative mx-auto max-w-[1320px]">
          <div className="grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
            <div>
              <div className="mb-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] opacity-70">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Your call
              </div>
              <h2 className="max-w-3xl text-4xl font-semibold leading-[0.98] tracking-[-0.05em] text-balance sm:text-6xl">
                What happens next?
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed opacity-75">
                Read the market, choose a side, and keep the resolution honest.
              </p>
            </div>
            <Link
              href="/markets"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-background px-6 py-3 text-sm font-semibold text-foreground transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-background-deep focus-visible:ring-2 focus-visible:ring-background"
            >
              Open the market
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </FadeIn>
      </section>
    </div>
  );
}

function SignalMarketPreview() {
  const reduce = useReducedMotion();

  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      <motion.div
        aria-hidden="true"
        className="absolute -inset-6 rounded-[40px] bg-primary/12 blur-3xl"
        animate={
          reduce
            ? undefined
            : { opacity: [0.55, 0.9, 0.55], scale: [0.98, 1.04, 0.98] }
        }
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        animate={reduce ? undefined : { y: [0, -8, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-surface/85 p-4 shadow-[0_30px_90px_rgba(0,0,0,0.42)] backdrop-blur-xl sm:p-6"
      >
        <div className="mb-7 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LogoMark size={21} className="text-foreground" />
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-dim">
              Market 024
            </span>
          </div>
          <span className="rounded-full border border-yes/30 bg-yes/8 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-yes">
            Open
          </span>
        </div>

        <div className="text-lg font-semibold leading-snug tracking-[-0.02em] sm:text-2xl">
          Will a Stellar prediction market exceed $1M in monthly volume this year?
        </div>

        <div className="mt-8 flex items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-dim">
              Crowd belief
            </div>
            <div className="mt-1 font-mono text-5xl font-semibold tracking-[-0.08em] text-yes sm:text-6xl">
              67<span className="text-xl text-muted-fg">¢</span>
            </div>
          </div>
          <div className="text-right font-mono text-[10px] leading-relaxed text-muted-fg">
            <div>$42.8K volume</div>
            <div>Closes in 4d 08h</div>
          </div>
        </div>

        <div className="mt-6 h-2 overflow-hidden rounded-full bg-no/20">
          <motion.div
            className="h-full origin-left rounded-full bg-yes"
            initial={reduce ? false : { scaleX: 0 }}
            animate={{ scaleX: 0.67 }}
            transition={{ duration: 1.1, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-yes/20 bg-yes/8 px-4 py-3">
            <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-yes">
              Yes
            </div>
            <div className="mt-1 font-mono text-base font-semibold">67¢</div>
          </div>
          <div className="rounded-xl border border-no/20 bg-no/8 px-4 py-3">
            <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-no">
              No
            </div>
            <div className="mt-1 font-mono text-base font-semibold">33¢</div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function MarketTape() {
  const items = ["Trade", "Challenge", "Resolve", "Claim", "Repeat"];
  // Repeat the sequence enough times that a single group always overflows the
  // widest viewports; the two identical groups then loop seamlessly at -50%
  // without leaving empty space on the right.
  const sequence = Array.from({ length: 4 }).flatMap(() => items);

  return (
    <div className="overflow-hidden border-b border-border bg-surface py-3.5">
      <div className="market-tape flex w-max items-center">
        {[0, 1].map((group) => (
          <div
            key={group}
            aria-hidden={group === 1}
            className="flex shrink-0 items-center"
          >
            {sequence.map((item, index) => (
              <div
                key={`${group}-${index}`}
                className="flex items-center gap-5 pr-5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-fg sm:gap-8 sm:pr-8 sm:text-xs"
              >
                <span>{item}</span>
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Beat({
  children,
  alt,
  className,
}: {
  children: React.ReactNode;
  alt?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "border-b border-border bg-background",
        alt && "bg-background-deep",
        className
      )}
    >
      <div className="relative mx-auto max-w-[1320px] px-4 py-16 sm:px-10 sm:py-24">
        {children}
      </div>
    </section>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 font-mono text-xs uppercase tracking-[0.22em] text-primary">
      {children}
    </div>
  );
}

function ProofBeat() {
  const [run, setRun] = useState<AdversarialRun | null>(null);
  const [market, setMarket] = useState<ParsedMarket | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await fetchAdversarialRun();
      if (cancelled) return;
      setRun(r);
      const m = r ? await getMarket(r.marketId).catch(() => null) : null;
      if (cancelled) return;
      setMarket(m);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const marketId = run?.marketId;
  const delaySec = run ? disputeDelaySeconds(run) : null;

  return (
    <FadeIn>
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <Eyebrow>The proof</Eyebrow>
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.035em] text-balance sm:text-5xl">
            A bad report was challenged. The chain kept the receipts.
          </h2>
          {run ? (
            <p className="mt-5 max-w-xl text-base leading-relaxed text-secondary-fg">
              On market {run.marketId}, the keeper proposed{" "}
              <span className="font-semibold text-no">{run.propose.outcome}</span>.{" "}
              A watcher disputed it in{" "}
              {delaySec != null ? (
                <span className="font-mono text-foreground">{delaySec}s</span>
              ) : (
                <Pending />
              )}
              . The arbiters overturned it to{" "}
              <span className="font-semibold text-yes">{run.resolve.outcome}</span>,
              and the proposer&apos;s bond was forfeited.
            </p>
          ) : (
            <p className="mt-5 max-w-xl text-base leading-relaxed text-secondary-fg">
              A keeper lied about the outcome; a watcher disputed it and the
              arbiters overturned it. The record plays out on-chain.
            </p>
          )}
        </div>

        <div className="min-w-0">
          {loading ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : market ? (
            <ResolutionTimeline market={market} />
          ) : (
            <div className="rounded-2xl border border-dashed border-border-strong px-4 py-16 text-center text-sm text-muted-fg">
              Market {marketId ?? "2"} isn&apos;t available on-chain yet — its
              dispute story will appear here once it resolves.
            </div>
          )}
        </div>
      </div>
    </FadeIn>
  );
}
