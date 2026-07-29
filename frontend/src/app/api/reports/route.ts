import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { verifyWalletAction } from "@/lib/wallet-action-server";

export const dynamic = "force-dynamic";

const REASONS = new Set([
  "duplicate",
  "invalid_criteria",
  "misleading",
  "unsafe_content",
  "other",
]);

export async function POST(request: NextRequest) {
  let input: Record<string, unknown>;
  try {
    input = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  const address = typeof input.address === "string" ? input.address.trim() : "";
  const marketId = Number(input.marketId);
  const reason = typeof input.reason === "string" ? input.reason : "";
  const evidenceRef =
    typeof input.evidenceRef === "string" ? input.evidenceRef.trim() : "";
  const issuedAt = Number(input.issuedAt);
  const signedXdr = typeof input.signedXdr === "string" ? input.signedXdr : "";

  if (
    !StrKey.isValidEd25519PublicKey(address) ||
    !Number.isSafeInteger(marketId) ||
    marketId < 0 ||
    !REASONS.has(reason) ||
    evidenceRef.length > 500 ||
    !signedXdr
  ) {
    return NextResponse.json({ ok: false, error: "Invalid report fields." }, { status: 400 });
  }

  const payload = { evidenceRef, marketId, reason };
  const verified = verifyWalletAction(
    "report_market",
    address,
    payload,
    issuedAt,
    signedXdr
  );
  if (!verified.ok) {
    return NextResponse.json({ ok: false, error: verified.error }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Reporting is not configured." },
      { status: 503 }
    );
  }

  const { data, error } = await supabase.rpc("submit_market_report", {
    p_wallet: address,
    p_market_id: marketId,
    p_reason: reason,
    p_evidence_ref: evidenceRef || null,
    p_request_id: crypto.createHash("sha256").update(signedXdr).digest("hex"),
  });
  if (error) {
    const rateLimited = /rate limit/i.test(error.message);
    const duplicate = /duplicate|unique/i.test(error.message);
    return NextResponse.json(
      {
        ok: false,
        error: rateLimited
          ? "Report limit reached. Please try again later."
          : duplicate
            ? "This signed report was already submitted."
            : "Could not store the report.",
      },
      { status: rateLimited ? 429 : duplicate ? 409 : 502 }
    );
  }

  return NextResponse.json({ ok: true, reportId: data });
}
