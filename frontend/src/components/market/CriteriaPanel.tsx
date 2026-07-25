import { ParsedMarket } from "@/lib/types";
import { duration, dateTime, usd } from "@/lib/format";

function dataSource(category: string, criteriaRef: string): string {
  const hay = `${category} ${criteriaRef}`.toLowerCase();
  if (hay.includes("reflector") || hay.includes("crypto") || hay.includes("price") || hay.includes("forex"))
    return "Reflector oracle";
  if (hay.includes("football") || hay.includes("soccer") || hay.includes("sport"))
    return "football-data.org";
  if (hay.includes("weather") || hay.includes("meteo") || hay.includes("temp"))
    return "Open-Meteo";
  return "On-chain criteria";
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-dim">
        {label}
      </span>
      <span className="text-right font-mono text-[12px] text-secondary-fg">
        {children}
      </span>
    </div>
  );
}

export function CriteriaPanel({ market }: { market: ParsedMarket }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
        Resolution criteria
      </div>
      <div className="divide-y divide-border">
        <Row label="Data source">{dataSource(market.category, market.criteriaRef)}</Row>
        <Row label="Criteria ref">
          <span className="break-all">{market.criteriaRef || "—"}</span>
        </Row>
        <Row label="Dispute window">{duration(market.disputeWindow)}</Row>
        <Row label="Trading closes">{dateTime(market.lockTime)}</Row>
        <Row label="Resolves">{dateTime(market.resolveTime)}</Row>
        <Row label="Bond">{usd(market.bond)}</Row>
        {market.positionCap > 0 && (
          <Row label="Position cap">{usd(market.positionCap)}</Row>
        )}
      </div>
    </div>
  );
}
