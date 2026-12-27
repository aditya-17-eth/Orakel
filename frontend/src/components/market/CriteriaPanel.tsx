import { useEffect, useState } from "react";
import { MarketState, ParsedMarket } from "@/lib/types";
import { ASSET_LABEL, CONTRACT_ID } from "@/lib/stellar";
import { duration, dateTime, usd } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";

type Rule = Record<string, unknown>;
type RuleRead = { ref: string; rule?: Rule; error?: string };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 max-w-full break-words text-sm font-medium text-right text-foreground">
        {children}
      </dd>
    </div>
  );
}

export function CriteriaPanel({ market }: { market: ParsedMarket }) {
  const [read, setRead] = useState<RuleRead | null>(null);
  const ref = market.criteriaRef;
  const resolveMs = market.resolveTime.getTime();
  const lockMs = market.lockTime.getTime();
  const digest = /^sha256:[0-9a-f]{64}$/.test(ref) ? ref.slice(7) : null;

  useEffect(() => {
    if (window.location.hash === "#resolution-rules") {
      document.getElementById("resolution-rules")?.scrollIntoView();
    }
  }, []);

  useEffect(() => {
    if (!digest) return;
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/criteria/" + digest, { cache: "no-store" });
        if (!response.ok) throw new Error("The committed rule file is unavailable.");
        const bytes = await response.arrayBuffer();
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
        if (hash !== digest) throw new Error("The rule file does not match its on-chain digest.");
        const rule = JSON.parse(new TextDecoder().decode(bytes)) as Rule;
        if (!rule || typeof rule !== "object" || Array.isArray(rule)) throw new Error("The rule file format is unsupported.");
        if ((rule.question != null && rule.question !== market.question) ||
            (rule.contract != null && rule.contract !== CONTRACT_ID) ||
            (rule.resolve_time != null && rule.resolve_time !== resolveMs / 1000) ||
            (rule.lock_time != null && rule.lock_time !== lockMs / 1000)) {
          throw new Error("The verified file contains fields that differ from this market.");
        }
        if (active) setRead({ ref, rule });
      } catch (error) {
        if (active) setRead({ ref, error: error instanceof Error ? error.message : "Unable to verify rules." });
      }
    }
    void load();
    return () => { active = false; };
  }, [digest, ref, market.question, resolveMs, lockMs]);

  const current = read?.ref === ref ? read : null;
  const rule = current?.rule;
  const comparator = rule?.comparator === "gte" ? "at or above" : rule?.comparator === "gt" ? "above"
    : rule?.comparator === "lte" ? "at or below" : rule?.comparator === "lt" ? "below" : null;
  const threshold = rule && typeof rule.threshold_usd === "string" && /^\d+(\.\d+)?$/.test(rule.threshold_usd) ? rule.threshold_usd : null;
  const candleStart = rule?.sampling === "closed_candle" && rule?.pair === "NVDAx/USD" &&
    rule?.oracle === "https://api.kraken.com/0/public/OHLC" && typeof rule.candle_start === "number" &&
    Number.isSafeInteger(rule.candle_start) && rule.candle_start === resolveMs / 1000 - 3600 ? rule.candle_start : null;
  const stockData = candleStart === null ? null :
    "https://api.kraken.com/0/public/OHLC?" + new URLSearchParams({ pair: "NVDAx/USD", asset_class: "tokenized_asset", interval: "60", since: String(candleStart - 1) });

  return (
    <section id="resolution-rules" aria-labelledby="resolution-rules-heading" className="scroll-mt-24 rounded-lg border bg-surface p-4 sm:p-5">
      <h2 id="resolution-rules-heading" className="text-xl font-bold tracking-tight">Resolution criteria</h2>
      <p className="mt-2 text-sm leading-5 text-muted-foreground">The market resolves according to the published rule at its observation time.</p>
      {digest && (
        <div className="mt-4 rounded-lg border bg-card p-3">
          {!current ? <div className="space-y-2" role="status" aria-label="Verifying rule file"><Skeleton className="h-4 w-32"/><Skeleton className="h-5 w-full"/></div>
            : current.error ? <p role="alert" className="text-sm text-warning">{current.error}</p>
            : <>
              <span className="text-xs font-bold text-yes">Rule file hash verified</span>
              {candleStart !== null && comparator && threshold ? (
                <>
                  <p className="mt-2 text-sm leading-5"><strong>Yes</strong> if the Kraken NVDAx/USD token’s completed hourly candle closes {comparator} ${threshold}. Otherwise the binary outcome is No, subject to the published rules.</p>
                  <p className="mt-2 text-sm leading-5">Candle window {dateTime(new Date(candleStart * 1000))} to {dateTime(market.resolveTime)}. The candle must have at least one trade.</p>
                </>
              ) : comparator && threshold && typeof rule?.asset === "string" ? (
                <p className="mt-2 text-sm leading-5"><strong>Yes</strong> if {rule.asset === "XAU" ? "Gold (XAU/USD)" : `${rule.asset}/USD`} is {comparator} ${threshold} at {dateTime(market.resolveTime)}. Otherwise the binary outcome is No, subject to the published rules.</p>
              ) : <p className="mt-2 text-sm">Read the committed file for the exact decision rule.</p>}
              {typeof rule?.unavailable === "string" && <p className="mt-2 text-xs leading-5 text-muted-foreground">{rule.unavailable}</p>}
            </>}
        </div>
      )}
      <dl className="mt-3 divide-y divide-border">
        {stockData ? <Row label="Price source"><a href={stockData} target="_blank" rel="noreferrer" className="text-brand-link underline">Kraken public hourly candles</a></Row>
          : typeof rule?.oracle === "string" && <Row label="Oracle"><span className="break-all font-mono text-xs">{rule.oracle}</span></Row>}
        <Row label="Criteria reference">
          {digest ? (
            <a className="break-all text-brand-link hover:underline" href={"/api/criteria/" + digest} download>
              <span className="font-mono text-xs">{ref}</span><span className="block text-xs underline">Download rules</span>
            </a>
          ) : <span className="break-all">{ref || "Unavailable"}</span>}
        </Row>
        <Row label="Evidence SHA-256">
          {market.evidenceHash ? (
            <a href={"/api/evidence/" + market.evidenceHash} target="_blank" rel="noreferrer" className="break-all text-brand-link hover:underline">
              <span className="font-mono text-xs">{market.evidenceHash}</span><span className="block text-xs underline">Download evidence</span>
            </a>
          ) : market.evidenceHash === undefined ? "Legacy market" : market.state === MarketState.Open ? "Awaiting proposal" : "Unavailable"}
        </Row>
        <Row label="Trading closes">{dateTime(market.lockTime)}</Row>
        <Row label="Observation">{dateTime(market.resolveTime)}</Row>
        <Row label="Dispute window">{duration(market.disputeWindow)}</Row>
        <Row label="Bond">{ASSET_LABEL === "test VUSD" ? market.bond + " VUSD" : usd(market.bond)}</Row>
        {market.positionCap > 0 && <Row label="Position cap">{ASSET_LABEL === "test VUSD" ? market.positionCap + " VUSD" : usd(market.positionCap)}</Row>}
      </dl>
      {market.evidenceHash && <p className="mt-3 text-xs leading-5 text-muted-foreground">Verify the price, timestamp and criteria separately. The digest identifies the exact evidence file the proposer committed.</p>}
    </section>
  );
}
