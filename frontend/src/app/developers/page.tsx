import Link from "next/link";
import { ArrowUpRight, Code2, FileCheck2 } from "lucide-react";
import { REPORT_AMOUNT, REPORT_PATH, REPORT_PRICE } from "@/lib/x402-market-report";

const url = `https://orakel-one.vercel.app${REPORT_PATH}?market=6`;
const receipt = "https://stellar.expert/explorer/testnet/tx/f2e778db63484df74b7773f95b8de82aa4f121fd43ed16601dd1c697d802324d";

export default function DevelopersPage() {
  return (
    <div className="mx-auto max-w-[1120px] px-4 py-12 sm:px-8 sm:py-20">
      <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
        <div>
          <p className="mb-4 text-sm font-semibold text-primary">Valantyr · Developer API</p>
          <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-6xl">Market data for software and agents.</h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">Get a structured market report containing the published price rule, on-chain market state, and available settlement evidence. Pay per request with x402 on Stellar testnet.</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-6">
          <p className="text-sm font-semibold text-muted-foreground">Per report</p>
          <p className="mt-2 text-4xl font-bold">{REPORT_PRICE} <span className="text-lg">test XLM</span></p>
          <p className="mt-3 text-sm text-muted-foreground">Exact payment · Stellar testnet · Fee-sponsored settlement</p>
          <a className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline" href={receipt} target="_blank" rel="noreferrer">View verified payment <ArrowUpRight size={16} /></a>
        </div>
      </div>
      <section className="mt-12 rounded-lg border border-border bg-card p-6 sm:p-8">
        <h2 className="flex items-center gap-2 text-xl font-bold"><Code2 size={23} /> Request a market report</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">An unpaid request returns HTTP 402 with the native XLM asset contract and the exact price in stroops. Fund a Stellar testnet account with test XLM, then let an x402-compatible client sign the transfer. The facilitator settles it and the API returns the report.</p>
        <pre className="mt-5 overflow-x-auto rounded-md bg-muted p-4 text-sm"><code>{`curl -i "${url}"`}</code></pre>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-muted-foreground">Method</dt><dd className="font-bold">GET</dd></div>
          <div><dt className="text-muted-foreground">Price in stroops</dt><dd className="font-bold">{REPORT_AMOUNT}</dd></div>
          <div><dt className="text-muted-foreground">Parameter</dt><dd className="font-bold">market (numeric ID)</dd></div>
          <div><dt className="text-muted-foreground">Response</dt><dd className="font-bold">JSON market report</dd></div>
        </dl>
        <a className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline" href="https://developers.stellar.org/docs/build/agentic-payments/x402/quickstart-guide" target="_blank" rel="noreferrer">Build an x402 Stellar client <ArrowUpRight size={15} /></a>
      </section>
      <section className="mt-8 rounded-lg border border-border p-6 sm:p-8">
        <h2 className="flex items-center gap-2 text-xl font-bold"><FileCheck2 size={22} /> Free settlement verification</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Public resolution rules, evidence files, and transaction links remain freely accessible. The paid report gives applications a single structured response assembled from the current market and its records.</p>
        <Link className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline" href="/#records">Explore settlement records <ArrowUpRight size={15} /></Link>
      </section>
    </div>
  );
}
