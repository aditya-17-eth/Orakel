import { activeRecords } from "@/lib/archive.server";
import { MarketBrowser } from "@/components/MarketBrowser";

export const metadata = { title: "Markets · Valantyr" };

export default function MarketsPage() {
  return <MarketBrowser records={activeRecords()} />;
}
