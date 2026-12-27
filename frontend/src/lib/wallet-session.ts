// Wallets Kit uses -1 for several failures, including "no wallet connected".
export function isPickerDismissal(error: unknown): boolean {
  return !!error && typeof error === "object" &&
    "code" in error && error.code === -1 &&
    "message" in error && error.message === "The user closed the modal.";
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

// The extension was renamed in v5.50. Keep the module instance and its stable
// "freighter" ID so previously authorized sessions still use the same adapter.
export function labelVarial<T extends { productName: string; productUrl: string; productIcon: string }>(wallet: T): T {
  wallet.productName = "Varial Wallet";
  wallet.productUrl = "https://varialwallet.com/";
  wallet.productIcon = "https://varialwallet.com/images/apple-touch-icon.png";
  return wallet;
}
