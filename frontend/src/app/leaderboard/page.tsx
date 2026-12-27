"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import { fetchLeaderboard, fetchProfiles } from "@/lib/api";
import type { LeaderboardResponse, LeaderboardRow } from "@/app/api/leaderboard/route";
import type { Profile } from "@/lib/profile";
import { stroopToUSDC, ASSET_LABEL, NETWORK_LABEL } from "@/lib/stellar";
import { compactUsd, usd, truncateAddr, STELLAR_EXPERT_ACCOUNT } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/Avatar";
import { cn } from "@/lib/utils";

const COLS =
  "grid grid-cols-[2rem_repeat(3,minmax(0,1fr))] items-center gap-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_4.5rem_5.5rem]";

function formatVolume(base: string): string {
  let n = 0;
  try {
    n = stroopToUSDC(BigInt(base));
  } catch {
    n = 0;
  }
  if (ASSET_LABEL === "test VUSD") return n.toLocaleString("en-US", {maximumFractionDigits: 2});
  return n >= 100_000 ? compactUsd(n) : usd(n);
}

export default function LeaderboardPage() {
  const { address } = useWallet();
  const [attempt, setAttempt] = useState(0);
  const [res, setRes] = useState<LeaderboardResponse | null>(null);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});

  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard().then(async (r) => {
      if (cancelled) return;
      setRes(r);
      if (r.status === "ok" && r.rows.length) {
        const p = await fetchProfiles(r.rows.map((row) => row.wallet));
        if (!cancelled) setProfiles(p);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return (
    <div className="mx-auto max-w-[1320px] px-5 py-10 sm:px-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="mb-2 font-mono text-xs text-primary">Stellar {NETWORK_LABEL} · {ASSET_LABEL}</p>
        <h1 className="text-[28px] font-bold leading-[34px]">Leaderboard</h1>
        <p className="mt-4 text-base leading-relaxed text-secondary-fg">
          Ranked by indexed trading volume in {ASSET_LABEL}.
        </p>
      </header>

      <div className="mt-10">
        {res == null ? (
          <LoadingTable />
        ) : res.status === "unconfigured" ? (
          <>
            <NoticeBox tone="muted" title="Rankings are unavailable"
              detail="This deployment has no indexed trades feed. You can still verify both testnet settlements."/>
            <div className="mt-5 flex flex-wrap justify-center gap-5 text-sm font-medium text-primary">
              <Link className="inline-flex min-h-11 items-center hover:underline" href="/markets">Browse markets →</Link>
              <Link className="inline-flex min-h-11 items-center hover:underline" href="/#records">Verify evidence →</Link>
            </div>
          </>
        ) : res.status === "error" ? (
          <div className="text-center">
            <NoticeBox tone="error" title="Rankings are temporarily unavailable"
              detail="Your balances and settlement records are unaffected." />
            <button type="button" className="mt-3 min-h-11 rounded-md border px-4 text-sm font-bold text-brand-link"
              onClick={() => { setRes(null); setAttempt(n => n + 1); }}>Retry rankings</button>
          </div>
        ) : res.rows.length === 0 ? (
          <NoticeBox
            tone="muted"
            title="No trades indexed yet"
            detail="Once wallets start trading, they'll show up here — ranked by volume."
          />
        ) : (
          <LeaderTable rows={res.rows} me={address} profiles={profiles} />
        )}
      </div>
    </div>
  );
}

function LeaderTable({
  rows,
  me,
  profiles,
}: {
  rows: LeaderboardRow[];
  me: string | null;
  profiles: Record<string, Profile>;
}) {
  return (
    <div className="min-w-0">
      <div className="min-w-0">
        <div
          className={cn(
            COLS,
            "hidden px-4 pb-2 text-xs text-muted-foreground sm:grid"
          )}
        >
          <span>#</span>
          <span>Trader</span>
          <span className="text-right">Volume</span>
          <span className="text-right">Trades</span>
          <span className="text-right">Markets</span>
        </div>

        <div className="flex flex-col gap-1.5">
          {rows.map((row) => (
            <Row
              key={`${row.rank}-${row.wallet}`}
              row={row}
              me={me}
              profile={profiles[row.wallet]}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Row({
  row,
  me,
  profile,
}: {
  row: LeaderboardRow;
  me: string | null;
  profile?: Profile;
}) {
  const [copied, setCopied] = useState(false);
  const isMe = !!me && row.wallet === me;
  const topThree = row.rank <= 3;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(row.wallet);
      setCopied(true);
      toast.success("Address copied");
      setTimeout(() => setCopied(false), 1200);
    } catch {
      toast.error("Couldn't copy address");
    }
  };

  return (
    <div
      className={cn(
        COLS,
        "rounded-xl border bg-surface px-4 py-3.5 transition-colors",
        isMe
          ? "border-primary/50 bg-primary/5"
          : topThree
            ? "border-border-strong"
            : "border-border"
      )}
    >
      <span
        className={cn(
          "font-mono text-sm font-semibold tabular-nums",
          topThree ? "text-primary" : "text-muted-fg"
        )}
      >
        {row.rank}
      </span>

      <div className="col-span-3 flex min-w-0 items-center gap-2 sm:col-span-1">
        <Avatar address={row.wallet} avatarUrl={profile?.avatarUrl} size={22} />
        <a
          href={STELLAR_EXPERT_ACCOUNT(row.wallet)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-w-0 items-center gap-1.5 text-sm text-foreground transition-colors hover:text-primary"
        >
          <span className={cn("truncate", profile?.displayName ? "font-medium" : "font-mono")}>
            {profile?.displayName || truncateAddr(row.wallet, 6, 6)}
          </span>
          <ExternalLink className="h-3 w-3 shrink-0 text-muted-fg" />
        </a>
        {isMe && (
          <span className="rounded-full border border-primary/50 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-primary">
            You
          </span>
        )}
        <button
          type="button"
          onClick={copy}
          aria-label="Copy wallet address"
          className="text-muted-fg transition-colors hover:text-secondary-fg"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-yes" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      <span className="col-start-2 text-right text-sm font-bold tabular-nums text-foreground sm:col-start-auto"><span className="block text-xs font-normal text-muted-foreground sm:hidden">Volume</span>
        {formatVolume(row.volume)}
      </span>
      <span className="text-right text-sm font-bold tabular-nums text-secondary-fg"><span className="block text-xs font-normal text-muted-foreground sm:hidden">Trades</span>
        {row.trades.toLocaleString("en-US")}
      </span>
      <span className="text-right text-sm font-bold tabular-nums text-secondary-fg"><span className="block text-xs font-normal text-muted-foreground sm:hidden">Markets</span>
        {row.markets.toLocaleString("en-US")}
      </span>
    </div>
  );
}

function LoadingTable() {
  return (
    <div className="min-w-0">
      <div className="min-w-0">
        <div
          className={cn(
            COLS,
            "hidden px-4 pb-2 text-xs text-muted-foreground sm:grid"
          )}
        >
          <span>#</span>
          <span>Trader</span>
          <span className="text-right">Volume</span>
          <span className="text-right">Trades</span>
          <span className="text-right">Markets</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg sm:h-[58px]" />
          ))}
        </div>
      </div>
    </div>
  );
}

function NoticeBox({
  tone,
  title,
  detail,
  hint,
}: {
  tone: "muted" | "error";
  title: string;
  detail: string;
  hint?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-dashed px-6 py-12 text-center",
        tone === "error"
          ? "border-no/40 bg-no/5"
          : "border-border-strong bg-surface/40"
      )}
    >
      {tone === "error" && (
        <TriangleAlert className="mx-auto mb-3 h-5 w-5 text-no" />
      )}
      <div
        className={cn(
          "text-sm font-semibold",
          tone === "error" ? "text-no" : "text-secondary-fg"
        )}
      >
        {title}
      </div>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-fg">{detail}</p>
      {hint && (
        <p className="mx-auto mt-1 max-w-md font-mono text-xs text-dim">{hint}</p>
      )}
    </div>
  );
}
