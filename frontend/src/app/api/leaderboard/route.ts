import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import { enforceRateLimit } from "@/lib/api-security";

export const dynamic = "force-dynamic";

const LIMIT = 100;

export interface LeaderboardRow {
  rank: number;
  wallet: string;
  /** Traded volume in 7-decimal USDC base units, as a string (may exceed Number range). */
  volume: string;
  trades: number;
  markets: number;
}

export interface LeaderboardError {
  message: string;
  code?: string;
  hint?: string;
  details?: string;
}

export type LeaderboardResponse =
  | { status: "ok"; rows: LeaderboardRow[] }
  | { status: "unconfigured"; reason: string; rows: [] }
  | { status: "error"; error: LeaderboardError; rows: [] };

function numify(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function stringifyVolume(value: unknown): string {
  if (value == null) return "0";
  if (typeof value === "bigint") return value.toString();
  // Base units are integers; drop any fractional part defensively.
  const s = String(value).trim();
  return /^-?\d+$/.test(s) ? s : String(Math.round(numify(value)));
}

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "leaderboard", 60);
  if (limited) return limited;
  // Distinguish "not configured" (missing env) from a real request failure so
  // the UI can say what actually happened — never collapse both to one state.
  const missing: string[] = [];
  if (!process.env.SUPABASE_URL && !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    missing.push("SUPABASE_URL");
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    missing.push("SUPABASE_SERVICE_ROLE_KEY");
  }
  if (!CONTRACT_ID) missing.push("NEXT_PUBLIC_ORAKEL_CONTRACT_ID");

  const supabase = getSupabaseAdmin();
  if (!supabase || missing.length > 0) {
    return NextResponse.json<LeaderboardResponse>({
      status: "unconfigured",
      reason: missing.length
        ? `Missing environment ${missing.length > 1 ? "variables" : "variable"}: ${missing.join(", ")}`
        : "Supabase client is not configured.",
      rows: [],
    });
  }

  const { data, error } = await supabase.rpc("get_trading_leaderboard", {
    p_contract_id: CONTRACT_ID,
    p_limit: LIMIT,
  });

  if (error) {
    console.error("Leaderboard query failed", {
      code: error.code,
      message: error.message,
    });
    return NextResponse.json<LeaderboardResponse>({
      status: "error",
      error: { message: "Leaderboard data is temporarily unavailable." },
      rows: [],
    }, { status: 503 });
  }

  const rows: LeaderboardRow[] = (Array.isArray(data) ? data : []).map(
    (r: Record<string, unknown>, i: number) => ({
      rank: r.rank != null ? numify(r.rank) : i + 1,
      wallet: String(r.wallet ?? r.address ?? ""),
      volume: stringifyVolume(r.volume ?? r.total_volume),
      trades: numify(r.trades ?? r.trade_count),
      markets: numify(r.markets ?? r.markets_traded),
    })
  );

  return NextResponse.json<LeaderboardResponse>({ status: "ok", rows });
}
