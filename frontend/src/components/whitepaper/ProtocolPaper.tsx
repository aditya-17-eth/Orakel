import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import type { TocHeading } from "./Toc";

export const protocolHeadings: TocHeading[] = [
  { id: "complete-sets", text: "Complete sets and prices", level: 2 },
  { id: "trade-math", text: "Buy and sell math", level: 2 },
  { id: "settlement-flow", text: "Settlement and disputes", level: 2 },
  { id: "redemption", text: "Payouts and accounting", level: 2 },
  { id: "oracle-research", text: "Four-oracle design", level: 2 },
];

function Section({ index, children }: { index: number; children: ReactNode }) {
  const { id, text } = protocolHeadings[index];
  return (
    <section aria-labelledby={id} className="mb-14 border-t border-border pt-6 sm:mb-20 sm:pt-8">
      <h2 id={id} className="scroll-mt-24 text-3xl font-extrabold leading-tight tracking-tight sm:text-[2.5rem]">
        {text}
      </h2>
      <div className="mt-5 space-y-5 text-base leading-7 text-secondary-fg [&>p]:max-w-[69ch]">{children}</div>
    </section>
  );
}

function Formula({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-r-lg border-l-4 border-primary bg-surface-raised px-4 py-4 sm:px-6">
      <p className="text-sm font-bold text-brand-link">{label}</p>
      <div className="mt-2 space-y-1 font-mono text-[clamp(0.875rem,2.15vw,1.125rem)] leading-relaxed font-semibold text-foreground">
        {children}
      </div>
    </div>
  );
}

function Fraction({ top, bottom }: { top: string; bottom: string }) {
  return (
    <span className="inline-flex flex-col items-stretch text-center align-middle leading-snug">
      <span className="border-b border-current px-1.5">{top}</span>
      <span className="sr-only"> divided by </span>
      <span className="px-1.5">{bottom}</span>
    </span>
  );
}

function FlowArrow({ direction = "responsive" }: { direction?: "responsive" | "down" }) {
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center self-center text-brand-link">
      <ArrowDown size={20} className={direction === "responsive" ? "sm:hidden" : undefined} />
      {direction === "responsive" && <ArrowRight size={20} className="hidden sm:block" />}
    </span>
  );
}

function CompleteSetDiagram() {
  return (
    <figure className="rounded-lg border border-border bg-surface p-4 sm:p-6">
      <figcaption className="mb-4 text-sm font-bold text-foreground">One unit of collateral backs a complete set</figcaption>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1 bg-primary px-4 py-3 font-bold text-primary-foreground">1 VUSD collateral</div>
        <FlowArrow />
        <div className="flex flex-[1.7] items-stretch gap-2">
          <span className="flex-1 border-b-4 border-yes bg-surface-raised px-3 py-3 font-bold text-yes-strong">1 YES share</span>
          <span className="self-center font-bold text-muted-fg" aria-label="plus">+</span>
          <span className="flex-1 border-b-4 border-no bg-surface-raised px-3 py-3 font-bold text-no-strong">1 NO share</span>
        </div>
      </div>
    </figure>
  );
}

function PriceComparison() {
  const snapshots = [
    { label: "Before the buy", yes: 50, no: 50 },
    { label: "After the buy", yes: 54.66, no: 45.34 },
  ];
  return (
    <figure className="rounded-lg border border-border bg-surface p-4 sm:p-6">
      <figcaption className="font-bold text-foreground">How a 10 VUSD YES buy changes the price</figcaption>
      <p className="mt-1 text-sm text-muted-fg">The pool starts with 100 shares on each side. The buy pays 0.10 VUSD in protocol fees and 0.10 VUSD in LP fees.</p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {snapshots.map(({ label, yes, no }) => (
          <div key={label}>
            <p className="text-sm font-bold text-foreground">{label}</p>
            <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
              <div className="bg-yes" style={{ flexGrow: yes }} />
              <div className="bg-no" style={{ flexGrow: no }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-2 text-sm font-bold tabular-nums">
              <span className="text-yes-strong">YES {yes}%</span>
              <span className="text-no-strong">NO {no}%</span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-5 border-t border-border pt-4 text-sm">
        The order mints <strong>9.8</strong> complete sets and delivers <strong>18.7253187 YES shares</strong>.
        The pool ends with <strong>91.0746813 YES</strong> and <strong>109.8 NO</strong>.
        The after-trade price is a fresh spot quote for the next infinitesimal trade.
      </p>
    </figure>
  );
}

function SettlementDiagram() {
  return (
    <figure className="rounded-lg border border-border bg-surface-raised p-4 sm:p-6">
      <figcaption className="mb-5 text-sm font-bold text-foreground">State transitions and when traders can claim</figcaption>
      <ol className="mx-auto max-w-[44rem] space-y-2">
        <li className="mx-auto max-w-md rounded-md border border-border bg-surface px-4 py-3 text-center">
          <strong className="block text-foreground">Open</strong>
          <span className="text-sm">Trades execute before the published lock time.</span>
        </li>
        <li className="space-y-2">
          <FlowArrow direction="down" />
          <div className="mx-auto max-w-md rounded-md bg-primary px-4 py-3 text-center text-primary-foreground">
            <strong className="block">Proposed</strong>
            <span className="text-sm">After the observation time, a proposer posts a bond, outcome and evidence hash.</span>
          </div>
        </li>
        <li className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <FlowArrow direction="down" />
            <div className="flex-1 rounded-md border border-border bg-surface px-3 py-3 text-center">
              <strong className="block text-foreground">Uncontested</strong>
              <span className="text-sm">At or after the deadline, anyone can finalize the proposal.</span>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <FlowArrow direction="down" />
            <div className="flex-1 rounded-md border border-border bg-surface px-3 py-3 text-center">
              <strong className="block text-warning">Disputed</strong>
              <span className="text-sm">A challenger matches the bond before the deadline. The arbiter must then authorize the outcome.</span>
            </div>
          </div>
        </li>
        <li className="space-y-2">
          <FlowArrow direction="down" />
          <div className="mx-auto max-w-md rounded-md border-2 border-yes bg-surface px-4 py-3 text-center">
            <strong className="block text-yes-strong">Resolved</strong>
            <span className="text-sm">The receipt is saved. Traders and liquidity providers can redeem.</span>
          </div>
        </li>
      </ol>
    </figure>
  );
}

function PaperLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="font-bold text-brand-link underline underline-offset-4">{children}</Link>;
}

export function ProtocolPaper() {
  return (
    <>
      <Section index={0}>
        <p>Buying YES or NO gives you a claim on the outcome. Valantyr mints both sides as a <strong>complete set</strong> and backs that set with one unit of collateral. The Full Orbit testnet deployment uses test VUSD.</p>
        <CompleteSetDiagram />
        <p>Let <strong>y</strong> be the pool’s YES reserve and <strong>n</strong> its NO reserve. The opposite reserve determines the marginal price. The app can show that spot price as a market-implied probability. Finite orders move the reserves and receive an execution quote of their own.</p>
        <Formula label="Constant-product pricing">
          <div>k = y × n</div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <span>p(YES) = <Fraction top="n" bottom="y + n" /></span>
            <span>p(NO) = <Fraction top="y" bottom="y + n" /></span>
          </div>
          <div>YES quote (bps) = ⌊10,000 × n / (y + n)⌋</div>
        </Formula>
        <p>Trades preserve or increase the reserve product after rounding. The NO display complements the rounded YES quote to 10,000 basis points. Pool deposits and withdrawals change the reserve product separately.</p>
      </Section>

      <Section index={1}>
        <p>Amounts use integer base units with seven decimal places. For each fee, the contract multiplies the gross amount by the fee rate in basis points and rounds down independently. The net buy amount <strong>i</strong> mints new complete sets.</p>
        <Formula label="Buy YES with gross collateral g">
          <div>fee<sub>j</sub> = ⌊g × bps<sub>j</sub> / 10,000⌋</div>
          <div>i = g − fee<sub>protocol</sub> − fee<sub>LP</sub></div>
          <div>n′ = n + i, &nbsp; y′ = ⌈y × n / n′⌉</div>
          <div>YES shares out = i + y − y′</div>
        </Formula>
        <PriceComparison />
        <p>To sell <strong>s</strong> shares, let <strong>a</strong> be the reserve of the sold side and <strong>b</strong> the opposite reserve. The contract redeems <strong>x</strong> complete sets, rounds the subtracted square root up, applies fees to <strong>x</strong>, and checks the order’s minimum output.</p>
        <Formula label="Sell either outcome for collateral">
          <div>(a + s − x)(b − x) ≥ ab</div>
          <div>S = a + b + s, &nbsp; D = S<sup>2</sup> − 4sb</div>
          <div>x = ⌊(S − ⌈√D⌉) / 2⌋</div>
          <div>Net collateral = x − fee<sub>protocol</sub> − fee<sub>LP</sub></div>
        </Formula>
        <p>A NO buy swaps the YES and NO reserves in the buy formula. Buys and sells revert if execution falls below the minimum output. Sales also check the reserve floor.</p>
      </Section>

      <Section index={2}>
        <p>The published rule fixes the market question, oracle, threshold, and observation time before anyone trades. In the live price-market implementation a keeper requests the exact Reflector observation on the five-minute grid. It saves the evidence bytes and commits their SHA-256 digest with its proposal.</p>
        <SettlementDiagram />
        <Formula label="Threshold and challenge deadline">
          <div>YES if price<sub>raw</sub> ≥ threshold<sub>raw</sub></div>
          <div>deadline = proposal time + dispute window</div>
        </Formula>
        <p>The threshold example uses an inclusive “at or above” rule. Price and threshold are compared as integers at the same feed precision. A watcher can recompute the outcome and challenge with a matching bond strictly before the deadline.</p>
        <p>The receipt preserves the original proposal, evidence digest, and final outcome through redemption. Verifying the digest confirms the recorded file’s integrity. Confirming the observation also requires checking the oracle. The dispute path depends on a timely challenge and an authorized arbiter.</p>
        <p>See the <PaperLink href="/#records">challenged and uncontested settlement records</PaperLink> for the actual testnet transactions.</p>
      </Section>

      <Section index={3}>
        <p>Let <strong>Y</strong> and <strong>N</strong> be a trader’s share balances. A correct share redeems for one unit of collateral. A VOID result pays half of the combined balance, rounded down at base-unit precision.</p>
        <Formula label="Trader and liquidity provider claims">
          <div>YES → Y &nbsp; · &nbsp; NO → N</div>
          <div>VOID → ⌊(Y + N) / 2⌋</div>
          <div>LP claim = ⌊remaining pool payout × user LP / remaining LP⌋</div>
        </Formula>
        <p>The initial pool payout consists of the pool’s redeemable outcome reserves plus unpaid LP fees. Claims draw down the live balance. The receipt keeps the initial payout, which equals total LP redemptions plus the remaining pool payout, including locked liquidity and dust.</p>
        <Formula label="Bond redistribution after a dispute">
          <div>Winning side = B + ⌊B / 2⌋</div>
          <div>Protocol = 2B − (B + ⌊B / 2⌋)</div>
        </Formula>
        <p>Each side escrows a bond <strong>B</strong>. The proposer wins if the arbiter agrees with the proposed outcome. Otherwise the challenger wins. An uncontested proposal returns the original bond to the proposer.</p>
        <Formula label="Illustrative economics of a false proposal">
          <div>Expected gain = (1 − q)G − qB</div>
          <div>Expected gain &lt; 0 when q &gt; <Fraction top="G" bottom="G + B" /></div>
        </Formula>
        <p>In this simplified model, <strong>G</strong> is the extra payout if the false outcome stands and <strong>q</strong> is the probability that a challenge overturns it. The model assumes the proposer loses only the bond when overturned. Deterrence depends on both the bond size and the chance of a successful challenge.</p>
      </Section>

      <Section index={4}>
        <p><strong>Research proposal.</strong> A future market could commit to Reflector, Chainlink, RedStone and Pyth before trading. Each observation would need valid provenance, consistent units and an eligible timestamp. A quorum of three eligible feeds and explicit skew and spread checks would determine whether automation can proceed.</p>
        <figure className="rounded-lg border border-border bg-surface-raised p-4 sm:p-6">
          <figcaption className="mb-4 text-sm font-bold text-foreground">Proposed multi-oracle eligibility checks</figcaption>
          <ol className="flex flex-col gap-3 text-center sm:flex-row sm:items-stretch">
            <li className="flex-1 border border-border bg-surface px-3 py-3"><strong className="block text-foreground">Collect</strong><span className="text-sm">From the four named feeds</span></li>
            <li className="contents"><FlowArrow /><span className="flex-1 border border-border bg-surface px-3 py-3"><strong className="block text-foreground">Filter</strong><span className="text-sm">Check source, age, skew and spread</span></span></li>
            <li className="contents"><FlowArrow /><span className="flex-1 border border-border bg-surface px-3 py-3"><strong className="block text-foreground">Evaluate</strong><span className="text-sm">Use the median or pause on guard failure</span></span></li>
          </ol>
        </figure>
        <Formula label="Four eligible prices sorted from p₁ to p₄">
          <div>median = (p₂ + p₃) / 2</div>
          <div>YES if p₂ + p₃ ≥ 2 × threshold</div>
        </Formula>
        <p>Three eligible prices use the middle value. Summing the middle pair before the threshold comparison preserves precision with four. The current deployment resolves price markets using the exact Reflector tick.</p>
        <p><PaperLink href="https://github.com/aditya-17-eth/Orakel/blob/valantyr/full-orbit-release/docs/valantyr/05-architecture/oracle-median.md">Read the four-source ideation notes</PaperLink>.</p>
      </Section>
    </>
  );
}
