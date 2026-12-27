import { downloadRecord } from "@/lib/download-record";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ hash: string }> }
) {
  return downloadRecord("criteria", (await params).hash);
}
