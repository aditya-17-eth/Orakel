import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "./supabase-server";

const STELLAR_ACCOUNT = /^G[A-Z2-7]{55}$/;
const MAX_MARKET_ID = Number.MAX_SAFE_INTEGER;

export function parseMarketId(value: string): number | null {
  if (!/^(?:0|[1-9]\d*)$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id >= 0 && id <= MAX_MARKET_ID ? id : null;
}

export function isStellarAccount(value: string): boolean {
  return STELLAR_ACCOUNT.test(value);
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

function requestSubject(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip") || "unknown";
}

/**
 * Distributed fixed-window limiter backed by Supabase. It fails open when
 * Supabase is intentionally unconfigured so static/testnet reads still work,
 * but fails closed when the configured limiter itself errors.
 */
export async function enforceRateLimit(
  req: NextRequest,
  bucket: string,
  limit: number,
  windowSeconds = 60
): Promise<NextResponse | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc("consume_api_rate_limit", {
    p_bucket: bucket,
    p_subject: requestSubject(req),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    return NextResponse.json(
      { error: "Request protection is temporarily unavailable." },
      { status: 503 }
    );
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (result?.allowed !== false) return null;
  const retryAfter = Math.max(
    1,
    Math.ceil((Date.parse(result.reset_at) - Date.now()) / 1000) || windowSeconds
  );
  return NextResponse.json(
    { error: "Too many requests. Try again shortly." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}
