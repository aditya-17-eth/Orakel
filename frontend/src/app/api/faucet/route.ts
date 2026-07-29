import { NextRequest, NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { config, NETWORK } from "@/lib/stellar";

export const dynamic = "force-dynamic";

const COOLDOWN_SECONDS = 24 * 60 * 60;

export async function POST(request: NextRequest) {
  if (NETWORK !== "testnet" || !config.friendbotUrl) {
    return NextResponse.json(
      { ok: false, error: "The faucet is available only on Stellar Testnet." },
      { status: 403 }
    );
  }

  let wallet = "";
  try {
    const body = (await request.json()) as { wallet?: unknown };
    wallet = typeof body.wallet === "string" ? body.wallet.trim() : "";
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }
  if (!StrKey.isValidEd25519PublicKey(wallet)) {
    return NextResponse.json({ ok: false, error: "Invalid Stellar wallet." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Faucet rate limiting is not configured." },
      { status: 503 }
    );
  }

  const { data, error } = await supabase.rpc("claim_faucet_slot", {
    p_wallet: wallet,
    p_cooldown_seconds: COOLDOWN_SECONDS,
  });
  if (error) {
    return NextResponse.json({ ok: false, error: "Faucet is temporarily unavailable." }, { status: 502 });
  }
  const slot = Array.isArray(data) ? data[0] : data;
  if (!slot?.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "This wallet has already used the faucet recently.",
        nextAvailableAt: slot?.next_available_at ?? null,
      },
      { status: 429 }
    );
  }

  try {
    const url = new URL(config.friendbotUrl);
    url.searchParams.set("addr", wallet);
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Friendbot returned ${response.status}`);
    return NextResponse.json({
      ok: true,
      message: "Testnet XLM sent. It may take a few seconds to appear.",
    });
  } catch {
    await supabase.rpc("release_faucet_slot", { p_wallet: wallet });
    return NextResponse.json(
      { ok: false, error: "Friendbot could not fund this wallet. Please retry." },
      { status: 502 }
    );
  }
}
