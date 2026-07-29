import { NextResponse } from "next/server";
import { getSupabaseAdmin, CONTRACT_ID } from "@/lib/supabase-server";
import { config, NETWORK } from "@/lib/stellar";

export const dynamic = "force-dynamic";

async function rpcCall(method: string) {
  const response = await fetch(config.rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: method, method }),
    cache: "no-store",
    signal: AbortSignal.timeout(7_000),
  });
  if (!response.ok) throw new Error(`RPC returned ${response.status}`);
  const body = (await response.json()) as {
    result?: Record<string, unknown>;
    error?: unknown;
  };
  if (body.error || !body.result) throw new Error("RPC health check failed");
  return body.result;
}

export async function GET() {
  const checkedAt = new Date().toISOString();
  let rpcStatus: {
    ok: boolean;
    ledger: number | null;
    error?: string;
  };
  try {
    const [health, ledger] = await Promise.all([
      rpcCall("getHealth"),
      rpcCall("getLatestLedger"),
    ]);
    rpcStatus = {
      ok: health.status === "healthy",
      ledger:
        typeof ledger.sequence === "number"
          ? ledger.sequence
          : Number(ledger.sequence) || null,
    };
  } catch (error) {
    rpcStatus = {
      ok: false,
      ledger: null,
      error: error instanceof Error ? error.message : "RPC unavailable",
    };
  }

  const supabase = getSupabaseAdmin();
  let indexer: {
    ok: boolean;
    configured: boolean;
    latestLedger: number | null;
    lastEventAt: string | null;
  } = {
    ok: false,
    configured: false,
    latestLedger: null,
    lastEventAt: null,
  };
  if (supabase && CONTRACT_ID) {
    const { data, error } = await supabase
      .from("contract_events")
      .select("ledger, ledger_closed_at")
      .eq("contract_id", CONTRACT_ID)
      .order("ledger", { ascending: false })
      .limit(1)
      .maybeSingle();
    indexer = {
      ok: !error,
      configured: true,
      latestLedger: data?.ledger ? Number(data.ledger) : null,
      lastEventAt: data?.ledger_closed_at ?? null,
    };
  }

  return NextResponse.json({
    checkedAt,
    network: NETWORK,
    contractConfigured: Boolean(CONTRACT_ID),
    rpc: rpcStatus,
    indexer,
  });
}
