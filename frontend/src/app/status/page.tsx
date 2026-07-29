"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, Server, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { relativeTime } from "@/lib/format";

interface ProtocolStatus {
  checkedAt: string;
  network: string;
  contractConfigured: boolean;
  rpc: { ok: boolean; ledger: number | null; error?: string };
  indexer: {
    ok: boolean;
    configured: boolean;
    latestLedger: number | null;
    lastEventAt: string | null;
  };
}

export default function StatusPage() {
  const [status, setStatus] = useState<ProtocolStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/status", { cache: "no-store" });
      if (!response.ok) throw new Error(`Status endpoint returned ${response.status}`);
      setStatus((await response.json()) as ProtocolStatus);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Status check failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [refresh]);

  const allOperational =
    status?.rpc.ok &&
    status.contractConfigured &&
    (!status.indexer.configured || status.indexer.ok);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-10">
      <div className="flex flex-col gap-5 border-b border-border pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
            Public infrastructure
          </div>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em]">
            Protocol status
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-fg">
            Live health checks for the Stellar RPC, deployed market contract,
            and indexed public event stream.
          </p>
        </div>
        <Button variant="outline" onClick={() => void refresh()} disabled={loading}>
          {loading ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw aria-hidden="true" />
          )}
          Refresh
        </Button>
      </div>

      {error ? (
        <div className="mt-8 rounded-xl border border-no/30 bg-no/5 p-5 text-sm text-no">
          {error}
        </div>
      ) : (
        <>
          <div className="mt-8 flex items-center gap-3 rounded-xl border border-border bg-surface p-5">
            {loading && !status ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : allOperational ? (
              <CheckCircle2 className="h-6 w-6 text-yes" />
            ) : (
              <XCircle className="h-6 w-6 text-warning" />
            )}
            <div>
              <div className="font-semibold">
                {loading && !status
                  ? "Checking services…"
                  : allOperational
                    ? "Core services operational"
                    : "Some services need attention"}
              </div>
              {status && (
                <div className="mt-0.5 font-mono text-[11px] uppercase tracking-wide text-dim">
                  {status.network} · checked{" "}
                  {relativeTime(new Date(status.checkedAt).getTime())}
                </div>
              )}
            </div>
          </div>

          {status && (
            <div className="mt-4 grid gap-3">
              <StatusRow
                name="Stellar RPC"
                ok={status.rpc.ok}
                detail={
                  status.rpc.ok
                    ? `Healthy · ledger ${status.rpc.ledger?.toLocaleString() ?? "—"}`
                    : status.rpc.error ?? "Unavailable"
                }
              />
              <StatusRow
                name="Prediction market contract"
                ok={status.contractConfigured}
                detail={
                  status.contractConfigured
                    ? "Contract ID configured"
                    : "Contract ID missing"
                }
              />
              <StatusRow
                name="Public event indexer"
                ok={status.indexer.ok}
                warning={!status.indexer.configured}
                detail={
                  !status.indexer.configured
                    ? "Not configured"
                    : status.indexer.latestLedger
                      ? `Indexed through ledger ${status.indexer.latestLedger.toLocaleString()}`
                      : "Connected · waiting for the first event"
                }
              />
            </div>
          )}

          <div className="mt-8 rounded-xl border border-warning/30 bg-warning/5 p-5 text-sm leading-relaxed text-secondary-fg">
            This page reports technical availability, not financial safety.
            On-chain markets and settlement events remain independently
            verifiable on Stellar.
          </div>
        </>
      )}
    </main>
  );
}

function StatusRow({
  name,
  ok,
  warning = false,
  detail,
}: {
  name: string;
  ok: boolean;
  warning?: boolean;
  detail: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface px-5 py-4">
      <div className="flex items-center gap-3">
        <Server className="h-4 w-4 text-dim" aria-hidden="true" />
        <div>
          <div className="text-sm font-semibold">{name}</div>
          <div className="mt-0.5 text-xs text-muted-fg">{detail}</div>
        </div>
      </div>
      <span
        className={
          ok
            ? "font-mono text-[10px] uppercase tracking-wide text-yes"
            : warning
              ? "font-mono text-[10px] uppercase tracking-wide text-warning"
              : "font-mono text-[10px] uppercase tracking-wide text-no"
        }
      >
        {ok ? "Operational" : warning ? "Optional" : "Unavailable"}
      </span>
    </div>
  );
}
