"use client";

import {
  StellarWalletsKit,
  Networks,
} from "@creit.tech/stellar-wallets-kit";
import { FreighterModule } from "@creit.tech/stellar-wallets-kit/modules/freighter";
import { xBullModule } from "@creit.tech/stellar-wallets-kit/modules/xbull";
import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
import { RabetModule } from "@creit.tech/stellar-wallets-kit/modules/rabet";
import { LobstrModule } from "@creit.tech/stellar-wallets-kit/modules/lobstr";
import { HanaModule } from "@creit.tech/stellar-wallets-kit/modules/hana";
import { config } from "./stellar";
import { labelVarial, type WalletSession } from "./wallet-session";

export { KitEventType } from "@creit.tech/stellar-wallets-kit";

const NETWORK =
  config.networkPassphrase === Networks.PUBLIC
    ? Networks.PUBLIC
    : Networks.TESTNET;

const SELECTED_WALLET_KEY = "orakel:selectedWalletId";
const WALLET_SESSION_KEY = "orakel:walletSession";

let initialized = false;

/**
 * Lazily initialise the Stellar Wallets Kit exactly once, in the browser only.
 * The kit uses a static/singleton API (v2.x), so init must not run on the
 * server. We register the common testnet-capable hot wallets.
 */
export function ensureKit(): typeof StellarWalletsKit {
  if (typeof window === "undefined") {
    throw new Error("Wallet kit is only available in the browser");
  }
  if (!initialized) {
    StellarWalletsKit.init({
      network: NETWORK,
      selectedWalletId:
        getRememberedWallet()?.walletId ?? localStorage.getItem(SELECTED_WALLET_KEY) ?? undefined,
      modules: [
        labelVarial(new FreighterModule()),
        new xBullModule(),
        new AlbedoModule(),
        new RabetModule(),
        new LobstrModule(),
        new HanaModule(),
      ],
    });
    initialized = true;
  }
  return StellarWalletsKit;
}

export function rememberWallet(session: WalletSession | null) {
  if (typeof window === "undefined") return;
  localStorage.removeItem(SELECTED_WALLET_KEY);
  if (session) localStorage.setItem(WALLET_SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(WALLET_SESSION_KEY);
}

export function getRememberedWallet(): WalletSession | null {
  if (typeof window === "undefined") return null;
  try {
    const session = JSON.parse(localStorage.getItem(WALLET_SESSION_KEY) ?? "null");
    return session && typeof session.walletId === "string" &&
      typeof session.address === "string" && /^G[A-Z2-7]{55}$/.test(session.address)
      ? { walletId: session.walletId, address: session.address } : null;
  } catch {
    return null;
  }
}
