"use client";

import dynamic from "next/dynamic";

// Stellar Wallets Kit reads browser storage while its module is evaluated.
// Keep it out of the server-rendered bundle so pages remain renderable before
// a user opens a wallet connection.
const WalletProvider = dynamic(
  () => import("./WalletProvider").then((module) => module.WalletProvider),
  { ssr: false },
);

export function ClientOnlyWalletProvider({ children }: { children: React.ReactNode }) {
  return <WalletProvider>{children}</WalletProvider>;
}
