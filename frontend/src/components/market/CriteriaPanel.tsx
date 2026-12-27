import { MarketState, ParsedMarket } from "@/lib/types";
import { ASSET_LABEL } from "@/lib/stellar";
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
      <span className="shrink-0 text-sm text-muted-fg">
        {label}
      </span>
      <span className="min-w-0 text-right font-mono text-[12px] text-secondary-fg">
        {children}
      </span>
    </div>
  );
}

export function CriteriaPanel({ market }: { market: ParsedMarket }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-2 text-xl font-semibold tracking-tight">
        Resolution criteria
      </div>
      <div className="divide-y divide-border">
        <Row label="Data source">{dataSource(market.category, market.criteriaRef)}</Row>
        <Row label="Criteria ref">
          {/^sha256:[0-9a-f]{64}$/.test(market.criteriaRef) ? (
            <a className="break-all text-primary hover:underline"
              href={`/api/criteria/${market.criteriaRef.slice(7)}`} download>
              {market.criteriaRef}
              <span className="block text-[11px] underline">Download rules</span>
            </a>
          ) : <span className="break-all">{market.criteriaRef || "—"}</span>}
        </Row>
        <Row label="Evidence SHA-256">
          {market.evidenceHash ? (
            <a
              href={`/api/evidence/${market.evidenceHash}`}
              target="_blank"
              rel="noreferrer"
              className="block break-all text-primary hover:underline"
              title="Download the evidence file and check its SHA-256 digest"
            >
              {market.evidenceHash}
              <span className="mt-1 block text-[11px] underline">Download evidence</span>
            </a>
          ) : market.evidenceHash === undefined ? (
            "Legacy market"
          ) : market.state === MarketState.Open ? (
            "Awaiting proposal"
          ) : (
            "Unavailable"
          )}
        </Row>
        <Row label="Dispute window">{duration(market.disputeWindow)}</Row>
        <Row label="Trading closes">{dateTime(market.lockTime)}</Row>
        <Row label="Observation">{dateTime(market.resolveTime)}</Row>
        <Row label="Bond">{ASSET_LABEL === "test VUSD" ? market.bond + " VUSD" : usd(market.bond)}</Row>
        {market.positionCap > 0 && (
          <Row label="Position cap">{ASSET_LABEL === "test VUSD" ? market.positionCap + " VUSD" : usd(market.positionCap)}</Row>
        )}
      </div>
      {market.evidenceHash && (
        <p className="mt-3 text-xs leading-relaxed text-muted-fg">
          The digest identifies the exact file the proposer committed. Check the price,
          timestamp and criteria separately to verify the outcome.
        </p>
      )}
    </div>
  );
}
