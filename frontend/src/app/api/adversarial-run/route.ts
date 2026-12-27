import { NextResponse } from "next/server";
import { loadAdversarialRun } from "@/lib/adversarial-run.server";

export const dynamic = "force-dynamic";

// Exposes the single source of truth (docs/adversarial-run.json) to the client
// landing page. The whitepaper reads the same file directly on the server.
export function GET() {
  const run = loadAdversarialRun();
  return run ? NextResponse.json(run) : NextResponse.json({ error: "Historical example unavailable" }, { status: 404 });
}
