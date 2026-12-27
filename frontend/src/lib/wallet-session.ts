// Wallet APIs can reject with a plain object instead of an Error instance.
export function walletErrorMessage(failure: unknown, fallback = "No response details available."): string {
  const detail = failure && typeof failure === "object" && "message" in failure
    ? failure.message : failure;
  return typeof detail === "string" && detail.trim() ? detail : fallback;
}

export function liquidityError(stage: string, failure: unknown): string {
  const detail = walletErrorMessage(failure);
  if (stage === "Wallet network check" && detail === "Freighter is not connected") {
    return "Varial did not respond. Unlock the extension and reconnect your testnet wallet. No transaction was sent.";
  }
  const message = detail.replace(/^.*simulation failed:\s*/i, "").slice(0, 160);
  return `${stage} failed. ${message}` + (stage === "Submission" ? " Check activity before retrying." : "");
}

// Wallets Kit uses -1 for several failures, including "no wallet connected".
export function isPickerDismissal(error: unknown): boolean {
  return !!error && typeof error === "object" &&
    "code" in error && error.code === -1 &&
    "message" in error && error.message === "The user closed the modal.";
}

export type WalletSession = { address: string; walletId: string };

export function matchesWalletSession(session: WalletSession | null, address: string, walletId: string): boolean {
  return !!session && session.address === address && session.walletId === walletId;
}

// The kit caches its address. Freighter's getAddress reads existing permission
// without opening the extension's requestAccess prompt.
export async function verifySessionAddress(
  address: string,
  walletId: string,
  readFreighter: () => Promise<{ address: string; error?: unknown }>
) {
  if (!address) throw new Error("No wallet account is connected.");
  if (walletId !== "freighter") return address;
  const live = await readFreighter();
  if (live.error || live.address !== address) {
    throw new Error("Varial account unavailable or changed. Reconnect and review the transaction.");
  }
  return address;
}

// Use the same extension API for the authorized account and its actual network.
// The kit's separate availability probe can fail after Varial has authorized an account.
export async function verifyFreighterNetwork(
  address: string,
  readAddress: () => Promise<{ address: string; error?: unknown }>,
  readNetwork: () => Promise<{ networkPassphrase: string; error?: unknown }>
) {
  await verifySessionAddress(address, "freighter", readAddress);
  const live = await readNetwork();
  if (live.error || !live.networkPassphrase) {
    throw new Error(walletErrorMessage(live.error, "Varial network unavailable. Unlock and reconnect your wallet."));
  }
  return live.networkPassphrase;
}

// The extension was renamed in v5.50. Keep the module instance and its stable
// "freighter" ID so previously authorized sessions still use the same adapter.
export function labelVarial<T extends { productName: string; productUrl: string; productIcon: string }>(wallet: T): T {
  wallet.productName = "Varial Wallet";
  wallet.productUrl = "https://varialwallet.com/";
  wallet.productIcon = "https://varialwallet.com/images/apple-touch-icon.png";
  return wallet;
}
