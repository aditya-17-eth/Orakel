import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import { readEventHistory } from "@/lib/event-history";
import {
  eventMarketId,
  activityUnits,
  ACTIVITY_NAMES,
} from "@/lib/events";
import { badRequest, enforceRateLimit, isStellarAccount } from "@/lib/api-security";

export const dynamic = "force-dynamic";

export interface ActivityItem {
  name: string;
  marketId: string;
  ledger: number;
  ts: number | null;
  txHash: string | null;
  side: "yes" | "no" | null;
  amount: number | null; // USDC notional
  shares: number | null; // Outcome shares on trades, LP units on removal.
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  const { address } = await params;
  if (!isStellarAccount(address)) return badRequest("Invalid Stellar address.");
  const limited = await enforceRateLimit(req, "wallet-activity", 60);
  if (limited) return limited;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ activity: [], configured: false });
  }

  const rows = await readEventHistory(supabase, CONTRACT_ID, ACTIVITY_NAMES, { wallet: address });
  if (!rows) {
    // Degrade gracefully so the activity feed shows a clean empty state on error.
    return NextResponse.json({ activity: [], configured: false });
  }

  const activity: ActivityItem[] = [];
  for (const row of rows) {
    const { side, amount, shares } = activityUnits(row.name, row.data);
    activity.push({
      name: row.name,
      marketId: eventMarketId(row),
      ledger: row.ledger,
      ts: row.ledger_closed_at ? Date.parse(row.ledger_closed_at) : null,
      txHash: row.tx_hash,
      side,
      amount,
      shares,
    });
  }

  return NextResponse.json({ activity, configured: true });
}
