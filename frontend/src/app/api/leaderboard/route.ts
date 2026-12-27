import { NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";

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

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase || !CONTRACT_ID) {
    return NextResponse.json<LeaderboardResponse>({
      status: "unconfigured", reason: "No matching index configured.", rows: [],
    });
  }

  const { data, error } = await supabase.rpc("get_trading_leaderboard", {
    p_contract_id: CONTRACT_ID,
    p_limit: LIMIT,
  });

  if (error || !Array.isArray(data)) {
    console.error("[leaderboard] indexed read failed", error?.code || "unavailable");
    return NextResponse.json<LeaderboardResponse>({
      status: "error", error: { message: "Rankings temporarily unavailable." }, rows: [],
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
