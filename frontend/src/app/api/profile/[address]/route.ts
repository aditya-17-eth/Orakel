import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { rowToProfile, type ProfileRow } from "@/lib/profile-server";
import type { Profile } from "@/lib/profile";
import {
  badRequest,
  enforceRateLimit,
  isStellarAccount,
} from "@/lib/api-security";

export const dynamic = "force-dynamic";

export type ProfileResponse =
  | { status: "ok"; profile: Profile | null }
  | { status: "unconfigured" }
  | { status: "error"; error: string };

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  const { address } = await params;
  if (!isStellarAccount(address)) return badRequest("Invalid Stellar address.");
  const limited = await enforceRateLimit(req, "profile-read", 120);
  if (limited) return limited;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json<ProfileResponse>({ status: "unconfigured" });
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("wallet_address, display_name, avatar_url, bio, updated_at")
    .eq("wallet_address", address)
    .maybeSingle();

  if (error) {
    console.error("Profile lookup failed", { code: error.code, message: error.message });
    return NextResponse.json<ProfileResponse>(
      { status: "error", error: "Profile data is temporarily unavailable." },
      { status: 503 }
    );
  }

  return NextResponse.json<ProfileResponse>({
    status: "ok",
    profile: data ? rowToProfile(data as ProfileRow) : null,
  });
}
