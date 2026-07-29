// Canonical wallet-action payload shared by the browser challenge builder and
// server verifier. The sorted serializer prevents property-order differences
// from changing the signed commitment.

export const WALLET_ACTION_DATA_NAME = "orakel_action";
export const WALLET_ACTION_TTL_MS = 5 * 60 * 1000;

export type WalletActionPayload = Record<string, unknown>;

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, nested]) => [key, sortValue(nested)])
    );
  }
  return value;
}

export function canonicalWalletAction(
  action: string,
  address: string,
  payload: WalletActionPayload,
  issuedAt: number
): string {
  return JSON.stringify(
    sortValue({ action, address, issuedAt, payload })
  );
}
