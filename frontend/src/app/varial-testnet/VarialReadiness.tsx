"use client";

import { useState } from "react";
import { Asset, Keypair, Networks, Operation, TransactionBuilder, Transaction } from "@stellar/stellar-sdk";
import { useWallet } from "@/components/WalletProvider";
import { config, horizon, USDC_SAC, rpc } from "@/lib/stellar";
import { IS_P1, P1 } from "@/lib/networks";
import { submitSignedTx } from "@/lib/contract";

const issuer = "GB4KN7LR53YXXW63UNEXDJW4752LVTEZHIUWZYLTHFYQW5A4TZWR2DJZ";
const asset = new Asset("VUSD", issuer);
type Check = { account: string; state: "fund" | "trust" | "ready"; message: string };

export function VarialReadiness() {
  const { address, signTransaction, getWalletNetwork, ready } = useWallet();
  const [check, setCheck] = useState<Check>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const current = check?.account === address ? check : undefined;

  async function run(action: "read" | "trust" | "fund") {
    if (!address || busy) return;
    setBusy(true);
    setError("");
    try {
      const { ensureKit } = await import("@/lib/wallet-kit");
      const { verifySessionAddress } = await import("@/lib/wallet-session");
      const { getAddress } = await import("@stellar/freighter-api");
      const selected = ensureKit().selectedModule.productId;
      if (selected !== "freighter") throw Error("Connect Varial to continue.");
      await verifySessionAddress(address, selected, getAddress);
      if (!IS_P1 || window.location.origin !== "http://127.0.0.1:3676" ||
          USDC_SAC !== P1.token || asset.contractId(Networks.TESTNET) !== P1.token ||
          config.networkPassphrase !== Networks.TESTNET || config.horizonUrl !== "https://horizon-testnet.stellar.org" ||
          config.rpcUrl !== "https://soroban-testnet.stellar.org" || config.submitRpcUrl !== config.rpcUrl ||
          (await getWalletNetwork()) !== Networks.TESTNET || (await rpc.getNetwork()).passphrase !== Networks.TESTNET) {
        throw Error("Use Varial on Stellar Testnet with the local P1 deployment.");
      }
      let account;
      try {
        account = await horizon.loadAccount(address);
      } catch (cause) {
        if ((cause as { response?: { status?: number } }).response?.status !== 404) throw cause;
        if (action !== "fund") {
          setCheck({ account: address, state: "fund", message: "This account needs test XLM before it can sign." });
          return;
        }
        const res = await fetch("https://friendbot.stellar.org/?addr=" + encodeURIComponent(address),
          { redirect: "error", signal: AbortSignal.timeout(45000) });
        if (!res.ok) throw Error("Friendbot did not confirm funding. Check the account before retrying.");
        account = await horizon.loadAccount(address);
      }
      const line = account.balances.find(b => "asset_code" in b && b.asset_code === "VUSD" && b.asset_issuer === issuer);
      if (line) {
        setCheck({ account: address, state: "ready", message: "Trustline present · " + line.balance + " test VUSD" });
        return;
      }
      if (action !== "trust") {
        setCheck({ account: address, state: "trust", message: "Test XLM account found. The P1 VUSD trustline is missing." });
        return;
      }
      const tx = new TransactionBuilder(account, { fee: "1000", networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.changeTrust({ asset, limit: "250" })).setTimeout(180).build();
      const signed = await signTransaction(tx.toXDR());
      const decoded = TransactionBuilder.fromXDR(signed, Networks.TESTNET);
      if (!(decoded instanceof Transaction) || decoded.hash().toString("hex") !== tx.hash().toString("hex") ||
          !decoded.signatures.some(sig => Keypair.fromPublicKey(address).verify(tx.hash(), sig.signature()))) {
        throw Error("Wallet returned an unexpected transaction or signature.");
      }
      setReceipt(tx.hash().toString("hex"));
      const result = await submitSignedTx(signed);
      if (result.hash !== tx.hash().toString("hex")) throw Error("Unexpected transaction receipt.");
      setCheck({account: address, state: "ready", message: "Trustline confirmed. Check again for the new balance."});
    } catch (e) {
      setCheck(undefined);
      const message = e instanceof Error ? e.message : "";
      setError(/^(Use Varial|Connect Varial|Friendbot|Wallet returned|Unexpected transaction|Varial account)/.test(message)
        ? message : "Could not complete this step. Check Varial and the current account state before trying again.");
    } finally { setBusy(false); }
  }

  const button = "rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50";
  return <section className="mx-auto my-16 max-w-xl px-6">
    <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">Stellar Testnet · Local only</p>
    <h1 className="mt-3 text-3xl font-semibold">Prepare Varial for test VUSD</h1>
    <p className="mt-3 text-muted-fg">Check the connected wallet and the exact asset issuer used by the frozen market contract. Test assets have no monetary value.</p>
    <div className="my-6 space-y-4 rounded-xl border border-border p-5">
      <p>{!ready ? "Checking connection…" : address ? "Account " + address.slice(0, 4) + "…" + address.slice(-4) : "Connect Varial using the wallet button above."}</p>
      <p className="break-all font-mono text-xs">VUSD issuer<br/>{issuer}</p>
      <button className={button} disabled={!address || busy} onClick={() => run("read")}>{busy ? "Checking…" : "Check wallet and asset"}</button>
      {current && <p role="status">{current.message}</p>}
      {current?.state === "fund" && <>
        <p>Friendbot will receive your public account address and fund it on the public test network.</p>
        <button className={button} disabled={busy} onClick={() => run("fund")}>Request test XLM</button>
      </>}
      {current?.state === "trust" && <>
        <p>Review one Change Trust operation in Varial. The trust limit is 250 VUSD. This reserves test XLM and pays a network fee of up to 0.0001 test XLM. It transfers no VUSD.</p>
        <button className={button} disabled={busy} onClick={() => run("trust")}>Review trustline in Varial</button>
      </>}
      {error && <p role="alert" className="text-amber-800">{error}</p>}
      {receipt && <p className="break-all font-mono text-xs">Trustline transaction hash<br/>{receipt}</p>}
    </div>
  </section>;
}
