"use client";

import { HomeHero } from "./HomeHero";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, FileCheck2, Scale, ShieldCheck } from "lucide-react";
import { checkRecord, exactUnits, type Settlement } from "@/lib/record";

const explorer = "https://stellar.expert/explorer/testnet/";
const when = (timestamp: string) => timestamp.slice(0, 10) + " " + timestamp.slice(11, 19);
const short = (hash: string) => hash.slice(0, 8) + "…" + hash.slice(-6);

// The two paths show a proposal and the oracle rule converging on one decision.
// This is a decision diagram. It does not interpolate a price history.
function DecisionPath({ m }: { m: Settlement }) {
  const implied = BigInt(m.price) >= BigInt(m.threshold) * 10n ** BigInt(m.decimals) ? "YES" : "NO";
  const mismatch = m.proposed !== implied;
  const color = mismatch ? "var(--dispute)" : "var(--yes)";
  return (
    <div className="relative my-5 grid grid-cols-[auto_minmax(36px,1fr)_auto] items-center rounded-lg bg-background px-4 py-5 sm:px-6">
      <div className="grid gap-6 text-sm text-muted-fg">
        <div>Proposed<strong className="block text-xl" style={{color: mismatch ? "var(--warning)" : "var(--yes)"}}>{m.proposed}</strong></div>
        <div>Price implies<strong className="block text-xl text-yes">{implied}</strong></div>
      </div>
      <div className="relative mx-3 h-[84px] sm:mx-5" aria-hidden>
        <svg viewBox="0 0 252 84" preserveAspectRatio="none" className="h-full w-full overflow-visible" fill="none" strokeWidth="2.5">
          <path d="M0 4 H44 C98 4 88 42 146 42" stroke={color} strokeDasharray={mismatch ? "5 4" : undefined} />
          <path d="M0 80 H44 C98 80 88 42 146 42 H252" stroke="var(--yes)" />
        </svg>
        <span className="absolute -left-1 top-0 size-2 rounded-full" style={{background:color}}/>
        <span className="absolute -left-1 bottom-0 size-2 rounded-full bg-yes"/>
        <span className="absolute right-0 top-1/2 size-2 -translate-y-1/2 rounded-full bg-yes"/>
        <span className="absolute left-[57%] top-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-border bg-surface text-foreground sm:size-12">
          {m.challenged ? <Scale size={22}/> : <ShieldCheck size={22}/>}
        </span>
      </div>
      <div className="text-right text-sm text-muted-fg">Settled<strong className="block text-[30px] leading-tight tracking-tight text-yes sm:text-[38px]">{m.settled}</strong></div>
    </div>
  );
}

async function download(path: string) {
  const res = await fetch(path, {cache:"no-store", signal: AbortSignal.timeout(10000)});
  if (!res.ok) throw Error("Record unavailable");
  return res.arrayBuffer();
}

export function Proof({ m }: { m: Settlement }) {
  const [status, setStatus] = useState<"idle" | "busy" | "ok" | "failed">("idle");
  const [message, setMessage] = useState("");
  const [whole, fraction] = exactUnits(m.price, m.decimals).split(".");
  const price = BigInt(whole).toLocaleString("en-US") + (fraction ? "." + fraction : "");
  const rule = "/api/criteria/" + m.criteria;
  const evidence = "/api/evidence/" + m.evidence;
  async function verify() {
    setStatus("busy");
    try {
      const [rules, bytes] = await Promise.all([download(rule), download(evidence)]);
      const result = await checkRecord(m, rules, bytes);
      setMessage("Both file hashes match. The archived price implies " + result.expected +
        (result.proposalMatches ? ", matching the proposal." : ", contradicting the proposal.") +
        (result.settlementMatches ? " The final outcome matches the rule." : " The settlement conflicts with the rule."));
      setStatus(result.settlementMatches ? "ok" : "failed");
    } catch {
      setStatus("failed");
      setMessage("Could not verify these files. Check availability and compare both hashes with the contract.");
    }
  }

  return (
    <div className="min-w-0">
      <h2 className="text-2xl font-semibold tracking-tight">Settlement record</h2>
      <p className="mt-2 text-sm text-muted-fg">Stellar testnet archive · Market #{m.id} · Ledger {m.ledger}</p>
      <dl className="my-5 divide-y divide-border text-sm">
        {[
          ["Reflector BTC/USD", "$" + price],
          ["Rule", "≥ $" + BigInt(m.threshold).toLocaleString("en-US")],
          ["Trader payout", exactUnits(m.claim, 7) + " VUSD"],
        ].map(([key, value]) => <div key={key} className="flex flex-wrap items-baseline justify-between gap-1 py-3">
          <dt className="text-muted-fg">{key}</dt><dd className="break-all font-mono font-medium">{value}</dd>
        </div>)}
      </dl>
      <button type="button" disabled={status === "busy"} onClick={verify}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-primary px-4 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-60">
        {status === "ok" ? <Check size={17}/> : <FileCheck2 size={17}/>}
        {status === "busy" ? "Checking files…" : status === "idle" ? "Verify evidence" : "Check again"}
      </button>
      <p role="status" className={`mt-3 max-w-[48ch] text-sm leading-relaxed ${status==="failed" ? "text-no" : status==="ok" ? "text-yes-strong" : "text-muted-fg"}`}>
        {status === "busy" ? "Reading the original files…" : message || "Your browser checks both file hashes and applies the price rule to the saved observation."}
      </p>
      <p className="mt-2 text-xs leading-5 text-muted-fg">Matching hashes confirm the files are unchanged. The original oracle price requires an independent check.</p>
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-primary">
        <a download href={rule} className="underline underline-offset-4">Rules JSON</a>
        <a download href={evidence} className="underline underline-offset-4">Evidence JSON</a>
        <a href={explorer+"contract/"+m.contract} target="_blank" rel="noreferrer" className="underline underline-offset-4">Contract</a>
      </div>
    </div>
  );
}

export function RecordExplorer({ records, marketLinks }: { records: Settlement[]; marketLinks: boolean }) {
  const disputed = Math.max(0, records.findIndex(row => row.challenged));
  const [index, setIndex] = useState(disputed);
  const m = records[index];
  const tick = when(new Date(m.observed * 1000).toISOString());
  return (
    <>
      <HomeHero onReplay={() => setIndex(disputed)}/>
      <div id="records" tabIndex={-1} className="scroll-mt-20 border-y bg-background-deep">
        <header className="mx-auto max-w-[1320px] px-4 pt-8 sm:px-8 sm:pt-12">
          <h2 className="text-[28px] font-bold leading-[34px]">Every outcome has a record.</h2>
          <p className="mt-2 max-w-[72ch] leading-6 text-muted-foreground">
            {m.challenged
              ? "In this test, the keeper deliberately proposed the wrong outcome. Check the price and see how the challenge changed the payout."
              : "The keeper followed the price rule. No one challenged the proposal before the window closed."}
          </p>
        </header>
        <section className="mx-auto grid max-w-[1320px] min-w-0 items-start gap-8 px-4 py-6 sm:px-8 sm:pb-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
          <div className="min-w-0 rounded-xl border bg-surface p-4 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-fg">

                BTC/USD
              </div>
              <div className="flex rounded-lg bg-background p-1" role="group" aria-label="Testnet settlement example">
                {records.map((row,i)=><button key={row.id} type="button" aria-pressed={i === index} onClick={()=>setIndex(i)}
                  className="min-h-10 rounded-md px-2.5 text-[13px] font-medium text-muted-fg aria-pressed:bg-surface aria-pressed:text-foreground aria-pressed:shadow-sm hover:text-primary sm:px-4 sm:text-sm">
                  {row.challenged ? "Challenged" : "Uncontested"}
                </button>)}
              </div>
            </div>
            <div aria-live="polite">
              <h2 className="mt-5 text-xl font-semibold leading-tight tracking-tight sm:text-2xl">Was Bitcoin at or above ${BigInt(m.threshold).toLocaleString("en-US")}?</h2>
              <p className="mt-2 text-sm text-muted-fg">{tick} UTC · Testnet replay</p>
              <DecisionPath m={m}/>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className={m.challenged ? "font-medium text-warning" : "font-medium text-yes"}>{m.challenged ? "Proposal overturned" : "Finalized without dispute"}</span>
                {marketLinks ?
                  <Link href={"/market/"+m.id} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">Market #{m.id} <ArrowUpRight size={16}/></Link> :
                  <a href={explorer+"tx/"+m.actions.find(a=>a.label===(m.challenged?"Arbitrate":"Finalize"))?.hash} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">Settlement transaction</a>}
              </div>
            </div>
          </div>
          <div className="min-w-0 lg:pt-2"><Proof key={m.id} m={m}/></div>
        </section>
      </div>
      <div className="border-b bg-surface">
        <section className="mx-auto grid max-w-[1320px] gap-6 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[0.65fr_1.35fr] lg:gap-14">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-tight">Follow the payout</h2>
            <p className="mt-3 max-w-[40ch] text-muted-foreground">
              {m.challenged ? "Two test signers overturned the proposal." : "The proposal became final after the challenge window closed."} The trader claimed {exactUnits(m.claim, 7)} test VUSD.
            </p>
            {m.actions.filter(a => a.label === "Trader claim").map(a =>
              <a key={a.hash} className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold text-brand-link hover:underline" href={explorer+"tx/"+a.hash} target="_blank" rel="noreferrer">View claim on Stellar Expert <ArrowUpRight size={16}/></a>)}
          </div>
          <div className="min-w-0">
            <Transactions m={m}/>
          </div>
        </section>
      </div>
    </>
  );
}

export function Transactions({ m }: { m: Settlement }) {
  return (
    <>
    <h2 className="text-2xl font-semibold tracking-tight">Transactions</h2>
    <p className="mb-4 mt-2 text-sm text-muted-fg">Times in UTC. Each link opens the signed transaction on Stellar Expert.</p>
    <ol className="divide-y divide-border border-y">
      {m.actions.map(a => <li key={a.hash}>
        <a href={explorer+"tx/"+a.hash} target="_blank" rel="noreferrer" className="group flex flex-wrap items-center gap-2 py-3 text-sm hover:text-primary">
          <span className="mr-auto font-medium">{a.label}</span>
          <time dateTime={a.time} className="order-last w-full font-mono text-xs text-muted-fg sm:order-none sm:w-auto">{when(a.time)}</time>
          <span className="ml-1 font-mono text-xs text-primary group-hover:underline sm:ml-4">{short(a.hash)}</span><ArrowUpRight size={15} className="text-primary"/>
        </a>
      </li>)}
    </ol>

    </>
  );
}
