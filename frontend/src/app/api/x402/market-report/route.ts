import { NextRequest, NextResponse } from "next/server";
import type { HTTPRequestContext, HTTPResponseInstructions } from "@x402/core/server";
import { IS_P1, P1 } from "@/lib/networks";
import { getMarket } from "@/lib/contract";
import { downloadRecord } from "@/lib/download-record";
import { makeReportPaymentServer, REPORT_PATH } from "@/lib/x402-market-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let serverPromise: Promise<ReturnType<typeof makeReportPaymentServer>> | undefined;
function paymentServer() {
  if (!serverPromise) {
    const server = makeReportPaymentServer();
    serverPromise = server.initialize().then(() => server).catch(error => {
      serverPromise = undefined;
      throw error;
    });
  }
  return serverPromise;
}

function json(value: unknown, status = 200, headers: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item), {
    status,
    headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "private, no-store" },
  });
}

function paymentError(instructions: HTTPResponseInstructions) {
  return json(instructions.body ?? { error: "Payment required" }, instructions.status, instructions.headers);
}

export async function GET(request: NextRequest) {
  if (!IS_P1) return json({ error: "The x402 service is available on Valantyr testnet only." }, 404);
  const rawId = request.nextUrl.searchParams.get("market");
  if (rawId === null || !/^(0|[1-9]\d{0,8})$/.test(rawId)) {
    return json({ error: "Supply a market ID, e.g. ?market=6" }, 400);
  }
  const adapter = {
    getHeader: (name: string) => request.headers.get(name) ?? undefined,
    getMethod: () => "GET",
    getPath: () => REPORT_PATH,
    getUrl: () => request.url,
    getAcceptHeader: () => request.headers.get("accept") ?? "application/json",
    getUserAgent: () => request.headers.get("user-agent") ?? "",
    getQueryParams: () => ({ market: rawId }),
  };
  const context: HTTPRequestContext = {
    adapter, path: REPORT_PATH, method: "GET", paymentHeader: adapter.getHeader("PAYMENT-SIGNATURE"),
  };
  try {
    const server = await paymentServer();
    const result = await server.processHTTPRequest(context);
    if (result.type === "payment-error") return paymentError(result.response);
    // A route misconfiguration must never serve a paid report without verification.
    if (result.type !== "payment-verified") return json({ error: "Payment configuration unavailable." }, 503);

    const market = await getMarket(Number(rawId), true);
    if (!market) return json({ error: "Market data unavailable." }, 404);
    if (!/^sha256:[a-f0-9]{64}$/.test(market.criteriaRef)) return json({ error: "Market rule is unavailable." }, 503);
    const criteria = await downloadRecord("criteria", market.criteriaRef.slice(7));
    if (!criteria.ok) return json({ error: "Market rule is unavailable." }, 503);
    let evidence = null;
    if (market.evidenceHash) {
      const record = await downloadRecord("evidence", market.evidenceHash);
      if (!record.ok) return json({ error: "Market evidence is unavailable." }, 503);
      evidence = await record.json();
    }
    const report = {
      schema: "valantyr.market-report.v1", network: "stellar:testnet", contract: P1.contract,
      retrievedAt: new Date().toISOString(), marketId: market.id, question: market.question,
      state: market.state, lockTime: market.lockTime.toISOString(), observation: market.resolveTime.toISOString(),
      liquidityVUSD: market.collateralLocked, yesReserve: market.yesReserve, noReserve: market.noReserve,
      criteriaHash: market.criteriaRef.slice(7), criteria: await criteria.json(),
      proposedOutcome: market.proposedOutcome, finalOutcome: market.outcome,
      evidenceHash: market.evidenceHash ?? null, evidence, settlement: market.receipt ?? null,
    };
    const settled = await server.processSettlement(result.paymentPayload, result.paymentRequirements,
      result.declaredExtensions, { request: context }, undefined, result.beforeHandlerSettlement);
    if (!settled.success) return paymentError(settled.response);
    return json(report, 200, settled.headers);
  } catch {
    return json({ error: "Testnet market report or payment facilitator unavailable." }, 503);
  }
}
