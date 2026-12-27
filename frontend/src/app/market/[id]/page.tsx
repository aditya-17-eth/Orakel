import Link from "next/link";
import { marketNumber } from "@/lib/market-browser";
import { activeRecords } from "@/lib/archive.server";
import { MarketDetail } from "@/components/market/MarketDetail";

export default async function MarketPage({ params }: { params: Promise<{ id: string }> }) {
  const id = marketNumber((await params).id);
  if (id == null) return (
    <section className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Invalid market ID</h1>
      <p className="my-4 text-muted-fg">Choose a market by its numeric ID.</p>
      <Link className="font-semibold text-primary underline" href="/markets">Browse markets</Link>
    </section>
  );
  return <MarketDetail key={id} id={id} record={activeRecords().find(m => m.id === id)} />;
}
