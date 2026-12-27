"use client";

import { useWallet } from "@/components/WalletProvider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import Link from "next/link";
import { Copy, LogOut, UserRound } from "lucide-react";

function truncate(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

export function WalletConnect() {
  const { address, connected, connecting, ready, connect, disconnect } =
    useWallet();

  if (!ready) {
    return (
      <div
        aria-label="Loading wallet connection"
        role="status"
        className="h-10 w-[84px] motion-safe:animate-pulse rounded-md bg-border/55 sm:w-[132px]"
      />
    );
  }

  if (connected && address) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[color:var(--border-strong)] bg-surface px-3 py-2 font-mono text-[11px] text-foreground transition-colors hover:border-primary/60 sm:px-3.5 sm:text-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-yes" />
          {truncate(address)}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <div className="px-2 py-1.5 font-mono text-[11px] leading-relaxed text-muted-fg break-all select-all">
            {address}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href="/profile"/>}>
            <UserRound className="mr-2 h-4 w-4"/> Your profile
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(address);
                toast.success("Address copied");
              } catch {
                toast.error("Select the address above to copy it manually.");
              }
            }}
          >
            <Copy className="mr-2 h-3.5 w-3.5" /> Copy address
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => void disconnect()}
            className="text-no focus:text-no"
          >
            <LogOut className="mr-2 h-3.5 w-3.5" /> Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <button
      onClick={() => {
        void connect().catch((e) =>
          toast.error(e instanceof Error ? e.message : "Failed to connect")
        );
      }}
      disabled={connecting}
      className="inline-flex h-10 min-w-[84px] items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60 sm:min-w-[132px]"
    >
      {connecting ? (
        "Connecting…"
      ) : (
        <>
          <span className="sm:hidden">Connect</span>
          <span className="hidden sm:inline">Connect wallet</span>
        </>
      )}
    </button>
  );
}
