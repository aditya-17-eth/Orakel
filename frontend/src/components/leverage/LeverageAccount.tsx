"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import {
  buildCloseLeverageTx,
  buildDepositLeverageTx,
  buildSettleLeveragePositionTx,
  buildWithdrawLeverageTx,
  getLeverageLpShares,
  getLeveragePool,
  getLeverageRisk,
  getUserLeveragePositions,
  leverageEnabled,
  LeveragePositionStatus,
  type LeveragePoolState,
  type LeverageRiskConfig,
  type ParsedLeveragePosition,
} from "@/lib/leverage-contract";
import {
  isRestoreFootprintRequired,
  submitSignedTx,
} from "@/lib/contract";
import { config, NETWORK_LABEL, USDC_TO_stroop } from "@/lib/stellar";
import { MarketState, type ParsedMarket } from "@/lib/types";
import { shortDate, usd } from "@/lib/format";

export function LeverageAccount({
  markets,
}: {
  markets: ParsedMarket[];
}) {
  const {
    address,
    connected,
    connect,
    getWalletNetwork,
    signTransaction,
  } = useWallet();
  const [pool, setPool] = useState<LeveragePoolState | null>(null);
  const [risk, setRisk] = useState<LeverageRiskConfig | null>(null);
  const [positions, setPositions] = useState<ParsedLeveragePosition[]>([]);
  const [lpShares, setLpShares] = useState(0n);
  const [fundAmount, setFundAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const enabled = leverageEnabled();
  const marketMap = useMemo(
    () => new Map(markets.map((market) => [market.id, market])),
    [markets]
  );

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const [nextPool, nextRisk] = await Promise.all([
        getLeveragePool(),
        getLeverageRisk(),
      ]);
      setPool(nextPool);
      setRisk(nextRisk);
      if (address) {
        const [nextPositions, nextShares] = await Promise.all([
          getUserLeveragePositions(address),
          getLeverageLpShares(address),
        ]);
        setPositions(nextPositions);
        setLpShares(nextShares);
      } else {
        setPositions([]);
        setLpShares(0n);
      }
      setError("");
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "Unable to load leverage account."
      );
    } finally {
      setLoading(false);
    }
  }, [address, enabled]);

  useEffect(() => {
    queueMicrotask(refresh);
    window.addEventListener("orakel:leverage-updated", refresh);
    const clock = window.setInterval(() => setNow(Date.now()), 15_000);
    return () =>
      {
        window.removeEventListener("orakel:leverage-updated", refresh);
        window.clearInterval(clock);
      };
  }, [refresh]);

  async function run(
    key: string,
    build: () => Promise<string>,
    success: string
  ) {
    if (!address) {
      await connect();
      return;
    }
    setBusy(key);
    setError("");
    try {
      const walletNetwork = await getWalletNetwork();
      if (walletNetwork !== config.networkPassphrase) {
        throw new Error(`Switch your wallet to Stellar ${NETWORK_LABEL} and try again.`);
      }
      let xdr: string;
      try {
        xdr = await build();
      } catch (error) {
        if (!isRestoreFootprintRequired(error)) throw error;
        toast.loading("Restoring archived leverage storage…", {
          id: "leverage-restore",
        });
        const signedRestore = await signTransaction(error.restoreXdr);
        await submitSignedTx(signedRestore);
        toast.success("Leverage storage restored.", {
          id: "leverage-restore",
        });
        xdr = await build();
      }
      const signed = await signTransaction(xdr);
      const { hash } = await submitSignedTx(signed);
      toast.success(`${success} · ${hash.slice(0, 8)}…`);
      await refresh();
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : "Transaction failed.";
      if (/reject|denied|declin|cancel/i.test(message)) {
        toast.message("Transaction cancelled");
      } else {
        setError(message.replace(/^Leverage simulation failed:\s*/i, ""));
      }
    } finally {
      setBusy("");
    }
  }

  if (!enabled) {
    return (
      <section className="mt-8 rounded-xl border border-dashed border-border-strong bg-surface p-6">
        <div className="font-mono text-xs uppercase tracking-[0.14em] text-primary">
          Separate contract ready
        </div>
        <h2 className="mt-2 text-xl font-semibold">
          Leverage remains safely disabled until deployment
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-secondary-fg">
          Build and deploy the isolated leverage-pool contract on {NETWORK_LABEL},
          initialize it with the USDC and prediction-market addresses, then set{" "}
          <span className="font-mono text-foreground">
            NEXT_PUBLIC_LEVERAGE_CONTRACT_ID
          </span>
          . No production resource was changed by this implementation.
        </p>
      </section>
    );
  }

  const utilization =
    pool && pool.totalAssets > 0
      ? (pool.totalBorrowed / pool.totalAssets) * 100
      : 0;

  return (
    <section className="mt-8 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Pool assets" value={pool ? usd(pool.totalAssets) : "—"} />
        <Metric
          label="Available"
          value={pool ? usd(pool.availableLiquidity) : "—"}
        />
        <Metric label="Utilization" value={`${utilization.toFixed(1)}%`} />
        <Metric
          label="Active positions"
          value={String(pool?.activePositions ?? 0)}
        />
      </div>

      {risk && (
        <div className="rounded-xl border border-border bg-surface p-4 font-mono text-[11px] text-muted-fg">
          Risk limits: {risk.maxLeverage.toFixed(1)}× max ·{" "}
          {(risk.maxUtilizationBps / 100).toFixed(0)}% pool utilization ·{" "}
          {(risk.marketExposureBps / 100).toFixed(0)}% per market ·{" "}
          {(risk.originationFeeBps / 100).toFixed(2)}% origination fee.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[color:var(--no)]/35 bg-[color:var(--no)]/8 px-4 py-3 text-sm text-no">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
                Your leveraged positions
              </div>
              <div className="mt-1 text-sm text-secondary-fg">
                Positions are custodied by the isolated leverage contract.
              </div>
            </div>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
          </div>

          {!connected ? (
            <button
              type="button"
              onClick={connect}
              className="rounded-lg border border-border-strong px-4 py-2 text-sm font-semibold hover:border-primary"
            >
              Connect wallet to view positions
            </button>
          ) : positions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-strong py-10 text-center text-sm text-muted-fg">
              No leveraged positions yet.
            </div>
          ) : (
            <div className="space-y-3">
              {positions.map((position) => {
                const market = marketMap.get(position.marketId);
                const canClose =
                  position.status === LeveragePositionStatus.Open &&
                  market?.state === MarketState.Open &&
                  now < market.lockTime.getTime();
                const canSettle =
                  position.status === LeveragePositionStatus.Open &&
                  market?.state === MarketState.Resolved;
                return (
                  <div
                    key={position.id}
                    className="rounded-lg border border-border bg-background p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-mono text-xs font-semibold">
                          #{position.id} · {position.leverage}×{" "}
                          {position.buyYes ? "YES" : "NO"}
                        </div>
                        <div className="mt-1 max-w-xl text-sm text-secondary-fg">
                          {market?.question ?? `Market #${position.marketId}`}
                        </div>
                      </div>
                      <Status status={position.status} />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px] text-muted-fg sm:grid-cols-4">
                      <span>Collateral {usd(position.collateral)}</span>
                      <span>Debt {usd(position.debt)}</span>
                      <span>Shares {position.shares.toFixed(2)}</span>
                      <span>
                        Opened {shortDate(position.openedAt)}
                      </span>
                    </div>
                    {(canClose || canSettle) && (
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() =>
                          canClose
                            ? run(
                                `close-${position.id}`,
                                async () =>
                                  (
                                    await buildCloseLeverageTx(
                                      address!,
                                      position.id
                                    )
                                  ).xdr,
                                "Position closed"
                              )
                            : run(
                                `settle-${position.id}`,
                                () =>
                                  buildSettleLeveragePositionTx(
                                    address!,
                                    position.id
                                  ),
                                "Position settled"
                              )
                        }
                        className="mt-4 flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                      >
                        {busy.endsWith(String(position.id)) && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        {canClose ? "Close with 1.5% protection" : "Settle payout"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-dim">
            Lending pool
          </div>
          <p className="mt-2 text-sm leading-relaxed text-secondary-fg">
            LPs earn recovered borrowing fees and absorb undercollateralized
            binary-outcome losses. This is risk capital, not a savings product.
          </p>
          <label className="mt-5 block font-mono text-[11px] uppercase tracking-wide text-dim">
            Deposit Test-USDC
          </label>
          <input
            inputMode="decimal"
            value={fundAmount}
            onChange={(event) =>
              setFundAmount(event.target.value.replace(/[^0-9.]/g, ""))
            }
            placeholder="0.00"
            className="mt-2 w-full rounded-lg border border-border-strong bg-background px-3 py-3 font-mono text-sm focus:outline-none"
          />
          <button
            type="button"
            disabled={Boolean(busy) || Number(fundAmount) <= 0}
            onClick={() =>
              run(
                "deposit",
                () =>
                  buildDepositLeverageTx(
                    address!,
                    USDC_TO_stroop(fundAmount)
                  ),
                "Pool funded"
              )
            }
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-45"
          >
            {busy === "deposit" && <Loader2 className="h-4 w-4 animate-spin" />}
            Fund pool
          </button>
          <button
            type="button"
            disabled={Boolean(busy) || lpShares <= 0n}
            onClick={() =>
              run(
                "withdraw",
                () => buildWithdrawLeverageTx(address!, lpShares),
                "LP position withdrawn"
              )
            }
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong py-3 text-sm font-semibold disabled:opacity-45"
          >
            {busy === "withdraw" && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            Withdraw available LP position
          </button>
          <div className="mt-3 font-mono text-[10px] text-dim">
            LP shares: {lpShares.toString()} · withdrawals can be temporarily
            limited while capital is lent.
          </div>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-dim">
        {label}
      </div>
      <div className="mt-2 font-mono text-xl font-semibold">{value}</div>
    </div>
  );
}

function Status({ status }: { status: LeveragePositionStatus }) {
  const labels: Record<LeveragePositionStatus, string> = {
    [LeveragePositionStatus.Open]: "Open",
    [LeveragePositionStatus.Closed]: "Closed",
    [LeveragePositionStatus.Liquidated]: "Liquidated",
    [LeveragePositionStatus.Settled]: "Settled",
  };
  return (
    <span className="rounded-full border border-border-strong px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-secondary-fg">
      {labels[status]}
    </span>
  );
}
