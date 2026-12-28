"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Droplets, Check, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import * as StellarSdk from "@stellar/stellar-sdk";
import { useWallet } from "@/components/WalletProvider";
import { config, horizon } from "@/lib/stellar";
import { IS_P1 } from "@/lib/networks";
import { buildFaucetChallenge, faucetAsset, FAUCET_AMOUNT } from "@/lib/faucet-proof";
import { trustlineSigningError, trustlineSubmissionError } from "@/lib/faucet-trustline";
import { walletErrorMessage } from "@/lib/wallet-session";
import { STELLAR_EXPERT_TX } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";

type FaucetState = {
  configured: boolean;
  amount: string;
  exists?: boolean;
  hasTrustline?: boolean;
  balance?: string;
  nextAvailableAt?: string | null;
  trustlineSigning?: { requiredWeight: number; walletWeight: number };
  error?: string;
};

type Result = { hash: string; amount: string };

export default function FaucetPage() {
  const { ready, address } = useWallet();
  return <FaucetAccount key={address ?? "guest"} ready={ready}/>;
}

function FaucetAccount({ ready }: { ready: boolean }) {
  const { address, connected, connecting, connect, signTransaction, getWalletNetwork } = useWallet();
  const [status, setStatus] = useState<FaucetState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const activeAction = useRef(false);

  useEffect(() => {
    if (!ready || !IS_P1) return;
    let active = true;
    const url = "/api/faucet" + (address ? "?address=" + encodeURIComponent(address) : "");
    fetch(url, { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!active) return;
      if (!response.ok) throw new Error(data.error || "Faucet unavailable.");
      setStatus(data);
    }).catch(error => {
      if (active) setStatus({ configured: false, amount: FAUCET_AMOUNT, error: error.message });
    });
    return () => { active = false; };
  }, [address, attempt, ready]);

  const refresh = () => setAttempt(n => n + 1);

  async function perform(kind: "xlm" | "trustline" | "claim") {
    if (activeAction.current || !address || !IS_P1) return;
    activeAction.current = true;
    setBusy(kind);
    setError("");
    try {
      if (await getWalletNetwork() !== config.networkPassphrase) throw new Error("Switch your wallet to Stellar Testnet.");
      if (kind === "xlm") {
        const response = await fetch("https://friendbot.stellar.org/?addr=" + encodeURIComponent(address));
        if (!response.ok) throw new Error("Friendbot could not fund the account. Check the wallet and try again.");
        toast.success("Testnet account funded");
      } else if (kind === "trustline") {
        const account = await horizon.loadAccount(address);
        if (account.balances.some(balance => balance.asset_type === "credit_alphanum4" &&
          balance.asset_code === faucetAsset.getCode() && balance.asset_issuer === faucetAsset.getIssuer())) {
          toast.success("VUSD trustline already exists");
          return;
        }
        const tx = new StellarSdk.TransactionBuilder(account, { fee: StellarSdk.BASE_FEE, networkPassphrase: StellarSdk.Networks.TESTNET })
          .addOperation(StellarSdk.Operation.changeTrust({ asset: faucetAsset }))
          .setTimeout(120).build();
        const signed = await signTransaction(tx.toXDR());
        const parsed = StellarSdk.TransactionBuilder.fromXDR(signed, StellarSdk.Networks.TESTNET);
        if (!(parsed instanceof StellarSdk.Transaction) || !parsed.hash().equals(tx.hash())) {
          throw new Error("The wallet returned a different trustline transaction. Reconnect and retry.");
        }
        const signingError = trustlineSigningError(account, parsed);
        if (signingError) throw new Error(signingError);
        await horizon.submitTransaction(parsed);
        toast.success("VUSD trustline added");
      } else {
        const issuedAt = Date.now();
        const signedXdr = await signTransaction(buildFaucetChallenge(address, issuedAt));
        setBusy("sending");
        const response = await fetch("/api/faucet", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address, issuedAt, signedXdr }),
        });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || "Claim unavailable.");
        setResult({ hash: data.hash, amount: data.amount });
        toast.success(data.amount + " test VUSD received");
      }
    } catch (error) {
      const submissionError = kind === "trustline" ? trustlineSubmissionError(error) : null;
      const message = submissionError || walletErrorMessage(error, "Request failed.");
      if (!submissionError && /reject|declin|cancel/i.test(message)) toast.message("Request cancelled");
      else setError(message);
    } finally {
      activeAction.current = false;
      setBusy("");
      refresh();
    }
  }

  const action = !connected ? "connect" : !status?.exists ? "xlm" : !status.hasTrustline ? "trustline" : "claim";
  const claimDisabled = !!busy || !status?.configured || !!status?.nextAvailableAt || !!result;
  const button = "flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-60";

  return (
    <section className="mx-auto max-w-[800px] px-4 py-8 sm:px-8 sm:py-12">
      <h1 className="text-[28px] font-bold leading-[34px]">Get test VUSD</h1>
      <p className="mt-2 max-w-[58ch] text-sm leading-6 text-muted-foreground">Receive test tokens to explore prediction markets on Stellar Testnet. VUSD is a test asset with no real monetary value.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg bg-primary p-6 text-primary-foreground">
          <Droplets size={28} aria-hidden="true"/>
          <div className="mt-4 text-4xl font-bold tabular-nums">{status?.amount || FAUCET_AMOUNT} VUSD</div>
          <p className="mt-2 text-sm">Per wallet · once every 24 hours</p>
        </div>
        <div className="rounded-lg border bg-card p-6">
          <Wallet size={26} className="text-brand-link" aria-hidden="true"/>
          <h2 className="mt-4 text-sm font-bold text-muted-foreground">Your available test balance</h2>
          {!ready || (connected && !status) ? <Skeleton className="mt-2 h-8 w-32"/> : <p className="mt-2 text-2xl font-bold tabular-nums">{status?.balance != null && connected ? status.balance + " VUSD" : "—"}</p>}
        </div>
      </div>
      <div className="mt-6 space-y-4 rounded-lg border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-bold">Set up your testnet wallet</h2>
        <ol className="divide-y border-y text-sm">
          {[
            ["Connect wallet", connected],
            ["Fund testnet XLM for network fees", !!status?.exists],
            ["Add the VUSD trustline", !!status?.hasTrustline],
            ["Claim your test VUSD", !!result || !!status?.nextAvailableAt],
          ].map(([label, done], index) => (
            <li key={String(label)} className="flex items-center gap-3 py-3">
              <span className={done ? "grid size-7 shrink-0 place-items-center rounded-md bg-yes/10 text-yes" : "grid size-7 shrink-0 place-items-center rounded-md border bg-background text-muted-foreground"}>{done ? <Check size={15}/> : index + 1}</span>
              <span>{label}</span>
            </li>
          ))}
        </ol>
        {action === "trustline" && status?.trustlineSigning &&
          status.trustlineSigning.walletWeight < status.trustlineSigning.requiredWeight && (
            <div role="status" className="rounded-md border border-warning/30 bg-warning/5 p-3 text-sm text-warning">
              This account needs signing weight {status.trustlineSigning.requiredWeight} to add a trustline. The connected key has weight {status.trustlineSigning.walletWeight}. Complete the required multisig signatures in your wallet or switch to a standard testnet account.
            </div>
          )}
        {!IS_P1 ? <p className="rounded-md border p-3 text-sm text-muted-foreground">The VUSD faucet is available on the Valantyr P1 testnet deployment.</p> :
          !ready || (connected && !status) ? <Skeleton className="h-12 w-full"/> :
          action === "connect" ? <button type="button" className={button} disabled={connecting} onClick={() => void connect().catch(() => toast.error("Wallet connection unavailable."))}>{connecting ? "Connecting…" : "Connect wallet"}</button> :
          !status?.configured ? <div className="rounded-md border bg-background p-3 text-sm"><strong>Faucet unavailable</strong><p className="mt-1 text-muted-foreground">{status?.error || "The funding service is not configured for this deployment."}</p><button type="button" onClick={refresh} className="mt-2 min-h-10 font-bold text-brand-link">Refresh</button></div> :
          <button type="button" className={button} disabled={!!busy || (action === "claim" && claimDisabled)}
            onClick={() => void perform(action as "xlm" | "trustline" | "claim")}>
            {busy && <Loader2 className="size-4 motion-safe:animate-spin"/>}
            {busy === "sending" ? "Sending test VUSD…" : busy ? "Waiting for confirmation…" : action === "xlm" ? "Fund testnet XLM" : action === "trustline" ? "Add VUSD trustline" : claimDisabled ? "Claim unavailable" : "Claim " + FAUCET_AMOUNT + " test VUSD"}
          </button>}
        {status?.nextAvailableAt && !result && <p className="text-sm text-muted-foreground">Next claim available {new Date(status.nextAvailableAt).toLocaleString()}.</p>}
        {error && <p role="alert" className="rounded-md border border-warning/30 bg-warning/5 p-3 text-sm text-warning">{error}</p>}
        {result && <div role="status" className="rounded-md border border-yes/30 bg-yes/8 p-3 text-sm"><strong className="text-yes">{result.amount} VUSD received</strong><a className="ml-2 font-bold text-brand-link underline" href={STELLAR_EXPERT_TX(result.hash)} target="_blank" rel="noreferrer">View transaction</a></div>}
        <Link href="/markets" className="inline-flex min-h-11 w-full items-center justify-center rounded-md border bg-background text-sm font-bold text-brand-link hover:underline">Browse markets</Link>
      </div>
    </section>
  );
}
