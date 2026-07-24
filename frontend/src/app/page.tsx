"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GithubIcon } from "@/components/icons";
import { getMarket } from "@/lib/contract";
import { fetchAdversarialRun } from "@/lib/api";
import { ParsedMarket } from "@/lib/types";
import { ResolutionTimeline } from "@/components/market/ResolutionTimeline";
import { LifecycleDiagram } from "@/components/landing/LifecycleDiagram";
import { FadeIn } from "@/components/landing/FadeIn";
import { LogoMark } from "@/components/Logo";
import { Skeleton } from "@/components/ui/skeleton";
import { Pending } from "@/components/Pending";
import { disputeDelaySeconds, type AdversarialRun } from "@/lib/adversarial-run";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";

// WebGL background — client-only (no SSR) so it never runs during prerender.
const Silk = dynamic(() => import("@/components/Silk"), { ssr: false });

const REPO = "https://github.com/aditya-17-eth/Orakel";

export default function LandingPage() {
  return (
    <div className="relative overflow-hidden">
      {/* Subtle violet accent — designed flat surface, CSS only (no shader). */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-60"
        style={{
          background:
            "radial-gradient(60% 320px at 50% -8%, rgba(123,116,255,0.16), transparent 70%)",
        }}
      />

      <Beat className="relative overflow-hidden pt-20 sm:pt-28">
        {/* Animated silk background */}
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-70">
          <Silk speed={4.5} scale={1} color="#3a2d7d" noiseIntensity={1.4} rotation={0} />
        </div>
        {/* Legibility overlays: keep text side dark, fade into the page below */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/30"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-background"
        />

        <div className="relative">
        <FadeIn>
          <div className="mb-6 flex items-center gap-2.5">
            <LogoMark size={26} className="text-foreground" />
            <span className="font-mono text-xs uppercase tracking-[0.22em] text-primary">
              The premise
            </span>
          </div>
        </FadeIn>
        <FadeIn delay={0.05}>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl">
            A market is only as honest as whoever reports the outcome.
          </h1>
        </FadeIn>
        <FadeIn delay={0.1}>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-secondary-fg">
            Prediction markets turn belief into a price. But someone still has to
            say what happened — usually one account, reporting once, unchallenged.
          </p>
        </FadeIn>
        <FadeIn delay={0.15}>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/markets"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Explore markets <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={REPO}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-border-strong px-5 py-2.5 text-sm font-semibold text-secondary-fg transition-colors hover:border-muted-fg"
            >
              <GithubIcon className="h-4 w-4" /> View the code
            </a>
          </div>
        </FadeIn>
        </div>
      </Beat>

      <Beat alt>
        <FadeIn>
          <Eyebrow>The failure</Eyebrow>
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
            When that one voice is wrong, the money still moves.
          </h2>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-secondary-fg">
            A mistaken or dishonest report settles like any other. Nobody is
            watching the reporter, and there is no way to object. The market pays
            out on a lie, and everyone finds out too late.
          </p>
        </FadeIn>
      </Beat>

      <Beat>
        <FadeIn>
          <Eyebrow>The mechanism</Eyebrow>
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
            Orakel adds a challenge layer.
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-secondary-fg">
            Any watcher can dispute a proposed outcome inside the dispute window by
            posting a bond. Two of three arbiters rule. A liar forfeits the bond.
          </p>
        </FadeIn>
        <FadeIn delay={0.1} className="mt-8">
          <LifecycleDiagram />
        </FadeIn>
      </Beat>

      <Beat alt>
        <ProofBeat />
      </Beat>

      <Beat>
        <FadeIn>
          <Eyebrow>The invitation</Eyebrow>
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
            Trade what you think will happen.
          </h2>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-secondary-fg">
            If you&apos;re right, you get paid — instantly, on-chain, settled in
            USDC.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/markets"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Explore markets <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={REPO}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-border-strong px-5 py-2.5 text-sm font-semibold text-secondary-fg transition-colors hover:border-muted-fg"
            >
              <GithubIcon className="h-4 w-4" /> View the code
            </a>
          </div>
        </FadeIn>
      </Beat>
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
        "border-b border-border",
        alt && "bg-background-deep",
        className
      )}
    >
      <div className="mx-auto max-w-[1320px] px-5 py-16 sm:px-10 sm:py-24">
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
      // The dispute story comes from the single source of truth
      // (docs/adversarial-run.json), served by /api/adversarial-run. The
      // timeline below is still pulled live from chain for the same market.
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
    <>
      <FadeIn>
        <Eyebrow>The proof</Eyebrow>
        <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
          It already happened. On testnet.
        </h2>
        {run ? (
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-secondary-fg">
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
            and the proposer&apos;s bond was forfeited. Read it off the timeline
            below — every step links to the transaction.
          </p>
        ) : (
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-secondary-fg">
            A keeper lied about the outcome; a watcher disputed it and the
            arbiters overturned it. The record plays out on-chain below.
          </p>
        )}
      </FadeIn>

      <FadeIn delay={0.1} className="mt-8 max-w-2xl">
        {loading ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : market ? (
          <ResolutionTimeline market={market} />
        ) : (
          <div className="rounded-xl border border-dashed border-border-strong px-4 py-16 text-center text-sm text-muted-fg">
            Market {marketId ?? "2"} isn&apos;t available on-chain yet — its
            dispute story will appear here once it resolves.
          </div>
        )}
      </FadeIn>
    </>
  );
}
