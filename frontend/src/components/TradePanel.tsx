"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Clock3, Loader2 } from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import { prepareTrade, submitSignedTx, getUsdcBalance, displayYesFraction, getFeeBps } from "@/lib/contract";
import { config, DEFAULT_SLIPPAGE_BPS, ASSET_LABEL } from "@/lib/stellar";
import { IS_P1 } from "@/lib/networks";
import { ParsedMarket, ParsedPosition, MarketState } from "@/lib/types";
import { cents, STELLAR_EXPERT_TX } from "@/lib/format";
import { formatUnits, parseUnits } from "@/lib/trade-quote";
import { cn } from "@/lib/utils";
import { Skeleton } from "./ui/skeleton";
import { walletErrorMessage } from "@/lib/wallet-session";

type Phase = "idle" | "checking" | "signing" | "submitting";
type Preview = Awaited<ReturnType<typeof prepareTrade>>;
type Notice = { title: string; detail: string; hash?: string; kind: "error" | "confirmed" | "unknown" };

const SLIPPAGE_LABEL = DEFAULT_SLIPPAGE_BPS / 100 + "%";
const asset = ASSET_LABEL === "test VUSD" ? "VUSD" : ASSET_LABEL;
const formatAmount = (raw: bigint) => formatUnits(raw) + " " + asset;

export function TradePanel({ initialSide = "yes", market, position, onTraded }: {
  initialSide?: "yes" | "no";
  market: ParsedMarket;
  position?: ParsedPosition | null;
  onTraded?: () => void;
}) {
  const { connected, ready, connecting, connect, signTransaction, getWalletNetwork, address } = useWallet();
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [side, setSide] = useState<"yes" | "no">(initialSide);
  const [amount, setAmount] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [fees, setFees] = useState<Awaited<ReturnType<typeof getFeeBps>>>(null);
  const [balanceRead, setBalanceRead] = useState<{ address: string; value: number | null } | null>(null);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(0);
  const inFlight = useRef(false);
  const yes = displayYesFraction(market);
  const price = side === "yes" ? yes : 1 - yes;
  const input = parseUnits(amount);
  const held = position?.raw[side] ?? 0n;
  const balance = balanceRead?.address === address ? balanceRead.value : undefined;
  const overSell = mode === "sell" && input != null && input > held;
  const overBalance = mode === "buy" && input != null && balance != null && Number(formatUnits(input)) > balance;
  const tradeable = market.state === MarketState.Open && (now === 0 || now < market.lockTime.getTime());
  const busy = phase !== "idle";
  const uncertain = notice?.kind === "unknown";
  const quoteKey = [address, market.id, mode, side, input, market.yesReserve, market.noReserve, revision].join("/");
  const [result, setResult] = useState<{ key: string; preview?: Preview; problem?: string } | null>(null);
  const current = result?.key === quoteKey ? result : null;
  const preview = current?.preview && now < current.preview.validUntil ? current.preview : undefined;
  const fee = input != null && fees && mode === "buy"
    ? input * BigInt(fees.protocolBps) / 10000n + input * BigInt(fees.lpBps) / 10000n : null;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getFeeBps().then(value => { if (!cancelled) setFees(value); }).catch(() => {});
    return () => { cancelled = true; };
  }, [revision]);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    getUsdcBalance(address).then(value => { if (!cancelled) setBalanceRead({ address, value }); });
    return () => { cancelled = true; };
  }, [address, revision]);

  // Quotes are keyed by wallet, market, side, quantity and reserves. The
  // exact guarded envelope displayed here is the one submitted for signature.
  useEffect(() => {
    if (!address || !connected || !input || !tradeable || overSell || overBalance || busy || uncertain) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const fresh = await prepareTrade(mode, address!, market.id, input!, side === "yes");
        if (!cancelled) setResult({ key: quoteKey, preview: fresh });
      } catch (error) {
        if (!cancelled) setResult({ key: quoteKey, problem: walletErrorMessage(error).replace(/^.*simulation failed:\s*/i, "").slice(0, 160) });
      }
      if (!cancelled) timer = setTimeout(refresh, 30000);
    }
    timer = setTimeout(refresh, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [address, connected, input, mode, side, market.id, quoteKey, tradeable, overSell, overBalance, busy, uncertain]);

  function updateAmount(value: string) {
    setAmount(value);
    if (!uncertain) setNotice(null);
  }

  async function submit() {
    if (inFlight.current || !address || !connected || !input || !preview || overSell || overBalance || !tradeable || uncertain) return;
    inFlight.current = true;
    setNotice(null);
    setPhase("checking");
    let submitted = false;
    try {
      if (await getWalletNetwork() !== config.networkPassphrase) throw new Error("Switch your wallet to the app's network before trading.");
      if (mode === "buy") {
        const available = await getUsdcBalance(address);
        if (available == null) throw new Error("Could not verify your balance. Refresh and try again.");
        if (available < Number(formatUnits(input))) throw new Error("This order exceeds your available balance.");
      }
      if (Date.now() >= preview.validUntil || Date.now() >= market.lockTime.getTime()) {
        throw new Error("The quote or trading window expired. Review a fresh quote.");
      }
      setPhase("signing");
      const signed = await signTransaction(preview.xdr);
      setPhase("submitting");
      submitted = true;
      const { hash } = await submitSignedTx(signed);
      toast.success("Trade confirmed");
      setNotice({ kind: "confirmed", title: "Trade confirmed", detail: "Refreshing market and wallet balances.", hash });
      setAmount("");
      onTraded?.();
    } catch (error) {
      const message = walletErrorMessage(error);
      if (!submitted && /reject|denied|declin|cancel/i.test(message)) {
        toast.message("Order cancelled");
      } else if (submitted && !/^Transaction failed:/i.test(message)) {
        const hash = message.match(/hash:\s*([a-f0-9]{64})/i)?.[1];
        setNotice({ kind: "unknown", title: "Confirmation unavailable", detail: "Check your wallet history before sending another order.", hash });
      } else {
        const slippage = /Error\(Contract,\s*#20\)/.test(message);
        setNotice({ kind: "error", title: slippage ? "Price moved" : "Trade unavailable",
          detail: slippage ? "The order exceeded your slippage limit. Review a fresh quote." : message.slice(0, 200) });
      }
    } finally {
      inFlight.current = false;
      setResult(null);
      setPhase("idle");
      setRevision(n => n + 1);
    }
  }

  const sideName = side === "yes" ? "Yes" : "No";
  const outputUnit = mode === "buy" ? "shares" : asset;
  const quoteText = (value: bigint | undefined) => value === undefined ? "—" : formatUnits(value) + " " + outputUnit;
  const quotePending = connected && !!input && !preview && !current?.problem && !overSell && !overBalance && tradeable && !uncertain;
  const buttonLabel = phase === "checking" ? "Checking order…" : phase === "signing" ? "Awaiting signature…" : phase === "submitting" ? "Confirming on Stellar…" : (mode === "buy" ? "Buy " : "Sell ") + sideName;

  return (
    <section id="trade-order" aria-labelledby="trade-heading" className="scroll-mt-24 rounded-lg border bg-card p-4 sm:p-5">
      <h2 id="trade-heading" className="text-xl font-bold tracking-tight">Trade</h2>
      <div role="group" aria-label="Order type" className="mt-4 grid grid-cols-2 gap-1 rounded-md border bg-background p-1">
        {(["buy", "sell"] as const).map(value => (
          <button key={value} type="button" aria-pressed={mode === value} disabled={busy || uncertain}
            onClick={() => { setMode(value); updateAmount(""); }}
            className={cn("min-h-11 rounded-md text-sm font-bold capitalize transition-colors",
              mode === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
            {value}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Outcome" className="mt-4 grid grid-cols-2 gap-3">
        {(["yes", "no"] as const).map(value => (
          <button key={value} type="button" aria-pressed={side === value} disabled={busy || uncertain}
            onClick={() => { setSide(value); if (mode === "sell") updateAmount(""); else setNotice(null); }}
            className={cn("flex min-h-[68px] items-center justify-between gap-2 rounded-md border bg-background px-3 text-left text-sm font-bold transition-colors",
              side === value ? "border-primary ring-2 ring-primary/30" : "hover:border-primary")}>
            <span className={value === "yes" ? "text-yes" : "text-no"}>{value === "yes" ? "Yes" : "No"}</span>
            <span className="text-lg tabular-nums">{cents(value === "yes" ? yes : 1 - yes)}</span>
          </button>
        ))}
      </div>
      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <label htmlFor="order-quantity" className="font-bold">{mode === "buy" ? "Amount" : "Shares to sell"}</label>
          {mode === "sell" ? (
            <button type="button" disabled={busy || uncertain || held === 0n} className="font-medium text-brand-link disabled:opacity-60" onClick={() => updateAmount(formatUnits(held))}>Max {formatUnits(held)}</button>
          ) : connected && (
            <span className="text-xs tabular-nums text-muted-foreground">{balance === undefined ? "Checking balance…" : balance === null ? "Balance unavailable" : "Available " + balance.toLocaleString("en-US", { maximumFractionDigits: 7 }) + " " + asset}</span>
          )}
        </div>
        <div className="flex min-h-14 items-center gap-2 rounded-md border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
          <input id="order-quantity" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount}
            onChange={e => updateAmount(e.target.value)} disabled={!tradeable || busy || uncertain}
            className="min-w-0 flex-1 bg-transparent text-2xl font-bold tabular-nums outline-none placeholder:text-muted-foreground disabled:opacity-60"/>
          <span className="shrink-0 text-sm font-medium text-muted-foreground">{mode === "buy" ? asset : "shares"}</span>
        </div>
        {mode === "buy" && <div className="mt-2 grid grid-cols-3 gap-2">
          {[1, 5, 10].map(value => <button key={value} type="button" disabled={busy || uncertain || !tradeable}
            onClick={() => updateAmount(String(value))} className="min-h-10 rounded-md border bg-background text-sm font-bold hover:border-primary disabled:opacity-60">{value} {asset}</button>)}
        </div>}
        <p className="mt-2 min-h-5 text-xs text-warning" role="status">
          {amount && !input ? "Enter a positive number with up to seven decimals." : overSell ? "You do not hold enough " + sideName + " shares." : overBalance ? "This exceeds your available balance." : ""}
        </p>
        {IS_P1 && mode === "buy" && connected && balance != null && (balance === 0 || overBalance) && (
          <Link className="inline-flex min-h-9 items-center text-sm font-bold text-brand-link hover:underline" href="/faucet">Get test VUSD</Link>
        )}
      </div>

      <div className="mt-2 rounded-lg border bg-background p-3" aria-live="polite">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Execution quote</h3>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            {preview ? <><Clock3 size={13}/> {Math.max(0, Math.ceil((preview.validUntil - (now || preview.validUntil - 45000)) / 1000))}s</> : quotePending ? "Updating…" : "—"}
          </span>
        </div>
        <dl className="space-y-2 text-sm tabular-nums">
          <Line label="Spot price" value={cents(price)}/>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-muted-foreground">{mode === "buy" ? "Estimated shares" : "Estimated proceeds"}</dt>
            <dd className="text-right font-bold">{quotePending ? <Skeleton className="inline-block h-4 w-20"/> : quoteText(preview?.quoted)}</dd>
          </div>
          <Line label="Minimum received" value={quoteText(preview?.minOut)}/>
          <Line label={fees ? "Market fee (" + (fees.totalBps / 100) + "%)" : "Market fee"}
            value={mode === "buy" ? fee != null ? formatAmount(fee) : "—" : fees ? "Included in proceeds" : "Unavailable"}/>
          <Line label="Network fee" value={preview ? formatUnits(BigInt(preview.feeStroops)) + " XLM" : "—"}/>
          <Line label="Max slippage" value={SLIPPAGE_LABEL}/>
        </dl>
        <p className="mt-2 min-h-5 text-xs text-muted-foreground">
          {current?.problem ? "Quote unavailable: " + current.problem : !connected ? "Connect a wallet to request a near-real-time quote." : "Minimum output is enforced by the contract."}
        </p>
      </div>

      {mode === "buy" && <div className="mt-3 rounded-lg bg-muted p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-bold">
          <span>Payout if {sideName} wins</span><span className="text-yes tabular-nums">{preview ? formatAmount(preview.quoted) : "—"}</span>
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">If the other outcome wins, you may lose the full order amount. Network fees are separate.</p>
      </div>}

      {notice && <div role="status" className={cn("mt-3 rounded-md border p-3 text-sm", notice.kind === "confirmed" ? "border-yes/30 bg-yes/8" : "border-warning/40 bg-warning/5")}>
        <div className="flex items-center gap-2 font-bold">{notice.kind === "confirmed" ? <CheckCircle2 size={16} className="text-yes"/> : <AlertTriangle size={16} className="text-warning"/>}{notice.title}</div>
        <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{notice.detail}</p>
        {notice.hash && <a href={STELLAR_EXPERT_TX(notice.hash)} target="_blank" rel="noreferrer" className="mt-1 inline-flex text-xs font-bold text-brand-link hover:underline">View transaction ↗</a>}
        {uncertain && <button className="mt-2 block min-h-10 rounded-md border px-3 text-xs font-bold" onClick={() => { setNotice(null); setRevision(n => n + 1); }}>I&apos;ve checked my wallet history</button>}
      </div>}
      <div className="mt-4">
        {!tradeable ? <p className="rounded-md border p-3 text-center text-sm text-muted-foreground">Trading closed for this market</p> : !ready ? <Skeleton className="h-12 w-full"/> : !connected ? (
          <button type="button" onClick={() => void connect().catch(() => toast.error("Wallet connection unavailable."))} disabled={connecting}
            className="min-h-12 w-full rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-60">{connecting ? "Connecting…" : "Connect wallet to trade"}</button>
        ) : (
          <button type="button" onClick={() => void submit()} disabled={busy || !input || !preview || overSell || overBalance || uncertain}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-60">
            {busy && <Loader2 className="size-4 motion-safe:animate-spin"/>}{buttonLabel}
          </button>
        )}
      </div>
    </section>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium">{value}</dd></div>;
}
