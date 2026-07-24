import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import {
  ContractEventRow,
  tradeToPoint,
  type PricePoint,
} from "@/lib/events";
import { badRequest, enforceRateLimit, parseMarketId } from "@/lib/api-security";

export const dynamic = "force-dynamic";

const RANGE_MS: Record<string, number> = {
  "1H": 60 * 60 * 1000,
  "24H": 24 * 60 * 60 * 1000,
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (parseMarketId(id) === null) return badRequest("Invalid market id.");
  const limited = await enforceRateLimit(req, "market-trades", 120);
  if (limited) return limited;
  const range = req.nextUrl.searchParams.get("range") ?? "ALL";
  if (!["1H", "24H", "ALL"].includes(range)) {
    return badRequest("Invalid chart range.");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ points: [], totalVolume: 0, configured: false });
  }

  let query = supabase
    .from("contract_events")
    .select("name, topics, data, tx_hash, ledger, ledger_closed_at")
    .eq("contract_id", CONTRACT_ID)
    .eq("market_id", id)
    .in("name", ["buy", "sell"])
    .order("ledger", { ascending: true })
    .limit(1000);

  const windowMs = RANGE_MS[range];
  if (windowMs) {
    const cutoff = new Date(Date.now() - windowMs).toISOString();
    query = query.gte("ledger_closed_at", cutoff);
  }

  const { data, error } = await query;
  if (error) {
    // Degrade gracefully (bad key, network, etc.) so read-only pages show a
    // clean empty state rather than throwing.
    return NextResponse.json({ points: [], totalVolume: 0, configured: false });
  }

  const rows = (data ?? []) as ContractEventRow[];
  const points: PricePoint[] = [];
  let totalVolume = 0;
  for (const row of rows) {
    const point = tradeToPoint(row);
    if (!point) continue;
    points.push(point);
    totalVolume += point.volume;
  }

  return NextResponse.json({ points, totalVolume, configured: true });
}
