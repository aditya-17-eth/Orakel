import { NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import type { MarketMetric } from "@/lib/market-metrics";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase || !CONTRACT_ID) {
    return NextResponse.json({ metrics: [], configured: false });
  }

  const { data, error } = await supabase.rpc("get_public_market_metrics", {
    p_contract_id: CONTRACT_ID,
  });

  if (error) {
    return NextResponse.json({ metrics: [], configured: false });
  }

  const metrics: MarketMetric[] = (
    (data ?? []) as Array<Record<string, unknown>>
  ).map((row) => ({
    marketId: Number(row.market_id),
    volume: Number(row.volume) || 0,
    volume24h: Number(row.volume_24h) || 0,
    trades: Number(row.trades) || 0,
    traders: Number(row.traders) || 0,
    lastTradeAt:
      typeof row.last_trade_at === "string"
        ? Date.parse(row.last_trade_at)
        : null,
  }));
  return NextResponse.json(
    { metrics, configured: true },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
      },
    }
  );
}
