"use client";

import type { PricePoint } from "./events";
import type { TimelineEvent } from "@/app/api/markets/[id]/timeline/route";
import type { ActivityItem } from "@/app/api/portfolio/[address]/activity/route";
import type { LeaderboardResponse } from "@/app/api/leaderboard/route";
import type { AdversarialRun } from "./adversarial-run";
import type { ProfileResponse } from "@/app/api/profile/[address]/route";
import type { ProfileSaveResponse } from "@/app/api/profile/route";
import type { ProfilesBatchResponse } from "@/app/api/profiles/route";
import type { Profile } from "./profile";
import type { MarketMetric } from "./market-metrics";

export type ChartRange = "1H" | "24H" | "ALL";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export function fetchTrades(marketId: number, range: ChartRange) {
  return getJson<{ points: PricePoint[]; totalVolume: number; configured: boolean }>(
    `/api/markets/${marketId}/trades?range=${range}`
  );
}

export function fetchTimeline(marketId: number) {
  return getJson<{ events: TimelineEvent[]; configured: boolean }>(
    `/api/markets/${marketId}/timeline`
  );
}

export function fetchMarketMetrics() {
  return getJson<{ metrics: MarketMetric[]; configured: boolean }>(
    "/api/markets/metrics"
  );
}

export function fetchActivity(address: string) {
  return getJson<{ activity: ActivityItem[]; configured: boolean }>(
    `/api/portfolio/${address}/activity`
  );
}

export async function fetchProfile(address: string): Promise<ProfileResponse> {
  try {
    return await getJson<ProfileResponse>(`/api/profile/${address}`);
  } catch (e) {
    return { status: "error", error: e instanceof Error ? e.message : "Request failed" };
  }
}

export async function fetchProfiles(
  addresses: string[]
): Promise<Record<string, Profile>> {
  const unique = Array.from(new Set(addresses.filter(Boolean)));
  if (unique.length === 0) return {};
  try {
    const res = await getJson<ProfilesBatchResponse>(
      `/api/profiles?addresses=${encodeURIComponent(unique.join(","))}`
    );
    return res.profiles ?? {};
  } catch {
    return {};
  }
}

export async function postProfile(payload: {
  address: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  issuedAt: number;
  signedXdr: string;
}): Promise<ProfileSaveResponse> {
  const res = await fetch("/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json() as Promise<ProfileSaveResponse>;
}

// Reads the single source of truth (docs/adversarial-run.json) via its route so
// the client landing page and the server whitepaper stay in lockstep.
export async function fetchAdversarialRun(): Promise<AdversarialRun | null> {
  try {
    return await getJson<AdversarialRun>("/api/adversarial-run");
  } catch {
    return null;
  }
}

// The route always responds 200 with a discriminated union so the page can tell
// "unconfigured" (missing env) apart from a real request failure — a network/
// parse failure surfaces as an explicit error state rather than throwing.
export async function fetchLeaderboard(): Promise<LeaderboardResponse> {
  try {
    return await getJson<LeaderboardResponse>("/api/leaderboard");
  } catch (e) {
    return {
      status: "error",
      error: { message: e instanceof Error ? e.message : "Request failed" },
      rows: [],
    };
  }
}
