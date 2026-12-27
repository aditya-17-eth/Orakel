import type { SupabaseClient } from "@supabase/supabase-js";
import type { ContractEventRow } from "./events";

type HistoryRow = ContractEventRow & { event_id: string };
type Scope = { marketId: string } | { wallet: string };

// Filter on the indexed topic in Postgres before applying its row cap. The
// event ID is unique within a contract and breaks ties on busy ledgers.
export async function readEventHistory(
  db: SupabaseClient,
  contract: string,
  names: readonly string[],
  scope: Scope,
  since?: string
): Promise<HistoryRow[] | null> {
  const ascending = "marketId" in scope;
  const direction = ascending ? "gt" : "lt";
  const rows: HistoryRow[] = [];
  let cursor: HistoryRow | undefined;
  let total: number | null = null;
  do {
    let query = db
      .from("contract_events")
      .select("event_id, name, topics, data, tx_hash, ledger, ledger_closed_at",
        cursor ? {} : { count: "exact" })
      .eq("contract_id", contract)
      .in("name", [...names])
      .order("ledger", { ascending })
      .order("event_id", { ascending })
      .limit(500);

    query = "marketId" in scope
      ? query.eq("topics->>1", scope.marketId)
      : query.eq("topics->>2", scope.wallet);
    if (since) query = query.gte("ledger_closed_at", since);
    if (cursor) {
      const { ledger, event_id } = cursor;
      query = query.or(
        `ledger.${direction}.${ledger},and(ledger.eq.${ledger},event_id.${direction}.${JSON.stringify(event_id)})`
      );
    }

    const { data, count, error } = await query;
    if (error || !data) {
      console.error("[history] indexed read failed", error?.code || "unavailable");
      return null;
    }
    // The deployment may cap responses below our requested page size.
    // Never return incomplete volume or activity if a later request fails.
    if (!cursor) total = count;
    if (!data.length) return total !== null && rows.length < total ? null : rows;
    const page = data as HistoryRow[];
    const last = page[page.length - 1];
    if (!last.event_id || last.event_id === cursor?.event_id || !Number.isSafeInteger(last.ledger)) {
      return null;
    }
    cursor = last;
    rows.push(...page);
  } while (total === null || rows.length < total);
  return rows;
}
