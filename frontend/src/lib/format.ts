// Display formatting helpers. Numbers are shown in IBM Plex Mono in the UI.

import { preset } from "./networks";

export function cents(prob: number): string {
  return `${Math.round(prob * 100)}¢`;
}

export function pct(prob: number, digits = 0): string {
  return `${(prob * 100).toFixed(digits)}%`;
}

export function signedPct(fraction: number, digits = 1): string {
  const v = fraction * 100;
  const s = v >= 0 ? "+" : "";
  return `${s}${v.toFixed(digits)}%`;
}

export function usd(n: number, digits = 2): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function compactUsd(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return usd(n, n < 100 ? 2 : 0);
}

export function shortDate(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) + " UTC";
}

export function dateTime(d: Date): string {
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "UTC",
    hourCycle: "h23",
  }) + " UTC";
}

export function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const sec = Math.round(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  return `${day}d ago`;
}

/** Human duration for a second-count, e.g. dispute window "48h". */
export function duration(seconds: number): string {
  if (seconds % 86400 === 0) return `${seconds / 86400}d`;
  if (seconds % 3600 === 0) return `${seconds / 3600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
}

export function truncateAddr(addr: string, lead = 4, tail = 4): string {
  if (!addr || addr.length <= lead + tail + 1) return addr;
  return `${addr.slice(0, lead)}…${addr.slice(-tail)}`;
}

// Explorer links follow the active network — `public` is stellar.expert's
// segment for mainnet.
const EXPLORER_BASE = `https://stellar.expert/explorer/${preset.explorerPath}`;

export const STELLAR_EXPERT_TX = (hash: string) => `${EXPLORER_BASE}/tx/${hash}`;
export const STELLAR_EXPERT_ACCOUNT = (addr: string) =>
  `${EXPLORER_BASE}/account/${addr}`;
export const STELLAR_EXPERT_CONTRACT = (id: string) =>
  `${EXPLORER_BASE}/contract/${id}`;
