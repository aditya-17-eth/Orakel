import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import {
  ContractEventRow,
  eventMarketId,
  asBig,
  asBool,
  usdc,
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
  shares: number | null;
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

  const { data, error } = await supabase
    .from("contract_events")
    .select("name, topics, data, tx_hash, ledger, ledger_closed_at")
    .eq("contract_id", CONTRACT_ID)
    .eq("wallet", address)
    .in("name", [...ACTIVITY_NAMES])
    .order("ledger", { ascending: false })
    .limit(500);

  if (error) {
    // Degrade gracefully so the activity feed shows a clean empty state on error.
    return NextResponse.json({ activity: [], configured: false });
  }

  const activity: ActivityItem[] = [];
  for (const row of (data ?? []) as ContractEventRow[]) {
    const d = (row.data as unknown[]) ?? [];

    let side: ActivityItem["side"] = null;
    let amount: number | null = null;
    let shares: number | null = null;

    if (row.name === "buy") {
      side = asBool(d[0]) ? "yes" : "no";
      amount = usdc(asBig(d[1]));
      shares = usdc(asBig(d[2]));
    } else if (row.name === "sell") {
      side = asBool(d[0]) ? "yes" : "no";
      shares = usdc(asBig(d[1]));
      amount = usdc(asBig(d[2]));
    } else {
      // liq_add / liq_rem / claim / claim_lp — single scalar payload
      amount = usdc(asBig(row.data));
    }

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
