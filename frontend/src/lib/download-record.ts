import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function downloadRecord(kind: "criteria" | "evidence", hash: string) {
  if (!/^[0-9a-f]{64}$/.test(hash)) {
    return Response.json({ error: "Invalid record digest" }, { status: 400 });
  }
  const file = path.join(process.cwd(), "..", "docs", "valantyr", "12-validation", kind, hash + ".json");
  const bytes = await readFile(file).catch(() => null);
  if (!bytes) return Response.json({ error: "Record unavailable on this deployment" }, { status: 404 });
  if (createHash("sha256").update(bytes).digest("hex") !== hash) {
    return Response.json({ error: "Record digest mismatch" }, { status: 409 });
  }
  // Preserve the exact bytes, including the final LF.
  return new Response(bytes, {headers: {
    "Content-Type": "application/json",
    "Content-Disposition": `attachment; filename="${hash}.json"`,
    "X-Content-Type-Options": "nosniff",
  }});
}
