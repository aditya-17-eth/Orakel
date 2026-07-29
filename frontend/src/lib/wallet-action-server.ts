import "server-only";

import crypto from "node:crypto";
import * as StellarSdk from "@stellar/stellar-sdk";
import { config } from "./stellar";
import {
  WALLET_ACTION_DATA_NAME,
  WALLET_ACTION_TTL_MS,
  canonicalWalletAction,
  type WalletActionPayload,
} from "./wallet-action";

export function verifyWalletAction(
  action: string,
  address: string,
  payload: WalletActionPayload,
  issuedAt: number,
  signedXdr: string
): { ok: true } | { ok: false; error: string } {
  if (
    !Number.isFinite(issuedAt) ||
    Math.abs(Date.now() - issuedAt) > WALLET_ACTION_TTL_MS
  ) {
    return { ok: false, error: "Signature expired. Please sign again." };
  }

  let tx: StellarSdk.Transaction;
  try {
    const parsed = StellarSdk.TransactionBuilder.fromXDR(
      signedXdr,
      config.networkPassphrase
    );
    if (!(parsed instanceof StellarSdk.Transaction)) {
      return { ok: false, error: "Unexpected challenge transaction type." };
    }
    tx = parsed;
  } catch {
    return { ok: false, error: "Malformed signature challenge." };
  }

  if (tx.source !== address || tx.operations.length !== 1) {
    return { ok: false, error: "Signature does not match this wallet action." };
  }
  const operation = tx.operations[0];
  if (
    operation.type !== "manageData" ||
    operation.name !== WALLET_ACTION_DATA_NAME ||
    !operation.value
  ) {
    return { ok: false, error: "Signature challenge is missing its commitment." };
  }

  const expected = crypto
    .createHash("sha256")
    .update(canonicalWalletAction(action, address, payload, issuedAt))
    .digest();
  const actual = Buffer.isBuffer(operation.value)
    ? operation.value
    : Buffer.from(operation.value);
  if (
    expected.length !== actual.length ||
    !crypto.timingSafeEqual(expected, actual)
  ) {
    return { ok: false, error: "Signed data does not match this request." };
  }

  try {
    const keypair = StellarSdk.Keypair.fromPublicKey(address);
    const valid = tx.signatures.some((signature) =>
      keypair.verify(tx.hash(), signature.signature())
    );
    return valid
      ? { ok: true }
      : { ok: false, error: "Wallet signature verification failed." };
  } catch {
    return { ok: false, error: "Invalid Stellar wallet address." };
  }
}
