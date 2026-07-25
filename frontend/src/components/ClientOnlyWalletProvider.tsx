"use client";

import dynamic from "next/dynamic";

// Stellar Wallets Kit reads browser storage during module evaluation. Keeping
// the provider out of the server bundle lets every route prerender safely.
const WalletProvider = dynamic(
  () => import("./WalletProvider").then((module) => module.WalletProvider),
  { ssr: false },
);

export function ClientOnlyWalletProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return <WalletProvider>{children}</WalletProvider>;
}
