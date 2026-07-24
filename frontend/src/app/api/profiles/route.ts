import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { rowToProfile, type ProfileRow } from "@/lib/profile-server";
import type { Profile } from "@/lib/profile";
import { badRequest, enforceRateLimit, isStellarAccount } from "@/lib/api-security";

export const dynamic = "force-dynamic";

export interface ProfilesBatchResponse {
  profiles: Record<string, Profile>;
}

// Batch profile lookup for lists (leaderboard, activity). Degrades to an empty
// map on any failure — profile display is an enhancement, never load-bearing.
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "profiles-batch", 60);
  if (limited) return limited;

  const addresses = (req.nextUrl.searchParams.get("addresses") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);

  if (addresses.some((address) => !isStellarAccount(address))) {
    return badRequest("One or more Stellar addresses are invalid.");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || addresses.length === 0) {
    return NextResponse.json<ProfilesBatchResponse>({ profiles: {} });
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("wallet_address, display_name, avatar_url, bio, updated_at")
    .in("wallet_address", addresses);

  if (error) {
    return NextResponse.json<ProfilesBatchResponse>({ profiles: {} });
  }

  const profiles: Record<string, Profile> = {};
  for (const r of (data ?? []) as ProfileRow[]) {
    profiles[r.wallet_address] = rowToProfile(r);
  }
  return NextResponse.json<ProfilesBatchResponse>({ profiles });
}
