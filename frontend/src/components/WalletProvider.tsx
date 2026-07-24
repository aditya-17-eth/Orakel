"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { KitEventType } from "@creit.tech/stellar-wallets-kit";
import { ensureKit, rememberWallet, getRememberedWallet } from "@/lib/wallet-kit";
import { config } from "@/lib/stellar";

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

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [ready, setReady] = useState(false);
  const selectedId = useRef<string | undefined>(undefined);

  useEffect(() => {
    let unsubState: (() => void) | undefined;
    let unsubWallet: (() => void) | undefined;
    try {
      const kit = ensureKit();

      unsubState = kit.on(KitEventType.STATE_UPDATED, (e) => {
        setAddress(e.payload.address ?? null);
      });
      unsubWallet = kit.on(KitEventType.WALLET_SELECTED, (e) => {
        selectedId.current = e.payload.id;
        rememberWallet(e.payload.id);
      });

      // Attempt to restore a previously connected wallet silently.
      (async () => {
        const remembered = getRememberedWallet();
        if (remembered) {
          try {
            kit.setWallet(remembered);
            const { address: addr } = await kit.getAddress();
            if (addr) setAddress(addr);
          } catch {
            // Wallet locked / access not granted yet — stay disconnected.
          }
        }
        setReady(true);
      })();
    } catch {
      queueMicrotask(() => setReady(true));
    }
    return () => {
      unsubState?.();
      unsubWallet?.();
    };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const kit = ensureKit();
      const { address: addr } = await kit.authModal();
      setAddress(addr ?? null);
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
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
      const kit = ensureKit();
      const { address: addr } = await kit.getAddress();
      const { signedTxXdr } = await kit.signTransaction(xdr, {
        address: addr,
        networkPassphrase: config.networkPassphrase,
      });
      return signedTxXdr;
    },
    []
  );

  const getWalletNetwork = useCallback(async () => {
    const kit = ensureKit();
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
