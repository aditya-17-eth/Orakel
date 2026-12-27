import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { rowToProfile, type ProfileRow } from "@/lib/profile-server";
import type { Profile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export type ProfileResponse =
  | { status: "ok"; profile: Profile | null }
  | { status: "unconfigured" }
  | { status: "error"; error: string };

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  const { address } = await params;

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
    return NextResponse.json<ProfileResponse>({ status: "error", error: error.message });
  }

  return NextResponse.json<ProfileResponse>({
    status: "ok",
    profile: data ? rowToProfile(data as ProfileRow) : null,
  });
}
