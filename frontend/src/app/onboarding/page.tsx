"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Loader2,
  Wallet,
  Waves,
} from "lucide-react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import { Button } from "@/components/ui/button";
import { ASSET_LABEL, config, CONTRACT_ID, NETWORK, USDC_SAC } from "@/lib/stellar";
import { STELLAR_EXPERT_ACCOUNT } from "@/lib/format";

export default function OnboardingPage() {
  const {
    address,
    connected,
    connecting,
    connect,
    getWalletNetwork,
  } = useWallet();
  const [networkOk, setNetworkOk] = useState<boolean | null>(null);
  const [funding, setFunding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function checkNetwork() {
    try {
      setNetworkOk((await getWalletNetwork()) === config.networkPassphrase);
    } catch {
      setNetworkOk(false);
    }
  }

  async function requestFunds() {
    if (!address) return;
    setFunding(true);
    setMessage(null);
    try {
      const response = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: address }),
      });
      const result = (await response.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
      };
      if (!response.ok || !result.ok) {
        throw new Error(result.error ?? "Faucet request failed.");
      }
      setMessage(result.message ?? "Testnet XLM sent.");
      toast.success("Testnet wallet funded");
    } catch (caught) {
      setMessage(
        caught instanceof Error ? caught.message : "Faucet request failed."
      );
    } finally {
      setFunding(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-10">
      <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
        Testnet setup
      </div>
      <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em]">
        Start trading in three steps.
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-fg">
        Testnet assets have no monetary value. This flow helps you connect a
        supported wallet, confirm the network, and request the XLM needed for
        transaction fees.
      </p>

      <div className="mt-8 space-y-3">
        <SetupStep
          number={1}
          complete={connected}
          title="Connect your Stellar wallet"
          description="Freighter, xBull, and Albedo are supported through Stellar Wallets Kit."
          action={
            !connected ? (
              <Button onClick={() => void connect()} disabled={connecting}>
                {connecting ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Wallet />
                )}
                {connecting ? "Connecting…" : "Connect wallet"}
              </Button>
            ) : address ? (
              <a
                href={STELLAR_EXPERT_ACCOUNT(address)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary-hover"
              >
                View account <ExternalLink className="h-3 w-3" />
              </a>
            ) : null
          }
        />
        <SetupStep
          number={2}
          complete={networkOk === true}
          title="Confirm the app network"
          description={`This installation is configured for ${NETWORK}. Your wallet must use the same network.`}
          action={
            <Button
              variant="outline"
              disabled={!connected}
              onClick={() => void checkNetwork()}
            >
              Check network
            </Button>
          }
          note={
            networkOk === false
              ? "Network mismatch. Switch networks in your wallet and check again."
              : null
          }
        />
        <SetupStep
          number={3}
          complete={Boolean(message?.includes("sent"))}
          title="Request Testnet XLM"
          description="Friendbot funds the wallet’s base reserve and transaction fees. A wallet cooldown prevents abuse."
          action={
            <Button
              variant="outline"
              disabled={!connected || funding || NETWORK !== "testnet"}
              onClick={() => void requestFunds()}
            >
              {funding ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Waves />
              )}
              {funding ? "Requesting…" : "Request Testnet XLM"}
            </Button>
          }
          note={message}
        />
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <ConfigCard
          label="Market contract"
          configured={Boolean(CONTRACT_ID)}
        />
        <ConfigCard label={`${ASSET_LABEL} contract`} configured={Boolean(USDC_SAC)} />
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button render={<Link href="/markets" />}>Browse markets</Button>
        <Button variant="outline" render={<Link href="/status" />}>
          Check protocol status
        </Button>
      </div>
    </main>
  );
}

function SetupStep({
  number,
  complete,
  title,
  description,
  action,
  note,
}: {
  number: number;
  complete: boolean;
  title: string;
  description: string;
  action: React.ReactNode;
  note?: string | null;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          {complete ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-yes" />
          ) : (
            <Circle className="mt-0.5 h-5 w-5 shrink-0 text-dim" />
          )}
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wide text-dim">
              Step {number}
            </div>
            <h2 className="mt-1 font-semibold">{title}</h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-fg">
              {description}
            </p>
            {note && (
              <p className="mt-2 text-xs text-secondary-fg">{note}</p>
            )}
          </div>
        </div>
        <div className="shrink-0 sm:pl-4">{action}</div>
      </div>
    </section>
  );
}

function ConfigCard({
  label,
  configured,
}: {
  label: string;
  configured: boolean;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3">
      <span className="text-sm text-muted-fg">{label}</span>
      <span
        className={
          configured
            ? "font-mono text-[10px] uppercase text-yes"
            : "font-mono text-[10px] uppercase text-warning"
        }
      >
        {configured ? "Configured" : "Missing"}
      </span>
    </div>
  );
}
