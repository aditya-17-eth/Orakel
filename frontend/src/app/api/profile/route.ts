import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { validateProfileInput } from "@/lib/profile";
import { verifyProfileChallenge } from "@/lib/profile-server";

export const dynamic = "force-dynamic";

export type ProfileSaveResponse =
  | { ok: true }
  | { ok: false; error: string; code?: string };

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json<ProfileSaveResponse>(
      { ok: false, error: "Invalid request body." },
      { status: 400 }
    );
  }

  const { address, displayName, avatarUrl, bio, issuedAt, signedXdr } =
    (body ?? {}) as Record<string, unknown>;

  if (
    typeof address !== "string" ||
    typeof signedXdr !== "string" ||
    typeof issuedAt !== "number"
  ) {
    return NextResponse.json<ProfileSaveResponse>(
      { ok: false, error: "Missing required fields." },
      { status: 400 }
    );
  }

  const v = validateProfileInput({
    displayName: typeof displayName === "string" ? displayName : "",
    avatarUrl: typeof avatarUrl === "string" ? avatarUrl : "",
    bio: typeof bio === "string" ? bio : "",
  });
  if (!v.ok) {
    return NextResponse.json<ProfileSaveResponse>({ ok: false, error: v.error }, { status: 400 });
  }

  // Ownership: the signature must come from the wallet it claims to edit.
  const verify = verifyProfileChallenge(address, v.value, issuedAt, signedXdr);
  if (!verify.ok) {
    return NextResponse.json<ProfileSaveResponse>({ ok: false, error: verify.error }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json<ProfileSaveResponse>(
      { ok: false, error: "Profiles aren’t configured — Supabase env is missing." },
      { status: 503 }
    );
  }

  const { error } = await supabase.from("profiles").upsert(
    {
      wallet_address: address,
      display_name: v.value.displayName || null,
      avatar_url: v.value.avatarUrl || null,
      bio: v.value.bio || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "wallet_address" }
  );

  if (error) {
    return NextResponse.json<ProfileSaveResponse>(
      { ok: false, error: error.message, code: error.code },
      { status: 502 }
    );
  }

  return NextResponse.json<ProfileSaveResponse>({ ok: true });
}
