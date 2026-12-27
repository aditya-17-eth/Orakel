"use client";

import { WalletProvider } from "./WalletProvider";

// The provider renders the app immediately. Its wallet kit is imported inside
// the client effect, so browser-only initialization cannot delay page content.
export function ClientOnlyWalletProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return <WalletProvider>{children}</WalletProvider>;
}
