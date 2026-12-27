import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import { readEventHistory } from "@/lib/event-history";
import {
  asBig,
  asText,
  usdc,
  LIFECYCLE_NAMES,
} from "@/lib/events";
import { badRequest, enforceRateLimit, parseMarketId } from "@/lib/api-security";

export const dynamic = "force-dynamic";

export interface TimelineEvent {
  name: string;
  ledger: number;
  ts: number | null;
  txHash: string | null;
  actor: string | null;
  outcome: number | null;
  amount: number | null;
  evidenceHash?: string;
  lpSharesBurned?: number;
}

const OUTCOME_EVENTS = new Set(["propose", "final", "arb_res"]);
const AMOUNT_EVENTS = new Set([
  "mkt_new",
  "liq_add",
  "claim",
  "claim_lp",
]);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (parseMarketId(id) === null) return badRequest("Invalid market id.");
  const limited = await enforceRateLimit(req, "market-timeline", 120);
  if (limited) return limited;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ events: [], configured: false });
  }

  const rows = await readEventHistory(supabase, CONTRACT_ID, LIFECYCLE_NAMES, { marketId: id });
  if (!rows) {
    // Degrade gracefully so the timeline shows a clean empty state on error.
    return NextResponse.json({ events: [], configured: false });
  }

  const events: TimelineEvent[] = [];
  for (const row of rows) {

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
      // The proposal event remains a scalar. Never coerce a tuple or
      // evidence bytes to zero, which would silently mean YES.
      outcome: OUTCOME_EVENTS.has(row.name) && [0, 1, 2, "0", "1", "2"].includes(row.data as string | number)
        ? Number(row.data) : null,
      evidenceHash: row.name === "evidence" && typeof row.data === "string" && /^[a-f0-9]{64}$/.test(row.data)
        ? row.data : undefined,
      lpSharesBurned: row.name === "liq_rem" ? usdc(asBig(row.data)) : undefined,
      amount: AMOUNT_EVENTS.has(row.name) ? usdc(asBig(row.data)) : null,
    });
  }

  return NextResponse.json({ events, configured: true });
}
