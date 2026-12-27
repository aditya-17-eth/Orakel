import { NextRequest, NextResponse } from "next/server";
import { loadAdversarialRun } from "@/lib/adversarial-run.server";
import { enforceRateLimit } from "@/lib/api-security";

export const dynamic = "force-dynamic";

// Exposes the single source of truth (docs/adversarial-run.json) to the client
// landing page. The whitepaper reads the same file directly on the server.
export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "adversarial-run", 60);
  if (limited) return limited;
  const run = loadAdversarialRun();
  return run ? NextResponse.json(run) : NextResponse.json({ error: "Historical example unavailable" }, { status: 404 });
}
