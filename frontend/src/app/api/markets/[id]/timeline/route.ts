import { NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import {
  ContractEventRow,
  eventMarketId,
  asBig,
  asText,
  usdc,
  LIFECYCLE_NAMES,
} from "@/lib/events";

export const dynamic = "force-dynamic";

export interface TimelineEvent {
  name: string;
  ledger: number;
  ts: number | null;
  txHash: string | null;
  actor: string | null;
  outcome: number | null;
  amount: number | null;
}

const OUTCOME_EVENTS = new Set(["propose", "final", "arb_res"]);
const AMOUNT_EVENTS = new Set([
  "mkt_new",
  "liq_add",
  "liq_rem",
  "claim",
  "claim_lp",
]);

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ events: [], configured: false });
  }

  const { data, error } = await supabase
    .from("contract_events")
    .select("name, topics, data, tx_hash, ledger, ledger_closed_at")
    .eq("contract_id", CONTRACT_ID)
    .in("name", [...LIFECYCLE_NAMES])
    .order("ledger", { ascending: true })
    .limit(5000);

  if (error) {
    // Degrade gracefully so the timeline shows a clean empty state on error.
    return NextResponse.json({ events: [], configured: false });
  }

  const events: TimelineEvent[] = [];
  for (const row of (data ?? []) as ContractEventRow[]) {
    if (eventMarketId(row) !== id) continue;

    let actor: string | null = null;
    if (row.name === "dispute") {
      actor = asText(row.data); // disputer address lives in data
    } else if (row.name !== "final" && row.name !== "arb_res") {
      actor = row.topics?.[2] != null ? asText(row.topics[2]) : null;
    }

    events.push({
      name: row.name,
      ledger: row.ledger,
      ts: row.ledger_closed_at ? Date.parse(row.ledger_closed_at) : null,
      txHash: row.tx_hash,
      actor,
      outcome: OUTCOME_EVENTS.has(row.name) ? Number(asBig(row.data)) : null,
      amount: AMOUNT_EVENTS.has(row.name) ? usdc(asBig(row.data)) : null,
    });
  }

  return NextResponse.json({ events, configured: true });
}
