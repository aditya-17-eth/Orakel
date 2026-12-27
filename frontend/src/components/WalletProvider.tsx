"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { getAddress as readFreighter } from "@stellar/freighter-api";
import { isPickerDismissal, verifySessionAddress } from "@/lib/wallet-session";
import { config, NETWORK_LABEL } from "@/lib/stellar";

export interface WalletContextValue {
  address: string | null;
  connected: boolean;
  connecting: boolean;
  /** True once the kit has attempted to restore a prior session. */
  ready: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  /** Sign an XDR with the connected wallet; returns signed XDR. */
  signTransaction: (xdr: string) => Promise<string>;
  /** The wallet's *actual* current network passphrase (may differ from app). */
  getWalletNetwork: () => Promise<string>;
}

// Wallets Kit sets CSS variables on <html> as soon as it loads. Defer
// that browser side effect until React has hydrated the initial document.
const loadWalletKit = () => import("@/lib/wallet-kit");

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    let revision = 0;
    let unsubState: (() => void) | undefined;
    let unsubWallet: (() => void) | undefined;
    void loadWalletKit().then(({ ensureKit, rememberWallet, KitEventType }) => {
      if (!active) return;
      const kit = ensureKit();

      // Wallets Kit emits cached state as soon as this listener subscribes.
      // Confirm Freighter access silently before displaying a remembered account.
      const sync = async (candidate?: string) => {
        const current = ++revision;
        let verified: string | null = null;
        try {
          if (candidate) {
            verified = await verifySessionAddress(candidate, kit.selectedModule.productId, readFreighter);
          }
        } catch {
          // Locked, switched or revoked. Only a user gesture can request access.
        }
        if (active && current === revision) {
          setAddress(verified);
          setReady(true);
        }
      };
      unsubWallet = kit.on(KitEventType.WALLET_SELECTED, (e) => {
        rememberWallet(e.payload.id);
      });
      unsubState = kit.on(KitEventType.STATE_UPDATED, (e) => {
        void sync(e.payload.address);
      });
      if (!revision) void sync();
    }).catch(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
      unsubState?.();
      unsubWallet?.();
    };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const kit = (await loadWalletKit()).ensureKit();
      const { address: addr } = await kit.authModal();
      setAddress(await verifySessionAddress(addr, kit.selectedModule.productId, readFreighter));
    } catch (error) {
      if (!isPickerDismissal(error)) throw error;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    const { ensureKit, rememberWallet } = await loadWalletKit();
    try {
      const kit = ensureKit();
      await kit.disconnect();
    } catch {
      // ignore
    }
    rememberWallet(undefined);
    setAddress(null);
  }, []);

  const signTransaction = useCallback(
    async (xdr: string) => {
      const kit = (await loadWalletKit()).ensureKit();
      const { address: addr } = await kit.getAddress();
      if (!address || addr !== address) throw new Error("Wallet account changed. Reconnect and review the transaction.");
      await verifySessionAddress(addr, kit.selectedModule.productId, readFreighter);
      const { networkPassphrase } = await kit.getNetwork();
      if (networkPassphrase !== config.networkPassphrase) {
        throw new Error("Switch your wallet to " + NETWORK_LABEL + " before signing.");
      }
      const { signedTxXdr, signerAddress } = await kit.signTransaction(xdr, {
        address: addr,
        networkPassphrase: config.networkPassphrase,
      });
      if (signerAddress && signerAddress !== addr) {
        throw new Error("Wallet signed with another account. Reconnect before retrying.");
      }
      return signedTxXdr;
    },
    [address]
  );

  const getWalletNetwork = useCallback(async () => {
    const kit = (await loadWalletKit()).ensureKit();
    const { networkPassphrase } = await kit.getNetwork();
    return networkPassphrase;
  }, []);

  return (
    <WalletContext.Provider
      value={{
        address,
        connected: !!address,
        connecting,
        ready,
        connect,
        disconnect,
        signTransaction,
        getWalletNetwork,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within <WalletProvider>");
  return ctx;
}
